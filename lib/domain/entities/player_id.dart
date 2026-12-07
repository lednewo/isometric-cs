import 'package:flutter/foundation.dart';

/// ID público de um jogador: `NOME#1234` (nome de 3 a 16 letras, números
/// ou `_`, sempre em maiúsculas, e um número de 4 dígitos).
@immutable
class PlayerId {
  const PlayerId({required this.name, required this.tag});

  /// Nome que aparece no jogo.
  final String name;

  /// Número de 4 dígitos que diferencia nomes iguais.
  final String tag;

  static final RegExp _name = RegExp(r'^[A-Z0-9_]{3,16}$');
  static final RegExp _wire = RegExp(r'^([A-Z0-9_]{3,16})#([0-9]{4})$');

  /// O nome é válido? (3 a 16 de `A-Z`, `0-9` e `_`.)
  static bool validName(String name) => _name.hasMatch(name);

  /// Lê `NOME#1234` (já em maiúsculas); `null` se o formato não bate.
  static PlayerId? parse(String raw) {
    final match = _wire.firstMatch(raw.trim());
    if (match == null) return null;
    return PlayerId(name: match.group(1)!, tag: match.group(2)!);
  }

  /// Só letras, números, `_` e `#`, em maiúsculas (o que o campo aceita).
  static String sanitize(String raw) =>
      raw.toUpperCase().replaceAll(RegExp('[^A-Z0-9_#]'), '');

  /// Forma escrita: `NOME#1234`.
  String get wire => '$name#$tag';

  @override
  bool operator ==(Object other) =>
      other is PlayerId && other.name == name && other.tag == tag;

  @override
  int get hashCode => Object.hash(name, tag);

  @override
  String toString() => wire;
}
