import 'dart:async';

import 'package:isometric_cs/common/services/purchase_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart' hide VerificationResult;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:verify_local_purchase/verify_local_purchase.dart';

class MockStore extends Mock implements InAppPurchase;

class MockStorage extends Mock implements SharedPreferencesAsync;

class FakePurchaseParam extends Fake implements PurchaseParam;

void main() {
  late MockStore store;
  late MockStorage storage;
  late StreamController<List<PurchaseDetails>> purchaseStream;
  late Map<String, String> saved;

  const monthlyId = 'premium_monthly';

  ProductDetails testProduct() => ProductDetails(
    id: monthlyId,
    title: 'Premium Mensal',
    description: 'Mensal',
    price: r'R$ 19,90',
    rawPrice: 19.9,
    currencyCode: 'BRL',
    currencySymbol: r'R$',
  );

  PurchaseDetails testPurchase({
    String productId = monthlyId,
    PurchaseStatus status = PurchaseStatus.purchased,
    bool pendingCompletion = false,
  }) {
    final purchase = PurchaseDetails(
      purchaseID: 'purchase-1',
      productID: productId,
      verificationData: PurchaseVerificationData(
        // iOS/macOS lê originalTransactionId do JSON; Android usa o token.
        localVerificationData: '{"originalTransactionId":"orig-123"}',
        serverVerificationData: 'token-abc',
        source: 'google_play',
      ),
      transactionDate: '123',
      status: status,
    )..pendingCompletePurchase = pendingCompletion;
    return purchase;
  }

  VerificationResult validResult() => VerificationResult(
    isValid: true,
    state: VerificationState.active,
    platform: StorePlatform.google,
    productId: monthlyId,
    expiresAt: DateTime.now().add(const Duration(days: 30)),
  );

  setUpAll(() {
    registerFallbackValue(FakePurchaseParam());
    registerFallbackValue(
      PurchaseDetails(
        purchaseID: 'fallback',
        productID: 'fallback',
        verificationData: PurchaseVerificationData(
          localVerificationData: '',
          serverVerificationData: '',
          source: '',
        ),
        transactionDate: null,
        status: PurchaseStatus.error,
      ),
    );
  });

  setUp(() {
    store = MockStore();
    storage = MockStorage();
    purchaseStream = StreamController<List<PurchaseDetails>>.broadcast();
    saved = {};

    when(
      () => store.purchaseStream,
    ).thenAnswer((_) => purchaseStream.stream);
    when(() => storage.getString(any())).thenAnswer((inv) async {
      return saved[inv.positionalArguments.first as String];
    });
    when(() => storage.setString(any(), any())).thenAnswer((inv) async {
      saved[inv.positionalArguments[0] as String] =
          inv.positionalArguments[1] as String;
    });
    when(() => storage.remove(any())).thenAnswer((inv) async {
      saved.remove(inv.positionalArguments.first as String);
    });
    when(() => store.completePurchase(any())).thenAnswer((_) async {});
  });

  tearDown(() async {
    await purchaseStream.close();
  });

  Future<PurchaseService> startService({
    Future<VerificationResult> Function(String, String)? verify,
  }) async {
    final service = PurchaseService(
      appleConfig: null,
      googlePlayConfig: null,
      store: store,
      storage: storage,
      verifyToken: verify ?? (_, _) async => validResult(),
      usesStoreKit2: () => false,
      loadUnfinishedTransactions: () async => [],
    );
    await service.start();
    return service;
  }

  Future<PurchaseEvent> nextEvent(PurchaseService service) {
    return service.events.first;
  }

  test('ignora produto de outra feature sem emitir evento', () async {
    final service = await startService();
    final future = nextEvent(service).timeout(
      const Duration(milliseconds: 300),
      onTimeout: () => const PurchaseEvent(PurchaseNotice.storeTimeout),
    );
    purchaseStream.add([testPurchase(productId: 'outra_feature')]);
    final event = await future;
    // Timeout indica que nada foi emitido para produto desconhecido.
    expect(event.notice, PurchaseNotice.storeTimeout);
    await service.dispose();
  });

  test('canceled com productID vazio libera o paywall (Android)', () async {
    final service = await startService();
    final future = nextEvent(service);
    purchaseStream.add([
      testPurchase(productId: '', status: PurchaseStatus.canceled),
    ]);
    final event = await future.timeout(const Duration(seconds: 2));
    expect(event.notice, PurchaseNotice.canceled);
    await service.dispose();
  });

  test('error com productID vazio mostra falha (Android)', () async {
    final service = await startService();
    final future = nextEvent(service);
    purchaseStream.add([
      testPurchase(productId: '', status: PurchaseStatus.error),
    ]);
    final event = await future.timeout(const Duration(seconds: 2));
    expect(event.notice, PurchaseNotice.purchaseFailed);
    await service.dispose();
  });

  test('purchased válido concede acesso e finaliza', () async {
    final service = await startService();
    final future = nextEvent(service);
    purchaseStream.add([testPurchase(pendingCompletion: true)]);
    final event = await future.timeout(const Duration(seconds: 2));
    expect(event.notice, PurchaseNotice.granted);
    expect(event.productId, monthlyId);
    expect(service.hasPremium, isTrue);
    verify(() => store.completePurchase(any())).called(1);
    await service.dispose();
  });

  test('verificação inválida finaliza sem conceder', () async {
    final service = await startService(
      verify: (_, _) async => VerificationResult(
        isValid: false,
        state: VerificationState.expired,
        platform: StorePlatform.google,
        productId: monthlyId,
        expiresAt: DateTime.now().subtract(const Duration(days: 1)),
      ),
    );
    final future = nextEvent(service);
    purchaseStream.add([testPurchase(pendingCompletion: true)]);
    final event = await future.timeout(const Duration(seconds: 2));
    expect(event.notice, PurchaseNotice.verificationInvalid);
    expect(service.hasPremium, isFalse);
    verify(() => store.completePurchase(any())).called(1);
    await service.dispose();
  });

  test('falha de rede não finaliza e emite indisponível', () async {
    final service = await startService(
      verify: (_, _) async => throw Exception('offline'),
    );
    final future = nextEvent(service);
    purchaseStream.add([testPurchase(pendingCompletion: true)]);
    final event = await future.timeout(const Duration(seconds: 2));
    expect(event.notice, PurchaseNotice.verificationUnavailable);
    expect(service.hasPremium, isFalse);
    verifyNever(() => store.completePurchase(any()));
    await service.dispose();
  });

  test('loadProducts exige loja disponível', () async {
    when(() => store.isAvailable()).thenAnswer((_) async => false);
    final service = await startService();
    await expectLater(service.loadProducts(), throwsStateError);
    await service.dispose();
  });

  test('loadProducts retorna produtos da loja', () async {
    when(() => store.isAvailable()).thenAnswer((_) async => true);
    when(() => store.queryProductDetails(any())).thenAnswer(
      (_) async => ProductDetailsResponse(
        productDetails: [testProduct()],
        notFoundIDs: [],
      ),
    );
    final service = await startService();
    final products = await service.loadProducts();
    expect(products.map((p) => p.id), contains(monthlyId));
    await service.dispose();
  });
}
