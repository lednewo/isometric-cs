import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:isometric_cs/domain/entities/menu_tab.dart';
import 'package:isometric_cs/domain/entities/player_id.dart';
import 'package:isometric_cs/domain/entities/profile_avatar.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/menu/content/menu_widgets.dart';
import 'package:material_ui/material_ui.dart';

/// Topo do menu: o jogador à esquerda, as abas (INÍCIO, MULTIPLAYER,
/// AMIGOS) no meio e CONFIGURAÇÕES à direita. A bolinha em AMIGOS conta as
/// solicitações recebidas.
class MenuTopBar extends StatelessWidget {
  const MenuTopBar({
    required this.tab,
    required this.onSelect,
    required this.me,
    required this.avatar,
    required this.incoming,
    required this.compact,
    super.key,
  });

  final MenuTab tab;
  final ValueChanged<MenuTab> onSelect;
  final PlayerId? me;
  final ProfileAvatar avatar;
  final int incoming;

  /// Tela baixa (celular deitado): topo mais fino.
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return SizedBox(
      height: compact ? 40 : 56,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final showName = constraints.maxWidth >= 620;
          return Row(
            children: [
              SizedBox(
                width: showName ? 170 : 40,
                child: Row(
                  children: [
                    MenuAvatar(avatar: avatar, size: compact ? 32 : 40),
                    if (showName && me != null) ...[
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              me!.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: menuText(14, weight: FontWeight.w700),
                            ),
                            Text(
                              '#${me!.tag}',
                              style: menuText(10, color: GameColors.muted),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const Spacer(),
              Container(
                padding: const EdgeInsets.all(3),
                decoration: BoxDecoration(
                  color: GameColors.panel.withValues(alpha: 0.8),
                  border: Border.all(color: GameColors.line),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    _Tab(
                      key: const Key('menu-tab-play'),
                      label: l10n.menuTabPlay,
                      selected: tab == MenuTab.play,
                      compact: compact,
                      onTap: () => onSelect(MenuTab.play),
                    ),
                    _Tab(
                      key: const Key('menu-tab-multiplayer'),
                      label: l10n.menuTabMultiplayer,
                      selected: tab == MenuTab.multiplayer,
                      compact: compact,
                      onTap: () => onSelect(MenuTab.multiplayer),
                    ),
                    _Tab(
                      key: const Key('menu-tab-friends'),
                      label: l10n.menuTabFriends,
                      selected: tab == MenuTab.friends,
                      compact: compact,
                      badge: incoming,
                      onTap: () => onSelect(MenuTab.friends),
                    ),
                  ],
                ),
              ),
              const Spacer(),
              SizedBox(
                width: showName ? 170 : 40,
                child: Align(
                  alignment: Alignment.centerRight,
                  child: _SettingsButton(
                    selected: tab == MenuTab.settings,
                    showLabel: showName,
                    compact: compact,
                    onTap: () => onSelect(
                      tab == MenuTab.settings
                          ? MenuTab.play
                          : MenuTab.settings,
                    ),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab({
    required this.label,
    required this.selected,
    required this.compact,
    required this.onTap,
    this.badge = 0,
    super.key,
  });

  final String label;
  final bool selected;
  final bool compact;
  final VoidCallback onTap;
  final int badge;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      selected: selected,
      button: true,
      child: AppPressable(
        onTap: onTap,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 140),
              padding: EdgeInsets.symmetric(
                horizontal: compact ? 10 : 14,
                vertical: compact ? 6 : 9,
              ),
              color: selected ? GameColors.accent : Colors.transparent,
              child: Text(
                label.toUpperCase(),
                style: menuText(
                  compact ? 11 : 12,
                  weight: FontWeight.w700,
                  color: selected ? GameColors.background : GameColors.muted,
                ),
              ),
            ),
            if (badge > 0)
              Positioned(
                top: -6,
                right: -6,
                child: Container(
                  constraints: const BoxConstraints(minWidth: 18),
                  height: 18,
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: GameColors.teal,
                    borderRadius: BorderRadius.circular(9),
                  ),
                  child: Text(
                    '$badge',
                    style: menuText(
                      10,
                      weight: FontWeight.w700,
                      color: GameColors.background,
                      spacing: 0,
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// CONFIGURAÇÕES: engrenagem (com o texto quando há espaço).
class _SettingsButton extends StatelessWidget {
  const _SettingsButton({
    required this.selected,
    required this.showLabel,
    required this.compact,
    required this.onTap,
  });

  final bool selected;
  final bool showLabel;
  final bool compact;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = selected ? GameColors.accent : GameColors.muted;
    return Semantics(
      button: true,
      selected: selected,
      label: context.l10n.settingsTitle,
      child: AppPressable(
        key: const Key('menu-settings'),
        onTap: onTap,
        child: Container(
          height: compact ? 32 : 38,
          padding: const EdgeInsets.symmetric(horizontal: 10),
          decoration: BoxDecoration(
            color: GameColors.panel.withValues(alpha: 0.8),
            border: Border.all(
              color: selected ? GameColors.accent : GameColors.line,
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.settings_outlined, size: 16, color: color),
              if (showLabel) ...[
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    context.l10n.settingsTitle.toUpperCase(),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: menuText(10, weight: FontWeight.w700, color: color),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
