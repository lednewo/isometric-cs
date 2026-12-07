import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:isometric_cs/domain/entities/profile_avatar.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_cubit.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_state.dart';
import 'package:isometric_cs/presentation/menu/content/menu_widgets.dart';
import 'package:material_ui/material_ui.dart';

/// CONFIGURAÇÕES: nickname e foto de perfil (rosto de agente, arma ou
/// habilidade: Trabuco, Pássaro Inibidor e Ursa Menor).
class SettingsPanel extends StatefulWidget {
  const SettingsPanel({required this.cubit, super.key});

  final FriendsCubit cubit;

  @override
  State<SettingsPanel> createState() => _SettingsPanelState();
}

class _SettingsPanelState extends State<SettingsPanel> {
  final TextEditingController _name = TextEditingController();

  /// `null`: a dica; `true`: salvo; `false`: nickname inválido.
  bool? _saved;

  @override
  void initState() {
    super.initState();
    _name.text = widget.cubit.state.me?.name ?? '';
  }

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final ok = await widget.cubit.rename(_name.text);
    if (mounted) setState(() => _saved = ok);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return BlocConsumer<FriendsCubit, FriendsState>(
      bloc: widget.cubit,
      listenWhen: (a, b) => a.me == null && b.me != null,
      listener: (context, state) => _name.text = state.me?.name ?? '',
      builder: (context, state) {
        final me = state.me;
        final String hint;
        if (_saved == null) {
          hint = l10n.settingsNicknameHint;
        } else if (_saved ?? false) {
          hint = l10n.settingsNicknameSaved(me?.wire ?? '');
        } else {
          hint = l10n.friendsRenameInvalid;
        }
        return ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 860),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              MenuLabel(l10n.settingsTitle),
              const SizedBox(height: AppSpacing.sm),
              MenuLabel(l10n.settingsNickname),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: Row(
                  children: [
                    Expanded(
                      child: MenuField(
                        key: const Key('settings-nickname'),
                        controller: _name,
                        hint: 'NICKNAME',
                        maxLength: 16,
                        allowed: 'A-Z0-9_',
                        onChanged: (_) => setState(() => _saved = null),
                        onSubmitted: (_) => unawaited(_save()),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    MenuButton(
                      key: const Key('settings-save'),
                      label: l10n.friendsRenameSave,
                      onTap: () => unawaited(_save()),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(
                hint,
                style: TextStyle(
                  fontSize: 12,
                  color: _saved == false ? GameColors.bomb : GameColors.muted,
                ),
              ),
              const SizedBox(height: AppSpacing.xl),
              Container(
                padding: const EdgeInsets.all(AppSpacing.lg),
                decoration: BoxDecoration(
                  color: GameColors.panel,
                  border: Border.all(color: GameColors.line),
                ),
                child: Row(
                  children: [
                    MenuAvatar(avatar: state.avatar, size: 64),
                    const SizedBox(width: AppSpacing.lg),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          MenuLabel(l10n.settingsAvatar),
                          Text(
                            state.avatar.name.toUpperCase(),
                            style: menuText(18, weight: FontWeight.w700),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.xl),
              for (final group in ProfileAvatarGroup.values) ...[
                MenuLabel(switch (group) {
                  ProfileAvatarGroup.agents => l10n.settingsAvatarAgents,
                  ProfileAvatarGroup.weapons => l10n.settingsAvatarWeapons,
                  ProfileAvatarGroup.abilities => l10n.settingsAvatarAbilities,
                }),
                Wrap(
                  spacing: AppSpacing.sm,
                  runSpacing: AppSpacing.sm,
                  children: [
                    for (final a in ProfileAvatar.all.where(
                      (a) => a.group == group,
                    ))
                      _AvatarOption(
                        avatar: a,
                        selected: a.id == state.avatar.id,
                        onTap: () => unawaited(widget.cubit.setAvatar(a.id)),
                      ),
                  ],
                ),
                const SizedBox(height: AppSpacing.xl),
              ],
            ],
          ),
        );
      },
    );
  }
}

class _AvatarOption extends StatelessWidget {
  const _AvatarOption({
    required this.avatar,
    required this.selected,
    required this.onTap,
  });

  final ProfileAvatar avatar;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: selected,
      label: avatar.name,
      child: AppPressable(
        key: Key('avatar-option-${avatar.id}'),
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 140),
          width: 76,
          height: 76,
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(
            color: selected ? GameColors.accentDark : GameColors.panel,
            border: Border.all(
              color: selected ? GameColors.accent : GameColors.line,
              width: selected ? 2 : 1,
            ),
          ),
          child: SvgPicture.asset(avatar.asset, fit: BoxFit.contain),
        ),
      ),
    );
  }
}
