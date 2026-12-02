/// Implementação original, em produção desde a 1.0. Será removida após a migração.
String legacyFormatPhone(String input) {
  var d = input.replaceAll(RegExp(r'\D'), '');
  if (d.length > 11 && d.startsWith('55')) d = d.substring(2);
  if (d.length == 11) return '(${d.substring(0, 2)}) ${d.substring(2, 7)}-${d.substring(7)}';
  if (d.length == 10) return '(${d.substring(0, 2)}) ${d.substring(2, 6)}-${d.substring(6)}';
  return input;
}
