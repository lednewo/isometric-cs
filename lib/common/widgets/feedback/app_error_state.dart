import 'package:isometric_cs/common/styles/app_durations.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/buttons/app_button.dart';
import 'package:material_ui/material_ui.dart';

/// Estado de erro padrão com botão de tentar novamente opcional.
///
/// Uso típico no `BlocBuilder` quando o estado é `Error`:
///
/// ```dart
/// if (state is HomeError) {
///   return AppErrorState(
///     message: state.message,
///     retryLabel: l10n.retryButton,
///     onRetry: _cubit.load,
///   );
/// }
/// ```
class AppErrorState extends StatefulWidget {
  const AppErrorState({
    required this.message,
    this.retryLabel,
    this.onRetry,
    super.key,
  }) : assert(
         (retryLabel == null) == (onRetry == null),
         'retryLabel e onRetry devem ser informados juntos',
       );

  /// Mensagem de erro exibida ao usuário.
  final String message;

  final String? retryLabel;
  final VoidCallback? onRetry;

  @override
  State<AppErrorState> createState() => _AppErrorStateState();
}

class _AppErrorStateState extends State<AppErrorState> {
  var _visible = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => _visible = true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return AnimatedOpacity(
      opacity: _visible ? 1 : 0,
      duration: AppDurations.morph,
      curve: AppDurations.curveEnter,
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xl),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                Icons.error_outline,
                size: 64,
                color: theme.colorScheme.error,
              ),
              const SizedBox(height: AppSpacing.lg),
              Text(
                widget.message,
                style: theme.textTheme.bodyMedium,
                textAlign: TextAlign.center,
              ),
              if (widget.retryLabel != null) ...[
                const SizedBox(height: AppSpacing.xl),
                AppButton.outline(
                  label: widget.retryLabel!,
                  onPressed: widget.onRetry,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
