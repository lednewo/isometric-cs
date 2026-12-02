# Componentes Complementares do Design System

## Estado Atual

O catálogo atual cobre bem a base do Design System:

- Botões: `AppButton` e `AppIconButton`
- Inputs: `AppTextField`, `AppSegmentedControl`, `AppCheckboxTile` e `AppSwitchTile`
- Feedback: `AppBadge`, `AppStatusBanner`, `AppSnackbar`, `AppDialog`, `AppLoadingIndicator`, `AppEmptyState` e `AppErrorState`
- Layout: `AppCard`, `AppSectionHeader` e `AppSizedBox`

A galeria da Home demonstra esses componentes em `lib/presentation/home/content/home_design_system_gallery.dart`.

## Componentes Prioritários

### Alta Prioridade

#### `AppListTile`

Linha padrão para listas com título, subtítulo, conteúdo leading, conteúdo trailing e ação. É importante para manter o estilo de lista agrupada inspirado no iOS.

#### `AppListSection`

Agrupa `AppListTile` com divisores, padding e raios consistentes. Complementa diretamente o `AppCard`.

#### `AppSearchField`

Campo de busca com ícone, ação para limpar o conteúdo e estados de busca vazia ou sem resultados.

#### `AppSelectField` ou `AppDropdownField`

Campo de seleção com label, hint, erro e estado desabilitado.

#### `AppRadioTile`

Componente de seleção exclusiva para complementar os componentes existentes de checkbox e switch.

#### `AppNavigationBar`

Componente para navegação principal. O tema atual configura `BottomNavigationBarThemeData` em `lib/common/styles/app_theme.dart`, mas ainda não existe um wrapper de navegação no catálogo.

#### `AppBottomSheet`

Wrapper para folhas modais e action sheets, padronizando título, ações, padding e comportamento de abertura e fechamento.

### Média Prioridade

- `AppLinearProgressIndicator` ou `AppProgressBar`
- `AppSkeleton` ou `AppShimmer`
- `AppRefreshIndicator`
- `AppFilterChip` ou `AppChipGroup`
- `AppExpansionTile`
- `AppAvatar`
- `AppDatePickerField`
- `AppSlider`
- `AppTabBar`

## Estados que Devem ser Demonstrados

Antes de ampliar muito o catálogo, a galeria deveria demonstrar os principais estados dos componentes existentes:

- `AppTextField` com erro, senha, estado desabilitado e múltiplas linhas
- Botões desabilitados, com ícone e em loading
- `AppIconButton` desabilitado
- Checkbox e switch desabilitados
- Badges em todas as variantes
- Cards clicáveis e não clicáveis
- Dialog informativo e destrutivo
- Loading com e sem mensagem
- Empty state e error state com ação

## Ajustes de Consistência

- `AppStatusBanner` usa `BorderRadius.circular(14)` diretamente em `lib/common/widgets/feedback/app_status_banner.dart`. Deve utilizar `AppRadius.allLg` para consumir o token centralizado.
- O flow `docs/flow/design-system-theme.md` menciona `AppGap`, mas o código atual utiliza `AppSizedBox`.
- `AppDurations` e `AppShadows` existem como tokens, mas ainda não possuem consumidores no código.
- O flow do Design System precisa ser atualizado para refletir os componentes adicionados desde sua última geração.

## Ordem Recomendada

Para a próxima evolução do catálogo, a ordem sugerida é:

1. `AppListTile`
2. `AppListSection`
3. `AppSearchField`
4. `AppSelectField`
5. `AppRadioTile`
6. `AppNavigationBar`
7. `AppBottomSheet`
8. `AppSkeleton`

Esses componentes ampliam a cobertura de navegação, listas, formulários, seleção, overlays e carregamento sem duplicar os componentes já existentes.

## Contexto da Home

A Home atualmente funciona como uma galeria do Design System através de `HomeDesignSystemGallery`, em vez de representar uma tela de produto completa. Essa galeria pode ser usada como área de demonstração e validação dos novos componentes.
