import 'package:material_ui/material_ui.dart';

/// Escala tipográfica do app, baseada na escala das Human Interface
/// Guidelines da Apple (Large Title … Caption), mapeada nos nomes Material 3.
///
/// A fonte não é fixada: o Flutter usa a fonte do sistema (SF no iOS, Roboto
/// no Android). Cores também não são fixadas aqui — são aplicadas pelo
/// [TextTheme] do tema (claro/escuro) via [themeOf].
abstract final class AppTextStyles {
  AppTextStyles._();

  /// HIG Large Title (34pt).
  static const TextStyle displayLarge = TextStyle(
    fontSize: 34,
    height: 1.2,
    fontWeight: FontWeight.w700,
    letterSpacing: 0.37,
  );

  /// HIG Title 1 (28pt).
  static const TextStyle headlineLarge = TextStyle(
    fontSize: 28,
    height: 1.2,
    fontWeight: FontWeight.w700,
    letterSpacing: 0.36,
  );

  /// HIG Title 2 (22pt).
  static const TextStyle headlineMedium = TextStyle(
    fontSize: 22,
    height: 1.25,
    fontWeight: FontWeight.w700,
    letterSpacing: 0.35,
  );

  /// HIG Title 3 (20pt).
  static const TextStyle titleLarge = TextStyle(
    fontSize: 20,
    height: 1.25,
    fontWeight: FontWeight.w600,
    letterSpacing: 0.38,
  );

  /// HIG Headline (17pt semibold) — também o título de navigation bar.
  static const TextStyle titleMedium = TextStyle(
    fontSize: 17,
    height: 1.3,
    fontWeight: FontWeight.w600,
    letterSpacing: -0.41,
  );

  /// HIG Body (17pt).
  static const TextStyle bodyLarge = TextStyle(
    fontSize: 17,
    height: 1.3,
    fontWeight: FontWeight.normal,
    letterSpacing: -0.41,
  );

  /// HIG Subheadline (15pt).
  static const TextStyle bodyMedium = TextStyle(
    fontSize: 15,
    height: 1.35,
    fontWeight: FontWeight.normal,
    letterSpacing: -0.23,
  );

  /// HIG Footnote (13pt).
  static const TextStyle bodySmall = TextStyle(
    fontSize: 13,
    height: 1.35,
    fontWeight: FontWeight.normal,
    letterSpacing: -0.08,
  );

  /// Texto de botão — HIG Body semibold (17pt).
  static const TextStyle labelLarge = TextStyle(
    fontSize: 17,
    height: 1.2,
    fontWeight: FontWeight.w600,
    letterSpacing: -0.41,
  );

  /// HIG Caption (12pt).
  static const TextStyle labelSmall = TextStyle(
    fontSize: 12,
    height: 1.3,
    fontWeight: FontWeight.w500,
    letterSpacing: 0,
  );

  /// Monta um [TextTheme] a partir da escala, aplicando [color] como cor base
  /// de texto e [muted] nas variações secundárias.
  static TextTheme themeOf({required Color color, required Color muted}) {
    return TextTheme(
      displayLarge: displayLarge.copyWith(color: color),
      headlineLarge: headlineLarge.copyWith(color: color),
      headlineMedium: headlineMedium.copyWith(color: color),
      titleLarge: titleLarge.copyWith(color: color),
      titleMedium: titleMedium.copyWith(color: color),
      bodyLarge: bodyLarge.copyWith(color: color),
      bodyMedium: bodyMedium.copyWith(color: color),
      bodySmall: bodySmall.copyWith(color: muted),
      labelLarge: labelLarge.copyWith(color: color),
      labelSmall: labelSmall.copyWith(color: muted),
    );
  }
}
