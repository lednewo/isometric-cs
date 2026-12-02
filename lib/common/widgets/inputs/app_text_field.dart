import 'package:isometric_cs/common/styles/app_durations.dart';
import 'package:isometric_cs/common/styles/app_radius.dart';
import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:material_ui/material_ui.dart';

/// Campo de texto padrão do app: label acima do campo, erro externo, toggle
/// de visibilidade para senhas e decoração herdada do `InputDecorationTheme`.
///
/// A borda de foco é desenhada por um `AnimatedContainer` (1.5px na cor
/// primária, com `AppDurations.press`) e o erro é renderizado fora do
/// `InputDecorator`, preservando a hierarquia label → campo → erro.
///
/// ```dart
/// AppTextField(
///   controller: _emailController,
///   label: l10n.emailLabel,
///   hint: l10n.emailHint,
///   keyboardType: TextInputType.emailAddress,
/// )
/// AppTextField(
///   controller: _passwordController,
///   label: l10n.passwordLabel,
///   obscureText: true,
/// )
/// ```
class AppTextField extends StatefulWidget {
  const AppTextField({
    this.controller,
    this.label,
    this.hint,
    this.errorText,
    this.obscureText = false,
    this.enabled = true,
    this.maxLines = 1,
    this.keyboardType,
    this.textInputAction,
    this.autofillHints,
    this.prefixIcon,
    this.suffixIcon,
    this.showPasswordTooltip,
    this.hidePasswordTooltip,
    this.validator,
    this.onChanged,
    this.onSubmitted,
    super.key,
  });

  final TextEditingController? controller;

  /// Label exibida acima do campo. Passe sempre uma string vinda do l10n.
  final String? label;

  final String? hint;

  /// Mensagem de erro externa (ex: vinda do estado do Cubit).
  final String? errorText;

  /// Quando `true`, oculta o texto e exibe o toggle de visibilidade.
  final bool obscureText;

  final bool enabled;
  final int maxLines;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final Iterable<String>? autofillHints;
  final IconData? prefixIcon;

  /// Sufixo customizado. Ignorado quando [obscureText] é `true` (o toggle
  /// de visibilidade tem prioridade).
  final Widget? suffixIcon;

  /// Tooltips do toggle de visibilidade (acessibilidade). Passe strings
  /// vindas do l10n quando [obscureText] for `true`.
  final String? showPasswordTooltip;
  final String? hidePasswordTooltip;

  final String? Function(String?)? validator;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;

  @override
  State<AppTextField> createState() => _AppTextFieldState();
}

class _AppTextFieldState extends State<AppTextField> {
  late bool _obscured = widget.obscureText;
  final FocusNode _focusNode = FocusNode();
  var _focused = false;
  String? _validatorError;

  @override
  void initState() {
    super.initState();
    _focusNode.addListener(_handleFocusChange);
  }

  @override
  void dispose() {
    _focusNode
      ..removeListener(_handleFocusChange)
      ..dispose();
    super.dispose();
  }

  void _handleFocusChange() {
    if (_focusNode.hasFocus != _focused) {
      setState(() => _focused = _focusNode.hasFocus);
    }
  }

  String? _validate(String? value) {
    final error = widget.validator?.call(value);
    if (error != _validatorError) {
      _validatorError = error;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) setState(() {});
      });
    }
    return error;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final hasError = widget.errorText != null || _validatorError != null;

    final field = TextFormField(
      controller: widget.controller,
      focusNode: _focusNode,
      enabled: widget.enabled,
      obscureText: _obscured,
      maxLines: widget.obscureText ? 1 : widget.maxLines,
      keyboardType: widget.keyboardType,
      textInputAction: widget.textInputAction,
      autofillHints: widget.autofillHints,
      validator: widget.validator == null ? null : _validate,
      onChanged: widget.onChanged,
      onFieldSubmitted: widget.onSubmitted,
      decoration: InputDecoration(
        hintText: widget.hint,
        prefixIcon: widget.prefixIcon == null ? null : Icon(widget.prefixIcon),
        suffixIcon: _buildSuffix(),
        border: const OutlineInputBorder(
          borderRadius: AppRadius.allMd,
          borderSide: BorderSide.none,
        ),
        enabledBorder: const OutlineInputBorder(
          borderRadius: AppRadius.allMd,
          borderSide: BorderSide.none,
        ),
        focusedBorder: const OutlineInputBorder(
          borderRadius: AppRadius.allMd,
          borderSide: BorderSide.none,
        ),
        errorBorder: const OutlineInputBorder(
          borderRadius: AppRadius.allMd,
          borderSide: BorderSide.none,
        ),
        focusedErrorBorder: const OutlineInputBorder(
          borderRadius: AppRadius.allMd,
          borderSide: BorderSide.none,
        ),
      ),
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (widget.label != null) ...[
          Text(widget.label!, style: theme.textTheme.labelLarge),
          const SizedBox(height: AppSpacing.sm),
        ],
        AnimatedContainer(
          duration: AppDurations.press,
          curve: AppDurations.curvePress,
          foregroundDecoration: BoxDecoration(
            borderRadius: AppRadius.allMd,
            border: Border.all(
              color: hasError
                  ? scheme.error
                  : (_focused ? scheme.primary : Colors.transparent),
              width: 1.5,
            ),
          ),
          child: field,
        ),
        if (widget.errorText != null) ...[
          const SizedBox(height: AppSpacing.sm),
          Text(
            widget.errorText!,
            style: theme.textTheme.bodySmall?.copyWith(color: scheme.error),
          ),
        ],
      ],
    );
  }

  Widget? _buildSuffix() {
    if (!widget.obscureText) return widget.suffixIcon;

    return IconButton(
      tooltip: _obscured
          ? widget.showPasswordTooltip
          : widget.hidePasswordTooltip,
      icon: Icon(_obscured ? Icons.visibility_off : Icons.visibility),
      onPressed: widget.enabled
          ? () => setState(() => _obscured = !_obscured)
          : null,
    );
  }
}
