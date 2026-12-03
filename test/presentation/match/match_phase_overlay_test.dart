import 'package:cupertino_ui/cupertino_ui.dart'
    show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/common/widgets/buttons/app_button.dart';
import 'package:isometric_cs/domain/entities/match_progress.dart';
import 'package:isometric_cs/domain/entities/round_result.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/match/content/match_phase_overlay.dart';
import 'package:isometric_cs/presentation/match/view_model/match_state.dart';
import 'package:material_ui/material_ui.dart';

// Celular deitado: ~800×360 (e um com recorte da câmera na lateral).
// Um RenderFlex estourado falha o teste.
const _phone = Size(800, 360);

Future<void> _pump(
  WidgetTester tester,
  MatchState state, {
  EdgeInsets? cutout,
}) async {
  tester.view.physicalSize = _phone;
  tester.view.devicePixelRatio = 1;
  if (cutout != null) {
    tester.view.padding = FakeViewPadding(
      left: cutout.left,
      right: cutout.right,
    );
  }
  addTearDown(tester.view.reset);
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
        body: MatchPhaseOverlay(
          state: state,
          onResume: () {},
          onQuit: () {},
          onContinue: () {},
          onPlayAgain: () {},
        ),
      ),
    ),
  );
}

void main() {
  const progress = MatchProgress(
    startingSide: TeamSide.attack,
    playerScore: 6,
    enemyScore: 6,
  );
  const last = RoundResult(
    winnerSide: TeamSide.defense,
    reason: RoundEndReason.defuse,
    playerWon: false,
  );

  for (final phase in [
    MatchPhase.roundOver,
    MatchPhase.paused,
    MatchPhase.halftime,
    MatchPhase.finished,
  ]) {
    testWidgets('overlay $phase cabe no celular deitado', (tester) async {
      await _pump(
        tester,
        MatchState(progress: progress, phase: phase, lastRound: last),
        cutout: const EdgeInsets.only(left: 40),
      );
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('pausa no celular deitado: botões lado a lado', (tester) async {
    await _pump(
      tester,
      const MatchState(progress: progress, phase: MatchPhase.paused),
    );
    final buttons = find.byType(AppButton);
    expect(buttons, findsNWidgets(2));
    final resume = tester.getCenter(buttons.at(0));
    final quit = tester.getCenter(buttons.at(1));
    expect(resume.dy, quit.dy);
    expect(tester.takeException(), isNull);
  });
}
