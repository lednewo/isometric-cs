import 'package:isometric_cs/common/widgets/inputs/app_search_field.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  testWidgets('digitar exibe o clear; limpar zera e chama onChanged("")', (
    tester,
  ) async {
    final controller = TextEditingController();
    final changes = <String>[];

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AppSearchField(
            controller: controller,
            hint: 'Buscar',
            clearTooltip: 'Limpar',
            onChanged: changes.add,
          ),
        ),
      ),
    );

    AnimatedOpacity clearOpacity() => tester.widget<AnimatedOpacity>(
      find
          .ancestor(
            of: find.byIcon(Icons.close),
            matching: find.byType(AnimatedOpacity),
          )
          .first,
    );

    expect(find.byIcon(Icons.search), findsOneWidget);
    expect(clearOpacity().opacity, 0);

    await tester.enterText(find.byType(TextField), 'abc');
    await tester.pumpAndSettle();

    expect(clearOpacity().opacity, 1);

    await tester.tap(find.byIcon(Icons.close));
    await tester.pumpAndSettle();

    expect(controller.text, isEmpty);
    expect(changes.last, '');
  });
}
