import 'dart:async';

import 'package:isometric_cs/common/styles/app_durations.dart';
import 'package:flutter/gestures.dart' show kTouchSlop;
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// Wrapper de toque com física de press: encolhe para 97% no press,
/// dispara haptic leve e volta com curva spring.
///
/// Pode ser usado de duas formas:
/// - **Interativo** ([onTap]/[onLongPress] informados): trata o toque em toda
///   a área do widget (`HitTestBehavior.opaque`) e expõe semântica de botão.
///   Indicado para cards, tiles e destinos de navegação.
/// - **Feedback puro** (sem callback): apenas anima/haptiza o press,
///   deixando o gesto para o filho interativo (ex.: um botão Material).
///
/// O feedback é cancelado quando o dedo anda mais que [kTouchSlop], evitando
/// que rolagem de lista deixe o item encolhido e que o haptic dispare em
/// scroll: no modo feedback puro ele só ocorre no pointer-up confirmado.
class AppPressable extends StatefulWidget {
  const AppPressable({
    required this.child,
    this.onTap,
    this.onLongPress,
    this.enabled = true,
    this.scale = 0.97,
    this.haptic = true,
    super.key,
  });

  final Widget child;
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final bool enabled;

  /// Escala aplicada durante o press.
  final double scale;

  /// Quando `false`, não dispara `HapticFeedback.lightImpact()`.
  final bool haptic;

  @override
  State<AppPressable> createState() => _AppPressableState();
}

class _AppPressableState extends State<AppPressable> {
  bool _pressed = false;
  Offset? _downPosition;

  bool get _interactive => widget.onTap != null || widget.onLongPress != null;

  void _handlePointerDown(PointerDownEvent event) {
    if (!widget.enabled) return;
    _downPosition = event.position;
    if (!_pressed) setState(() => _pressed = true);
  }

  void _handlePointerMove(PointerMoveEvent event) {
    final down = _downPosition;
    if (down == null) return;
    if ((event.position - down).distance > kTouchSlop) _release();
  }

  void _handlePointerUp(PointerUpEvent event) {
    final confirmed = _downPosition != null;
    _release();
    if (confirmed && !_interactive && widget.enabled && widget.haptic) {
      unawaited(HapticFeedback.lightImpact());
    }
  }

  void _release() {
    _downPosition = null;
    if (_pressed) setState(() => _pressed = false);
  }

  void _handleTapDown(TapDownDetails details) {
    if (!widget.enabled || !widget.haptic || !_interactive) return;
    unawaited(HapticFeedback.lightImpact());
  }

  @override
  Widget build(BuildContext context) {
    final scale = AnimatedScale(
      scale: _pressed ? widget.scale : 1,
      duration: AppDurations.press,
      curve: AppDurations.curveSpring,
      child: widget.child,
    );

    final enabled = _interactive && widget.enabled;

    Widget result = scale;

    if (enabled) {
      result = GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: _handleTapDown,
        onTap: widget.onTap,
        onLongPress: widget.onLongPress,
        child: result,
      );
    }

    result = Listener(
      behavior: HitTestBehavior.opaque,
      onPointerDown: _handlePointerDown,
      onPointerMove: _handlePointerMove,
      onPointerUp: _handlePointerUp,
      onPointerCancel: (_) => _release(),
      child: result,
    );

    if (!_interactive) return result;

    return Semantics(
      button: true,
      enabled: widget.enabled,
      child: result,
    );
  }
}
