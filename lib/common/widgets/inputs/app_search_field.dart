import 'package:isometric_cs/common/styles/app_durations.dart';
import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:material_ui/material_ui.dart';

/// Campo de busca padrão do app: formato pill, ícone de busca à esquerda,
/// ação para limpar com fade e estado opcional de "sem resultados" exibido
/// abaixo do campo. A decoração é herdada do `InputDecorationTheme` do
/// `AppTheme`, sobrescrevendo apenas o raio para pill.
///
/// ```dart
/// AppSearchField(
///   hint: l10n.searchHint,
///   clearTooltip: l10n.searchClearTooltip,
///   onChanged: _onQueryChanged,
/// )
/// ```
class AppSearchField extends StatefulWidget {
  const AppSearchField({
    this.controller,
    this.hint,
    this.enabled = true,
    this.autofocus = false,
    this.onChanged,
    this.onSubmitted,
    this.showNoResults = false,
    this.noResultsMessage,
    this.clearTooltip,
    super.key,
  }) : assert(
         !showNoResults || noResultsMessage != null,
         'noResultsMessage deve ser informado quando showNoResults é true',
       );

  final TextEditingController? controller;
  final String? hint;

  /// Quando `false`, desabilita a digitação.
  final bool enabled;

  final bool autofocus;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;

  /// Quando `true` e o campo contém texto, exibe [noResultsMessage] abaixo
  /// do campo comunicando a busca sem resultados.
  final bool showNoResults;

  /// Mensagem de "sem resultados". Passe uma string vinda do l10n.
  final String? noResultsMessage;

  /// Tooltip do botão de limpar (acessibilidade). Passe uma string vinda
  /// do l10n.
  final String? clearTooltip;

  @override
  State<AppSearchField> createState() => _AppSearchFieldState();
}

class _AppSearchFieldState extends State<AppSearchField> {
  late final TextEditingController _internalController;
  late bool _hasText;

  TextEditingController get _controller =>
      widget.controller ?? _internalController;

  @override
  void initState() {
    super.initState();
    _internalController = TextEditingController();
    _hasText = _controller.text.isNotEmpty;
    _controller.addListener(_onTextChanged);
  }

  @override
  void didUpdateWidget(AppSearchField oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.controller != widget.controller) {
      oldWidget.controller?.removeListener(_onTextChanged);
      widget.controller?.addListener(_onTextChanged);
    }
  }

  @override
  void dispose() {
    _controller.removeListener(_onTextChanged);
    _internalController.dispose();
    super.dispose();
  }

  void _onTextChanged() {
    final hasText = _controller.text.isNotEmpty;
    if (hasText != _hasText) setState(() => _hasText = hasText);
  }

  void _clear() {
    _controller.clear();
    widget.onChanged?.call('');
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final pill = BorderRadius.circular(AppRadius.pill);

    final field = TextField(
      controller: _controller,
      enabled: widget.enabled,
      autofocus: widget.autofocus,
      textInputAction: TextInputAction.search,
      onChanged: widget.onChanged,
      onSubmitted: widget.onSubmitted,
      decoration: InputDecoration(
        hintText: widget.hint,
        prefixIcon: const Icon(Icons.search),
        suffixIcon: AnimatedOpacity(
          opacity: _hasText ? 1 : 0,
          duration: AppDurations.press,
          curve: AppDurations.curvePress,
          child: IgnorePointer(
            ignoring: !_hasText,
            child: IconButton(
              tooltip: widget.clearTooltip,
              icon: const Icon(Icons.close),
              onPressed: _clear,
            ),
          ),
        ),
        border: OutlineInputBorder(
          borderRadius: pill,
          borderSide: BorderSide.none,
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: pill,
          borderSide: BorderSide.none,
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: pill,
          borderSide: BorderSide(color: scheme.primary, width: 1.5),
        ),
        disabledBorder: OutlineInputBorder(
          borderRadius: pill,
          borderSide: BorderSide.none,
        ),
      ),
    );

    if (!widget.showNoResults || !_hasText) return field;

    final message = Text(
      widget.noResultsMessage!,
      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
        color: Theme.of(context).disabledColor,
      ),
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        field,
        const SizedBox(height: AppSpacing.md),
        message,
      ],
    );
  }
}
