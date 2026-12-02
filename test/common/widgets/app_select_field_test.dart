import 'package:isometric_cs/common/widgets/inputs/app_select_field.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  testWidgets('exibe hint vazio e seleciona opção chamando onChanged', (
    tester,
  ) async {
    String? selected;

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AppSelectField<String>(
            label: 'Tamanho',
            hint: 'Escolha',
            items: const [
              AppSelectOption(value: 'p', label: 'Pequeno'),
              AppSelectOption(value: 'g', label: 'Grande'),
            ],
            onChanged: (value) => selected = value,
          ),
        ),
      ),
    );

    expect(find.text('Escolha'), findsOneWidget);

    await tester.tap(find.byType(InputDecorator));
    await tester.pumpAndSettle();

    expect(find.text('Pequeno'), findsOneWidget);
    expect(find.text('Grande'), findsOneWidget);

    await tester.tap(find.text('Pequeno'));
    await tester.pumpAndSettle();

    expect(selected, 'p');
  });
}
