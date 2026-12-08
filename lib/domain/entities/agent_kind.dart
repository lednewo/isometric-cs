/// Agente jogável. O `wireName` é o id usado no JS: `AGENT_KINDS` em
/// `assets/webview/config/config.js` e `AgentProfile` (ficha da seleção).
enum AgentKind {
  /// Assassino elétrico.
  faisca('faisca', 'Faísca'),

  /// Assassino da água.
  arpao('arpao', 'Arpão'),

  /// Suporte que cura.
  aurora('aurora', 'Aurora'),

  /// Especialista do gelo.
  nevoa('nevoa', 'Névoa'),

  /// Operador ciborgue.
  ferrolho('ferrolho', 'Ferrolho'),

  /// Suporte inventor de animais robôs.
  vex('vex', 'Vex'),

  /// Especialista Bedrock, monstro de concreto e lava (túnel, abalo, prisão
  /// de rocha e lava). O id `rebites` ficou do nome antigo.
  rebites('rebites', 'Bedrock'),

  /// Assassino batedor: gato ninja (por enquanto só a ultimate, Passo
  /// Fantasma).
  xereta('xereta', 'Xereta');

  AgentKind(this.wireName, this.title);

  /// Nome usado no contrato com o JS.
  final String wireName;

  /// Nome do agente na tela (nome próprio, igual em todos os idiomas; o
  /// mesmo de `AGENT_NAMES` no JS).
  final String title;

  /// Converte o valor recebido da ponte; `null` para qualquer valor
  /// desconhecido (contrato tolerante).
  static AgentKind? fromWire(Object? value) {
    for (final agent in values) {
      if (agent.wireName == value) return agent;
    }
    return null;
  }
}
