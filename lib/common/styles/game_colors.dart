import 'package:flutter/painting.dart';

/// Identidade visual do jogo (a mesma de `assets/webview/selecao.html`):
/// fundo grafite, laranja de destaque e teal dos poderes.
abstract final class GameColors {
  GameColors._();

  static const Color background = Color(0xFF0B0D10);
  static const Color panel = Color(0xFF161A21);
  static const Color line = Color(0xFF2A303A);
  static const Color accent = Color(0xFFF26A21);
  static const Color accentDark = Color(0xFF2A1A12);
  static const Color teal = Color(0xFF3FD0C9);
  static const Color text = Color(0xFFEEF1F4);
  static const Color muted = Color(0xFF9AA3AF);

  /// Fonte embutida (`pubspec.yaml`, arquivos em `assets/webview/`).
  static const String font = 'ChakraPetch';
}
