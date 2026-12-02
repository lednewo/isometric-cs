# Apple App Store Guidelines — Conformidade

> Leia este arquivo ao preparar um app para submissão na App Store, ao receber rejeição da Apple, ou ao auditar conformidade com as diretrizes Apple.
>
> As diretrizes mudam várias vezes por ano e algumas regras variam por país da loja. Este checklist cobre o
> que mais reprova apps Flutter; antes de afirmar que um item **bloqueia** a submissão, confira o texto
> vigente nos links do final. Numa rejeição, o número da diretriz citado pela Apple manda sobre este arquivo.

Arquivos-chave a inspecionar no projeto:
- `ios/Runner/Info.plist`
- `ios/Runner/PrivacyInfo.xcprivacy`
- `ios/Runner.xcodeproj/project.pbxproj`
- `ios/Podfile` e/ou dependências Swift Package Manager do Runner
- `pubspec.yaml`
- `lib/presentation/**/view/**`
- `lib/common/services/`

---

## 1. Privacidade e Proteção de Dados (Diretriz 5.1)

### 1.1 NSUsageDescription — Chaves obrigatórias no Info.plist

Para cada permissão usada no app, verificar se a chave e descrição existem em `ios/Runner/Info.plist`:

| Permissão | Chave Info.plist | Criticidade |
|---|---|---|
| Câmera | `NSCameraUsageDescription` | 🔴 Bloqueante |
| Galeria (leitura) | `NSPhotoLibraryUsageDescription` | 🔴 Bloqueante |
| Galeria (escrita) | `NSPhotoLibraryAddUsageDescription` | 🔴 Bloqueante |
| Microfone | `NSMicrophoneUsageDescription` | 🔴 Bloqueante |
| Localização (em uso) | `NSLocationWhenInUseUsageDescription` | 🔴 Bloqueante |
| Localização (sempre) | `NSLocationAlwaysAndWhenInUseUsageDescription` | 🔴 Bloqueante |
| Contatos | `NSContactsUsageDescription` | 🔴 Bloqueante |
| Calendário | `NSCalendarsUsageDescription` | 🔴 Bloqueante |
| Lembretes | `NSRemindersUsageDescription` | 🔴 Bloqueante |
| Bluetooth | `NSBluetoothAlwaysUsageDescription` | 🔴 Bloqueante |
| Face ID / Touch ID | `NSFaceIDUsageDescription` | 🔴 Bloqueante |
| Rastreamento / ATT | `NSUserTrackingUsageDescription` | 🔴 Bloqueante |
| Saúde (leitura) | `NSHealthShareUsageDescription` | 🔴 Bloqueante |
| Saúde (escrita) | `NSHealthUpdateUsageDescription` | 🔴 Bloqueante |
| Movimento / Pedômetro | `NSMotionUsageDescription` | 🔴 Bloqueante |
| Siri | `NSSiriUsageDescription` | 🔴 Bloqueante |
| Reconhecimento de fala | `NSSpeechRecognitionUsageDescription` | 🔴 Bloqueante |
| Rede local | `NSLocalNetworkUsageDescription` | 🔴 Bloqueante |

**Regras para as descrições:**
- ✅ Explicar claramente o propósito (ex: "Para tirar fotos do seu perfil")
- ✅ Estar no idioma principal do app
- ❌ Não pode ser vazia, genérica ("Necessário para o app") ou conter apenas o nome do app

### 1.2 App Tracking Transparency (ATT) — iOS 14.5+

- [ ] Se o app usa IDFA ou redes de anúncios (AdMob, etc.), solicitar ATT via `AppTrackingTransparency`
- [ ] `NSUserTrackingUsageDescription` presente no `Info.plist`
- [ ] ATT solicitado **antes** de qualquer coleta de dados de rastreamento
- [ ] Se `google_mobile_ads` está no `pubspec.yaml` → ATT é obrigatório

### 1.3 Privacy Manifest (`PrivacyInfo.xcprivacy`)

Obrigatório para quem usa as "required reason APIs" — e `shared_preferences` usa `UserDefaults`, então na
prática todo app deste template precisa do arquivo. Upload sem a declaração é recusado pelo App Store Connect.

- [ ] `ios/Runner/PrivacyInfo.xcprivacy` existe e está incluído no target Runner
- [ ] Cada categoria de API usada tem um motivo aprovado declarado (`NSPrivacyAccessedAPITypes`): UserDefaults, file timestamp, system boot time, disk space
- [ ] Dados coletados declarados (`NSPrivacyCollectedDataTypes`) batem com o que foi respondido em App Privacy no App Store Connect
- [ ] SDKs de terceiros da lista da Apple trazem o próprio manifest e assinatura — mantenha os plugins atualizados

### 1.4 Conta e dados do usuário (Diretriz 5.1.1)

- [ ] App que permite **criar** conta permite **excluir** a conta de dentro do app (5.1.1(v)) — desativar ou "mande um e-mail" não basta
- [ ] Login só é exigido para o que realmente depende de conta; o restante funciona sem cadastro
- [ ] Política de privacidade acessível dentro do app e no App Store Connect

### 1.5 Dados enviados a terceiros, incluindo IA (Diretriz 5.1.2)

- [ ] Se dados pessoais saem do app para um terceiro — incluindo provedor de IA (prompt, foto, áudio, texto do usuário) — o app informa **qual** dado vai **para quem** e pede consentimento explícito antes do primeiro envio
- [ ] O aviso está na tela onde o envio acontece, não só na política de privacidade

---

## 2. Compras e Pagamentos (Diretriz 3.1)

- [ ] Bens e serviços digitais consumidos dentro do app DEVEM usar IAP da Apple
- [ ] Moeda virtual, conteúdo premium, filtros, vidas extras → obrigatoriamente via IAP
- [ ] Preço e duração claramente visíveis na paywall
- [ ] Botão/link para Gerenciar Assinaturas (`itms-apps://apps.apple.com/account/subscriptions`)
- [ ] Trial gratuito com duração indicada explicitamente

**Não precisam de IAP:**
- Bens físicos (e-commerce, delivery)
- Serviços prestados fora do app (Uber, reservas)

**Compra fora do app — depende do país da loja:**
- A regra geral continua sendo: conteúdo digital consumido no app é vendido por IAP.
- Link ou menção a compra externa é permitido em algumas lojas (ex.: EUA e União Europeia têm regras próprias, com entitlements e condições específicas) e proibido em outras. Não afirme "proibido" nem "liberado" sem conferir a diretriz 3.1.1/3.1.3 vigente para as lojas em que o app é distribuído.
- ❌ Em qualquer loja: esconder da revisão um fluxo de pagamento alternativo.

Implementação, restauração de compras e ofertas introdutórias: skill `implement-in-app-purchase`.

---

## 3. Design e Interface (Diretrizes 4.x + HIG)

### 3.1 SafeArea — Suporte a Notch / Dynamic Island

- [ ] Todo conteúdo principal envolto por `SafeArea`
- [ ] Sem texto ou botões cortados pelo notch, Dynamic Island ou home indicator

```dart
// Com AppBar
Scaffold(
  appBar: AppBar(...),
  body: SafeArea(top: false, child: ...),
)

// Sem AppBar / fullscreen
Scaffold(
  body: SafeArea(child: ...),
)
```

### 3.2 Funcionalidade Mínima (Diretriz 4.2)

- [ ] App tem funcionalidade real — não é apenas WebView
- [ ] Sem telas "Em breve" ou features prometidas mas não implementadas no build de produção
- [ ] Sem conteúdo placeholder (Lorem ipsum, imagens genéricas)
- [ ] `main_production.dart` não contém `AppFlavor.development` ou `AppFlavor.staging`

### 3.3 Layout Responsivo

- [ ] Sem larguras em pixels absolutos
- [ ] Se suporta iPad: `UISupportedInterfaceOrientations~ipad` no `Info.plist`
- [ ] Sem overflow em iPhone SE (320×568) **e** em iPad (≥840 de largura) — não basta o simulador padrão
- [ ] Sem overflow com Dynamic Type ampliado (`textScaler` 2.0) — altura fixa dimensionada para 1.0 é a causa mais comum
- [ ] Sem overflow em landscape, se a tela permite rotação

---

## 4. Acessibilidade (HIG — recomendado)

Não existe uma diretriz de revisão que reprove por acessibilidade de forma isolada; trate os itens abaixo
como ⚠️ Atenção, não como bloqueantes. Eles continuam valendo pela qualidade do app.

- [ ] Widgets interativos têm `Semantics` ou `tooltip` descritivos (botão só com ícone sempre tem `tooltip`)
- [ ] Imagens decorativas têm `ExcludeSemantics` ou `semanticLabel: ''`
- [ ] Contraste mínimo 4.5:1 para texto normal, 3:1 para texto grande (WCAG AA)
- [ ] Tap targets com mínimo de 44×44 pontos lógicos

---

## 5. Classificação Etária / Kids Category (Diretrizes 1.3 + 5.1.4)

- [ ] Questionário de classificação respondido no App Store Connect na versão atual — as faixas são 4+, 9+, 13+, 16+ e 18+ (12+ e 17+ deixaram de existir)
- [ ] Respostas coerentes com o conteúdo real: conteúdo gerado por usuário, chat, IA generativa, temas de saúde e navegação web irrestrita elevam a faixa
- [ ] Kids Category: zero anúncios comportamentais, zero compras não supervisionadas
- [ ] Verificar coleta de dados de menores de 13 anos (COPPA)

---

## 6. Metadados e Apresentação (Diretriz 2.3)

- [ ] Nome do app sem keyword stuffing
- [ ] Descrição sem referências a outras plataformas (Android, Google Play)
- [ ] Screenshots reais do app
- [ ] Ícone: sem bordas arredondadas manuais, sem texto excessivo, fundo sólido ou gradiente simples
- [ ] Sem uso indevido de nomes Apple (iPhone, iOS, etc.)

---

## 7. Segurança de Dados e ATS (Diretriz 1.6 + requisito de plataforma)

- [ ] Toda comunicação de rede via HTTPS
- [ ] Sem `NSAllowsArbitraryLoads: true` no `Info.plist` de produção — exceção de ATS precisa de justificativa na revisão
- [ ] Dados sensíveis (tokens, senhas) no Keychain (`flutter_secure_storage`), não em `SharedPreferences`
- [ ] Sem logs de dados de usuário em produção

---

## 8. Notificações Push (Diretriz 4.5.4)

- [ ] Permissão de push solicitada no momento contextual certo (não na abertura fria do app)
- [ ] Notificações usadas apenas para conteúdo relevante ao usuário
- [ ] Silent notifications não usadas para rastreamento

---

## 9. Login / Sign in with Apple (Diretriz 4.8)

- [ ] Se o app oferece login de terceiros, oferecer Sign in with Apple ou outra opção equivalente que limite coleta,
      permita ocultar o e-mail e não use os dados para rastreamento publicitário
- [ ] Se Sign in with Apple for usado, dar destaque equivalente às outras opções
- [ ] Verificar `sign_in_with_apple` no `pubspec.yaml`

---

## 10. Flutter/iOS — Verificações Específicas

- [ ] `flutter build ipa --release` sem warnings críticos
- [ ] Build feito com a versão de Xcode/SDK exigida pela Apple na data do envio (em 2026, Xcode 26 com SDK do iOS 26) — confira o aviso vigente em "Upcoming Requirements"
- [ ] Minimum iOS version alinhada com todos os plugins: `platform :ios` no `ios/Podfile` e `IPHONEOS_DEPLOYMENT_TARGET` no projeto; em projeto com Swift Package Manager, também os pacotes resolvidos pelo Runner
- [ ] Nenhum plugin usa APIs privadas da Apple
- [ ] `LSApplicationQueriesSchemes` declarado para todos os schemes usados pelo `url_launcher`

---

## Formato de Auditoria

Para cada categoria, use:

```
## [N]. [Categoria]
**Status:** ✅ Conforme | ⚠️ Atenção | ❌ Não conforme | ⏭️ Não aplicável

### Problemas encontrados:
1. [criticidade] Descrição
   - Arquivo: `caminho/arquivo.ext`
   - Atual: `valor atual`
   - Correção: `valor esperado`

### Itens conformes:
- ✅ Descrição
```

## Relatório Final

```
## Relatório de Conformidade Apple App Store

| Categoria | Status | Bloqueantes | Atenções |
|---|---|---|---|
| 1. Privacidade | ✅/⚠️/❌ | N | N |
| 2. IAP | ✅/⚠️/❌ | N | N |
| 3. Design / HIG | ✅/⚠️/❌ | N | N |
| 4. Acessibilidade | ✅/⚠️/❌ | N | N |
| 5. Classificação Etária | ✅/⚠️/❌ | N | N |
| 6. Metadados | ✅/⚠️/❌ | N | N |
| 7. Segurança / ATS | ✅/⚠️/❌ | N | N |
| 8. Notificações | ✅/⚠️/❌ | N | N |
| 9. Sign in with Apple | ✅/⚠️/❌ | N | N |
| 10. Flutter/iOS | ✅/⚠️/❌ | N | N |

🔴 NÃO PRONTO — X bloqueante(s) devem ser corrigidos antes do envio.
🟡 QUASE PRONTO — Sem bloqueantes, mas X atenção(ões) recomendadas.
🟢 PRONTO — App em conformidade com as principais diretrizes da Apple.
```

---

## Referências

- [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/)
- [App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/)
- [App Tracking Transparency](https://developer.apple.com/documentation/apptrackingtransparency)
- [Privacy Manifest Files](https://developer.apple.com/documentation/bundleresources/privacy_manifest_files)
- [Upcoming Requirements](https://developer.apple.com/news/upcoming-requirements/)
- [Age Ratings](https://developer.apple.com/help/app-store-connect/reference/age-ratings/)
