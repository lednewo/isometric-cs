import 'dart:async';

import 'package:isometric_cs/config/error/result_pattern.dart';
import 'package:isometric_cs/domain/entities/home_entity.dart';
import 'package:isometric_cs/domain/interfaces/home_repository.dart';
import 'package:isometric_cs/presentation/home/view_model/home_cubit.dart';
import 'package:isometric_cs/presentation/home/view_model/home_state.dart';
import 'package:bloc_test/bloc_test.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

class MockHomeRepository extends Mock implements HomeRepository;

void main() {
  late MockHomeRepository mockRepository;
  late HomeCubit cubit;

  const testEntity = HomeEntity(
    message: 'Test message',
    items: ['Item 1', 'Item 2'],
  );

  setUp(() {
    mockRepository = MockHomeRepository();
    cubit = HomeCubit(mockRepository);
  });

  tearDown(() {
    unawaited(cubit.close());
  });

  test('initial state is HomeInitial', () {
    expect(cubit.state, isA<HomeInitial>());
  });

  group('loadHome', () {
    blocTest<HomeCubit, HomeState>(
      'emits [HomeLoading, HomeLoaded] when loadHomeData succeeds',
      build: () {
        when(
          () => mockRepository.loadHomeData(),
        ).thenAnswer((_) async => Result.ok(testEntity));
        return cubit;
      },
      act: (cubit) => cubit.loadHome(),
      expect: () => [
        isA<HomeLoading>(),
        isA<HomeLoaded>()
            .having((s) => s.message, 'message', 'Test message')
            .having((s) => s.items, 'items', ['Item 1', 'Item 2']),
      ],
    );

    blocTest<HomeCubit, HomeState>(
      'emits [HomeLoading, HomeError] when loadHomeData fails',
      build: () {
        when(
          () => mockRepository.loadHomeData(),
        ).thenAnswer((_) async => Result.error(Exception('Network error')));
        return cubit;
      },
      act: (cubit) => cubit.loadHome(),
      expect: () => [
        isA<HomeLoading>(),
        isA<HomeError>().having(
          (s) => s.message,
          'message',
          contains('Erro ao carregar home'),
        ),
      ],
    );
  });

  group('refresh', () {
    blocTest<HomeCubit, HomeState>(
      'emits [HomeLoading, HomeLoaded] when refreshHomeData succeeds',
      build: () {
        when(
          () => mockRepository.refreshHomeData(),
        ).thenAnswer((_) async => Result.ok(testEntity));
        return cubit;
      },
      act: (cubit) => cubit.refresh(),
      expect: () => [
        isA<HomeLoading>(),
        isA<HomeLoaded>()
            .having((s) => s.message, 'message', 'Test message')
            .having((s) => s.items, 'items', ['Item 1', 'Item 2']),
      ],
    );

    blocTest<HomeCubit, HomeState>(
      'emits [HomeLoading, HomeError] when refreshHomeData fails',
      build: () {
        when(
          () => mockRepository.refreshHomeData(),
        ).thenAnswer((_) async => Result.error(Exception('Server error')));
        return cubit;
      },
      act: (cubit) => cubit.refresh(),
      expect: () => [
        isA<HomeLoading>(),
        isA<HomeError>().having(
          (s) => s.message,
          'message',
          contains('Erro ao atualizar home'),
        ),
      ],
    );
  });
}
