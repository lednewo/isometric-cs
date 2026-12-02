/// Função de uma equipe dentro de um round.
enum TeamSide {
  /// Precisa plantar a bomba no bomb site e protegê-la até detonar.
  attack('attack'),

  /// Precisa impedir o plant ou desarmar a bomba plantada.
  defense('defense');

  TeamSide(this.wireName);

  /// Nome usado no contrato com o JS da cena.
  final String wireName;

  TeamSide get opposite =>
      this == TeamSide.attack ? TeamSide.defense : TeamSide.attack;

  /// Converte o valor recebido da ponte; `null` para qualquer valor
  /// desconhecido (contrato tolerante).
  static TeamSide? fromWire(Object? value) {
    for (final side in values) {
      if (side.wireName == value) return side;
    }
    return null;
  }
}
