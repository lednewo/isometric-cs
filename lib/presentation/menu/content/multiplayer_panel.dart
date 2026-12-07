import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:isometric_cs/domain/entities/team_side.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_cubit.dart';
import 'package:isometric_cs/presentation/menu/content/menu_widgets.dart';
import 'package:isometric_cs/presentation/room/view_model/room_cubit.dart';
import 'package:isometric_cs/presentation/room/view_model/room_state.dart';
import 'package:material_ui/material_ui.dart';

/// Aba MULTIPLAYER: PROCURAR JOGO (travado, "em breve") e SALA
/// PERSONALIZADA (criar ou entrar com código, montar os times e iniciar).
class MultiplayerPanel extends StatefulWidget {
  const MultiplayerPanel({
    required this.room,
    required this.friends,
    required this.onStart,
    super.key,
  });

  final RoomCubit room;
  final FriendsCubit friends;

  /// INICIAR PARTIDA, no lado do jogador (até o online: contra bots).
  final ValueChanged<TeamSide> onStart;

  @override
  State<MultiplayerPanel> createState() => _MultiplayerPanelState();
}

class _MultiplayerPanelState extends State<MultiplayerPanel> {
  /// Na tela de criar/entrar (sem sala aberta).
  bool _entry = false;
  final TextEditingController _code = TextEditingController();
  String? _joinMessage;
  bool _joinError = false;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  void _join() {
    final l10n = context.l10n;
    final ok = _code.text.length == 6;
    setState(() {
      _joinError = !ok;
      _joinMessage = ok ? l10n.roomJoinSoon : l10n.roomJoinInvalid;
    });
  }

  @override
  Widget build(BuildContext context) {
    return BlocBuilder<RoomCubit, RoomState>(
      bloc: widget.room,
      builder: (context, room) {
        if (room.open) return _lobby(context, room);
        if (_entry) return _entryView(context);
        return _home(context);
      },
    );
  }

  Widget _home(BuildContext context) {
    final l10n = context.l10n;
    return LayoutBuilder(
      builder: (context, constraints) {
        final wide = constraints.maxWidth >= 560;
        final find = _ModeCard(
          key: const Key('multiplayer-find'),
          title: l10n.multiplayerFindGame,
          description: l10n.multiplayerFindGameDescription,
          icon: Icons.search,
          badge: l10n.multiplayerComingSoon,
        );
        final custom = _ModeCard(
          key: const Key('multiplayer-custom'),
          title: l10n.multiplayerCustomRoom,
          description: l10n.multiplayerCustomRoomDescription,
          icon: Icons.home_outlined,
          onTap: () => setState(() => _entry = true),
        );
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            MenuLabel(l10n.menuTabMultiplayer),
            if (wide)
              Row(
                children: [
                  Expanded(child: find),
                  const SizedBox(width: AppSpacing.lg),
                  Expanded(child: custom),
                ],
              )
            else ...[
              find,
              const SizedBox(height: AppSpacing.md),
              custom,
            ],
          ],
        );
      },
    );
  }

  Widget _entryView(BuildContext context) {
    final l10n = context.l10n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _BackLink(
          label: l10n.roomBackToMultiplayer,
          onTap: () => setState(() => _entry = false),
        ),
        const SizedBox(height: AppSpacing.md),
        MenuLabel(l10n.multiplayerCustomRoom),
        MenuButton(
          key: const Key('room-create'),
          label: l10n.roomCreate,
          onTap: widget.room.create,
        ),
        const SizedBox(height: AppSpacing.xl),
        MenuLabel(l10n.roomJoinLabel),
        ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 520),
          child: Row(
            children: [
              Expanded(
                child: MenuField(
                  controller: _code,
                  hint: l10n.roomJoinHint.toUpperCase(),
                  maxLength: 6,
                  onChanged: (_) => setState(() => _joinMessage = null),
                  onSubmitted: (_) => _join(),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              MenuButton(
                label: l10n.roomJoinButton,
                primary: false,
                onTap: _join,
              ),
            ],
          ),
        ),
        if (_joinMessage != null) ...[
          const SizedBox(height: AppSpacing.sm),
          Text(
            _joinMessage!,
            style: TextStyle(
              fontSize: 12,
              color: _joinError ? GameColors.bomb : GameColors.muted,
            ),
          ),
        ],
      ],
    );
  }

  Widget _lobby(BuildContext context, RoomState room) {
    final l10n = context.l10n;
    final me = widget.friends.state.me;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: _BackLink(
            label: l10n.roomLeave,
            onTap: () {
              widget.room.leave();
              setState(() => _entry = true);
            },
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.end,
          spacing: AppSpacing.md,
          runSpacing: AppSpacing.md,
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                MenuLabel(l10n.roomCodeLabel),
                Text(
                  room.code!,
                  key: const Key('room-code'),
                  style: menuText(
                    28,
                    weight: FontWeight.w700,
                    color: GameColors.teal,
                    spacing: 8,
                  ),
                ),
              ],
            ),
            Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.sm,
              children: [
                MenuButton(
                  label: l10n.roomCopyCode,
                  primary: false,
                  onTap: () => unawaited(
                    copyWithToast(
                      context,
                      room.code!,
                      l10n.roomCopied(room.code!),
                    ),
                  ),
                ),
                MenuButton(
                  key: const Key('room-swap'),
                  label: l10n.roomSwapSide,
                  primary: false,
                  onTap: () {
                    if (!widget.room.swapSide()) {
                      showMenuToast(context, l10n.roomTeamFull);
                    }
                  },
                ),
              ],
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.lg),
        LayoutBuilder(
          builder: (context, constraints) {
            Widget team(TeamSide side) => _TeamColumn(
              side: side,
              slots: room.team(side),
              myName: me?.name ?? '',
              onBot: () => widget.room.addBot(side),
              onInvite: () => _invite(side),
              onRemove: (i) => widget.room.removeAt(side, i),
            );
            if (constraints.maxWidth < 560) {
              return Column(
                children: [
                  team(TeamSide.attack),
                  const SizedBox(height: AppSpacing.md),
                  team(TeamSide.defense),
                ],
              );
            }
            return Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: team(TeamSide.attack)),
                const SizedBox(width: AppSpacing.lg),
                Expanded(child: team(TeamSide.defense)),
              ],
            );
          },
        ),
        const SizedBox(height: AppSpacing.md),
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: AppSpacing.md,
          runSpacing: AppSpacing.md,
          children: [
            ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 560),
              child: Text(
                l10n.roomFooter,
                style: const TextStyle(fontSize: 12, color: GameColors.muted),
              ),
            ),
            MenuButton(
              key: const Key('room-start'),
              label: l10n.roomStart,
              onTap: () => widget.onStart(room.mySide),
            ),
          ],
        ),
      ],
    );
  }

  void _invite(TeamSide side) {
    final l10n = context.l10n;
    final friends = widget.friends.state.friends;
    final result = widget.room.invite(side, friends);
    final message = switch (result) {
      RoomInviteResult.invited => l10n.roomInviteSent(
        widget.room.state.team(side).last.friendId ?? '',
      ),
      RoomInviteResult.noFriends => l10n.roomNoFriends,
      RoomInviteResult.allInvited => l10n.roomAllInvited,
      RoomInviteResult.teamFull => l10n.roomTeamFull,
    };
    showMenuToast(context, message);
  }
}

/// Cartão grande de modo online; sem [onTap] fica travado com o selo.
class _ModeCard extends StatelessWidget {
  const _ModeCard({
    required this.title,
    required this.description,
    required this.icon,
    this.badge,
    this.onTap,
    super.key,
  });

  final String title;
  final String description;
  final IconData icon;
  final String? badge;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final enabled = onTap != null;
    return Semantics(
      button: true,
      enabled: enabled,
      child: AppPressable(
        onTap: onTap,
        enabled: enabled,
        child: Container(
          height: 170,
          clipBehavior: Clip.hardEdge,
          decoration: BoxDecoration(
            gradient: enabled
                ? const LinearGradient(
                    colors: [GameColors.accentDark, GameColors.panel],
                  )
                : null,
            color: enabled ? null : GameColors.panel,
            border: Border.all(
              color: enabled ? GameColors.accent : GameColors.line,
              width: enabled ? 2 : 1,
            ),
          ),
          child: Stack(
            children: [
              Positioned(
                right: -16,
                top: -16,
                child: Icon(
                  icon,
                  size: 150,
                  color: (enabled ? GameColors.accent : GameColors.text)
                      .withValues(alpha: 0.12),
                ),
              ),
              if (badge != null)
                Positioned(
                  left: 14,
                  top: 14,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 9,
                      vertical: 5,
                    ),
                    color: GameColors.line,
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.lock_outline,
                          size: 13,
                          color: GameColors.text,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          badge!.toUpperCase(),
                          style: menuText(10, weight: FontWeight.w700),
                        ),
                      ],
                    ),
                  ),
                ),
              Positioned(
                left: 20,
                right: 20,
                bottom: 18,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title.toUpperCase(),
                      style: menuText(
                        22,
                        weight: FontWeight.w700,
                        spacing: 3,
                        color: enabled ? GameColors.text : GameColors.faint,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      description,
                      style: const TextStyle(
                        fontSize: 12,
                        color: GameColors.muted,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _BackLink extends StatelessWidget {
  const _BackLink({required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => AppPressable(
    onTap: onTap,
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Text(
        '← ${label.toUpperCase()}',
        style: menuText(11, color: GameColors.muted),
      ),
    ),
  );
}

/// Um time da sala: 5 vagas (ocupadas ou livres).
class _TeamColumn extends StatelessWidget {
  const _TeamColumn({
    required this.side,
    required this.slots,
    required this.myName,
    required this.onBot,
    required this.onInvite,
    required this.onRemove,
  });

  final TeamSide side;
  final List<RoomSlot> slots;
  final String myName;
  final VoidCallback onBot;
  final VoidCallback onInvite;
  final ValueChanged<int> onRemove;

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final attack = side == TeamSide.attack;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          (attack ? l10n.roomTeamAttack : l10n.roomTeamDefense).toUpperCase(),
          style: menuText(
            13,
            weight: FontWeight.w700,
            spacing: 3,
            color: attack ? GameColors.attack : GameColors.defense,
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        for (var i = 0; i < RoomState.slotsPerTeam; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: i < slots.length
                ? _filled(context, slots[i], i)
                : _empty(context),
          ),
      ],
    );
  }

  Widget _filled(BuildContext context, RoomSlot slot, int index) {
    final l10n = context.l10n;
    final (name, note) = switch (slot.kind) {
      RoomSlotKind.me => (myName, l10n.roomYou),
      RoomSlotKind.bot => (l10n.roomBot, l10n.roomBotNote),
      RoomSlotKind.friend => (slot.friendId ?? '', l10n.roomInvited),
    };
    return Container(
      height: 50,
      padding: const EdgeInsets.symmetric(horizontal: 10),
      decoration: BoxDecoration(
        color: GameColors.panel,
        border: Border.all(color: GameColors.line),
      ),
      child: Row(
        children: [
          const MenuAvatar(size: 32),
          const SizedBox(width: 10),
          Expanded(
            child: Text.rich(
              TextSpan(
                children: [
                  TextSpan(text: name.toUpperCase()),
                  TextSpan(
                    text: '   ${note.toUpperCase()}',
                    style: menuText(9, color: GameColors.muted, spacing: 1),
                  ),
                ],
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: menuText(13, spacing: 1),
            ),
          ),
          if (slot.kind != RoomSlotKind.me)
            MenuChipButton(
              label: l10n.roomRemove,
              onTap: () => onRemove(index),
            ),
        ],
      ),
    );
  }

  Widget _empty(BuildContext context) {
    final l10n = context.l10n;
    return Container(
      height: 50,
      padding: const EdgeInsets.symmetric(horizontal: 10),
      decoration: BoxDecoration(
        border: Border.all(color: GameColors.line),
      ),
      child: Row(
        children: [
          Expanded(
            child: Text(
              l10n.roomEmptySlot.toUpperCase(),
              style: menuText(12, color: GameColors.muted, spacing: 1),
            ),
          ),
          MenuChipButton(label: l10n.roomInvite, onTap: onInvite),
          const SizedBox(width: 6),
          MenuChipButton(label: l10n.roomAddBot, onTap: onBot),
        ],
      ),
    );
  }
}
