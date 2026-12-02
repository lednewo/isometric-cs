# Sugestões de Flows a Documentar

> Gerado em 2026-06-23. Execute `/flow <nome>` para criar qualquer um destes flows.

## Flows Sugeridos

### Splash
**Arquivo a criar:** `flow/splash.md`
**Resumo:** Documenta o fluxo de inicialização do app — gatilho em `SplashView.initState` (postFrameCallback) → `SplashCubit.initialize()` emite Loading e, após delay, Loaded → `BlocConsumer` escuta `SplashLoaded` e redireciona para `/home` via `context.go`.

---

### Home
**Arquivo a criar:** `flow/home.md`
**Resumo:** Documenta o carregamento de dados da Home percorrendo todas as camadas — `HomeView.initState` chama `HomeCubit.loadHome()` (emite Loading) → `HomeRepository.loadHomeData()` (try/catch + `Result`) → `HomeRemoteDataSource` (mock/`HttpService`) → `HomeModel.fromJson` → estado `HomeLoaded`/`HomeError` renderizado no `BlocBuilder`.

---

## Já documentados

- `flow/project-structure.md` — Estrutura geral do projeto
</content>
