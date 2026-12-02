import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/layout/app_card.dart';
import 'package:isometric_cs/common/widgets/layout/app_section_header.dart';
import 'package:material_ui/material_ui.dart';

class HomeComponentSection extends StatelessWidget {
  const HomeComponentSection({
    required this.title,
    required this.child,
    super.key,
  });

  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AppSectionHeader(title: title),
          const SizedBox(height: AppSpacing.lg),
          child,
        ],
      ),
    );
  }
}
