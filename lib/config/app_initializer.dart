import 'package:isometric_cs/common/services/purchase_service.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:flutter/widgets.dart';

class AppInitializer {
  static Future<void> initialize(AppFlavor flavor) async {
    // Inicializações comuns que são sempre necessárias
    WidgetsFlutterBinding.ensureInitialized();

    // Outras inicializações que podem ser adicionadas aqui:
    // await Firebase.initializeApp();
    // await SystemChrome.setPreferredOrientations([
    //   DeviceOrientation.portraitUp
    // ]);
    // await Hive.initFlutter();

    // Setup das dependências com o flavor específico
    await AppInjector.setupDependencies(flavor: flavor);

    // Instância global de assinaturas: o listener do purchaseStream vive
    // enquanto o app vive. Não chame dispose() ao fechar o paywall.
    // checkPremium() revalida renovação/expiração/reembolso neste aparelho.
    final purchases = AppInjector.inject<PurchaseService>();
    await purchases.start();
    await purchases.checkPremium();
  }
}
