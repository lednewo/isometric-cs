import 'package:isometric_cs/common/styles/app_colors.dart';
import 'package:material_ui/material_ui.dart';

/// Cores de status (`success`/`warning`/`info`) expostas via [ThemeExtension],
/// já que o [ColorScheme] do Material só cobre `error`.
///
/// Acesso nas Views: `AppStatusColors.of(context).success` — o valor correto
/// para o tema ativo (claro/escuro) é resolvido automaticamente.
class AppStatusColors extends ThemeExtension<AppStatusColors> {
  const AppStatusColors({
    required this.success,
    required this.onSuccess,
    required this.successContainer,
    required this.onSuccessContainer,
    required this.warning,
    required this.onWarning,
    required this.warningContainer,
    required this.onWarningContainer,
    required this.info,
    required this.onInfo,
    required this.infoContainer,
    required this.onInfoContainer,
  });

  final Color success;
  final Color onSuccess;
  final Color successContainer;
  final Color onSuccessContainer;
  final Color warning;
  final Color onWarning;
  final Color warningContainer;
  final Color onWarningContainer;
  final Color info;
  final Color onInfo;
  final Color infoContainer;
  final Color onInfoContainer;

  /// Preset do tema claro (cores de sistema do iOS).
  static const AppStatusColors light = AppStatusColors(
    success: AppColors.success,
    onSuccess: AppColors.neutral0,
    successContainer: Color(0xFFE2F8E9),
    onSuccessContainer: Color(0xFF0E4E22),
    warning: AppColors.warning,
    onWarning: AppColors.black,
    warningContainer: Color(0xFFFFEFD6),
    onWarningContainer: Color(0xFF663D00),
    info: AppColors.info,
    onInfo: AppColors.neutral0,
    infoContainer: Color(0xFFE5F1FF),
    onInfoContainer: Color(0xFF003370),
  );

  /// Preset do tema escuro (variantes dark das cores de sistema do iOS).
  static const AppStatusColors dark = AppStatusColors(
    success: Color(0xFF30D158),
    onSuccess: AppColors.black,
    successContainer: Color(0xFF0E4E22),
    onSuccessContainer: Color(0xFFB7F5C9),
    warning: Color(0xFFFF9F0A),
    onWarning: AppColors.black,
    warningContainer: Color(0xFF663D00),
    onWarningContainer: Color(0xFFFFE2B8),
    info: Color(0xFF0A84FF),
    onInfo: AppColors.neutral0,
    infoContainer: Color(0xFF003370),
    onInfoContainer: Color(0xFFCCE4FF),
  );

  /// Atalho para ler a extensão do tema ativo.
  static AppStatusColors of(BuildContext context) =>
      Theme.of(context).extension<AppStatusColors>() ?? light;

  @override
  AppStatusColors copyWith({
    Color? success,
    Color? onSuccess,
    Color? successContainer,
    Color? onSuccessContainer,
    Color? warning,
    Color? onWarning,
    Color? warningContainer,
    Color? onWarningContainer,
    Color? info,
    Color? onInfo,
    Color? infoContainer,
    Color? onInfoContainer,
  }) {
    return AppStatusColors(
      success: success ?? this.success,
      onSuccess: onSuccess ?? this.onSuccess,
      successContainer: successContainer ?? this.successContainer,
      onSuccessContainer: onSuccessContainer ?? this.onSuccessContainer,
      warning: warning ?? this.warning,
      onWarning: onWarning ?? this.onWarning,
      warningContainer: warningContainer ?? this.warningContainer,
      onWarningContainer: onWarningContainer ?? this.onWarningContainer,
      info: info ?? this.info,
      onInfo: onInfo ?? this.onInfo,
      infoContainer: infoContainer ?? this.infoContainer,
      onInfoContainer: onInfoContainer ?? this.onInfoContainer,
    );
  }

  @override
  AppStatusColors lerp(ThemeExtension<AppStatusColors>? other, double t) {
    if (other is! AppStatusColors) return this;
    return AppStatusColors(
      success: Color.lerp(success, other.success, t)!,
      onSuccess: Color.lerp(onSuccess, other.onSuccess, t)!,
      successContainer: Color.lerp(
        successContainer,
        other.successContainer,
        t,
      )!,
      onSuccessContainer: Color.lerp(
        onSuccessContainer,
        other.onSuccessContainer,
        t,
      )!,
      warning: Color.lerp(warning, other.warning, t)!,
      onWarning: Color.lerp(onWarning, other.onWarning, t)!,
      warningContainer: Color.lerp(
        warningContainer,
        other.warningContainer,
        t,
      )!,
      onWarningContainer: Color.lerp(
        onWarningContainer,
        other.onWarningContainer,
        t,
      )!,
      info: Color.lerp(info, other.info, t)!,
      onInfo: Color.lerp(onInfo, other.onInfo, t)!,
      infoContainer: Color.lerp(infoContainer, other.infoContainer, t)!,
      onInfoContainer: Color.lerp(onInfoContainer, other.onInfoContainer, t)!,
    );
  }
}
