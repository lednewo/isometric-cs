import 'package:cupertino_ui/cupertino_ui.dart'
    show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/score_state.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/hud/view/match_summary.dart';
import 'package:isometric_cs/presentation/hud/view_model/hud_cubit.dart';
import 'package:material_ui/material_ui.dart';

Map<String, Object?> row(
  String name,
  String agent,
  int score, {
  bool me = false,
}) => {
  'name': name,
  'agent': agent,
  'score': score,
  'k': score ~/ 100,
  'd': 2,
  'a': 1,
  'credits': null,
  'isPlayer': me,
};

Map<String, Object?> scoreWire() => {
  'allySide': 'attack',
  'ally': [
    row('Você', 'faisca', 900, me: true),
    row('Aliado 1', 'arpao', 500),
    row('Aliado 2', 'aurora', 400),
    row('Aliado 3', 'nevoa', 300),
    row('Aliado 4', 'ferrolho', 200),
  ],
  'enemy': [
    row('Inimigo 1', 'faisca', 700),
    row('Inimigo 2', 'arpao', 600),
    row('Inimigo 3', 'aurora', 500),
    row('Inimigo 4', 'nevoa', 400),
    row('Inimigo 5', 'ferrolho', 300),
  ],
};

void main() {
  test('mvps: melhor de quem venceu e melhor de quem perdeu', () {
    final score = ScoreState.fromWire(scoreWire())!;
    var mvps = score.mvps(playerWon: true);
    expect(mvps.match!.name, 'Você');
    expect(mvps.team!.name, 'Inimigo 1');
    mvps = score.mvps(playerWon: false);
    expect(mvps.match!.name, 'Inimigo 1');
    expect(mvps.team!.name, 'Você');
    const empty = ScoreState(allySide: TeamSide.attack, ally: [], enemy: []);
    expect(empty.mvps(playerWon: true).match, isNull);
  });

  for (final size in [const Size(800, 360), const Size(640, 360)]) {
    testWidgets(
      'placar final cabe e marca os MVPs (${size.width.toInt()}×360)',
      (
        tester,
      ) async {
        tester.view.physicalSize = size;
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        final cubit = HudCubit();
        addTearDown(cubit.close);
        await tester.pumpWidget(
          MaterialApp(
            localizationsDelegates: const [
              AppLocalizations.delegate,
              GlobalMaterialLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
            ],
            supportedLocales: AppLocalizations.supportedLocales,
            locale: const Locale('pt'),
            home: Scaffold(
              body: MatchSummary(
                cubit: cubit,
                playerWon: true,
                playerScore: 8,
                enemyScore: 5,
              ),
            ),
          ),
        );
        // Sem placar da cena ainda: nada.
        expect(find.byKey(const Key('match-summary')), findsNothing);
        cubit.onScoreState(scoreWire());
        await tester.pump();
        await tester.pump();
        expect(tester.takeException(), isNull);
        expect(find.byKey(const Key('match-summary')), findsOneWidget);
        expect(find.textContaining('PLACAR FINAL'), findsOneWidget);
        expect(find.textContaining('8 : 5'), findsOneWidget);
        expect(find.text('MVP DA PARTIDA'), findsOneWidget);
        expect(find.text('MVP DA EQUIPE'), findsOneWidget);
        // ★ no melhor de quem venceu, ☆ no melhor de quem perdeu.
        expect(find.text('Você ★'), findsOneWidget);
        expect(find.text('Inimigo 1 ☆'), findsOneWidget);
        expect(find.byKey(const Key('mvp-match')), findsOneWidget);
        // O painel não invade a faixa dos botões, embaixo (64 px).
        final panel = tester.getRect(find.byKey(const Key('match-summary')));
        expect(panel.bottom, lessThanOrEqualTo(size.height - 64));
        // Cabe sem estourar mesmo com o conteúdo rolando.
        await tester.drag(
          find.byKey(const Key('match-summary')),
          const Offset(0, -300),
        );
        await tester.pump();
        expect(tester.takeException(), isNull);
      },
    );
  }
}
