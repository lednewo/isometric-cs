/// Nova implementação: uma passada só, sem RegExp.
String formatPhone(String input) {
  final digits = StringBuffer();
  for (final unit in input.codeUnits) {
    if (unit >= 0x30 && unit <= 0x39) digits.writeCharCode(unit);
  }
  var d = digits.toString();
  if (d.length >= 11 && d.startsWith('55')) d = d.substring(2);
  switch (d.length) {
    case 11:
      return '(${d.substring(0, 2)}) ${d.substring(2, 7)}-${d.substring(7)}';
    case 10:
      return '(${d.substring(0, 2)}) ${d.substring(2, 6)}-${d.substring(6)}';
    default:
      return d;
  }
}
