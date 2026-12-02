import 'package:material_ui/material_ui.dart';

/// Paleta central do app, baseada nas cores de sistema do iOS (HIG).
///
/// A escala `primary*` deriva do `systemBlue` da Apple e os neutros seguem a
/// escala `systemGray`/fundos agrupados do iOS. As constantes semânticas
/// (`light*` / `dark*`) derivam delas e são o que os temas efetivamente
/// consomem.
abstract final class AppColors {
  AppColors._();

  // --- Escala primária (systemBlue) ----------------------------------------
  static const Color primary50 = Color(0xFFE5F1FF);
  static const Color primary100 = Color(0xFFCCE4FF);
  static const Color primary200 = Color(0xFF99C9FF);
  static const Color primary300 = Color(0xFF66ADFF);
  static const Color primary400 = Color(0xFF3392FF);
  // Primária — cor-assinatura (iOS systemBlue)
  static const Color primary500 = Color(0xFF007AFF);
  static const Color primary600 = Color(0xFF0066D6);
  static const Color primary700 = Color(0xFF0055B3);
  static const Color primary800 = Color(0xFF004493);
  static const Color primary900 = Color(0xFF003370);

  // --- Neutros (escala systemGray do iOS) ----------------------------------
  static const Color neutral0 = Color(0xFFFFFFFF);

  /// systemGray6 — fundo agrupado do tema claro.
  static const Color neutral50 = Color(0xFFF2F2F7);

  /// systemGray5
  static const Color neutral100 = Color(0xFFE5E5EA);

  /// systemGray4
  static const Color neutral200 = Color(0xFFD1D1D6);

  /// systemGray3
  static const Color neutral300 = Color(0xFFC7C7CC);

  /// systemGray2
  static const Color neutral400 = Color(0xFFAEAEB2);

  /// systemGray
  static const Color neutral500 = Color(0xFF8E8E93);

  /// systemGray2 (dark)
  static const Color neutral600 = Color(0xFF636366);

  /// systemGray3 (dark)
  static const Color neutral700 = Color(0xFF48484A);

  /// systemGray5 (dark) — superfície secundária do tema escuro.
  static const Color neutral800 = Color(0xFF2C2C2E);

  /// systemGray6 (dark) — superfície elevada do tema escuro.
  static const Color neutral900 = Color(0xFF1C1C1E);

  static const Color black = Color(0xFF000000);

  // --- Cores de status (iOS system colors) ---------------------------------
  /// systemGreen
  static const Color success = Color(0xFF34C759);

  /// systemOrange
  static const Color warning = Color(0xFFFF9500);

  /// systemBlue
  static const Color info = Color(0xFF007AFF);

  /// systemRed
  static const Color danger = Color(0xFFFF3B30);

  // --- Semânticas do tema CLARO ---------------------------------------------
  static const Color lightPrimary = primary500;
  static const Color lightOnPrimary = neutral0;
  static const Color lightPrimaryContainer = primary100;
  static const Color lightOnPrimaryContainer = primary900;
  static const Color lightSecondary = primary400;
  static const Color lightBackground = neutral50;
  static const Color lightSurface = neutral0;
  static const Color lightSurfaceVariant = neutral100;

  /// Separador opaco do iOS.
  static const Color lightOutline = Color(0xFFC6C6C8);
  static const Color lightTextPrimary = black;

  /// secondaryLabel do iOS (aproximação opaca).
  static const Color lightTextSecondary = Color(0xFF6D6D72);
  static const Color lightError = danger;

  // --- Semânticas do tema ESCURO --------------------------------------------
  /// systemBlue (dark).
  static const Color darkPrimary = Color(0xFF0A84FF);
  static const Color darkOnPrimary = neutral0;
  static const Color darkPrimaryContainer = primary800;
  static const Color darkOnPrimaryContainer = primary100;
  static const Color darkSecondary = primary300;
  static const Color darkBackground = black;
  static const Color darkSurface = neutral900;
  static const Color darkSurfaceVariant = neutral800;

  /// Separador do tema escuro do iOS.
  static const Color darkOutline = Color(0xFF38383A);
  static const Color darkTextPrimary = neutral0;

  /// secondaryLabel (dark) do iOS (aproximação opaca).
  static const Color darkTextSecondary = Color(0xFF98989F);

  /// systemRed (dark).
  static const Color darkError = Color(0xFFFF453A);
}
