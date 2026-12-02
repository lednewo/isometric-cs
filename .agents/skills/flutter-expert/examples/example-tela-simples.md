# Exemplo: Tela Simples (sem API)

Cenário: tela de contador sem fonte de dados externa.

**Referências**: `view.md`, `view-model.md`, `di.md`, `navigation.md`

---

## Estrutura de Arquivos

```
lib/presentation/counter/
├── view/counter_view.dart
├── view_model/counter_cubit.dart
└── view_model/counter_state.dart
```

Sem Entity, Repository, Model ou DataSource: a feature não fala com API nem com banco.

---

## 1. State

```dart
// lib/presentation/counter/view_model/counter_state.dart
import 'package:flutter/foundation.dart';

@immutable
sealed class CounterState {
  const CounterState();

  @override
  String toString();
}

class CounterInitial extends CounterState {
  const CounterInitial();

  @override
  String toString() => 'CounterInitial';
}

class CounterLoaded extends CounterState {
  const CounterLoaded({required this.count});

  final int count;

  @override
  String toString() => 'CounterLoaded(count: $count)';
}
```

---

## 2. Cubit

```dart
// lib/presentation/counter/view_model/counter_cubit.dart
import 'package:isometric_cs/presentation/counter/view_model/counter_state.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class CounterCubit extends Cubit<CounterState> {
  CounterCubit() : super(const CounterInitial());

  void increment() => emit(CounterLoaded(count: _count + 1));
  void decrement() => emit(CounterLoaded(count: _count - 1));

  /// O Cubit é a fonte da verdade: lê o valor do próprio estado em vez de
  /// recebê-lo da View.
  int get _count => switch (state) {
    CounterLoaded(:final count) => count,
    CounterInitial() => 0,
  };
}
```

---

## 3. View

```dart
// lib/presentation/counter/view/counter_view.dart
import 'dart:async';

import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/counter/view_model/counter_cubit.dart';
import 'package:isometric_cs/presentation/counter/view_model/counter_state.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

class CounterView extends StatefulWidget {
  const CounterView({super.key});

  @override
  State<CounterView> createState() => _CounterViewState();
}

class _CounterViewState extends State<CounterView> {
  final CounterCubit _cubit = AppInjector.inject.get<CounterCubit>();

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;

    return Scaffold(
      appBar: AppBar(title: Text(l10n.counterTitle)),
      body: SafeArea(
        top: false,
        // Só este BlocBuilder usa o Cubit → `bloc:` direto, sem BlocProvider.
        child: BlocBuilder<CounterCubit, CounterState>(
          bloc: _cubit,
          builder: (context, state) {
            if (state is CounterLoaded) {
              return Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      '${state.count}',
                      style: Theme.of(context).textTheme.displayLarge,
                    ),
                    const SizedBox(height: 24),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          icon: const Icon(Icons.remove),
                          tooltip: l10n.decrementTooltip,
                          onPressed: _cubit.decrement,
                        ),
                        const SizedBox(width: 16),
                        IconButton(
                          icon: const Icon(Icons.add),
                          tooltip: l10n.incrementTooltip,
                          onPressed: _cubit.increment,
                        ),
                      ],
                    ),
                  ],
                ),
              );
            }
            // CounterInitial e estados futuros: branch padrão
            return Center(
              child: FilledButton(
                onPressed: _cubit.increment,
                child: Text(l10n.startButton),
              ),
            );
          },
        ),
      ),
    );
  }

  @override
  void dispose() {
    unawaited(_cubit.close());
    super.dispose();
  }
}
```

Pontos de atenção:

- `bloc: _cubit` direto no `BlocBuilder`, porque nenhum widget extraído precisa do Cubit. Se um arquivo de
  `content/` passar a chamar `context.read<CounterCubit>()`, troque por `BlocProvider.value` (ver `view.md`).
- `onPressed: _cubit.increment` é tearoff: o método não recebe argumento, então não precisa de closure.
- Botões só com ícone levam `tooltip` — é o rótulo lido por leitores de tela.

---

## 4. Rota

```dart
// lib/config/routes/app_routes.dart
static const String counter = '/counter';

// lib/config/routes/app_router.dart
GoRoute(
  path: AppRoutes.counter,
  builder: (context, state) => const CounterView(),
),
```

---

## 5. DI

```dart
// lib/config/inject/app_injector.dart — seção 6 (Cubits)
inject.registerFactory<CounterCubit>(CounterCubit.new);
```

---

## 6. Chaves de l10n usadas

`counterTitle`, `startButton`, `incrementTooltip`, `decrementTooltip`.

---

## Checklist

- [x] State: `sealed class` + `@immutable` + `const` + `toString()` legível
- [x] Cubit: estende `Cubit<CounterState>`, estado inicial no construtor, lê o valor do próprio estado
- [x] View: `StatefulWidget`, Cubit tipado via `AppInjector`, `SafeArea`, `unawaited(_cubit.close())` no `dispose()`
- [x] Rota: constante em `app_routes.dart` + `GoRoute` em `app_router.dart`
- [x] DI: `registerFactory` para o Cubit
- [x] Textos e tooltips via `context.l10n`
