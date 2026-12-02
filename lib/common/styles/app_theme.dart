/// Design System do app — tokens de cor, espaçamento, raio e tipografia
/// (`AppColors`, `AppSpacing`, `AppRadius`, `AppTextStyles`), além dos temas
/// claro/escuro montados sobre eles com estética inspirada nas Human
/// Interface Guidelines da Apple (cores de sistema iOS, cantos contínuos,
/// alturas e tipografia HIG).
///
/// Acesso rápido nas Views:
/// - `Theme.of(context).colorScheme` → cores Material padrão
/// - `Theme.of(context).textTheme` → tipografia
/// - `AppStatusColors.of(context)` → cores de status (success/warning/info)
library;

import 'package:isometric_cs/common/styles/app_colors.dart';
import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/app_status_colors.dart';
import 'package:isometric_cs/common/styles/app_text_styles.dart';
import 'package:material_ui/material_ui.dart';

/// Temas claro/escuro do app, montados sobre os tokens acima.
abstract final class AppTheme {
  AppTheme._();

  static final ThemeData lightTheme = _build(
    brightness: Brightness.light,
    scaffold: AppColors.lightBackground,
    textColor: AppColors.lightTextPrimary,
    mutedText: AppColors.lightTextSecondary,
    error: AppColors.lightError,
  );

  static final ThemeData darkTheme = _build(
    brightness: Brightness.dark,
    scaffold: AppColors.darkBackground,
    textColor: AppColors.darkTextPrimary,
    mutedText: AppColors.darkTextSecondary,
    error: AppColors.darkError,
  );

  static ThemeData _build({
    required Brightness brightness,
    required Color scaffold,
    required Color textColor,
    required Color mutedText,
    required Color error,
  }) {
    final isLight = brightness == Brightness.light;

    // Seed gera o ColorScheme M3 completo; o copyWith fixa as cores-chave
    // nos valores exatos do iOS para não deixar o algoritmo tonal desviar.
    final scheme =
        ColorScheme.fromSeed(
          seedColor: AppColors.primary500,
          brightness: brightness,
          error: error,
        ).copyWith(
          primary: isLight ? AppColors.lightPrimary : AppColors.darkPrimary,
          onPrimary: isLight
              ? AppColors.lightOnPrimary
              : AppColors.darkOnPrimary,
          primaryContainer: isLight
              ? AppColors.lightPrimaryContainer
              : AppColors.darkPrimaryContainer,
          onPrimaryContainer: isLight
              ? AppColors.lightOnPrimaryContainer
              : AppColors.darkOnPrimaryContainer,
          secondary: isLight
              ? AppColors.lightSecondary
              : AppColors.darkSecondary,
          surface: isLight ? AppColors.lightSurface : AppColors.darkSurface,
          onSurface: textColor,
          surfaceContainerHighest: isLight
              ? AppColors.lightSurfaceVariant
              : AppColors.darkSurfaceVariant,
          outline: isLight ? AppColors.lightOutline : AppColors.darkOutline,
        );
    final textTheme = AppTextStyles.themeOf(color: textColor, muted: mutedText);

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      scaffoldBackgroundColor: scaffold,
      textTheme: textTheme,
      extensions: [
        if (isLight) AppStatusColors.light else AppStatusColors.dark,
      ],
      appBarTheme: AppBarTheme(
        backgroundColor: scaffold,
        foregroundColor: textColor,
        elevation: 0,
        scrolledUnderElevation: 0.5,
        centerTitle: true,
        // Título de navigation bar do iOS: 17pt semibold.
        titleTextStyle: AppTextStyles.titleMedium.copyWith(color: textColor),
      ),
      // Botão principal — filled do iOS: 50pt, squircle, sem elevação.
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: scheme.primary,
          foregroundColor: scheme.onPrimary,
          disabledBackgroundColor: scheme.primary.withValues(alpha: 0.4),
          disabledForegroundColor: scheme.onPrimary,
          elevation: 0,
          shadowColor: Colors.transparent,
          minimumSize: const Size.fromHeight(50),
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
          shape: AppRadius.shapeLg,
          textStyle: AppTextStyles.labelLarge,
        ),
      ),
      // Botão secundário — tinted do iOS: fundo primário translúcido.
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: scheme.primary.withValues(alpha: 0.15),
          foregroundColor: scheme.primary,
          minimumSize: const Size.fromHeight(50),
          shape: AppRadius.shapeLg,
          textStyle: AppTextStyles.labelLarge,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: scheme.primary,
          minimumSize: const Size.fromHeight(50),
          side: BorderSide(color: scheme.primary),
          shape: AppRadius.shapeLg,
          textStyle: AppTextStyles.labelLarge,
        ),
      ),
      // Botão de texto — plain do iOS: 17pt regular.
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: scheme.primary,
          textStyle: AppTextStyles.bodyLarge,
        ),
      ),
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        backgroundColor: scheme.primary,
        foregroundColor: scheme.onPrimary,
        elevation: 2,
        shape: AppRadius.shapeXl,
      ),
      // Card estilo lista agrupada do iOS: superfície sobre fundo agrupado,
      // sem borda nem elevação.
      cardTheme: CardThemeData(
        color: scheme.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: AppRadius.shapeLg,
      ),
      chipTheme: ChipThemeData(
        backgroundColor: scheme.surfaceContainerHighest,
        selectedColor: scheme.primary,
        labelStyle: AppTextStyles.bodySmall.copyWith(color: textColor),
        shape: const StadiumBorder(),
        side: BorderSide.none,
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.md,
          vertical: AppSpacing.xs,
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: scheme.surfaceContainerHighest,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.lg,
          vertical: AppSpacing.lg,
        ),
        hintStyle: AppTextStyles.bodyLarge.copyWith(color: mutedText),
        border: const OutlineInputBorder(
          borderRadius: AppRadius.allMd,
          borderSide: BorderSide.none,
        ),
        enabledBorder: const OutlineInputBorder(
          borderRadius: AppRadius.allMd,
          borderSide: BorderSide.none,
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: AppRadius.allMd,
          borderSide: BorderSide(color: scheme.primary, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: AppRadius.allMd,
          borderSide: BorderSide(color: scheme.error),
        ),
      ),
      // Separador hairline do iOS.
      dividerTheme: DividerThemeData(
        color: scheme.outline,
        thickness: 0.5,
        space: AppSpacing.lg,
      ),
      // Superfícies flutuantes: squircle sem elevação Material.
      dialogTheme: DialogThemeData(
        backgroundColor: scheme.surface,
        elevation: 0,
        shape: AppRadius.shapeXl,
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: scheme.surfaceContainerHighest,
        elevation: 0,
        shape: AppRadius.shapeLg,
      ),
      // Tab bar flutuante desenha o próprio fundo sólido; o tema acompanha
      // a superfície para não sobrepor uma barra com cor divergente.
      bottomNavigationBarTheme: BottomNavigationBarThemeData(
        backgroundColor: scheme.surface,
        elevation: 0,
        selectedItemColor: scheme.primary,
        unselectedItemColor: mutedText,
        type: BottomNavigationBarType.fixed,
        showUnselectedLabels: true,
      ),
    );
  }
}
