import 'package:flutter/painting.dart';

/// Níveis de sombra/elevação padronizados.
///
/// Use em `BoxDecoration.boxShadow` quando precisar de elevação fora dos
/// componentes Material (que já usam `elevation` do tema).
abstract final class AppShadows {
  AppShadows._();

  /// Elevação sutil — inputs, chips, itens de lista.
  static const List<BoxShadow> sm = [
    BoxShadow(
      color: Color(0x14000000),
      offset: Offset(0, 1),
      blurRadius: 2,
    ),
  ];

  /// Elevação média — cards e superfícies destacadas.
  static const List<BoxShadow> md = [
    BoxShadow(
      color: Color(0x1A000000),
      offset: Offset(0, 4),
      blurRadius: 8,
    ),
  ];

  /// Elevação alta — modais, menus flutuantes, FABs.
  static const List<BoxShadow> lg = [
    BoxShadow(
      color: Color(0x1F000000),
      offset: Offset(0, 8),
      blurRadius: 24,
    ),
  ];
}
