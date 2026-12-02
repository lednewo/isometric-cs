# Plano: Widgets com estética Liquid Glass (iOS 27 UI Kit)

> **Objetivo:** Adaptar `lib/common/widgets/` e tokens de `lib/common/styles/` à linguagem Liquid Glass do Apple iOS 27 UI Kit, mantendo a API pública atual.
> **Design de origem:** reconstruído a partir do pedido
> **Flows relacionados:** `docs/flow/design-system-theme.md`

## Contexto

O link do usuário é o Apple iOS 27 UI Kit oficial compartilhado pela Apple no Sketch (canvas interno exige login, identificado via metadados oEmbed). A base atual já segue HIG clássica — squircle via `RoundedSuperellipseBorder`, lista agrupada, botão 50pt sem elevação, dialog/sheet adaptativos — mas os 23 componentes de `lib/common/widgets/` ainda são wrappers Material secos: sem blur/refração, sem press com spring, sem haptic, sem tab bar flutuante nem motion tokens consumidos (`AppDurations` e `AppShadows` existem e não têm consumidores).

## Design de Origem

- **Decisão aprovada:** Trazer Liquid Glass (vidro dinâmico com blur + highlight de borda + tint, física de spring, haptics leves, superfícies flutuantes) para o catálogo existente sem quebrar a API pública — mesmos construtores, mesmos parâmetros, textos sempre via l10n no ponto de chamada.
- **Alternativas descartadas:** Reescrever tudo em Cupertino puro — descartado porque quebraria a identidade única Android/iOS e todos os consumidores em `lib/presentation/`; Trocar para pacote `liquid_glass` de terceiros — descartado para não criar dependência externa em design system base (efeito será `BackdropFilter` + `BoxDecoration` próprios).
- **Tipo de mudança:** UI-only

## Arquitetura / Escopo

| Arquivo | Ação | Responsabilidade |
|---------|------|-----------------|
| `lib/common/styles/app_durations.dart` | editar | Trocar curvas genéricas por spring iOS (`easeOutCubic`/`easeOutBack`-like) + durações press 150ms / morfológicas 300-500ms |
| `lib/common/styles/app_glass.dart` | criar | Tokens Liquid Glass: blur sigma, tint claro/escuro, highlight de borda, raios flutuantes |
| `lib/common/widgets/feedback/app_pressable.dart` | criar | Wrapper `AnimatedScale` + `HapticFeedback.lightImpact` reutilizado por botões/cards/tiles |
| `lib/common/widgets/buttons/app_button.dart` | editar | Press scale + haptic, manter 5 variantes e `isLoading` que anula `onPressed` |
| `lib/common/widgets/buttons/app_icon_button.dart` | editar | Variantes plain/filled/tonal com press scale + hit target 44x44 |
| `lib/common/widgets/feedback/app_badge.dart` | editar | Badge tinted com containers de status, sem mudança de API |
| `lib/common/widgets/feedback/app_status_banner.dart` | editar | Banner com ícone SF-like + container colors, entrada animada |
| `lib/common/widgets/feedback/app_loading_indicator.dart` | editar | Manter `CircularProgressIndicator.adaptive`, padronizar mensagem + spacing |
| `lib/common/widgets/feedback/app_empty_state.dart` | editar | Ícone muted + hierarquia Title/Body + ação ghost, entrada em fade |
| `lib/common/widgets/feedback/app_error_state.dart` | editar | Mesmo padrão do empty, ícone em `scheme.error`, retry outline |
| `lib/common/widgets/inputs/app_text_field.dart` | editar | Foco animado (borda 1.5px primary), manter label/error/toggle senha/tooltips/autofill |
| `lib/common/widgets/inputs/app_search_field.dart` | editar | Comportamento `CupertinoSearchTextField`: pill, ícone search, clear com fade |
| `lib/common/widgets/inputs/app_select_field.dart` | editar | Chevron iOS + sheet de opções, manter `AppSelectOption`, label/hint/error/disabled |
| `lib/common/widgets/inputs/app_segmented_control.dart` | editar | Estilo segmented iOS (fundo grouped + thumb deslizante), manter `segments`/`selectedIndex`/`onChanged` |
| `lib/common/widgets/inputs/app_switch_tile.dart` | editar | `Switch.adaptive` com tint iOS, toque na linha inteira |
| `lib/common/widgets/inputs/app_checkbox_tile.dart` | editar | Checkmark iOS trailing, toque na linha inteira |
| `lib/common/widgets/inputs/app_radio_tile.dart` | editar | Checkmark iOS trailing dentro de `RadioGroup`, sem `RadioListTile` Material chapado |
| `lib/common/widgets/layout/app_card.dart` | editar | Manter padding/`onTap` com ripple → trocar por press scale + variante glass opcional |
| `lib/common/widgets/layout/app_list_section.dart` | editar | Grupo insetado com `RoundedSuperellipseBorder` (hoje é `RoundedRectangleBorder`) + divider hairline inset |
| `lib/common/widgets/layout/app_list_tile.dart` | editar | Chevron `chevron.right` quando `onTap`, leading em squircle, trailing preservado |
| `lib/common/widgets/layout/app_section_header.dart` | editar | Título Title3 + subtítulo Footnote muted + ação plain, alinhado a Large Title |
| `lib/common/widgets/navigation/app_navigation_bar.dart` | editar | Tab bar flutuante com blur (`BackdropFilter` + `AppGlass`) + scroll-edge effect, manter `AppNavigationDestination`/`currentIndex` |
| `lib/common/widgets/navigation/app_bottom_sheet.dart` | editar | Sheet com detents, drag handle, spring de entrada/saída, manter `show`/`showActionSheet` e `AppActionSheetAction` |
| `lib/common/widgets/feedback/app_dialog.dart` | editar | Manter `showConfirmation`/`showInfo` adaptativos, adicionar blur de fundo + spring |
| `lib/common/widgets/feedback/app_snackbar.dart` | editar | Toast flutuante estilo iOS (glass escuro, pill, topo/bottom) mantendo `showSuccess`/`showError`/`showWarning`/`showInfo` |
| `lib/common/styles/app_theme.dart` | editar | Registrar `AppGlass` no tema, ajustar `BottomNavigationBarTheme`/`SnackBarTheme`/`DialogTheme` para blur e squircles |

## Fases

### Fase 1 — Tokens de motion e glass

- [x] Editar `lib/common/styles/app_durations.dart`: definir `press` 150ms, `morph` 300ms, `reveal` 500ms com `curvePress = Curves.easeOutCubic`, `curveSpring` documentada como spring iOS
- [x] Criar `lib/common/styles/app_glass.dart`: `blurSigma` (~20), `tintLight`/`tintDark`, `edgeHighlight` (branco 40% topo), `glassBorder` e helper `decorationOf(context, {tinted})`
- [x] Criar `lib/common/widgets/feedback/app_pressable.dart`: `AppPressable` com `AnimatedScale(scale 0.97 no press)` + `HapticFeedback.lightImpact()` + `Semantics` de botão
- [x] Editar `lib/common/styles/app_theme.dart`: expor `AppGlass` via `extensions` claro/escuro (mesmo padrão de `AppStatusColors`)
- [x] Verificação: `flutter analyze` limpo e `AppGlass.decorationOf` + `AppPressable` resolvidos por import em arquivo temporário (sem subir app)

### Fase 2 — Botões e feedback inline

- [x] Editar `lib/common/widgets/buttons/app_button.dart`: embrulhar conteúdo em `AppPressable`, manter primary/secondary/outline/ghost/destructive, loading com spinner e `onPressed` anulado
- [x] Editar `lib/common/widgets/buttons/app_icon_button.dart`: aplicar `AppPressable`, garantir constraints mínimas 44x44, manter plain/filled/tonal + `tooltip`
- [x] Editar `lib/common/widgets/feedback/app_badge.dart`: manter 6 variantes, trocar `allXl` por squircle `shapeXl` onde a API permitir
- [x] Editar `lib/common/widgets/feedback/app_status_banner.dart`: manter 4 variantes + `icon` override, adicionar `AnimatedOpacity` de entrada com `AppDurations.morph`
- [x] Editar `lib/common/widgets/feedback/app_loading_indicator.dart`: manter `CircularProgressIndicator.adaptive` + `message` opcional via l10n
- [x] Editar `lib/common/widgets/feedback/app_empty_state.dart` e `lib/common/widgets/feedback/app_error_state.dart`: manter asserts de ação casada, padronizar ícone 64 + fade de entrada
- [x] Verificação: `flutter analyze` limpo + `grep -rn "AppPressable" lib/common/widgets/buttons lib/common/widgets/feedback` retorna os 2 botões

### Fase 3 — Inputs estilo iOS

- [x] Editar `lib/common/widgets/inputs/app_text_field.dart`: animar borda de foco (1.5px `scheme.primary`) com `AppDurations.press`, manter label/error/`obscureText`/autofill/tooltips
- [x] Editar `lib/common/widgets/inputs/app_search_field.dart`: formato pill com ícone search + botão clear com `AnimatedOpacity`, manter `controller`/`hint`/`showNoResults`/`noResultsMessage`/`clearTooltip` e asserts
- [x] Editar `lib/common/widgets/inputs/app_select_field.dart`: adicionar chevron `chevron.down` trailing + abertura em sheet, manter `AppSelectOption`/`value`/`label`/`hint`/`errorText`/`enabled`
- [x] Editar `lib/common/widgets/inputs/app_segmented_control.dart`: fundo `surfaceContainerHighest` pill + thumb animado com `AnimatedAlign`, manter `segments`/`selectedIndex`/`onChanged` e asserts
- [x] Editar `lib/common/widgets/inputs/app_switch_tile.dart`, `app_checkbox_tile.dart`, `app_radio_tile.dart`: controle trailing iOS, linha inteira tocável via `AppPressable`/`InkWell`, manter `title`/`subtitle`/`value`/`onChanged`
- [x] Verificação: `flutter analyze` limpo + conferir que nenhum input fixa string visível (grep por `Text("` nesses 7 arquivos retorna vazio)

### Fase 4 — Layout agrupado, navegação e overlays

- [x] Editar `lib/common/widgets/layout/app_card.dart`: manter `child`/`onTap`/`padding`, trocar `InkWell` por `AppPressable`, adicionar flag `glass: false` default para variante Liquid Glass opt-in
- [x] Editar `lib/common/widgets/layout/app_list_section.dart`: trocar `RoundedRectangleBorder` por `RoundedSuperellipseBorder` (`AppRadius.shapeLg`), manter `children`/`showDividers`/`margin` e divider hairline com indent
- [x] Editar `lib/common/widgets/layout/app_list_tile.dart`: exibir chevron iOS quando `onTap != null` e `trailing == null`, manter `title`/`subtitle`/`leading`/`trailing`/`enabled`
- [x] Editar `lib/common/widgets/layout/app_section_header.dart`: manter `title`/`subtitle`/`actionLabel`/`onAction` com asserts, aplicar Title3 + Footnote muted
- [x] Editar `lib/common/widgets/navigation/app_navigation_bar.dart`: tab bar flutuante com `ClipRSuperellipse` + `BackdropFilter` (`AppGlass.blurSigma`) + borda highlight, manter `AppNavigationDestination`/`currentIndex`/`onDestinationSelected`
- [x] Editar `lib/common/widgets/navigation/app_bottom_sheet.dart`: manter a abertura padrão do Material (sem animação customizada), preservando `show`/`showActionSheet`/`AppActionSheetAction` e branch Cupertino no iOS/macOS
- [x] Editar `lib/common/widgets/feedback/app_dialog.dart` e `lib/common/widgets/feedback/app_snackbar.dart`: dialog com blur de barreira, snackbar como toast sólido (floating, pill, `inverseSurface`), mantendo `showConfirmation`/`showInfo` e `showSuccess`/`showError`/`showWarning`/`showInfo`
- [x] Verificação: `flutter analyze` limpo + `flutter build bundle --release` (ou `flutter build apk --debug` se bundle indisponível) sem erros — sem subir emulador

### Fase 5 — Testes de componente (após a UI existir)

- [x] Criar `test/common/widgets/app_button_test.dart`: renderiza label, mostra spinner com `isLoading:true`, dispara `onPressed` no tap
- [x] Criar `test/common/widgets/app_search_field_test.dart`: digitar texto exibe clear, tap no clear limpa e chama `onChanged('')`
- [x] Criar `test/common/widgets/app_list_section_test.dart`: renderiza N `AppListTile`, exibe N-1 dividers com `showDividers:true` e zero com `false`
- [x] Criar `test/common/widgets/app_select_field_test.dart`: exibe hint vazio, seleciona opção e chama `onChanged` com valor
- [x] Verificação: `flutter test test/common/widgets` passa sem subir app/emulador/device

### Fase 6 — Atualizar flow do design system

- [x] Editar `docs/flow/design-system-theme.md`: atualizar `Arquivos Envolvidos` com `app_glass.dart` + `app_pressable.dart`, reescrever passos 9-11 (motion agora consumido, glass novo) e regra "Fidelidade HIG" para "Fidelidade Liquid Glass"
- [x] Atualizar cabeçalho do flow (`source_commit` com hash atual, `verified_at` com data atual, `related_plans: [docs/plan/liquid-glass-widgets.md]`)
- [x] Verificação: `git status --short docs/flow/design-system-theme.md` mostra edição e `grep -c "Liquid Glass" docs/flow/design-system-theme.md` >= 3

## Critérios de Sucesso

- [ ] Tab bar, sheets e dialog com blur + highlight visíveis em iOS e Android (identidade única)
- [x] Press em botões/cards/tiles com scale 0.97 + haptic leve, sem ripple Material chapado
- [x] API pública dos 23 componentes preservada (nenhum consumidor de `lib/presentation/` quebrado)
- [x] Build sem erros
- [x] Testes de componente/widget passando no harness
- [ ] _(manual — feito pelo usuário)_ Validação funcional no app: comparar telas com o iOS 27 UI Kit do Sketch

## Registro de Execução

- **Verificações:** `flutter analyze` sem issues nos arquivos do plano (restam 4 infos pré-existentes em `bootstrap.dart`/`purchase_cubit.dart`); `flutter test` 57/57; `flutter build bundle --release -t lib/main_production.dart` exit 0 (o projeto não tem `lib/main.dart`, usa flavors).
- **Correções pós-revisão independente (rubrica 7/10 → corrigida):** `AppPressable` agora usa `HitTestBehavior.opaque` no modo interativo (linha/card/nav inteiros tocáveis) e só haptiza em press confirmado (pointer-up sem deslocamento no modo feedback puro); `AppGlass` ganhou o token `foreground` (snackbar sem `Colors.white` hardcoded); `AppTextField` acende o anel de erro quando o `validator` falha; destinos da `AppNavigationBar` expõem `Semantics(selected:)`; documentado o contrato de largura do `AppSegmentedControl` e a restrição de `value` nulo no `AppSelectField`.
- **Evidência extra:** `test/common/widgets/app_pressable_test.dart` cobre área vazia tocável, escala 0.97, estado desabilitado e haptic (confirmado vs. rolagem).
- **Ajuste pós-conclusão (pedido do usuário):** `AppSnackbar` sem efeito vidro — toast sólido em `scheme.inverseSurface`/`onInverseSurface`, mantendo floating/pill/ícone; `AppGlass` voltou aos quatro tokens do plano (override `glass` e `foreground` removidos) e o flow foi realinhado.
- **Ajuste pós-conclusão (pedido do usuário):** `AppBottomSheet`/action sheets sem animação customizada — o `sheetAnimationStyle` foi removido e a abertura volta ao padrão do Material; o spring permanece apenas na escala do `AppPressable` e no dialog.

## Riscos e Mitigações

| Risco | Probabilidade | Mitigação |
|-------|--------------|-----------|
| Blur (`BackdropFilter`) pesado em Android low-end | Média | Blur só em superfícies flutuantes (nav/sheet/toast/dialog), nunca em lista inteira; sigma fixo em token para ajuste único |
| `RoundedSuperellipseBorder` indisponível no Flutter pinado | Baixa | Projeto usa Flutter ^3.35 (requer ≥3.32); se CI pinar versão antiga, fallback para `RoundedRectangleBorder` no mesmo arquivo |
| Quebra de consumidores em `login`/`home`/`splash` | Média | Manter construtores e asserts; `glass` opt-in com default `false`; rodar `flutter analyze` a cada fase |
| Haptic em excesso irritar usuário | Baixa | Só `lightImpact` em press confirmado — `onTapDown` após arena/deadline no modo interativo e pointer-up sem deslocamento no feedback puro; nunca no pointer-down de rolagem nem em hover |

## Rollback

Reverter commits do plano na ordem inversa (`git revert`). Como a API pública é preservada e `glass` é opt-in, o rollback parcial por arquivo também é seguro (ex.: reverter só `app_navigation_bar.dart` mantém o resto Liquid Glass).
