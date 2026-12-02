import 'package:material_ui/material_ui.dart';

/// Raios de canto padronizados, com valores típicos do iOS.
///
/// Os `shape*` usam [RoundedSuperellipseBorder] — o canto contínuo
/// ("squircle") característico da Apple. Prefira-os em botões, cards e
/// superfícies; use os `all*` ([BorderRadius]) onde a API só aceita raio
/// circular (ex: `OutlineInputBorder`, `ClipRRect`).
abstract final class AppRadius {
  AppRadius._();

  static const double sm = 8;
  static const double md = 10;
  static const double lg = 14;
  static const double xl = 20;
  static const double pill = 999;

  static const BorderRadius allSm = BorderRadius.all(Radius.circular(sm));
  static const BorderRadius allMd = BorderRadius.all(Radius.circular(md));
  static const BorderRadius allLg = BorderRadius.all(Radius.circular(lg));
  static const BorderRadius allXl = BorderRadius.all(Radius.circular(xl));

  static const RoundedSuperellipseBorder shapeSm = RoundedSuperellipseBorder(
    borderRadius: allSm,
  );
  static const RoundedSuperellipseBorder shapeMd = RoundedSuperellipseBorder(
    borderRadius: allMd,
  );
  static const RoundedSuperellipseBorder shapeLg = RoundedSuperellipseBorder(
    borderRadius: allLg,
  );
  static const RoundedSuperellipseBorder shapeXl = RoundedSuperellipseBorder(
    borderRadius: allXl,
  );
}
