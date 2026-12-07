import 'package:isometric_cs/common/services/http/dio_http_service.dart';
import 'package:isometric_cs/common/services/http/http_service.dart';
import 'package:isometric_cs/common/services/purchase_service.dart';
import 'package:isometric_cs/common/services/shared_preferences_service.dart';
import 'package:isometric_cs/common/services/storage_service.dart';
import 'package:isometric_cs/config/network/dio_client.dart';
import 'package:isometric_cs/data/datasources/home_remote_datasource.dart';
import 'package:isometric_cs/data/repositories/home_repository_impl.dart';
import 'package:isometric_cs/domain/interfaces/home_repository.dart';
import 'package:isometric_cs/presentation/agent_select/view_model/agent_select_cubit.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_cubit.dart';
import 'package:isometric_cs/presentation/home/view_model/home_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/minimap_cubit.dart';
import 'package:isometric_cs/presentation/hud/view_model/world_labels_cubit.dart';
import 'package:isometric_cs/presentation/login/view_model/login_cubit.dart';
import 'package:isometric_cs/presentation/match/view_model/match_cubit.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_cubit.dart';
import 'package:isometric_cs/presentation/paywall/paywall_cubit.dart';
import 'package:isometric_cs/presentation/room/view_model/room_cubit.dart';
import 'package:isometric_cs/presentation/splash/view_model/splash_cubit.dart';
import 'package:isometric_cs/presentation/training/view_model/training_cubit.dart';
import 'package:dio/dio.dart';
import 'package:get_it/get_it.dart';
import 'package:verify_local_purchase/verify_local_purchase.dart';

enum AppFlavor { development, staging, production }

class AppInjector {
  static GetIt inject = GetIt.instance;

  static Future<void> setupDependencies({
    required AppFlavor flavor,
  }) async {
    // Registra o flavor para acesso global
    inject.registerLazySingleton<AppFlavor>(() => flavor);

    // Configuração baseada no flavor
    final baseUrl = _getBaseUrlForFlavor(flavor);
    final enableLogs = _shouldEnableLogsForFlavor(flavor);

    inject
      ..registerLazySingleton<StorageService>(
        SharedPreferencesService.new,
      )
      // Network - Dio (privado)
      ..registerLazySingleton<Dio>(
        () => makeDio(
          storageService: inject(),
          baseUrl: baseUrl,
          enableLogs: enableLogs,
        ),
      )
      // HttpService (abstração pública)
      ..registerLazySingleton<HttpService>(
        () => DioHttpService(inject()),
      )
      // DataSources
      ..registerLazySingleton<HomeRemoteDataSource>(
        () => HomeRemoteDataSource(inject()),
      )
      // Repositories
      ..registerLazySingleton<HomeRepository>(
        () => HomeRepositoryImpl(inject()),
      )
      // Services
      // Instância global de assinaturas (verificação local, sem backend).
      // Credenciais via --dart-define para não commitar segredos. IDs em
      // PurchaseService.plans devem corresponder ao cadastro das lojas.
      ..registerLazySingleton<PurchaseService>(_buildPurchaseService)
      // Cubits
      ..registerFactory<HomeCubit>(
        () => HomeCubit(inject()),
      )
      ..registerFactory<LoginCubit>(LoginCubit.new)
      ..registerFactory<PaywallCubit>(
        () => PaywallCubit(inject()),
      )
      ..registerFactory<SplashCubit>(SplashCubit.new)
      ..registerFactory<MenuCubit>(MenuCubit.new)
      ..registerFactory<FriendsCubit>(() => FriendsCubit(inject()))
      ..registerFactory<RoomCubit>(RoomCubit.new)
      ..registerFactory<AgentSelectCubit>(AgentSelectCubit.new)
      ..registerFactory<MatchCubit>(MatchCubit.new)
      ..registerFactory<TrainingCubit>(TrainingCubit.new)
      ..registerFactory<HudCubit>(HudCubit.new)
      ..registerFactory<MinimapCubit>(MinimapCubit.new)
      ..registerFactory<WorldLabelsCubit>(WorldLabelsCubit.new);
  }

  /// Monta o [PurchaseService] com as credenciais das lojas.
  ///
  /// Troque os IDs em [PurchaseService.plans] pelos IDs reais cadastrados na
  /// App Store e no Google Play. Passe as credenciais com `--dart-define`:
  /// `APPLE_BUNDLE_ID`, `APPLE_ISSUER_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`,
  /// `GOOGLE_PACKAGE_NAME`, `GOOGLE_SERVICE_ACCOUNT_JSON`. Sem credenciais, o
  /// config correspondente fica nulo e a verificação emite
  /// `verificationUnavailable` (com retry automático).
  static PurchaseService _buildPurchaseService() {
    const appleBundleId = String.fromEnvironment('APPLE_BUNDLE_ID');
    const appleIssuerId = String.fromEnvironment('APPLE_ISSUER_ID');
    const appleKeyId = String.fromEnvironment('APPLE_KEY_ID');
    const applePrivateKey = String.fromEnvironment('APPLE_PRIVATE_KEY');
    const googlePackageName = String.fromEnvironment('GOOGLE_PACKAGE_NAME');
    const googleServiceAccountJson = String.fromEnvironment(
      'GOOGLE_SERVICE_ACCOUNT_JSON',
    );

    final hasApple =
        appleBundleId.isNotEmpty &&
        appleIssuerId.isNotEmpty &&
        appleKeyId.isNotEmpty &&
        applePrivateKey.isNotEmpty;
    final hasGoogle =
        googlePackageName.isNotEmpty && googleServiceAccountJson.isNotEmpty;

    return PurchaseService(
      appleConfig: hasApple
          ? const AppleConfig(
              bundleId: appleBundleId,
              issuerId: appleIssuerId,
              keyId: appleKeyId,
              privateKey: applePrivateKey,
            )
          : null,
      googlePlayConfig: hasGoogle
          ? const GooglePlayConfig(
              packageName: googlePackageName,
              serviceAccountJson: googleServiceAccountJson,
            )
          : null,
    );
  }

  static String _getBaseUrlForFlavor(AppFlavor flavor) {
    switch (flavor) {
      case AppFlavor.development:
        return 'https://dev-api.example.com';
      case AppFlavor.staging:
        return 'https://staging-api.example.com';
      case AppFlavor.production:
        return 'https://api.example.com';
    }
  }

  static bool _shouldEnableLogsForFlavor(AppFlavor flavor) {
    switch (flavor) {
      case AppFlavor.development:
      case AppFlavor.staging:
        return true;
      case AppFlavor.production:
        return false;
    }
  }
}
