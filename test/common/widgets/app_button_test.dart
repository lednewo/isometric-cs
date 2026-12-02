import 'package:isometric_cs/common/widgets/buttons/app_button.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  Widget wrap(Widget child) => MaterialApp(
    home: Scaffold(body: Center(child: child)),
  );

  testWidgets('renderiza o label e dispara onPressed no tap', (tester) async {
    var pressed = 0;

    await tester.pumpWidget(
      wrap(AppButton(label: 'Salvar', onPressed: () => pressed++)),
    );

    expect(find.text('Salvar'), findsOneWidget);

    await tester.tap(find.text('Salvar'));
    await tester.pumpAndSettle();

    expect(pressed, 1);
  });

  testWidgets('com isLoading mostra spinner e anula o onPressed', (
    tester,
  ) async {
    var pressed = 0;

    await tester.pumpWidget(
      wrap(
        AppButton(
          label: 'Salvar',
          isLoading: true,
          onPressed: () => pressed++,
        ),
      ),
    );

    expect(find.text('Salvar'), findsNothing);
    expect(find.byType(CircularProgressIndicator), findsOneWidget);

    await tester.tap(find.byType(AppButton));
    await tester.pump();

    expect(pressed, 0);
  });
}
