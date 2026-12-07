import 'package:cupertino_ui/cupertino_ui.dart'
    show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_cubit.dart';
import 'package:isometric_cs/presentation/menu/view/menu_view.dart';
import 'package:isometric_cs/presentation/menu/view_model/menu_cubit.dart';
import 'package:isometric_cs/presentation/room/view_model/room_cubit.dart';
import 'package:material_ui/material_ui.dart';

import '../../helpers/memory_storage.dart';

void main() {
  setUp(() {
    final inject = AppInjector.inject;
    if (inject.isRegistered<MenuCubit>()) inject.unregister<MenuCubit>();
    if (inject.isRegistered<FriendsCubit>()) inject.unregister<FriendsCubit>();
    if (inject.isRegistered<RoomCubit>()) inject.unregister<RoomCubit>();
    final storage = MemoryStorage();
    inject
      ..registerFactory<MenuCubit>(MenuCubit.new)
      ..registerFactory<FriendsCubit>(() => FriendsCubit(storage))
      ..registerFactory<RoomCubit>(RoomCubit.new);
  });

  tearDown(() {
    AppInjector.inject
      ..unregister<MenuCubit>()
      ..unregister<FriendsCubit>()
      ..unregister<RoomCubit>();
  });

  Widget app() => const MaterialApp(
    localizationsDelegates: [
      AppLocalizations.delegate,
      GlobalMaterialLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
    ],
    supportedLocales: AppLocalizations.supportedLocales,
    locale: Locale('pt'),
    home: MenuView(),
  );

  // Celular deitado (~800×360): o JOGAR aparece sem rolar e nada estoura.
  for (final size in [const Size(800, 360), const Size(640, 360)]) {
    testWidgets('menu cabe no celular deitado ${size.width.toInt()}×360', (
      tester,
    ) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      tester.view.padding = const FakeViewPadding(left: 40, top: 24);
      addTearDown(tester.view.reset);
      await tester.pumpWidget(app());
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

  testWidgets('abas: Multiplayer (Procurar travado, Sala personalizada), '
      'Amigos e Configurações', (tester) async {
    tester.view.physicalSize = const Size(1280, 720);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(app());
    await tester.pump();
    expect(find.byKey(const Key('menu-featured-art')), findsOneWidget);

    await tester.tap(find.byKey(const Key('menu-tab-multiplayer')));
    await tester.pump();
    expect(find.text('PROCURAR JOGO'), findsOneWidget);
    expect(find.text('EM BREVE'), findsOneWidget);
    // Procurar jogo está travado: tocar não muda de tela.
    await tester.tap(find.byKey(const Key('multiplayer-find')));
    await tester.pump();
    expect(find.text('PROCURAR JOGO'), findsOneWidget);
    // Sala personalizada → criar sala → código e as vagas.
    await tester.tap(find.byKey(const Key('multiplayer-custom')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('room-create')));
    await tester.pump();
    expect(find.byKey(const Key('room-code')), findsOneWidget);
    expect(find.text('VAGA LIVRE'), findsNWidgets(9));

    await tester.tap(find.byKey(const Key('menu-tab-friends')));
    await tester.pump();
    await tester.enterText(find.byKey(const Key('friends-field')), 'ana#0001');
    await tester.tap(find.byKey(const Key('friends-send')));
    await tester.pump();
    await tester.pump();
    expect(find.text('ANA#0001'), findsOneWidget);

    // Configurações: nickname e foto de perfil.
    await tester.tap(find.byKey(const Key('menu-settings')));
    await tester.pump();
    await tester.enterText(
      find.byKey(const Key('settings-nickname')),
      'carlos',
    );
    await tester.tap(find.byKey(const Key('settings-save')));
    await tester.pump();
    await tester.pump();
    expect(find.textContaining('Salvo: CARLOS#'), findsOneWidget);
    final bear = find.byKey(const Key('avatar-option-ability:bear'));
    await tester.ensureVisible(bear);
    await tester.tap(bear);
    await tester.pump();
    await tester.pump();
    expect(find.text('URSA MENOR'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
