import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:in_app_purchase_storekit/in_app_purchase_storekit.dart';
import 'package:in_app_purchase_storekit/store_kit_2_wrappers.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:verify_local_purchase/verify_local_purchase.dart';

/// Troque pelos IDs cadastrados nas duas lojas. Assinaturas usam
/// buyNonConsumable no plugin in_app_purchase.
enum SubscriptionPeriod { monthly, yearly }

enum PurchaseNotice {
  granted,
  pending,
  canceled,
  purchaseFailed,
  verificationInvalid,
  verificationUnavailable,
  nothingToRestore,
  storeTimeout,
}

class PurchaseEvent {
  const PurchaseEvent(this.notice, {this.productId});

  final PurchaseNotice notice;
  final String? productId;
}

/// Consulta a loja que registrou a compra. Injetável para os testes não
/// dependerem da fachada estática `VerifyLocalPurchase`.
typedef VerifyToken = Future<VerificationResult> Function(
  String token,
  String source,
);

class PurchaseService {
  PurchaseService({
    required this._appleConfig,
    required this._googlePlayConfig,
    InAppPurchase? store,
    SharedPreferencesAsync? storage,
    VerifyToken? verifyToken,
    bool Function()? usesStoreKit2,
    Future<List<SK2Transaction>> Function()? loadUnfinishedTransactions,
  }) : _store = store ?? InAppPurchase.instance,
       _storage = storage ?? SharedPreferencesAsync(),
       _verifyToken = verifyToken ?? _defaultVerifyToken,
       _usesStoreKit2 = usesStoreKit2 ?? _defaultUsesStoreKit2,
       _loadUnfinishedTransactions =
           loadUnfinishedTransactions ?? SK2Transaction.unfinishedTransactions;

  static const plans = <String, SubscriptionPeriod>{
    'premium_monthly': SubscriptionPeriod.monthly,
    'premium_yearly': SubscriptionPeriod.yearly,
  };

  /// Código com que o StoreKit 2 recusa abrir uma compra quando o produto já
  /// tem transação não finalizada.
  static const _duplicateProductCode = 'storekit_duplicate_product_object';

  final AppleConfig? _appleConfig;
  final GooglePlayConfig? _googlePlayConfig;
  final InAppPurchase _store;
  final SharedPreferencesAsync _storage;
  final VerifyToken _verifyToken;
  final bool Function() _usesStoreKit2;
  final Future<List<SK2Transaction>> Function() _loadUnfinishedTransactions;
  final _events = StreamController<PurchaseEvent>.broadcast();
  final _records = <String, _Entitlement>{};
  final _unverified = <String, PurchaseDetails>{};

  StreamSubscription<List<PurchaseDetails>>? _subscription;
  Future<void>? _starting;
  Future<void> _queue = Future<void>.value();
  Timer? _retryTimer;
  int _retrySeconds = 30;
  bool _restoring = false;
  bool _disposed = false;

  Stream<PurchaseEvent> get events => _events.stream;

  /// Último resultado verificado neste aparelho; chame checkPremium() antes
  /// de decidir o acesso ao abrir ou retomar o app.
  bool get hasPremium => plans.keys.any(hasAccess);
  SubscriptionPeriod periodOf(String productId) => plans[productId]!;

  bool hasAccess(String productId) {
    final record = _records[productId];
    return record != null &&
        record.active &&
        DateTime.now().isBefore(record.expiresAt);
  }

  /// Reconsulta a loja com os tokens salvos neste aparelho. Offline, usa
  /// somente a validade já confirmada e ainda dentro de expiresAt.
  Future<bool> checkPremium() async {
    await refreshAccess();
    return hasPremium;
  }

  /// Registre este Service como singleton e chame start() no início do app.
  /// Chamar novamente não cria outro listener nem reinicializa o verificador.
  Future<void> start() => _starting ??= _start();

  Future<void> _start() async {
    VerifyLocalPurchase.initialize(
      appleConfig: _appleConfig,
      googlePlayConfig: _googlePlayConfig,
      enableLogging: kDebugMode,
    );
    _subscription = _store.purchaseStream.listen(
      (purchases) {
        _queue = _queue
            .then((_) async {
              await _starting;
              await _handleUpdates(purchases);
            })
            .catchError((Object error, StackTrace stack) {
              debugPrint('IAP: falha ao processar compras: $error');
              _emit(const PurchaseEvent(PurchaseNotice.purchaseFailed));
            });
      },
      onError: (Object error, StackTrace stack) {
        debugPrint('IAP: erro no purchaseStream: $error');
        _restoring = false;
        _emit(const PurchaseEvent(PurchaseNotice.purchaseFailed));
      },
    );
    await _loadRecords();
  }

  Future<List<ProductDetails>> loadProducts() async {
    await start();
    if (!await _store.isAvailable()) {
      throw StateError('Loja indisponível');
    }
    final response = await _store.queryProductDetails(plans.keys.toSet());
    if (response.error != null) {
      throw StateError('Falha ao consultar produtos: ${response.error}');
    }
    if (response.productDetails.isEmpty) {
      throw StateError('Assinaturas não cadastradas: ${response.notFoundIDs}');
    }
    if (response.notFoundIDs.isNotEmpty) {
      debugPrint('IAP: IDs não encontrados: ${response.notFoundIDs}');
    }
    // Android pode trazer várias ofertas para o mesmo ID. Escolha a oferta
    // correta para o seu catálogo se houver mais de uma.
    final byId = <String, ProductDetails>{};
    for (final product in response.productDetails) {
      byId.putIfAbsent(product.id, () => product);
    }
    return byId.values.toList(growable: false);
  }

  Future<void> buy(ProductDetails product) async {
    await start();
    if (!plans.containsKey(product.id)) {
      throw ArgumentError.value(product.id, 'product.id', 'ID não configurado');
    }
    // O StoreKit 2 recusa abrir a compra enquanto existir transação não
    // finalizada do mesmo produto, o que acontece com quem já assinou e
    // cancelou. Liquida a fila antes: se a transação antiga ainda vale,
    // concede o acesso em vez de cobrar de novo.
    if (await _settleUnfinished(product.id) != _UnfinishedQueue.clear) return;
    try {
      await _openCheckout(product);
    } on PlatformException catch (error) {
      if (error.code != _duplicateProductCode) rethrow;
      // Rede de segurança: a transação chegou entre a liquidação e a compra.
      if (await _settleUnfinished(product.id) != _UnfinishedQueue.clear) {
        return;
      }
      await _openCheckout(product);
    }
  }

  Future<void> _openCheckout(ProductDetails product) async {
    final opened = await _store.buyNonConsumable(
      purchaseParam: PurchaseParam(productDetails: product),
    );
    if (!opened) {
      _emit(const PurchaseEvent(PurchaseNotice.purchaseFailed));
    }
    // O resultado chega em purchaseStream, possivelmente em outra sessão.
  }

  /// Finaliza as transações não finalizadas de [productId] (só existem no
  /// iOS/StoreKit 2). Uma transação antiga que ainda vale concede o acesso;
  /// expirada é finalizada para liberar a nova compra; sem verificação, nada
  /// é finalizado nem comprado.
  Future<_UnfinishedQueue> _settleUnfinished(String productId) async {
    final List<PurchaseDetails> unfinished;
    try {
      unfinished = await _unfinishedPurchases(productId);
    } on Object catch (error) {
      debugPrint('IAP: não foi possível listar transações pendentes: $error');
      // Sem a lista, tenta abrir a compra: a rede de segurança cobre.
      return _UnfinishedQueue.clear;
    }

    var result = _UnfinishedQueue.clear;
    for (final purchase in unfinished) {
      switch (await _verifyAndGrant(purchase, emitInvalid: false)) {
        case _GrantOutcome.granted:
          return _UnfinishedQueue.granted;
        case _GrantOutcome.invalid:
          // Expirada/cancelada: finalizada, a fila está livre para a compra.
          break;
        case _GrantOutcome.unavailable:
          // Não finalize sem verificar: pode ser um direito de acesso válido.
          result = _UnfinishedQueue.blocked;
      }
    }
    return result;
  }

  /// Transações do [productId] que o StoreKit 2 ainda considera não
  /// finalizadas. Fora do iOS/StoreKit 2 essa fila não existe.
  Future<List<PurchaseDetails>> _unfinishedPurchases(String productId) async {
    if (!_usesStoreKit2()) return const [];
    final transactions = await _loadUnfinishedTransactions();
    return [
      for (final transaction in transactions)
        if (transaction.productId == productId)
          SK2PurchaseDetails(
            productID: transaction.productId,
            purchaseID: transaction.id,
            // Mesmo formato do plugin: o JSON e o JWS são os dados de
            // verificação da transação.
            verificationData: PurchaseVerificationData(
              localVerificationData: transaction.jsonRepresentation ?? '',
              serverVerificationData: transaction.receiptData ?? '',
              source: kIAPSource,
            ),
            transactionDate: transaction.purchaseDate,
            status: PurchaseStatus.purchased,
            appAccountToken: transaction.appAccountToken,
            expirationDate: transaction.expirationDate,
          ),
    ];
  }

  static bool _defaultUsesStoreKit2() =>
      !kIsWeb &&
      defaultTargetPlatform == TargetPlatform.iOS &&
      InAppPurchaseStoreKitPlatform.isStoreKit2Enabled;

  Future<void> restore() async {
    await start();
    _restoring = true;
    try {
      await _store.restorePurchases();
    } on Object catch (_) {
      _restoring = false;
      _emit(const PurchaseEvent(PurchaseNotice.purchaseFailed));
    }
  }

  Future<void> _handleUpdates(List<PurchaseDetails> purchases) async {
    if (purchases.isEmpty) {
      if (_restoring) {
        _restoring = false;
        _emit(const PurchaseEvent(PurchaseNotice.nothingToRestore));
      }
      return;
    }
    for (final purchase in purchases) {
      await _handlePurchase(purchase);
    }
    _restoring = false;
  }

  Future<void> _handlePurchase(PurchaseDetails purchase) async {
    // No Android, cancelamento ou erro sem compra chega com `productID`
    // vazio. Sem este caso, o paywall ficaria preso no loading.
    final isAnonymousFailure =
        purchase.productID.isEmpty &&
        (purchase.status == PurchaseStatus.canceled ||
            purchase.status == PurchaseStatus.error);
    if (!isAnonymousFailure && !plans.containsKey(purchase.productID)) {
      // Outra feature pode ser responsável por este produto.
      return;
    }
    switch (purchase.status) {
      case PurchaseStatus.pending:
        _emit(
          PurchaseEvent(PurchaseNotice.pending, productId: purchase.productID),
        );
      case PurchaseStatus.canceled:
        await _completeIfPending(purchase);
        _emit(
          PurchaseEvent(PurchaseNotice.canceled, productId: purchase.productID),
        );
      case PurchaseStatus.error:
        await _completeIfPending(purchase);
        _emit(
          PurchaseEvent(
            PurchaseNotice.purchaseFailed,
            productId: purchase.productID,
          ),
        );
      case PurchaseStatus.purchased:
      case PurchaseStatus.restored:
        await _verifyAndGrant(purchase);
    }
  }

  Future<_GrantOutcome> _verifyAndGrant(
    PurchaseDetails purchase, {
    bool emitInvalid = true,
  }) async {
    final key = purchase.purchaseID ?? purchase.productID;
    late final String token;
    late final VerificationResult result;
    try {
      token = getSubscriptionToken(purchase);
      result = await _verifyToken(
        token,
        purchase.verificationData.source,
      ).timeout(const Duration(seconds: 25));
    } on Object catch (error) {
      debugPrint('IAP: verificação indisponível: $error');
      _unverified[key] = purchase;
      _scheduleRetry();
      _emit(
        PurchaseEvent(
          PurchaseNotice.verificationUnavailable,
          productId: purchase.productID,
        ),
      );
      return _GrantOutcome.unavailable;
    }

    final productId = _resolvedProductId(purchase.productID, result);
    if (result.isValid &&
        productId != null &&
        result.expiresAt != null &&
        DateTime.now().isBefore(result.expiresAt!)) {
      try {
        await _save(
          productId,
          _Entitlement(
            token: token,
            source: purchase.verificationData.source,
            expiresAt: result.expiresAt!,
            active: true,
          ),
        );
      } on Object catch (error) {
        debugPrint('IAP: não foi possível salvar o acesso: $error');
        _unverified[key] = purchase;
        _scheduleRetry();
        _emit(
          PurchaseEvent(
            PurchaseNotice.verificationUnavailable,
            productId: purchase.productID,
          ),
        );
        return _GrantOutcome.unavailable;
      }
      _unverified.remove(key);
      _retrySeconds = 30;
      for (final entry in _records.entries.toList()) {
        if (entry.key != productId && entry.value.token == token) {
          await _remove(entry.key);
        }
      }
      await _completeIfPending(purchase);
      _emit(PurchaseEvent(PurchaseNotice.granted, productId: productId));
      return _GrantOutcome.granted;
    }

    if (result.state == VerificationState.pending ||
        result.state == VerificationState.unknown ||
        (result.isValid && result.expiresAt == null)) {
      _unverified[key] = purchase;
      _scheduleRetry();
      _emit(
        PurchaseEvent(
          PurchaseNotice.verificationUnavailable,
          productId: purchase.productID,
        ),
      );
      return _GrantOutcome.unavailable;
    }

    _unverified.remove(key);
    for (final entry in _records.entries.toList()) {
      if (entry.value.token == token) await _remove(entry.key);
    }
    await _completeIfPending(purchase);
    if (emitInvalid) {
      _emit(
        PurchaseEvent(
          PurchaseNotice.verificationInvalid,
          productId: purchase.productID,
        ),
      );
    }
    return _GrantOutcome.invalid;
  }

  String? _resolvedProductId(String requestedId, VerificationResult result) {
    final id = result.productId ?? requestedId;
    return plans.containsKey(id) ? id : null;
  }

  static Future<VerificationResult> _defaultVerifyToken(
    String token,
    String source,
  ) {
    return switch (source) {
      'app_store' => VerifyLocalPurchase.verifySubscriptionWithAppStore(token),
      'google_play' => VerifyLocalPurchase.verifySubscriptionWithGooglePlay(
        token,
      ),
      _ => Future<VerificationResult>.error(
        StateError('Loja desconhecida: $source'),
      ),
    };
  }

  /// Revalida renovação, expiração e reembolso. Chame no início/retomada do app.
  /// Sem rede, mantém apenas o acesso ainda dentro de expiresAt verificado.
  Future<void> refreshAccess() async {
    await start();
    await _queue;
    for (final entry in _records.entries.toList()) {
      final record = entry.value;
      try {
        final result = await _verifyToken(
          record.token,
          record.source,
        ).timeout(const Duration(seconds: 25));
        final id = _resolvedProductId(entry.key, result);
        if (result.isValid &&
            id != null &&
            result.expiresAt != null &&
            DateTime.now().isBefore(result.expiresAt!)) {
          await _save(
            id,
            _Entitlement(
              token: record.token,
              source: record.source,
              expiresAt: result.expiresAt!,
              active: true,
            ),
          );
          if (id != entry.key) await _remove(entry.key);
        } else if (result.state == VerificationState.revoked ||
            result.state == VerificationState.notFound ||
            id == null) {
          await _remove(entry.key);
        } else if (result.state != VerificationState.pending &&
            result.state != VerificationState.unknown) {
          await _save(
            entry.key,
            _Entitlement(
              token: record.token,
              source: record.source,
              expiresAt: result.expiresAt ?? record.expiresAt,
              active: false,
            ),
          );
        }
      } on Object catch (error) {
        debugPrint('IAP: não foi possível atualizar o acesso: $error');
        _emit(const PurchaseEvent(PurchaseNotice.verificationUnavailable));
      }
    }
    await retryUnverified();
  }

  Future<void> retryUnverified() async {
    if (_disposed || _unverified.isEmpty) return;
    _queue = _queue.then((_) async {
      for (final purchase in _unverified.values.toList()) {
        await _verifyAndGrant(purchase);
      }
    });
    await _queue;
  }

  void _scheduleRetry() {
    if (_retryTimer != null || _disposed) return;
    _retryTimer = Timer(Duration(seconds: _retrySeconds), () {
      _retryTimer = null;
      _retrySeconds = (_retrySeconds * 2).clamp(30, 600);
      unawaited(
        retryUnverified().catchError((Object error, StackTrace stack) {
          debugPrint('IAP: falha na nova tentativa: $error');
        }),
      );
    });
  }

  Future<void> _completeIfPending(PurchaseDetails purchase) async {
    if (!purchase.pendingCompletePurchase) return;
    try {
      await _store.completePurchase(purchase);
    } on Object catch (error) {
      // A loja reentrega a transação. O registro de acesso é idempotente.
      debugPrint('IAP: falha ao finalizar transação: $error');
    }
  }

  static String _key(String id) => 'iap_subscription_$id';

  Future<void> _loadRecords() async {
    for (final id in plans.keys) {
      final raw = await _storage.getString(_key(id));
      if (raw == null) continue;
      try {
        _records[id] = _Entitlement.fromJson(
          jsonDecode(raw) as Map<String, dynamic>,
        );
      } on Object catch (_) {
        await _storage.remove(_key(id));
      }
    }
  }

  Future<void> _save(String id, _Entitlement record) async {
    await _storage.setString(_key(id), jsonEncode(record.toJson()));
    _records[id] = record;
  }

  Future<void> _remove(String id) async {
    await _storage.remove(_key(id));
    _records.remove(id);
  }

  void _emit(PurchaseEvent event) {
    if (!_disposed) _events.add(event);
  }

  Future<void> dispose() async {
    if (_disposed) return;
    _disposed = true;
    _retryTimer?.cancel();
    await _subscription?.cancel();
    await _queue;
    await _events.close();
    VerifyLocalPurchase.dispose();
  }
}

class _Entitlement {
  const _Entitlement({
    required this.token,
    required this.source,
    required this.expiresAt,
    required this.active,
  });

  factory _Entitlement.fromJson(Map<String, dynamic> json) => _Entitlement(
    token: json['token'] as String,
    source: json['source'] as String,
    expiresAt: DateTime.parse(json['expiresAt'] as String),
    active: json['active'] as bool,
  );

  final String token;
  final String source;
  final DateTime expiresAt;
  final bool active;

  Map<String, Object> toJson() => {
    'token': token,
    'source': source,
    'expiresAt': expiresAt.toIso8601String(),
    'active': active,
  };
}

/// Desfecho da verificação de uma compra.
enum _GrantOutcome { granted, invalid, unavailable }

/// Situação da fila de transações não finalizadas do StoreKit 2.
enum _UnfinishedQueue {
  /// Nada bloqueia: pode abrir a compra.
  clear,

  /// Uma transação antiga ainda vale: acesso concedido, não cobre de novo.
  granted,

  /// Não deu para verificar: nada foi finalizado nem comprado.
  blocked,
}
