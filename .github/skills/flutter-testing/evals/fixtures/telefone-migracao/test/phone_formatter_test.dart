import 'package:flutter_test/flutter_test.dart';
import 'package:phone_fixture/phone_formatter.dart';

void main() {
  test('formata celular com DDD', () {
    expect(formatPhone('11999998888'), '(11) 99999-8888');
  });

  test('formata fixo com DDD', () {
    expect(formatPhone('1133334444'), '(11) 3333-4444');
  });

  test('remove o código do país', () {
    expect(formatPhone('+55 11 99999-8888'), '(11) 99999-8888');
  });
}
