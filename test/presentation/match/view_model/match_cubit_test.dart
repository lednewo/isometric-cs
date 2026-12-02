import 'dart:async';

import 'package:bloc_test/bloc_test.dart';
import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/match_progress.dart';
import 'package:isometric_cs/domain/entities/round_result.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/presentation/match/view_model/match_cubit.dart';
import 'package:isometric_cs/presentation/match/view_model/match_state.dart';

MatchCubit readyCubit({TeamSide side = TeamSide.attack}) {
  return MatchCubit(roundOverDelay: const Duration(seconds: 1))
    ..start(side)
    ..setWebReady();
}

void endCurrent(MatchCubit cubit, {required String winner}) {
  cubit.onRoundEnded(
    roundId: cubit.state.roundId,
    winner: winner,
    reason: 'elimination',
  );
}

void main() {
  group('início', () {
    blocTest<MatchCubit, MatchState>(
      'ready inicia o round 1 com roundId novo',
      build: MatchCubit.new,
      act: (cubit) => cubit
        ..start(TeamSide.defense)
        ..setWebReady(),
      skip: 1,
      expect: () => [
        const MatchState(
          progress: MatchProgress(startingSide: TeamSide.defense),
          webStatus: MatchWebStatus.ready,
        ),
        const MatchState(
          progress: MatchProgress(startingSide: TeamSide.defense),
          webStatus: MatchWebStatus.ready,
          phase: MatchPhase.playing,
          roundId: 1,
        ),
      ],
    );

    test('reload no meio do round recomeça com outro roundId', () {
      final cubit = readyCubit()..setWebReady();
      expect(cubit.state.phase, MatchPhase.playing);
      expect(cubit.state.roundId, 2);
      unawaited(cubit.close());
    });
  });

  group('roundEnded', () {
    test('vitória do lado do jogador soma para o jogador', () {
      final cubit = readyCubit();
      endCurrent(cubit, winner: 'attack');
      expect(cubit.state.progress.playerScore, 1);
      expect(cubit.state.phase, MatchPhase.roundOver);
      expect(
        cubit.state.lastRound,
        const RoundResult(
          winnerSide: TeamSide.attack,
          reason: RoundEndReason.elimination,
          playerWon: true,
        ),
      );
      unawaited(cubit.close());
    });

    test('ignora roundId antigo, payload inválido e evento repetido', () {
      final cubit = readyCubit();
      final id = cubit.state.roundId;
      cubit
        ..onRoundEnded(roundId: id - 1, winner: 'attack', reason: 'time')
        ..onRoundEnded(roundId: '$id', winner: 'attack', reason: 'time')
        ..onRoundEnded(roundId: id, winner: 'x', reason: 'time')
        ..onRoundEnded(roundId: id, winner: 'attack', reason: 'nope');
      expect(cubit.state.progress.roundsPlayed, 0);
      cubit
        ..onRoundEnded(roundId: id, winner: 'defense', reason: 'time')
        ..onRoundEnded(roundId: id, winner: 'defense', reason: 'time');
      expect(cubit.state.progress.enemyScore, 1);
      expect(cubit.state.progress.roundsPlayed, 1);
      unawaited(cubit.close());
    });

    test('próximo round começa sozinho após o intervalo', () {
      fakeAsync((async) {
        final cubit = readyCubit();
        endCurrent(cubit, winner: 'attack');
        expect(cubit.state.phase, MatchPhase.roundOver);
        async.elapse(const Duration(seconds: 1));
        expect(cubit.state.phase, MatchPhase.playing);
        expect(cubit.state.roundId, 2);
        unawaited(cubit.close());
      });
    });

    test('round termina mesmo se chegar durante a pausa', () {
      final cubit = readyCubit()..pause();
      endCurrent(cubit, winner: 'defense');
      expect(cubit.state.phase, MatchPhase.roundOver);
      unawaited(cubit.close());
    });
  });

  group('intervalo e fim', () {
    test('depois do round 6 para no intervalo e troca o lado', () {
      fakeAsync((async) {
        final cubit = readyCubit();
        for (var i = 0; i < 6; i++) {
          endCurrent(cubit, winner: i.isEven ? 'attack' : 'defense');
          async.elapse(const Duration(seconds: 1));
        }
        expect(cubit.state.phase, MatchPhase.halftime);
        expect(cubit.state.playerSide, TeamSide.defense);
        async.elapse(const Duration(seconds: 10));
        expect(cubit.state.phase, MatchPhase.halftime);
        cubit.continueAfterHalftime();
        expect(cubit.state.phase, MatchPhase.playing);
        unawaited(cubit.close());
      });
    });

    test('7 vitórias encerram a partida; restart zera o placar', () {
      fakeAsync((async) {
        final cubit = readyCubit();
        for (var i = 0; i < 7; i++) {
          final side = cubit.state.playerSide.wireName;
          endCurrent(cubit, winner: side);
          async.elapse(const Duration(seconds: 1));
          if (cubit.state.phase == MatchPhase.halftime) {
            cubit.continueAfterHalftime();
          }
        }
        expect(cubit.state.phase, MatchPhase.finished);
        expect(cubit.state.progress.playerWonMatch, isTrue);
        cubit.restart();
        expect(cubit.state.progress.roundsPlayed, 0);
        expect(cubit.state.phase, MatchPhase.playing);
        unawaited(cubit.close());
      });
    });
  });

  group('pausa e falha', () {
    test('pause/resume só a partir dos estados válidos', () {
      final cubit = readyCubit()..pause();
      expect(cubit.state.phase, MatchPhase.paused);
      cubit.resume();
      expect(cubit.state.phase, MatchPhase.playing);
      endCurrent(cubit, winner: 'attack');
      cubit.pause();
      expect(cubit.state.phase, MatchPhase.roundOver);
      unawaited(cubit.close());
    });

    test('próximo round espera a cena se ela falhou', () {
      fakeAsync((async) {
        final cubit = readyCubit();
        endCurrent(cubit, winner: 'attack');
        cubit.reportWebFailure();
        async.elapse(const Duration(seconds: 1));
        expect(cubit.state.phase, MatchPhase.waiting);
        cubit
          ..retry()
          ..setWebReady();
        expect(cubit.state.phase, MatchPhase.playing);
        expect(cubit.state.progress.playerScore, 1);
        unawaited(cubit.close());
      });
    });
  });
}
