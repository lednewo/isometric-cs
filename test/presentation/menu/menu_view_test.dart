import 'package:cupertino_ui/cupertino_ui.dart'
    show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/menu/view/menu_view.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_cubit.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  setUp(() {
    if (AppInjector.inject.isRegistered<MenuCubit>()) {
      AppInjector.inject.unregister<MenuCubit>();
    }
    AppInjector.inject.registerFactory<MenuCubit>(MenuCubit.new);
  });

  tearDown(() => AppInjector.inject.unregister<MenuCubit>());

  // Celular deitado (~800×360): o JOGAR aparece sem rolar e nada estoura.
  for (final size in [const Size(800, 360), const Size(640, 360)]) {
    testWidgets('menu cabe no celular deitado ${size.width.toInt()}×360', (
      tester,
    ) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      tester.view.padding = const FakeViewPadding(left: 40, top: 24);
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        const MaterialApp(
          localizationsDelegates: [
            AppLocalizations.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
          ],
          supportedLocales: AppLocalizations.supportedLocales,
          locale: Locale('pt'),
          home: MenuView(),
        ),
      );
      expect(tester.takeException(), isNull);
      final play = find.text('PLAY');
      expect(play, findsOneWidget);
      expect(tester.getBottomLeft(play).dy, lessThan(size.height));
      // CAMPEÕES (galeria) também aparece, sem rolar.
      final agents = find.text('CAMPEÕES');
      expect(agents, findsOneWidget);
      expect(tester.getBottomLeft(agents).dy, lessThan(size.height));
    });
  }
}
