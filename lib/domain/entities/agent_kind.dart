/// Agente jogável. O `wireName` é o id usado no JS: `AGENT_KINDS` em
/// `assets/webview/game.js` e `AGENTS` em `assets/webview/selecao.html`.
enum AgentKind {
  /// Assassino elétrico.
  faisca('faisca'),

  /// Assassino da água.
  arpao('arpao'),

  /// Suporte que cura.
  aurora('aurora'),

  /// Especialista do gelo.
  nevoa('nevoa'),

  /// Operador ciborgue.
  ferrolho('ferrolho');

  AgentKind(this.wireName);

  /// Nome usado no contrato com o JS.
  final String wireName;

  /// Converte o valor recebido da ponte; `null` para qualquer valor
  /// desconhecido (contrato tolerante).
  static AgentKind? fromWire(Object? value) {
    for (final agent in values) {
      if (agent.wireName == value) return agent;
    }
    return null;
  }
}
