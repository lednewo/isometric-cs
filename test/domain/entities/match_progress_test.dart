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

    test('8x0 termina no round 8, antes do round 14', () {
      final p = play(start, 'WWWWWWWW');
      expect(p.isOver, isTrue);
      expect(p.playerWonMatch, isTrue);
      expect(p.roundsPlayed, 8);
    });

    test('8x6 termina', () {
      final p = play(start, 'WWWWWWLLLLLLWW');
      expect(p.playerScore, 8);
      expect(p.enemyScore, 6);
      expect(p.isOver, isTrue);
    });

    test('7x7 → 8x7 ainda não termina', () {
      final p = play(start, 'WWWWWWWLLLLLLLW');
      expect(p.playerScore, 8);
      expect(p.enemyScore, 7);
      expect(p.isOver, isFalse);
      expect(p.isOvertime, isTrue);
    });

    test('7x7 → 8x8 continua e 9x7 termina', () {
      final tied = play(start, 'WWWWWWWLLLLLLLWL');
      expect(tied.isOver, isFalse);
      final won = play(start, 'WWWWWWWLLLLLLLWW');
      expect(won.isOver, isTrue);
      expect(won.playerWonMatch, isTrue);
    });

    test('prorrogação longa 10x10 → 12x10', () {
      final p = play(start, 'WWWWWWWLLLLLLL${'WL' * 3}LL');
      expect(p.playerScore, 10);
      expect(p.enemyScore, 12);
      expect(p.isOver, isTrue);
      expect(p.playerWonMatch, isFalse);
    });

    test('recordRound depois do fim lança StateError', () {
      final p = play(start, 'LLLLLLLL');
      expect(
        () => p.recordRound(playerWon: true),
        throwsStateError,
      );
    });
  });

  group('lados', () {
    test('troca exatamente depois do round 7', () {
      expect(start.sideForRound(7), TeamSide.attack);
      expect(start.sideForRound(8), TeamSide.defense);
      expect(start.sideForRound(14), TeamSide.defense);
    });

    test('isHalftime só depois do round 7', () {
      expect(play(start, 'WWWLLL').isHalftime, isFalse);
      expect(play(start, 'WWWLLLL').isHalftime, isTrue);
      expect(play(start, 'WWWLLLLW').isHalftime, isFalse);
    });

    test('prorrogação alterna a cada round começando pelo lado inicial', () {
      expect(start.sideForRound(15), TeamSide.attack);
      expect(start.sideForRound(16), TeamSide.defense);
      expect(start.sideForRound(17), TeamSide.attack);
    });

    test('playerSide acompanha o round atual', () {
      const defenseStart = MatchProgress(startingSide: TeamSide.defense);
      expect(defenseStart.playerSide, TeamSide.defense);
      expect(play(defenseStart, 'WWWWWWW').playerSide, TeamSide.attack);
    });
  });

  test('TeamSide.fromWire ignora valores desconhecidos', () {
    expect(TeamSide.fromWire('attack'), TeamSide.attack);
    expect(TeamSide.fromWire('x'), isNull);
    expect(TeamSide.fromWire(3), isNull);
  });
}
