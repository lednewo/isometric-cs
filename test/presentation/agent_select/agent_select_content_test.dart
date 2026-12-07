import 'package:cupertino_ui/cupertino_ui.dart'
    show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:isometric_cs/domain/entities/agent_profile.dart';
import 'package:isometric_cs/domain/entities/game_map.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_select_texts.dart';
import 'package:isometric_cs/presentation/agent_select/content/agent_select_widgets.dart';
import 'package:isometric_cs/presentation/agent_select/content/map_choice.dart';
import 'package:material_ui/material_ui.dart';

Widget host(Widget child, {String locale = 'pt'}) => MaterialApp(
  localizationsDelegates: const [
    AppLocalizations.delegate,
    GlobalMaterialLocalizations.delegate,
    GlobalCupertinoLocalizations.delegate,
    GlobalWidgetsLocalizations.delegate,
  ],
  supportedLocales: AppLocalizations.supportedLocales,
  locale: Locale(locale),
  home: Scaffold(body: child),
);

void main() {
  Future<void> size(WidgetTester tester, Size s) async {
    tester.view.physicalSize = s;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
  }

  for (final s in [const Size(640, 360), const Size(844, 390)]) {
    testWidgets('painel do agente cabe e troca de habilidade '
        '(${s.width.toInt()}×${s.height.toInt()})', (tester) async {
      await size(tester, s);
      var index = 0;
      await tester.pumpWidget(
        host(
          StatefulBuilder(
            builder: (context, set) => SizedBox(
              width: s.width * 0.5,
              child: SingleChildScrollView(
                child: AgentInfoPanel(
                  profile: AgentProfile.of(AgentKind.nevoa),
                  abilityIndex: index,
                  onAbility: (i) => set(() => index = i),
                ),
              ),
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull);
      expect(find.text('NÉVOA'), findsOneWidget);
      expect(find.text('CAMPEÃO 03 · ESPECIALISTA'), findsOneWidget);
      expect(find.text('ASSINATURA · 3 CARGAS'), findsOneWidget);
      expect(find.text('ULT · 5 PONTOS'), findsOneWidget);
      expect(find.textContaining('Prepare e toque'), findsOneWidget);
      await tester.tap(find.byKey(const Key('ability-x')));
      await tester.pump();
      expect(find.textContaining('Tempestade azul-gelo'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('lista: toque seleciona; desabilitada não responde', (
    tester,
  ) async {
    await size(tester, const Size(640, 360));
    final taps = <AgentKind>[];
    var enabled = true;
    await tester.pumpWidget(
      host(
        StatefulBuilder(
          builder: (context, set) => Column(
            children: [
              for (final kind in AgentProfile.rosterOrder)
                SizedBox(
                  width: 150,
                  height: 42,
                  child: AgentTile(
                    profile: AgentProfile.of(kind),
                    selected: kind == AgentKind.faisca,
                    enabled: enabled,
                    onTap: () => taps.add(kind),
                  ),
                ),
              GestureDetector(
                key: const Key('off'),
                behavior: HitTestBehavior.opaque,
                onTap: () => set(() => enabled = false),
                child: const SizedBox(width: 20, height: 20),
              ),
            ],
          ),
        ),
      ),
    );
    expect(find.text('FAÍSCA'), findsOneWidget);
    await tester.tap(find.byKey(const Key('agent-arpao')));
    expect(taps, [AgentKind.arpao]);
    await tester.tap(find.byKey(const Key('off')));
    await tester.pump();
    await tester.tap(find.byKey(const Key('agent-aurora')));
    expect(taps, [AgentKind.arpao]);
  });

  testWidgets('time: você primeiro e os outros quatro, sem repetir', (
    tester,
  ) async {
    await size(tester, const Size(640, 360));
    await tester.pumpWidget(host(const AgentTeamStrip(you: AgentKind.arpao)));
    expect(find.text('SEU TIME'), findsOneWidget);
    expect(find.text('VOCÊ'), findsOneWidget);
    expect(find.text('BOT'), findsNWidgets(4));
    expect(find.byKey(const Key('team-me')), findsOneWidget);
  });

  testWidgets('votação: votar, ver a descrição, o lado e o resultado', (
    tester,
  ) async {
    await size(tester, const Size(640, 360));
    GameMap? chosen;
    TeamSide? side;
    var ended = false;
    await tester.pumpWidget(
      host(
        StatefulBuilder(
          builder: (context, set) => MapChoice(
            chosen: chosen,
            side: side,
            secondsLeft: 4,
            ended: ended,
            sideIsDrawn: false,
            onPick: (m) => set(() => chosen = m),
            onPickSide: (s) => set(() => side = s),
          ),
        ),
      ),
    );
    expect(tester.takeException(), isNull);
    expect(find.text('VOTAÇÃO DO MAPA'), findsOneWidget);
    expect(find.text('4s'), findsOneWidget);
    expect(find.text('SEM VOTO, O MAPA É SORTEADO'), findsOneWidget);
    await tester.tap(find.byKey(const Key('map-canal')));
    await tester.pump();
    expect(chosen, GameMap.canal);
    expect(find.text('SEU VOTO'), findsOneWidget);
    expect(find.textContaining('portal'), findsOneWidget);
    // Lado opcional fora da sala.
    await tester.tap(find.byKey(const Key('side-defense')));
    await tester.pump();
    expect(side, TeamSide.defense);
    // Fim: o resultado aparece e os lados somem.
    await tester.pumpWidget(
      host(
        MapChoice(
          chosen: GameMap.canal,
          side: TeamSide.defense,
          secondsLeft: 0,
          ended: true,
          sideIsDrawn: false,
          onPick: (m) => chosen = m,
          onPickSide: (_) {},
        ),
      ),
    );
    expect(find.text('CANAL · VOCÊ COMEÇA NA DEFESA'), findsOneWidget);
    expect(find.byKey(const Key('side-defense')), findsNothing);
    await tester.tap(find.byKey(const Key('map-porto')));
    expect(chosen, GameMap.canal, reason: 'votação encerrada');
    expect(tester.takeException(), isNull);
  });

  testWidgets('votação na sala: sem botões de lado (é sorteado)', (
    tester,
  ) async {
    await size(tester, const Size(640, 360));
    await tester.pumpWidget(
      host(
        MapChoice(
          chosen: null,
          side: null,
          secondsLeft: 5,
          ended: false,
          sideIsDrawn: true,
          onPick: (_) {},
          onPickSide: (_) {},
        ),
      ),
    );
    expect(find.byKey(const Key('side-attack')), findsNothing);
    expect(find.text('O LADO DO COMEÇO SERÁ SORTEADO'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('todos os textos existem em pt e en', (tester) async {
    await size(tester, const Size(640, 360));
    for (final locale in ['pt', 'en']) {
      await tester.pumpWidget(
        host(
          Builder(
            builder: (context) {
              final l = context.l10n;
              for (final kind in AgentKind.values) {
                expect(agentBio(l, kind), isNotEmpty);
                for (var i = 0; i < 4; i++) {
                  expect(agentAbilityText(l, kind, i), isNotEmpty);
                }
              }
              for (final role in AgentRole.values) {
                expect(agentRoleLabel(l, role), isNotEmpty);
              }
              for (final map in GameMap.values) {
                expect(gameMapText(l, map), isNotEmpty);
              }
              return const SizedBox();
            },
          ),
          locale: locale,
        ),
      );
    }
  });
}
