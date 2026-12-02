import 'package:isometric_cs/common/widgets/feedback/app_pressable.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  Widget wrap(Widget child) => MaterialApp(
    home: Scaffold(body: Center(child: child)),
  );

  testWidgets('onTap dispara ao tocar área vazia da linha', (tester) async {
    var taps = 0;

    await tester.pumpWidget(
      wrap(
        SizedBox(
          width: 300,
          height: 100,
          child: AppPressable(
            onTap: () => taps++,
            child: const Align(
              alignment: Alignment.centerLeft,
              child: Text('Item'),
            ),
          ),
        ),
      ),
    );

    await tester.tapAt(
      tester.getBottomRight(find.byType(AppPressable)) - const Offset(8, 8),
    );
    await tester.pumpAndSettle();

    expect(taps, 1);
  });

  testWidgets('aplica escala 0.97 no press e volta a 1 ao soltar', (
    tester,
  ) async {
    await tester.pumpWidget(
      wrap(
        AppPressable(
          onTap: () {},
          child: const SizedBox(width: 120, height: 48),
        ),
      ),
    );

    double scale() =>
        tester.widget<AnimatedScale>(find.byType(AnimatedScale)).scale;

    expect(scale(), 1);

    final gesture = await tester.startGesture(
      tester.getCenter(find.byType(AppPressable)),
    );
    await tester.pump();

    expect(scale(), 0.97);

    await gesture.up();
    await tester.pumpAndSettle();

    expect(scale(), 1);
  });

  testWidgets('desabilitado não dispara onTap', (tester) async {
    var taps = 0;

    await tester.pumpWidget(
      wrap(
        AppPressable(
          enabled: false,
          onTap: () => taps++,
          child: const SizedBox(width: 120, height: 48),
        ),
      ),
    );

    await tester.tap(find.byType(AppPressable), warnIfMissed: false);
    await tester.pumpAndSettle();

    expect(taps, 0);
  });

  group('haptic em modo feedback puro', () {
    late List<MethodCall> platformCalls;

    setUp(() {
      platformCalls = [];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, (call) async {
            platformCalls.add(call);
            return null;
          });
    });

    tearDown(() {
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, null);
    });

    Iterable<MethodCall> haptics() =>
        platformCalls.where((call) => call.method == 'HapticFeedback.vibrate');

    testWidgets('dispara no press confirmado', (tester) async {
      await tester.pumpWidget(
        wrap(
          const AppPressable(child: SizedBox(width: 120, height: 48)),
        ),
      );

      final gesture = await tester.startGesture(
        tester.getCenter(find.byType(AppPressable)),
      );
      await tester.pump();
      await gesture.up();
      await tester.pumpAndSettle();

      expect(haptics(), hasLength(1));
    });

    testWidgets('não dispara quando o gesto vira rolagem', (tester) async {
      await tester.pumpWidget(
        wrap(
          const AppPressable(child: SizedBox(width: 120, height: 48)),
        ),
      );

      final gesture = await tester.startGesture(
        tester.getCenter(find.byType(AppPressable)),
      );
      await gesture.moveBy(const Offset(0, 40));
      await tester.pump();
      await gesture.up();
      await tester.pumpAndSettle();

      expect(haptics(), isEmpty);
    });
  });
}
