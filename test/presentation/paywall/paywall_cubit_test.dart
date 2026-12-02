import 'dart:async';

import 'package:isometric_cs/common/services/purchase_service.dart';
import 'package:isometric_cs/presentation/paywall/paywall_cubit.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:in_app_purchase/in_app_purchase.dart';
import 'package:mocktail/mocktail.dart';

class MockPurchaseService extends Mock implements PurchaseService;

class FakeProductDetails extends Fake implements ProductDetails;

void main() {
  late MockPurchaseService service;
  late StreamController<PurchaseEvent> events;
  late PaywallCubit cubit;

  final product = ProductDetails(
    id: 'premium_monthly',
    title: 'Premium Mensal',
    description: 'Acesso premium mensal.',
    price: r'R$ 19,90',
    rawPrice: 19.9,
    currencyCode: 'BRL',
    currencySymbol: r'R$',
  );

  setUpAll(() {
    registerFallbackValue(FakeProductDetails());
  });

  setUp(() {
    service = MockPurchaseService();
    events = StreamController<PurchaseEvent>.broadcast();
    when(() => service.events).thenAnswer((_) => events.stream);
    when(
      () => service.loadProducts(),
    ).thenAnswer((_) async => [product]);
    when(() => service.buy(any())).thenAnswer((_) async {});
    when(() => service.restore()).thenAnswer((_) async {});
    cubit = PaywallCubit(service);
  });

  tearDown(() async {
    await cubit.close();
    await events.close();
  });

  test('estado inicial é vazio', () {
    expect(cubit.state.products, isEmpty);
    expect(cubit.state.loading, isFalse);
    expect(cubit.state.busy, isFalse);
    expect(cubit.state.loadFailed, isFalse);
  });

  group('load', () {
    blocTest<PaywallCubit, PaywallState>(
      'emite loading e depois produtos',
      build: () => cubit,
      act: (cubit) => cubit.load(),
      expect: () => [
        isA<PaywallState>().having((s) => s.loading, 'loading', true),
        isA<PaywallState>()
            .having((s) => s.products, 'products', [product])
            .having((s) => s.loading, 'loading', false),
      ],
    );

    blocTest<PaywallCubit, PaywallState>(
      'emite loadFailed quando a loja falha',
      build: () {
        when(
          () => service.loadProducts(),
        ).thenThrow(StateError('Loja indisponível'));
        return cubit;
      },
      act: (cubit) => cubit.load(),
      expect: () => [
        isA<PaywallState>().having((s) => s.loading, 'loading', true),
        isA<PaywallState>().having((s) => s.loadFailed, 'loadFailed', true),
      ],
    );
  });

  group('buy', () {
    blocTest<PaywallCubit, PaywallState>(
      'fica busy e concede quando o Service emite granted',
      build: () => cubit,
      act: (cubit) async {
        await cubit.load();
        await cubit.buy(product);
        events.add(
          const PurchaseEvent(
            PurchaseNotice.granted,
            productId: 'premium_monthly',
          ),
        );
        await Future<void>.delayed(Duration.zero);
      },
      skip: 2,
      expect: () => [
        isA<PaywallState>().having((s) => s.busy, 'busy', true),
        isA<PaywallState>().having(
          (s) => s.grantedProductId,
          'grantedProductId',
          'premium_monthly',
        ),
      ],
      verify: (_) {
        verify(() => service.buy(product)).called(1);
      },
    );

    blocTest<PaywallCubit, PaywallState>(
      'canceled libera a tela sem erro',
      build: () => cubit,
      act: (cubit) async {
        await cubit.load();
        await cubit.buy(product);
        events.add(const PurchaseEvent(PurchaseNotice.canceled));
        await Future<void>.delayed(Duration.zero);
      },
      skip: 2,
      expect: () => [
        isA<PaywallState>().having((s) => s.busy, 'busy', true),
        isA<PaywallState>()
            .having((s) => s.busy, 'busy', false)
            .having((s) => s.notice, 'notice', isNull),
      ],
    );

    blocTest<PaywallCubit, PaywallState>(
      'error mostra falha',
      build: () => cubit,
      act: (cubit) async {
        await cubit.load();
        await cubit.buy(product);
        events.add(const PurchaseEvent(PurchaseNotice.purchaseFailed));
        await Future<void>.delayed(Duration.zero);
      },
      skip: 2,
      expect: () => [
        isA<PaywallState>().having((s) => s.busy, 'busy', true),
        isA<PaywallState>().having(
          (s) => s.notice,
          'notice',
          PurchaseNotice.purchaseFailed,
        ),
      ],
    );

    blocTest<PaywallCubit, PaywallState>(
      'falha ao abrir a compra mostra falha',
      build: () {
        when(
          () => service.buy(any()),
        ).thenThrow(Exception('store'));
        return cubit;
      },
      act: (cubit) async {
        await cubit.load();
        await cubit.buy(product);
      },
      skip: 2,
      expect: () => [
        isA<PaywallState>().having((s) => s.busy, 'busy', true),
        isA<PaywallState>().having(
          (s) => s.notice,
          'notice',
          PurchaseNotice.purchaseFailed,
        ),
      ],
    );
  });

  group('restore', () {
    blocTest<PaywallCubit, PaywallState>(
      'nada a restaurar mostra aviso',
      build: () => cubit,
      act: (cubit) async {
        await cubit.load();
        await cubit.restore();
        events.add(const PurchaseEvent(PurchaseNotice.nothingToRestore));
        await Future<void>.delayed(Duration.zero);
      },
      skip: 2,
      expect: () => [
        isA<PaywallState>().having((s) => s.busy, 'busy', true),
        isA<PaywallState>().having(
          (s) => s.notice,
          'notice',
          PurchaseNotice.nothingToRestore,
        ),
      ],
      verify: (_) {
        verify(() => service.restore()).called(1);
      },
    );
  });
}
