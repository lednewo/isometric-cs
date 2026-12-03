import 'package:go_router/go_router.dart';
import 'package:isometric_cs/common/services/purchase_service.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/config/routes/app_routes.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/game_mode.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/agent_select/view/agent_select_view.dart';
import 'package:isometric_cs/presentation/home/view/home_view.dart';
import 'package:isometric_cs/presentation/login/view/login_view.dart';
import 'package:isometric_cs/presentation/match/view/match_view.dart';
import 'package:isometric_cs/presentation/menu/view/menu_view.dart';
import 'package:isometric_cs/presentation/paywall/paywall_view.dart';
import 'package:isometric_cs/presentation/splash/view/splash_view.dart';
import 'package:isometric_cs/presentation/training/view/training_view.dart';

final GoRouter appRouter = GoRouter(
  initialLocation: AppRoutes.splash,
  routes: [
    GoRoute(
      path: AppRoutes.splash,
      builder: (context, state) => const SplashView(),
    ),
    GoRoute(
      path: AppRoutes.menu,
      builder: (context, state) => const MenuView(),
    ),
    GoRoute(
      path: AppRoutes.agents,
      builder: (context, state) => const AgentSelectView(
        startingSide: TeamSide.attack,
        browseOnly: true,
      ),
    ),
    GoRoute(
      path: AppRoutes.agentSelect,
      builder: (context, state) => AgentSelectView(
        startingSide:
            TeamSide.fromWire(state.uri.queryParameters['side']) ??
            TeamSide.attack,
        mode:
            GameMode.fromWire(state.uri.queryParameters['mode']) ??
            GameMode.offlineBots,
      ),
    ),
    GoRoute(
      path: AppRoutes.match,
      builder: (context, state) => MatchView(
        startingSide:
            TeamSide.fromWire(state.uri.queryParameters['side']) ??
            TeamSide.attack,
        playerAgent: AgentKind.fromWire(state.uri.queryParameters['agent']),
        map: GameMap.fromWire(state.uri.queryParameters['map']),
      ),
    ),
    GoRoute(
      path: AppRoutes.training,
      builder: (context, state) => TrainingView(
        playerAgent: AgentKind.fromWire(state.uri.queryParameters['agent']),
      ),
    ),
    GoRoute(
      path: AppRoutes.login,
      builder: (context, state) => const LoginView(),
    ),
    GoRoute(
      path: AppRoutes.home,
      builder: (context, state) => const HomeView(),
    ),
    GoRoute(
      path: AppRoutes.purchase,
      builder: (context, state) {
        final l10n = context.l10n;
        // Trocar pelas URLs reais de Termos e Privacidade.
        // Trocar os IDs em PurchaseService.plans pelos IDs reais das
        // lojas (não publique com premium_monthly/premium_yearly).
        // Pós-sucesso: sem onGranted, a View faz pop(true); passe onGranted
        // para um comportamento próprio (ex.: ir para a home premium).
        return PaywallView(
          service: AppInjector.inject<PurchaseService>(),
          copy: PaywallCopy(
            title: l10n.purchaseAppBarTitle,
            benefit: l10n.purchaseHeroSubtitle,
            subscribe: l10n.purchaseSubscribeButton,
            restore: l10n.purchaseRestoreButton,
            retry: l10n.retryButton,
            loadFailed: l10n.paywallLoadFailed,
            month: l10n.purchasePeriodMonth,
            year: l10n.purchasePeriodYear,
            autoRenew: l10n.purchaseCancelAnytime,
            terms: l10n.purchaseTermsOfUse,
            privacy: l10n.purchasePrivacyPolicy,
            success: l10n.purchaseActivatedSnackbar,
            pending: l10n.paywallPending,
            purchaseFailed: l10n.paywallPurchaseFailed,
            verificationInvalid: l10n.paywallVerificationInvalid,
            verificationUnavailable: l10n.paywallVerificationUnavailable,
            nothingToRestore: l10n.paywallNothingToRestore,
            storeTimeout: l10n.paywallStoreTimeout,
          ),
          termsUrl: Uri.parse('https://example.com/terms'),
          privacyUrl: Uri.parse('https://example.com/privacy'),
        );
      },
    ),
  ],
);
