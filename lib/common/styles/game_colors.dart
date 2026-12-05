import 'package:flutter/painting.dart';

/// Identidade visual do jogo (a mesma da cena e da seleção):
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

  /// Texto corrido (biografia, descrições) e rótulos apagados.
  static const Color body = Color(0xFFB5BDC8);
  static const Color faint = Color(0xFF6E7886);

  /// Fundo um tom acima do [background] (telas de seleção).
  static const Color stage = Color(0xFF0E1116);

  // HUD do round (as mesmas cores da cena).
  static const Color attack = Color(0xFFF0A040);
  static const Color defense = Color(0xFF4AA8FF);

  /// Cronômetro com a bomba plantada.
  static const Color bomb = Color(0xFFFF5A4E);

  /// Explosão da bomba no feed de abates.
  static const Color bombKill = Color(0xFFFF7A1A);
  static const Color credits = Color(0xFF7EE0A1);
  static const Color armor = Color(0xFF9CC8FF);

  /// Barra de plantar/desarmar.
  static const Color progress = Color(0xFFFFD24A);

  /// Fundo translúcido dos painéis do HUD.
  static const Color hudPanel = Color(0x88000000);

  /// Fonte embutida (`pubspec.yaml`, arquivos em `assets/webview/fonts/`).
  static const String font = 'ChakraPetch';
}
