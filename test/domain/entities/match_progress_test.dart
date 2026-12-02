import 'package:flutter_test/flutter_test.dart';
import 'package:isometric_cs/domain/entities/match_progress.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';

MatchProgress play(MatchProgress start, String results) {
  var progress = start;
  for (final c in results.split('')) {
    progress = progress.recordRound(playerWon: c == 'W');
  }
  return progress;
}

void main() {
  const start = MatchProgress(startingSide: TeamSide.attack);

  group('placar', () {
    test('começa no round 1 com 0x0', () {
      expect(start.currentRound, 1);
      expect(start.isOver, isFalse);
    });

    test('7x0 termina no round 7, antes do round 12', () {
      final p = play(start, 'WWWWWWW');
      expect(p.isOver, isTrue);
      expect(p.playerWonMatch, isTrue);
      expect(p.roundsPlayed, 7);
    });

    test('7x5 termina', () {
      final p = play(start, 'WWWWWLLLLLWW');
      expect(p.playerScore, 7);
      expect(p.enemyScore, 5);
      expect(p.isOver, isTrue);
    });

    test('6x6 → 7x6 ainda não termina', () {
      final p = play(start, 'WWWWWWLLLLLLW');
      expect(p.playerScore, 7);
      expect(p.enemyScore, 6);
      expect(p.isOver, isFalse);
      expect(p.isOvertime, isTrue);
    });

    test('6x6 → 7x7 continua e 8x6 termina', () {
      final tied = play(start, 'WWWWWWLLLLLLWL');
      expect(tied.isOver, isFalse);
      final won = play(start, 'WWWWWWLLLLLLWW');
      expect(won.isOver, isTrue);
      expect(won.playerWonMatch, isTrue);
    });

    test('prorrogação longa 9x9 → 11x9', () {
      final p = play(start, 'WWWWWWLLLLLL${'WL' * 3}LL');
      expect(p.playerScore, 9);
      expect(p.enemyScore, 11);
      expect(p.isOver, isTrue);
      expect(p.playerWonMatch, isFalse);
    });

    test('recordRound depois do fim lança StateError', () {
      final p = play(start, 'LLLLLLL');
      expect(
        () => p.recordRound(playerWon: true),
        throwsStateError,
      );
    });
  });

  group('lados', () {
    test('troca exatamente depois do round 6', () {
      expect(start.sideForRound(6), TeamSide.attack);
      expect(start.sideForRound(7), TeamSide.defense);
      expect(start.sideForRound(12), TeamSide.defense);
    });

    test('isHalftime só depois do round 6', () {
      expect(play(start, 'WWWLL').isHalftime, isFalse);
      expect(play(start, 'WWWLLL').isHalftime, isTrue);
      expect(play(start, 'WWWLLLW').isHalftime, isFalse);
    });

    test('prorrogação alterna a cada round começando pelo lado inicial', () {
      expect(start.sideForRound(13), TeamSide.attack);
      expect(start.sideForRound(14), TeamSide.defense);
      expect(start.sideForRound(15), TeamSide.attack);
    });

    test('playerSide acompanha o round atual', () {
      const defenseStart = MatchProgress(startingSide: TeamSide.defense);
      expect(defenseStart.playerSide, TeamSide.defense);
      expect(play(defenseStart, 'WWWWWW').playerSide, TeamSide.attack);
    });
  });

  test('TeamSide.fromWire ignora valores desconhecidos', () {
    expect(TeamSide.fromWire('attack'), TeamSide.attack);
    expect(TeamSide.fromWire('x'), isNull);
    expect(TeamSide.fromWire(3), isNull);
  });
}
