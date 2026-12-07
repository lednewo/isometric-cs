import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/styles/game_colors.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_cubit.dart';
import 'package:isometric_cs/presentation/friends/view_model/friends_state.dart';
import 'package:isometric_cs/presentation/menu/content/menu_widgets.dart';
import 'package:material_ui/material_ui.dart';

/// Aba AMIGOS: o ID do jogador (com MUDAR NOME e COPIAR), ENVIAR
/// SOLICITAÇÃO por `NOME#1234` e as listas de recebidas, enviadas e amigos.
class FriendsPanel extends StatefulWidget {
  const FriendsPanel({required this.cubit, super.key});

  final FriendsCubit cubit;

  @override
  State<FriendsPanel> createState() => _FriendsPanelState();
}

class _FriendsPanelState extends State<FriendsPanel> {
  final TextEditingController _friend = TextEditingController();
  final TextEditingController _name = TextEditingController();
  bool _renaming = false;

  @override
  void dispose() {
    _friend.dispose();
    _name.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final result = await widget.cubit.sendRequest(_friend.text);
    if (result == FriendRequestResult.sent) _friend.clear();
  }

  Future<void> _saveName() async {
    final l10n = context.l10n;
    final ok = await widget.cubit.rename(_name.text);
    if (!mounted) return;
    if (ok) {
      setState(() => _renaming = false);
    } else {
      showMenuToast(context, l10n.friendsRenameInvalid);
    }
  }

  String _resultText(FriendRequestResult result) {
    final l10n = context.l10n;
    return switch (result) {
      FriendRequestResult.sent => l10n.friendsResultSent,
      FriendRequestResult.invalid => l10n.friendsResultInvalid,
      FriendRequestResult.self => l10n.friendsResultSelf,
      FriendRequestResult.alreadyFriend => l10n.friendsResultAlreadyFriend,
      FriendRequestResult.alreadySent => l10n.friendsResultAlreadySent,
    };
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    return BlocBuilder<FriendsCubit, FriendsState>(
      bloc: widget.cubit,
      builder: (context, state) {
        final me = state.me;
        final result = state.lastResult;
        return ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 760),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Seu ID.
              Container(
                padding: const EdgeInsets.all(AppSpacing.lg),
                decoration: BoxDecoration(
                  color: GameColors.panel,
                  border: Border.all(color: GameColors.line),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        const MenuAvatar(),
                        const SizedBox(width: AppSpacing.md),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              MenuLabel(l10n.friendsMyId),
                              Text.rich(
                                TextSpan(
                                  children: [
                                    TextSpan(text: me?.name ?? ''),
                                    TextSpan(
                                      text: me == null ? '' : '#${me.tag}',
                                      style: menuText(
                                        18,
                                        weight: FontWeight.w700,
                                        color: GameColors.muted,
                                      ),
                                    ),
                                  ],
                                ),
                                key: const Key('friends-my-id'),
                                style: menuText(18, weight: FontWeight.w700),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.md),
                    Wrap(
                      spacing: AppSpacing.sm,
                      runSpacing: AppSpacing.sm,
                      children: [
                        MenuButton(
                          label: l10n.friendsRename,
                          primary: false,
                          onTap: () => setState(() {
                            _renaming = !_renaming;
                            _name.text = me?.name ?? '';
                          }),
                        ),
                        MenuButton(
                          label: l10n.friendsCopy,
                          primary: false,
                          onTap: me == null
                              ? null
                              : () => unawaited(
                                  copyWithToast(
                                    context,
                                    me.wire,
                                    l10n.roomCopied(me.wire),
                                  ),
                                ),
                        ),
                      ],
                    ),
                    if (_renaming) ...[
                      const SizedBox(height: AppSpacing.md),
                      Row(
                        children: [
                          Expanded(
                            child: MenuField(
                              controller: _name,
                              hint: 'NOME',
                              maxLength: 16,
                              allowed: 'A-Z0-9_',
                              onSubmitted: (_) => unawaited(_saveName()),
                            ),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          MenuButton(
                            label: l10n.friendsRenameSave,
                            onTap: () => unawaited(_saveName()),
                          ),
                        ],
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.xl),
              // Adicionar amigo.
              MenuLabel(l10n.friendsAddLabel),
              Row(
                children: [
                  Expanded(
                    child: MenuField(
                      key: const Key('friends-field'),
                      controller: _friend,
                      hint: l10n.friendsAddHint,
                      maxLength: 21,
                      allowed: 'A-Z0-9_#',
                      onChanged: (_) => widget.cubit.clearResult(),
                      onSubmitted: (_) => unawaited(_send()),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  MenuButton(
                    key: const Key('friends-send'),
                    label: l10n.friendsSend,
                    onTap: () => unawaited(_send()),
                  ),
                ],
              ),
              if (result != null) ...[
                const SizedBox(height: AppSpacing.sm),
                Text(
                  _resultText(result),
                  style: TextStyle(
                    fontSize: 12,
                    color: result == FriendRequestResult.sent
                        ? GameColors.muted
                        : GameColors.bomb,
                  ),
                ),
              ],
              const SizedBox(height: AppSpacing.xl),
              _Section(
                title: l10n.friendsIncoming,
                empty: l10n.friendsIncomingEmpty,
                items: state.incoming,
                actions: [
                  (l10n.friendsAccept, widget.cubit.accept),
                  (l10n.friendsDecline, widget.cubit.decline),
                ],
              ),
              _Section(
                title: l10n.friendsOutgoing,
                empty: l10n.friendsOutgoingEmpty,
                items: state.outgoing,
                actions: [(l10n.friendsCancel, widget.cubit.cancel)],
              ),
              _Section(
                title: l10n.friendsList,
                empty: l10n.friendsListEmpty,
                items: state.friends,
                actions: [(l10n.friendsRemove, widget.cubit.remove)],
              ),
            ],
          ),
        );
      },
    );
  }
}

/// Uma lista (recebidas, enviadas ou amigos) com os botões de cada item.
class _Section extends StatelessWidget {
  const _Section({
    required this.title,
    required this.empty,
    required this.items,
    required this.actions,
  });

  final String title;
  final String empty;
  final List<String> items;
  final List<(String, Future<void> Function(String))> actions;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xl),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          MenuLabel(title),
          if (items.isEmpty) MenuEmpty(empty),
          for (final id in items)
            Container(
              margin: const EdgeInsets.only(bottom: 6),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: GameColors.panel,
                border: Border.all(color: GameColors.line),
              ),
              child: Row(
                children: [
                  const MenuAvatar(size: 32),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(id, style: menuText(14, spacing: 1)),
                  ),
                  for (final (label, fn) in actions) ...[
                    const SizedBox(width: 6),
                    MenuChipButton(
                      label: label,
                      onTap: () => unawaited(fn(id)),
                    ),
                  ],
                ],
              ),
            ),
        ],
      ),
    );
  }
}
