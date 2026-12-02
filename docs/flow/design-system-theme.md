---
generated_at: 2026-07-13
source_commit: 61fbb47
source_state: dirty
verified_at: 2026-09-09
status: current
related_plans: [docs/plan/liquid-glass-widgets.md]
---

# Flow: Design System & Tema (`lib/common/styles/` + `lib/common/widgets/`)

> **Resumo:** Os tokens de design (cor, espaçamento, raio, tipografia, movimento, sombra, status e vidro) definidos em `lib/common/styles/` seguem a linguagem Liquid Glass da Apple (cores de sistema iOS, escala tipográfica HIG, cantos contínuos "squircle", blur com highlight de borda, física de spring e haptics leves) e são combinados em `AppTheme` como `ThemeData` claro/escuro no `MaterialApp.router`; a árvore de widgets herda estilo via `Theme.of(context)` e consome o catálogo de componentes padronizados de `lib/common/widgets/` (botões, inputs, feedback, layout e navegação).

## Visão Geral

O app não define estilos widget a widget; ele centraliza tokens de design em classes de constantes dentro de `lib/common/styles/` — `AppColors`, `AppSpacing`, `AppRadius`, `AppTextStyles`, e agora também `AppDurations` (durações e curvas de animação, incluindo as curvas de press/spring do iOS), `AppShadows` (níveis de sombra para uso fora dos componentes Material), `AppStatusColors` (cores de status como `ThemeExtension`) e `AppGlass` (tokens Liquid Glass — sigma de blur, tint, highlight de borda e decoração pronta, também como `ThemeExtension`). As classes de valores brutos não têm dependência entre si; `AppStatusColors` referencia `AppColors` para os valores-base de `success`/`warning`/`info` e define os pares `on*`/`*Container` para claro e escuro; `AppGlass` referencia `AppRadius`/`AppShadows` para montar a decoração das superfícies flutuantes.

A identidade visual segue as Human Interface Guidelines da Apple aplicadas igualmente nas duas plataformas: a cor-assinatura é o `systemBlue` do iOS (`primary500 #007AFF`, `#0A84FF` no escuro), os neutros vêm da escala `systemGray` com fundos agrupados (`#F2F2F7` claro, preto + `#1C1C1E` escuro), a escala tipográfica mapeia Large Title…Caption nos nomes Material 3 (com tracking HIG), os raios usam valores iOS (8/10/14/20) com `RoundedSuperellipseBorder` (canto contínuo "squircle") nos `shape*` de `AppRadius`, e as cores de status são as system colors (`systemGreen`/`systemOrange`/`systemRed`). Sobre essa base, a linguagem Liquid Glass adiciona superfícies de vidro com `BackdropFilter` + highlight de borda (`AppGlass`), press com escala e haptic (`AppPressable`) e transições animadas — spring no dialog; sheets abrem com a animação padrão do Material — sempre em superfícies flutuantes, nunca em listas inteiras.

`AppTheme` (`app_theme.dart`) é a camada que transforma esses tokens em `ThemeData` do Flutter. Ela expõe dois `ThemeData` estáticos e prontos — `lightTheme` e `darkTheme` — construídos pelo método privado `_build`, que recebe brightness e as cores semânticas (`scaffold`, `textColor`, `mutedText`, `error`) já resolvidas a partir de `AppColors`. Dentro de `_build`, um `ColorScheme.fromSeed` é gerado a partir de `AppColors.primary500` e do `error` semântico, e um `copyWith` fixa as cores-chave (`primary`, containers, `surface`, `surfaceContainerHighest`, `outline`) nos valores exatos do iOS para o algoritmo tonal do M3 não desviar; o `TextTheme` é montado por `AppTextStyles.themeOf`, e o preset de `AppStatusColors` correspondente ao brightness (`light` ou `dark`) é registrado em `ThemeData.extensions`. A partir desse `scheme` e `textTheme`, `_build` configura também os temas de componentes: botões de 50pt sem elevação com squircle (`ElevatedButton` = filled do iOS, `FilledButton` = tinted com fundo primário a 15%, `TextButton` = plain com 17pt regular), app bar com título 17pt semibold centralizado, card estilo lista agrupada (sem borda nem elevação), inputs preenchidos e divisor hairline de 0.5pt.

O ponto de consumo é `lib/app.dart`: o widget raiz `App` passa `AppTheme.lightTheme` e `AppTheme.darkTheme` diretamente para `MaterialApp.router` (`theme:` e `darkTheme:`). O Flutter escolhe automaticamente qual dos dois aplicar de acordo com o brightness do sistema. A partir daí, qualquer widget da árvore acessa o resultado via `Theme.of(context).colorScheme`, `Theme.of(context).textTheme` ou `AppStatusColors.of(context)`.

Sobre os temas e tokens existe um catálogo de componentes padronizados em `lib/common/widgets/`, organizado por categoria: `buttons/` (`AppButton` com variantes primary/secondary/outline/ghost/destructive, ícone opcional e estado de loading; `AppIconButton` plain/filled/tonal), `inputs/` (`AppTextField`, `AppSearchField` pill, `AppSelectField` com sheet, `AppSegmentedControl`, `AppSwitchTile`, `AppCheckboxTile`, `AppRadioTile`), `feedback/` (`AppPressable`, `AppDialog`, `AppSnackbar`, `AppLoadingIndicator`, `AppEmptyState`, `AppErrorState`, `AppStatusBanner`, `AppBadge`), `layout/` (`AppSizedBox`, `AppCard` com variante glass opt-in, `AppListSection`, `AppListTile`, `AppSectionHeader`) e `navigation/` (`AppNavigationBar` flutuante com blur, `AppBottomSheet`). Os componentes não fixam cores nem estilos próprios: herdam tudo dos temas de componentes do `AppTheme` e dos tokens, e recebem todos os textos visíveis por parâmetro (o l10n fica no ponto de chamada). `AppPressable` centraliza o feedback de toque (escala 0.97 + `HapticFeedback.lightImpact`, cancelado ao rolar), reutilizado por botões, cards, tiles e destinos da tab bar.

## Passo a Passo

1. **Configuração/Bootstrap** — `lib/app.dart` → `App.build`
   Constrói o `MaterialApp.router`, passando `theme: AppTheme.lightTheme` e `darkTheme: AppTheme.darkTheme`.
2. **Tema** — `lib/common/styles/app_theme.dart` → `AppTheme.lightTheme` / `AppTheme.darkTheme`
   Campos estáticos calculados uma única vez (na primeira leitura), cada um chamando `AppTheme._build` com os parâmetros de brightness e cores semânticas correspondentes.
3. **Tema** — `lib/common/styles/app_theme.dart` → `AppTheme._build`
   Gera o `ColorScheme` via `ColorScheme.fromSeed(seedColor: AppColors.primary500, brightness, error)` seguido de `copyWith` com as cores exatas do iOS, o `TextTheme` via `AppTextStyles.themeOf` e registra `AppStatusColors.light`/`AppStatusColors.dark` e `AppGlass.light`/`AppGlass.dark` em `extensions` conforme o brightness; em seguida monta o `ThemeData` completo, incluindo os temas de `AppBarTheme`, `ElevatedButtonThemeData`, `FilledButtonThemeData`, `OutlinedButtonThemeData`, `TextButtonThemeData`, `FloatingActionButtonThemeData`, `CardThemeData`, `ChipThemeData`, `InputDecorationTheme`, `DividerThemeData`, `DialogThemeData`, `SnackBarThemeData` e `BottomNavigationBarThemeData` (este com fundo transparente para a tab bar de vidro).
4. **Tokens — Cor** — `lib/common/styles/app_colors.dart` → `AppColors`
   Fornece a escala primária derivada do `systemBlue` (`primary50`…`primary900`, assinatura em `primary500 #007AFF`), neutros da escala `systemGray` do iOS (`neutral0`…`neutral900` + `black`), cores de status (system colors: `success #34C759`, `warning #FF9500`, `info #007AFF`, `danger #FF3B30`) e as semânticas `light*`/`dark*` (background agrupado, surface, texto, outline/separador, error) consumidas por `_build`.
5. **Tokens — Status** — `lib/common/styles/app_status_colors.dart` → `AppStatusColors`
   `ThemeExtension` com `success`/`warning`/`info` e os pares `on*`/`*Container`/`on*Container`, em presets `light` e `dark`; acessível nas Views via `AppStatusColors.of(context)` (com fallback para `light` se a extensão não estiver registrada).
6. **Tokens — Espaçamento** — `lib/common/styles/app_spacing.dart` → `AppSpacing`
   Escala de espaçamento em múltiplos de 4 (`xxs` a `xxxxl`), usada em `_build` para paddings de botões, chips, inputs e no `space` do `DividerThemeData`, e nos componentes de `lib/common/widgets/`.
7. **Tokens — Raio** — `lib/common/styles/app_radius.dart` → `AppRadius`
   Valores de raio iOS (`sm` 8 / `md` 10 / `lg` 14 / `xl` 20 / `pill`), `BorderRadius` prontos (`allSm`…`allXl`) e shapes de canto contínuo (`shapeSm`…`shapeXl`, via `RoundedSuperellipseBorder`) usados nos `shape` de botões, card, FAB, superfícies de vidro e snackbar; os `all*` circulares ficam onde a API exige (`OutlineInputBorder`).
8. **Tokens — Tipografia** — `lib/common/styles/app_text_styles.dart` → `AppTextStyles` / `AppTextStyles.themeOf`
   Escala HIG da Apple mapeada nos nomes Material 3 — Large Title 34 (`displayLarge`), Title 1/2/3 (`headlineLarge`/`headlineMedium`/`titleLarge`), Headline 17 semibold (`titleMedium`), Body 17 (`bodyLarge`), Subheadline 15 (`bodyMedium`), Footnote 13 (`bodySmall`), botão 17 semibold (`labelLarge`), Caption 12 (`labelSmall`) — sem cor nem fonte fixas (a fonte do sistema é SF no iOS e Roboto no Android); `themeOf({color, muted})` aplica as cores e retorna o `TextTheme` consumido por `_build`.
9. **Tokens — Movimento** — `lib/common/styles/app_durations.dart` → `AppDurations`
   Durações `press` (150ms), `morph` (300ms) e `reveal` (500ms) — com os aliases `fast`/`medium`/`slow` — e curvas `curve`/`curveEnter`/`curveExit` mais as curvas iOS `curvePress`/`curveSpring`. Já têm consumidores: escala de press do `AppPressable`, borda de foco do `AppTextField`, entrada do `AppStatusBanner`/`AppEmptyState`/`AppErrorState`, thumb do `AppSegmentedControl` e transição do `AppDialog`.
10. **Tokens — Sombra e Vidro** — `lib/common/styles/app_shadows.dart` → `AppShadows` / `lib/common/styles/app_glass.dart` → `AppGlass`
    `AppShadows` fornece níveis de `BoxShadow` (`sm`/`md`/`lg`) usados por `AppGlass.decorationOf` e pelo thumb do segmented. `AppGlass` é um `ThemeExtension` com `blurSigma` (20), `tint`, `edgeHighlight` e `border` nos presets `light`/`dark`, registrado em `extensions`; expõe `of(context)`, `blurFilter` (para `BackdropFilter`) e `decorationOf(context, {tinted})` — esta última uma `ShapeDecoration` com squircle, na mesma geometria do `ClipRSuperellipse` das superfícies, para a borda hairline não ser cortada nas pontas. Consumido por `AppCard(glass: true)`, `AppNavigationBar` e `AppDialog`.
11. **Consumo pela UI** — qualquer widget da árvore → `Theme.of(context)` / `AppStatusColors.of(context)` / `AppGlass.of(context)` / componentes de `lib/common/widgets/`
    Views montam telas com os componentes padronizados (`AppButton`, `AppTextField`, `AppPressable`, `AppCard`, `AppNavigationBar`, `AppBottomSheet`, estados de feedback) ou leem o tema já resolvido, em vez de importar tokens brutos.

### Caminhos alternativos

Não há ramificações de erro ou fallback neste fluxo: os `ThemeData` são `static final`, calculados de forma síncrona e determinística a partir de constantes; não há chamada de rede, I/O ou estado mutável envolvido. Os únicos fallbacks são `AppStatusColors.of` e `AppGlass.of`, que retornam o preset `light` caso a extensão não esteja registrada no tema.

## Arquivos Envolvidos

| Camada | Arquivo | Responsabilidade |
|--------|---------|------------------|
| Configuração / Bootstrap | `lib/app.dart` | Injeta `AppTheme.lightTheme`/`darkTheme` no `MaterialApp.router` |
| Tema | `lib/common/styles/app_theme.dart` | Monta `ThemeData` claro/escuro a partir dos tokens; registra `AppStatusColors` e `AppGlass` como extensions; define temas de componentes |
| Tokens | `lib/common/styles/app_colors.dart` | Paleta primária, neutros, status e cores semânticas claro/escuro |
| Tokens | `lib/common/styles/app_status_colors.dart` | `ThemeExtension` de cores de status (`success`/`warning`/`info` + containers) |
| Tokens | `lib/common/styles/app_spacing.dart` | Escala de espaçamento (múltiplos de 4) |
| Tokens | `lib/common/styles/app_radius.dart` | Raios de canto e `BorderRadius` prontos |
| Tokens | `lib/common/styles/app_text_styles.dart` | Escala tipográfica Material 3 e montagem de `TextTheme` (`themeOf`) |
| Tokens | `lib/common/styles/app_durations.dart` | Durações/curvas de animação, incluindo `press`/`morph`/`reveal` e `curvePress`/`curveSpring` |
| Tokens | `lib/common/styles/app_shadows.dart` | Níveis de sombra/elevação (`BoxShadow`) |
| Tokens | `lib/common/styles/app_glass.dart` | `ThemeExtension` Liquid Glass: blur, tint, highlight, borda e `decorationOf` |
| Componentes | `lib/common/widgets/feedback/app_pressable.dart` | Feedback de toque: escala 0.97 + haptic, cancelado ao rolar; semântica de botão quando interativo |
| Componentes | `lib/common/widgets/buttons/app_button.dart` | Botão com variantes primary/secondary/outline/ghost/destructive, ícone, loading e press scale |
| Componentes | `lib/common/widgets/buttons/app_icon_button.dart` | Ícone plain/filled/tonal com press scale e hit target mínimo de 44x44 |
| Componentes | `lib/common/widgets/inputs/app_text_field.dart` | Campo de texto com label, erro externo, toggle de senha e borda de foco animada |
| Componentes | `lib/common/widgets/inputs/app_search_field.dart` | Busca em pill com clear em fade e estado opcional de sem resultados |
| Componentes | `lib/common/widgets/inputs/app_select_field.dart` | Seleção com chevron e sheet de opções |
| Componentes | `lib/common/widgets/inputs/app_segmented_control.dart` | Segmented iOS com thumb animado por `AnimatedAlign` |
| Componentes | `lib/common/widgets/inputs/app_switch_tile.dart` | Toggle com `Switch.adaptive` e linha inteira tocável |
| Componentes | `lib/common/widgets/inputs/app_checkbox_tile.dart` | Checkbox com checkmark iOS e linha inteira tocável |
| Componentes | `lib/common/widgets/inputs/app_radio_tile.dart` | Rádio com checkmark iOS dentro de `RadioGroup` |
| Componentes | `lib/common/widgets/feedback/app_dialog.dart` | Diálogos adaptativos com blur de barreira e entrada spring |
| Componentes | `lib/common/widgets/feedback/app_snackbar.dart` | Toast flutuante sólido (`inverseSurface`, pill) com ícone de status (`showSuccess`/`showError`/`showWarning`/`showInfo`) |
| Componentes | `lib/common/widgets/feedback/app_status_banner.dart` | Banner de status com ícone e fade de entrada |
| Componentes | `lib/common/widgets/feedback/app_badge.dart` | Badge tinted em squircle com 6 variantes |
| Componentes | `lib/common/widgets/feedback/app_loading_indicator.dart` | Loading centralizado com mensagem opcional |
| Componentes | `lib/common/widgets/feedback/app_empty_state.dart` | Estado vazio com ícone, título, descrição e ação opcionais |
| Componentes | `lib/common/widgets/feedback/app_error_state.dart` | Estado de erro com retry opcional |
| Componentes | `lib/common/widgets/layout/app_sized_box.dart` | Espaçador quadrado baseado em `AppSpacing` (funciona em `Row` e `Column`) |
| Componentes | `lib/common/widgets/layout/app_card.dart` | Card com padding por token, press scale e variante `glass` opt-in |
| Componentes | `lib/common/widgets/layout/app_list_section.dart` | Grupo insetado em squircle com dividers hairline |
| Componentes | `lib/common/widgets/layout/app_list_tile.dart` | Linha de lista com chevron automático quando `onTap` sem `trailing` |
| Componentes | `lib/common/widgets/layout/app_section_header.dart` | Cabeçalho de seção Title3 + subtítulo Footnote muted + ação plain |
| Componentes | `lib/common/widgets/navigation/app_navigation_bar.dart` | Tab bar flutuante Liquid Glass com blur e highlight |
| Componentes | `lib/common/widgets/navigation/app_bottom_sheet.dart` | Sheets/action sheets adaptativos com a abertura padrão do Material |
| Testes | `test/common/widgets/` | Testes de componente de `AppButton`, `AppSearchField`, `AppListSection` e `AppSelectField` |
| Consumo | `lib/presentation/login/view/login_view.dart` | `AppSnackbar` (erro de login e ação indisponível) |
| Consumo | `lib/presentation/login/widgets/login_form.dart` | `AppCard`, `AppTextField`, `AppButton` (primary/outline/ghost), `AppSizedBox`, squircles de `AppRadius` |
| Consumo | `lib/presentation/home/view/home_view.dart` | `AppLoadingIndicator` e `AppErrorState` com retry |
| Consumo | `lib/presentation/home/content/home_loaded_content.dart` | `AppCard`, `AppSizedBox`, squircle de `AppRadius` |
| Consumo | `lib/presentation/home/content/home_design_system_gallery.dart` | Galeria viva de todo o catálogo (botões, inputs, feedback, layout, navegação e vidro) |
| Consumo | `lib/presentation/splash/view/splash_view.dart` | `AppErrorState` |
| Consumo | `lib/presentation/splash/content/splash_loading_content.dart` | `AppSizedBox`, squircle de `AppRadius`, spinner adaptativo |

## Regras de Negócio Relevantes

- **Cor-assinatura via seed + override iOS** — `lib/common/styles/app_theme.dart` (`_build`): o `ColorScheme` é derivado de `AppColors.primary500` via `ColorScheme.fromSeed` e, em seguida, `copyWith` fixa as cores-chave (`primary`, containers, `surface`, `surfaceContainerHighest`, `outline`) nos valores exatos do iOS; cores M3 não sobrescritas continuam vindo do algoritmo tonal.
- **Fidelidade Liquid Glass nos componentes do tema** — `lib/common/styles/app_theme.dart` (`_build`): botões com 50pt de altura (≥ tap target de 44pt do HIG), sem elevação e com squircle; `FilledButton` reproduz o botão *tinted* do iOS (`primary` a 15% de alpha no fundo); `TextButton` é o botão *plain* (17pt regular); divisor hairline de 0.5pt; card de lista agrupada sem borda; `dialogTheme`/`snackBarTheme` com squircle e elevação 0; tab bar com fundo transparente (o vidro é desenhado pelo widget).
- **Vidro só em superfícies flutuantes** — `lib/common/widgets/navigation/app_navigation_bar.dart`, `lib/common/widgets/feedback/app_dialog.dart` e `app_card.dart` (`glass: true`): `BackdropFilter` + `AppGlass.decorationOf` ficam restritos a tab bar, dialog e card opt-in, nunca em listas inteiras nem no snackbar (toast sólido), para limitar o custo do blur em Android low-end.
- **Press com escala e haptic** — `lib/common/widgets/feedback/app_pressable.dart`: `AnimatedScale` 0.97 com `curveSpring` e `HapticFeedback.lightImpact` no press confirmado — em modo interativo no `onTapDown` (após a arena/deadline) e em modo feedback puro no pointer-up sem deslocamento; o press é cancelado quando o dedo anda mais que `kTouchSlop`, então rolagem não deixa o item encolhido nem haptiza. Em modo interativo usa `HitTestBehavior.opaque` para a linha/card inteiro ser tocável e expõe `Semantics(button: true)`; botões usam o wrapper em modo feedback puro para não duplicar o gesto do Material.
- **Diálogos e spinner adaptativos** — `lib/common/widgets/feedback/app_dialog.dart` / `app_loading_indicator.dart`: `AppDialog` usa `showGeneralDialog` com blur de barreira e entrada spring, mantendo `AlertDialog.adaptive` com `CupertinoDialogAction` no iOS/macOS (destrutivo vira `isDestructiveAction`) e `TextButton` nas demais plataformas; `AppLoadingIndicator` usa `CircularProgressIndicator.adaptive`.
- **Cor não fixada na tipografia base** — `lib/common/styles/app_text_styles.dart`: os `TextStyle` da escala não definem `color`; a cor só é aplicada em `themeOf`, evitando que a escala tipográfica fique acoplada a um único tema.
- **Estados desabilitados com opacidade fixa** — `lib/common/styles/app_theme.dart` (`_build`): botões elevados desabilitados usam `scheme.primary.withValues(alpha: 0.4)` como regra fixa de opacidade.
- **Status fora do `ColorScheme` via extension** — `lib/common/styles/app_status_colors.dart`: `success`/`warning`/`info` não existem no `ColorScheme` do Material (que só cobre `error`), então são expostos como `ThemeExtension` registrada por `_build`; o preset correto (claro/escuro) é resolvido pelo tema ativo.
- **Textos sempre por parâmetro** — componentes de `lib/common/widgets/`: nenhum componente contém string visível hardcoded; labels de botão, título de diálogo e mensagens são parâmetros obrigatórios ou opcionais, forçando o l10n para o ponto de chamada.
- **Loading desabilita o toque** — `lib/common/widgets/buttons/app_button.dart`: quando `isLoading` é `true`, `onPressed` é anulado e o conteúdo vira spinner, impedindo toque duplo durante operações assíncronas.
- **Ação casada em estados** — `app_empty_state.dart` / `app_error_state.dart`: `assert` garante que label e callback da ação sejam informados juntos (ambos ou nenhum).

## Observações

- Os arquivos de tokens e todo o catálogo `lib/common/widgets/{buttons,inputs,feedback,layout,navigation}/` seguem sem commit (`source_state: dirty`) — este flow documenta o estado atual do working tree sobre o commit `61fbb47`, incluindo a camada Liquid Glass (`app_glass.dart`, `app_pressable.dart`) e os testes de componente em `test/common/widgets/`.
- `AppDurations` e `AppShadows` passaram a ter consumidores: as durações/curvas alimentam `AppPressable`, foco do `AppTextField`, entradas de estados, segmented, sheets e dialog; as sombras alimentam `AppGlass.decorationOf` e o thumb do segmented.
- `AppSnackbar` foi movida de `lib/common/widgets/app_snackbar.dart` para `lib/common/widgets/feedback/app_snackbar.dart` e deixou de usar `Colors.green`/`Colors.red` fixos — agora usa `AppStatusColors`/`colorScheme.error`. O toast é sólido (`scheme.inverseSurface` + `onInverseSurface`, sem blur) e mantém `floating`, pill e ícone de status. O único ponto de chamada (`login_view.dart`) foi atualizado.
- `ChipThemeData.shape` usa `StadiumBorder()` diretamente, não um dos raios de `AppRadius` — é a única forma no arquivo que não referencia o token de raio central.
- `RoundedSuperellipseBorder` (squircle) requer Flutter ≥ 3.32; o projeto usa 3.44. `InputDecorationTheme` continua com `OutlineInputBorder` circular porque `InputBorder` não suporta superellipse; por isso o `AppTextField` sobrescreve as bordas do decorator e desenha o anel de foco de 1.5px em `AnimatedContainer`.
- A identidade Liquid Glass é aplicada igualmente em iOS e Android (decisão de identidade única, não UI adaptativa por plataforma); os únicos pontos adaptativos são os diálogos, o spinner e os action sheets.
- Todas as telas de `lib/presentation/` (splash, login, home) consomem o catálogo: formulário de login usa `AppTextField` (incluindo o toggle de senha interno, que substituiu o estado local `_obscurePassword` do `LoginForm`), botões via `AppButton`, estados de loading/erro via `AppLoadingIndicator`/`AppErrorState` (com retry na home) e cartões via `AppCard`. Telas novas devem preferir os componentes de `lib/common/widgets/` a montar variantes locais.
- `AppTextField` expõe `autofillHints` e tooltips do toggle de senha (`showPasswordTooltip`/`hidePasswordTooltip`) para preservar autofill e acessibilidade nos formulários.
