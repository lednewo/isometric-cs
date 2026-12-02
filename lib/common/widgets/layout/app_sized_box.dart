import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:flutter/widgets.dart';

/// Espaçador quadrado baseado nos tokens de `AppSpacing`.
///
/// Por ter largura e altura iguais, funciona tanto em `Column` quanto em
/// `Row` sem precisar indicar direção:
///
/// ```dart
/// Column(children: [Title(), AppGap.lg(), Body()])
/// Row(children: [Icon(...), AppGap.sm(), Text(...)])
/// ```
class AppSizedBox extends SizedBox {
  /// 2
  const AppSizedBox.xxs({super.key})
    : super(width: AppSpacing.xxs, height: AppSpacing.xxs);

  /// 4
  const AppSizedBox.xs({super.key})
    : super(width: AppSpacing.xs, height: AppSpacing.xs);

  /// 8
  const AppSizedBox.sm({super.key})
    : super(width: AppSpacing.sm, height: AppSpacing.sm);

  /// 12
  const AppSizedBox.md({super.key})
    : super(width: AppSpacing.md, height: AppSpacing.md);

  /// 16
  const AppSizedBox.lg({super.key})
    : super(width: AppSpacing.lg, height: AppSpacing.lg);

  /// 24
  const AppSizedBox.xl({super.key})
    : super(width: AppSpacing.xl, height: AppSpacing.xl);

  /// 32
  const AppSizedBox.xxl({super.key})
    : super(width: AppSpacing.xxl, height: AppSpacing.xxl);

  /// 48
  const AppSizedBox.xxxl({super.key})
    : super(width: AppSpacing.xxxl, height: AppSpacing.xxxl);
}
