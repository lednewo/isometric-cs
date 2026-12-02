# Widget Previewer — Flutter 3.47+

O Widget Previewer permite que o usuário inspecione componentes isolados sem iniciar o app completo. Use-o
para widgets em `presentation/<feature>/widgets/`, `presentation/<feature>/content/` e `common/widgets/`.
Ele complementa, não substitui, widget tests e golden tests.

> A API de `package:flutter/widget_previews.dart` ainda é marcada no SDK como sujeita a mudança. Se um
> parâmetro abaixo não existir na versão do projeto, abra
> `<flutter>/packages/flutter/lib/src/widget_previews/widget_previews.dart` e ajuste — não adivinhe.

## Como o previewer monta o widget

O previewer já fornece o ambiente de app (tema, `MediaQuery`, direção de texto). O preview devolve **o widget
em si** e configura o ambiente pelos parâmetros da anotação — não embrulhe em `MaterialApp`.

| Parâmetro de `@Preview` | Para quê |
|---|---|
| `name`, `group` | Rótulo e agrupamento na galeria |
| `size` | Constraints artificiais (`Size(320, 120)`; `Size.fromWidth(360)` deixa a altura livre) |
| `textScaleFactor` | Fonte ampliada |
| `brightness` | Tema claro/escuro inicial |
| `localizations` | Delegates e locales — **obrigatório** para widget que usa `context.l10n` |
| `wrapper` | Scaffolding que o widget espera do pai (`Material`, `BlocProvider` com fake, padding) |
| `theme` | Tema Material/Cupertino do app |

Todo valor passado à anotação precisa ser **constante**, e callbacks (`localizations`, `wrapper`, `theme`)
precisam ser funções **públicas** top-level ou estáticas — função privada (`_wrapper`) não é aceita.

## Preview mínimo

Crie um arquivo `<widget>_preview.dart` ao lado do widget. A função anotada precisa ser pública, top-level
(ou estática) e retornar `Widget` ou `WidgetBuilder`:

```dart
// lib/presentation/products/widgets/product_list_item_preview.dart
import 'package:isometric_cs/domain/entities/product_entity.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/products/widgets/product_list_item.dart';
import 'package:flutter/material.dart';
import 'package:flutter/widget_previews.dart';

// Dado determinístico, declarado no próprio preview — não em produção.
const _sample = ProductEntity(
  id: '1',
  name: 'Café especial 250 g',
  price: 39.9,
  imageUrl: '',
);

/// Entrega o `context.l10n` ao preview. Precisa ser função pública e
/// top-level: a anotação só aceita referências constantes.
PreviewLocalizationsData previewLocalizations() =>
    const PreviewLocalizationsData(
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
    );

/// Scaffolding que o widget espera do pai (aqui, um Material para o ListTile).
Widget previewSurface(Widget child) => Material(child: child);

@Preview(
  name: 'ProductListItem — padrão',
  group: 'Products',
  localizations: previewLocalizations,
  wrapper: previewSurface,
)
@Preview(
  name: 'ProductListItem — escuro, fonte 2×, tela estreita',
  group: 'Products',
  brightness: Brightness.dark,
  textScaleFactor: 2,
  size: Size(320, 120),
  localizations: previewLocalizations,
  wrapper: previewSurface,
)
Widget productListItemPreview() =>
    ProductListItem(product: _sample, onDelete: () {});

@Preview(
  name: 'ProductListItem — exclusão desabilitada',
  group: 'Products',
  localizations: previewLocalizations,
  wrapper: previewSurface,
)
Widget productListItemDisabledPreview() =>
    const ProductListItem(product: _sample, onDelete: null);
```

Várias anotações sobre a mesma função geram um preview para cada configuração — é a forma barata de cobrir
claro/escuro e fonte ampliada sem repetir o corpo.

Quando mais de um arquivo de preview precisar dos mesmos `previewLocalizations`/`previewSurface`, mova-os
para `lib/common/widgets/preview_support.dart` em vez de duplicar.

## Restrições

- Não dependa de `dart:io`, de plugins nativos, de serviços reais nem do `AppInjector` — o previewer não
  executa o bootstrap do app.
- Widget de `content/` que chama `context.read<XCubit>()` precisa de um Cubit no `wrapper`: forneça um fake
  com estado fixo via `BlocProvider`, não o Cubit real.
- Use dados determinísticos; nada de `DateTime.now()` ou valores aleatórios.
- Para assets, use caminhos que o pacote resolve; não leia arquivos do dispositivo.

## Estados que merecem preview

Crie uma função separada para cada estado que muda layout ou acessibilidade:

- padrão/carregado;
- vazio;
- erro com ação de retry;
- loading;
- desabilitado ou em andamento, quando o widget tem essa variação;
- dark mode e texto ampliado quando o componente for sensível a tema ou escala.

Para layouts adaptativos, declare previews compact e expanded com `size`, por exemplo `Size(360, 800)` e
`Size(1200, 800)`. Para `CustomPaint`, use uma dimensão próxima do canvas real e inclua os limites 0%, 50%
e 100% quando houver progresso.

## Workflow

- [ ] O widget extraído tem dados de exemplo determinísticos, declarados no arquivo de preview.
- [ ] Há preview do estado padrão e dos estados que mudam o layout.
- [ ] Widget que usa `context.l10n` recebe `localizations:`.
- [ ] O preview não faz I/O, não usa `dart:io` e não depende de backend nem do `AppInjector`.
- [ ] `flutter analyze` passa com os arquivos de preview incluídos.
- [ ] O widget ainda tem widget test/golden quando o comportamento ou aparência for importante.
- [ ] O usuário executa `flutter widget-preview start` e revisa visualmente os estados — o agente não inicia o previewer.

Se o projeto estiver em versão anterior à do Widget Previewer, mantenha o widget test/golden e não crie os
arquivos de preview: o import `package:flutter/widget_previews.dart` não existe nessas versões.
