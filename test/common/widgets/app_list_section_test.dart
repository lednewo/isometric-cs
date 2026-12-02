import 'package:isometric_cs/common/widgets/layout/app_list_section.dart';
import 'package:isometric_cs/common/widgets/layout/app_list_tile.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  Widget wrap(AppListSection section) =>
      MaterialApp(home: Scaffold(body: section));

  testWidgets('renderiza N tiles e N-1 dividers com showDividers', (
    tester,
  ) async {
    await tester.pumpWidget(
      wrap(
        const AppListSection(
          children: [
            AppListTile(title: 'Conta'),
            AppListTile(title: 'Notificações'),
            AppListTile(title: 'Privacidade'),
          ],
        ),
      ),
    );

    expect(find.byType(AppListTile), findsNWidgets(3));
    expect(find.byType(Divider), findsNWidgets(2));
  });

  testWidgets('não renderiza dividers com showDividers false', (tester) async {
    await tester.pumpWidget(
      wrap(
        const AppListSection(
          showDividers: false,
          children: [
            AppListTile(title: 'Conta'),
            AppListTile(title: 'Notificações'),
            AppListTile(title: 'Privacidade'),
          ],
        ),
      ),
    );

    expect(find.byType(AppListTile), findsNWidgets(3));
    expect(find.byType(Divider), findsNothing);
  });
}
