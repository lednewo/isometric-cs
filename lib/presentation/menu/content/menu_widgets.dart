import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:isometric_cs/domain/entities/profile_avatar.dart';
import 'package:material_ui/material_ui.dart';

/// Texto do jogo (Chakra Petch), igual em todo o menu.
TextStyle menuText(
  double size, {
  FontWeight weight = FontWeight.w600,
  Color color = GameColors.text,
  double spacing = 2,
}) => TextStyle(
  fontFamily: GameColors.font,
  fontSize: size,
  fontWeight: weight,
  color: color,
  letterSpacing: spacing,
  height: 1.1,
);

/// Rótulo de seção (MODO DE JOGO, ADICIONAR AMIGO…).
class MenuLabel extends StatelessWidget {
  const MenuLabel(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: Text(
      text.toUpperCase(),
      style: menuText(11, color: GameColors.muted, spacing: 2.6),
    ),
  );
}

/// Botão retangular do menu: laranja (principal) ou painel (secundário).
class MenuButton extends StatelessWidget {
  const MenuButton({
    required this.label,
    required this.onTap,
    this.primary = true,
    this.height = 46,
    super.key,
  });

  final String label;
  final VoidCallback? onTap;
  final bool primary;
  final double height;

  @override
  Widget build(BuildContext context) {
    final enabled = onTap != null;
    final bg = !enabled
        ? GameColors.panel
        : primary
        ? GameColors.accent
        : GameColors.panel;
    final fg = !enabled
        ? GameColors.faint
        : primary
        ? GameColors.background
        : GameColors.text;
    return AppPressable(
      onTap: onTap,
      enabled: enabled,
      child: Container(
        height: height,
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: bg,
          border: primary && enabled
              ? null
              : Border.all(color: GameColors.line),
        ),
        child: Text(
          label.toUpperCase(),
          maxLines: 1,
          style: menuText(13, weight: FontWeight.w700, color: fg),
        ),
      ),
    );
  }
}

/// Botãozinho com contorno (CONVIDAR, TIRAR, ACEITAR…).
class MenuChipButton extends StatelessWidget {
  const MenuChipButton({required this.label, required this.onTap, super.key});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => AppPressable(
    onTap: onTap,
    child: Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
      decoration: BoxDecoration(border: Border.all(color: GameColors.line)),
      child: Text(
        label.toUpperCase(),
        style: menuText(10, weight: FontWeight.w700, spacing: 1.5),
      ),
    ),
  );
}

/// Campo de texto do menu: só letras, números e o que [allowed] deixar,
/// sempre em maiúsculas.
class MenuField extends StatelessWidget {
  const MenuField({
    required this.controller,
    required this.hint,
    required this.maxLength,
    this.allowed = 'A-Z0-9',
    this.onChanged,
    this.onSubmitted,
    super.key,
  });

  final TextEditingController controller;
  final String hint;
  final int maxLength;

  /// Classe de caracteres aceitos (formato de RegExp, sem colchetes).
  final String allowed;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;

  @override
  Widget build(BuildContext context) {
    final filter = RegExp('[^$allowed]');
    return SizedBox(
      height: 46,
      child: TextField(
        controller: controller,
        onChanged: onChanged,
        onSubmitted: onSubmitted,
        textCapitalization: TextCapitalization.characters,
        autocorrect: false,
        enableSuggestions: false,
        inputFormatters: [
          TextInputFormatter.withFunction((oldValue, newValue) {
            final text = newValue.text.toUpperCase().replaceAll(filter, '');
            final cut = text.length > maxLength
                ? text.substring(0, maxLength)
                : text;
            return TextEditingValue(
              text: cut,
              selection: TextSelection.collapsed(offset: cut.length),
            );
          }),
        ],
        style: menuText(15),
        cursorColor: GameColors.teal,
        decoration: InputDecoration(
          hintText: hint,
          hintStyle: menuText(15, color: GameColors.faint),
          filled: true,
          fillColor: GameColors.background,
          contentPadding: const EdgeInsets.symmetric(horizontal: 14),
          enabledBorder: const OutlineInputBorder(
            borderRadius: BorderRadius.zero,
            borderSide: BorderSide(color: GameColors.line),
          ),
          focusedBorder: const OutlineInputBorder(
            borderRadius: BorderRadius.zero,
            borderSide: BorderSide(color: GameColors.teal, width: 2),
          ),
        ),
      ),
    );
  }
}

/// Foto de perfil num quadrado com a borda laranja (o rosto do agente, a
/// arma ou a habilidade escolhida em Configurações).
class MenuAvatar extends StatelessWidget {
  const MenuAvatar({
    this.avatar = ProfileAvatar.fallback,
    this.size = 40,
    this.highlight = true,
    super.key,
  });

  final ProfileAvatar avatar;
  final double size;

  /// Borda laranja (a sua foto); `false`: borda neutra (outros jogadores).
  final bool highlight;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    padding: EdgeInsets.all(avatar.wide ? size * 0.06 : 0),
    clipBehavior: Clip.hardEdge,
    decoration: BoxDecoration(
      color: GameColors.panel,
      border: Border.all(
        color: highlight ? GameColors.accent : GameColors.line,
        width: highlight ? 2 : 1,
      ),
    ),
    child: SvgPicture.asset(
      avatar.asset,
      key: Key('avatar-${avatar.id}'),
      fit: BoxFit.contain,
    ),
  );
}

/// Caixa tracejada de lista vazia.
class MenuEmpty extends StatelessWidget {
  const MenuEmpty(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(border: Border.all(color: GameColors.line)),
    child: Text(
      text,
      style: const TextStyle(
        fontSize: 12,
        height: 1.35,
        color: GameColors.muted,
      ),
    ),
  );
}

/// Aviso rápido embaixo da tela.
void showMenuToast(BuildContext context, String message) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(message, style: menuText(13, spacing: 0.6)),
        backgroundColor: GameColors.panel,
        duration: const Duration(milliseconds: 2400),
      ),
    );
}

/// Copia e avisa.
Future<void> copyWithToast(
  BuildContext context,
  String text,
  String message,
) async {
  await Clipboard.setData(ClipboardData(text: text));
  if (context.mounted) showMenuToast(context, message);
}
