import 'package:isometric_cs/domain/entities/agent_kind.dart';
import 'package:material_ui/material_ui.dart';

/// Cor de assinatura de cada agente na seleção (palco, lista e TRAVAR).
/// Só visual: a cena 3D não usa estas cores.
extension AgentKindColor on AgentKind {
  Color get color => switch (this) {
    AgentKind.faisca => const Color(0xFFFFD24A), // faísca elétrica
    AgentKind.arpao => const Color(0xFF4AA8FF), // água
    AgentKind.aurora => const Color(0xFF8EDB7A), // cura
    AgentKind.nevoa => const Color(0xFF9FF7F1), // gelo
    AgentKind.ferrolho => const Color(0xFFF26A21), // aço quente
    AgentKind.vex => const Color(0xFF56F08A), // holograma verde
    AgentKind.rebites => const Color(0xFFF2B233), // amarelo de obra
    AgentKind.xereta => const Color(0xFFA98BFF), // outra dimensão
  };
}
