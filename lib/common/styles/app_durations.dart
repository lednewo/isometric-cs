import 'package:flutter/animation.dart';

/// Tokens de movimento: durações e curvas padrão de animação.
///
/// Use estes valores em `AnimatedContainer`, transições, fades e afins para
/// manter o ritmo de animação consistente no app inteiro. As curvas
/// `curvePress`/`curveSpring` aproximam a física de mola do iOS.
abstract final class AppDurations {
  AppDurations._();

  /// 150ms — micro-interações e feedback de press.
  static const Duration press = Duration(milliseconds: 150);

  /// 300ms — transições morfológicas (fade, slide, expandir/recolher).
  static const Duration morph = Duration(milliseconds: 300);

  /// 500ms — transições amplas (troca de tela, hero, reveal).
  static const Duration reveal = Duration(milliseconds: 500);

  /// 150ms — alias de [press] para micro-interações (hover, toggle).
  static const Duration fast = press;

  /// 300ms — alias de [morph] para transições padrão.
  static const Duration medium = morph;

  /// 500ms — alias de [reveal] para transições amplas.
  static const Duration slow = reveal;

  /// Curva padrão para a maioria das transições.
  static const Curve curve = Curves.easeInOut;

  /// Curva enfatizada para elementos que entram na tela.
  static const Curve curveEnter = Curves.easeOutCubic;

  /// Curva para elementos que saem da tela.
  static const Curve curveExit = Curves.easeInCubic;

  /// Curva de press: desaceleração suave ao encolher (padrão iOS).
  static const Curve curvePress = Curves.easeOutCubic;

  /// Curva spring do iOS: leve overshoot na soltura, imitando mola.
  static const Curve curveSpring = Curves.easeOutBack;
}
