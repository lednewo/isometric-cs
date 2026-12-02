import 'dart:async';

import 'package:isometric_cs/common/styles/app_spacing.dart';
import 'package:isometric_cs/common/widgets/buttons/app_button.dart';
import 'package:isometric_cs/common/widgets/buttons/app_icon_button.dart';
import 'package:isometric_cs/common/widgets/feedback/app_badge.dart';
import 'package:isometric_cs/common/widgets/feedback/app_dialog.dart';
import 'package:isometric_cs/common/widgets/feedback/app_empty_state.dart';
import 'package:isometric_cs/common/widgets/feedback/app_error_state.dart';
import 'package:isometric_cs/common/widgets/feedback/app_loading_indicator.dart';
import 'package:isometric_cs/common/widgets/feedback/app_snackbar.dart';
import 'package:isometric_cs/common/widgets/feedback/app_status_banner.dart';
import 'package:isometric_cs/common/widgets/inputs/app_checkbox_tile.dart';
import 'package:isometric_cs/common/widgets/inputs/app_radio_tile.dart';
import 'package:isometric_cs/common/widgets/inputs/app_search_field.dart';
import 'package:isometric_cs/common/widgets/inputs/app_segmented_control.dart';
import 'package:isometric_cs/common/widgets/inputs/app_select_field.dart';
import 'package:isometric_cs/common/widgets/inputs/app_switch_tile.dart';
import 'package:isometric_cs/common/widgets/inputs/app_text_field.dart';
import 'package:isometric_cs/common/widgets/layout/app_list_section.dart';
import 'package:isometric_cs/common/widgets/layout/app_list_tile.dart';
import 'package:isometric_cs/common/widgets/layout/app_section_header.dart';
import 'package:isometric_cs/common/widgets/layout/app_sized_box.dart';
import 'package:isometric_cs/common/widgets/navigation/app_bottom_sheet.dart';
import 'package:isometric_cs/common/widgets/navigation/app_navigation_bar.dart';
import 'package:isometric_cs/config/routes/app_routes.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/home/content/home_component_section.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

class HomeDesignSystemGallery extends StatefulWidget {
  const HomeDesignSystemGallery({required this.message, super.key});

  final String message;

  @override
  State<HomeDesignSystemGallery> createState() =>
      _HomeDesignSystemGalleryState();
}

class _HomeDesignSystemGalleryState extends State<HomeDesignSystemGallery> {
  late final TextEditingController _textController;
  var _checkboxValue = false;
  var _switchValue = true;
  var _selectedSegment = 0;
  var _selectedRadio = 0;
  var _selectedNavIndex = 0;
  String? _selectedOption;
  var _isButtonLoading = false;

  @override
  void initState() {
    super.initState();
    _textController = TextEditingController();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final segments = [
      l10n.designSystemSegmentOne,
      l10n.designSystemSegmentTwo,
      l10n.designSystemSegmentThree,
    ];

    return ListView(
      padding: const EdgeInsets.all(AppSpacing.lg),
      children: [
        AppSectionHeader(
          title: l10n.homeDesignSystemTitle,
          subtitle: '${l10n.homeDesignSystemSubtitle} ${widget.message}',
          actionLabel: l10n.designSystemSectionAction,
          onAction: () => _showInfoDialog(context),
        ),
        const AppSizedBox.lg(),
        HomeComponentSection(
          title: l10n.homePurchaseSectionTitle,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(l10n.homePurchaseSectionSubtitle),
              const AppSizedBox.lg(),
              AppButton(
                label: l10n.homePurchaseSectionButton,
                icon: Icons.workspace_premium_outlined,
                onPressed: () => context.push(AppRoutes.purchase),
              ),
            ],
          ),
        ),
        const AppSizedBox.lg(),
        HomeComponentSection(
          title: l10n.designSystemFoundation,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(l10n.designSystemCardDescription),
              const AppSizedBox.lg(),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: [
                  AppBadge(label: l10n.designSystemPrimaryButton),
                  AppBadge(
                    label: l10n.designSystemSuccess,
                    variant: AppBadgeVariant.success,
                  ),
                  AppBadge(
                    label: l10n.designSystemWarning,
                    variant: AppBadgeVariant.warning,
                  ),
                  AppBadge(
                    label: l10n.designSystemError,
                    variant: AppBadgeVariant.error,
                  ),
                  AppBadge(
                    label: l10n.designSystemInfo,
                    variant: AppBadgeVariant.info,
                  ),
                ],
              ),
            ],
          ),
        ),
        const AppSizedBox.lg(),
        HomeComponentSection(
          title: l10n.designSystemButtons,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: [
                  AppButton(
                    label: l10n.designSystemPrimaryButton,
                    onPressed: () => _showSuccessSnackbar(context),
                  ),
                  AppButton.secondary(
                    label: l10n.designSystemSecondaryButton,
                    onPressed: () => _showSuccessSnackbar(context),
                  ),
                  AppButton.outline(
                    label: l10n.designSystemOutlineButton,
                    onPressed: () => _showSuccessSnackbar(context),
                  ),
                  AppButton.ghost(
                    label: l10n.designSystemGhostButton,
                    onPressed: () => _showSuccessSnackbar(context),
                  ),
                  AppButton.secondary(
                    label: l10n.designSystemLoadingButton,
                    onPressed: _simulateButtonLoading,
                    isLoading: _isButtonLoading,
                  ),
                ],
              ),
              const AppSizedBox.lg(),
              Wrap(
                spacing: AppSpacing.sm,
                children: [
                  AppIconButton(
                    icon: Icons.favorite_border,
                    tooltip: l10n.designSystemPlainIcon,
                    onPressed: () => _showSuccessSnackbar(context),
                  ),
                  AppIconButton(
                    icon: Icons.add,
                    tooltip: l10n.designSystemFilledIcon,
                    variant: AppIconButtonVariant.filled,
                    onPressed: () => _showSuccessSnackbar(context),
                  ),
                  AppIconButton(
                    icon: Icons.more_horiz,
                    tooltip: l10n.designSystemTonalIcon,
                    variant: AppIconButtonVariant.tonal,
                    onPressed: () => _showSuccessSnackbar(context),
                  ),
                ],
              ),
            ],
          ),
        ),
        const AppSizedBox.lg(),
        HomeComponentSection(
          title: l10n.designSystemInputs,
          child: Column(
            children: [
              AppTextField(
                controller: _textController,
                label: l10n.loginEmailLabel,
                hint: l10n.designSystemNameHint,
                prefixIcon: Icons.person_outline,
              ),
              const AppSizedBox.lg(),
              AppSegmentedControl(
                segments: segments,
                selectedIndex: _selectedSegment,
                onChanged: (value) => setState(() => _selectedSegment = value),
              ),
              const AppSizedBox.sm(),
              Align(
                alignment: Alignment.centerLeft,
                child: Text(
                  l10n.designSystemSelected(segments[_selectedSegment]),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ),
              const AppSizedBox.sm(),
              AppCheckboxTile(
                title: l10n.designSystemCheckbox,
                subtitle: l10n.designSystemCheckboxSubtitle,
                value: _checkboxValue,
                onChanged: (value) => setState(() => _checkboxValue = value),
              ),
              AppSwitchTile(
                title: l10n.designSystemSwitch,
                subtitle: l10n.designSystemSwitchSubtitle,
                value: _switchValue,
                onChanged: (value) => setState(() => _switchValue = value),
              ),
              const AppSizedBox.lg(),
              AppSearchField(
                hint: l10n.designSystemSearchHint,
                clearTooltip: l10n.designSystemSearchClearTooltip,
                showNoResults: true,
                noResultsMessage: l10n.designSystemSearchNoResults,
              ),
              const AppSizedBox.lg(),
              AppSelectField<String>(
                label: l10n.designSystemSelectLabel,
                hint: l10n.designSystemSelectHint,
                items: _sizeOptions(l10n),
                value: _selectedOption,
                onChanged: (value) => setState(() => _selectedOption = value),
              ),
              const AppSizedBox.lg(),
              AppSelectField<String>(
                label: l10n.designSystemSelectDisabledLabel,
                items: _sizeOptions(l10n),
                value: 'medium',
                enabled: false,
              ),
              const AppSizedBox.lg(),
              RadioGroup<int>(
                groupValue: _selectedRadio,
                onChanged: (value) {
                  if (value != null) setState(() => _selectedRadio = value);
                },
                child: Column(
                  children: [
                    for (var index = 0; index < segments.length; index++)
                      AppRadioTile(value: index, title: segments[index]),
                  ],
                ),
              ),
              const AppSizedBox.sm(),
              Align(
                alignment: Alignment.centerLeft,
                child: Text(
                  l10n.designSystemSelected(segments[_selectedRadio]),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ),
            ],
          ),
        ),
        const AppSizedBox.lg(),
        HomeComponentSection(
          title: l10n.designSystemFeedback,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Column(
                children: [
                  AppStatusBanner(
                    title: l10n.designSystemSuccess,
                    message: l10n.designSystemStatusMessage,
                    variant: AppStatusBannerVariant.success,
                  ),
                  const AppSizedBox.sm(),
                  AppStatusBanner(
                    title: l10n.designSystemInfo,
                    message: l10n.designSystemStatusMessage,
                  ),
                  const AppSizedBox.sm(),
                  AppStatusBanner(
                    title: l10n.designSystemWarning,
                    message: l10n.designSystemStatusMessage,
                    variant: AppStatusBannerVariant.warning,
                  ),
                  const AppSizedBox.sm(),
                  AppStatusBanner(
                    title: l10n.designSystemError,
                    message: l10n.designSystemStatusMessage,
                    variant: AppStatusBannerVariant.error,
                  ),
                ],
              ),
              const AppSizedBox.lg(),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: [
                  AppButton.ghost(
                    label: l10n.designSystemShowSnackbar,
                    onPressed: () => _showSuccessSnackbar(context),
                  ),
                  AppButton.ghost(
                    label: l10n.designSystemShowDialog,
                    onPressed: () => _showInfoDialog(context),
                  ),
                ],
              ),
              const AppSizedBox.lg(),
              AppLoadingIndicator(message: l10n.loadingMessage),
              const AppSizedBox.lg(),
              AppEmptyState(
                title: l10n.designSystemEmptyTitle,
                description: l10n.designSystemEmptyDescription,
              ),
              const AppSizedBox.lg(),
              AppErrorState(
                message: l10n.designSystemErrorMessage,
              ),
            ],
          ),
        ),
        const AppSizedBox.lg(),
        HomeComponentSection(
          title: l10n.designSystemLayout,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(l10n.designSystemCardDescription),
              const AppSizedBox.lg(),
              const Divider(),
              const AppSizedBox.lg(),
              AppSectionHeader(
                title: l10n.designSystemLayout,
                subtitle: l10n.designSystemCardDescription,
              ),
            ],
          ),
        ),
        const AppSizedBox.lg(),
        HomeComponentSection(
          title: l10n.designSystemLists,
          child: AppListSection(
            margin: EdgeInsets.zero,
            children: [
              AppListTile(
                title: l10n.designSystemListAccount,
                subtitle: l10n.designSystemListAccountSubtitle,
                leading: const Icon(Icons.person_outline),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _showSuccessSnackbar(context),
              ),
              AppListTile(
                title: l10n.designSystemListNotifications,
                subtitle: l10n.designSystemListNotificationsSubtitle,
                leading: const Icon(Icons.notifications_outlined),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _showSuccessSnackbar(context),
              ),
              AppListTile(
                title: l10n.designSystemListPrivacy,
                subtitle: l10n.designSystemListPrivacySubtitle,
                leading: const Icon(Icons.lock_outline),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _showSuccessSnackbar(context),
              ),
            ],
          ),
        ),
        const AppSizedBox.lg(),
        HomeComponentSection(
          title: l10n.designSystemNavigation,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SizedBox(
                height: 140,
                child: Scaffold(
                  backgroundColor: Colors.transparent,
                  body: Center(
                    child: Text(
                      _navDestinations(l10n)[_selectedNavIndex],
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                  ),
                  bottomNavigationBar: AppNavigationBar(
                    currentIndex: _selectedNavIndex,
                    onDestinationSelected: (index) => setState(
                      () => _selectedNavIndex = index,
                    ),
                    destinations: [
                      AppNavigationDestination(
                        icon: Icons.home_outlined,
                        activeIcon: Icons.home,
                        label: l10n.homeAppBarTitle,
                      ),
                      AppNavigationDestination(
                        icon: Icons.person_outline,
                        activeIcon: Icons.person,
                        label: l10n.designSystemNavProfile,
                      ),
                    ],
                  ),
                ),
              ),
              const AppSizedBox.lg(),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                children: [
                  AppButton.ghost(
                    label: l10n.designSystemShowBottomSheet,
                    onPressed: () => _showBottomSheet(context),
                  ),
                  AppButton.ghost(
                    label: l10n.designSystemShowActionSheet,
                    onPressed: () => _showActionSheet(context),
                  ),
                ],
              ),
            ],
          ),
        ),
        const AppSizedBox.xl(),
      ],
    );
  }

  Future<void> _simulateButtonLoading() async {
    setState(() => _isButtonLoading = true);
    await Future<void>.delayed(const Duration(milliseconds: 700));
    if (mounted) setState(() => _isButtonLoading = false);
  }

  void _showSuccessSnackbar(BuildContext context) {
    AppSnackbar.showSuccess(
      context,
      message: context.l10n.genericSuccessMessage,
    );
  }

  void _showInfoDialog(BuildContext context) {
    unawaited(
      AppDialog.showInfo(
        context,
        title: context.l10n.homeDesignSystemTitle,
        message: context.l10n.homeDesignSystemSubtitle,
        buttonLabel: context.l10n.okButton,
      ),
    );
  }

  List<AppSelectOption<String>> _sizeOptions(AppLocalizations l10n) => [
    AppSelectOption(value: 'small', label: l10n.designSystemSizeSmall),
    AppSelectOption(value: 'medium', label: l10n.designSystemSizeMedium),
    AppSelectOption(value: 'large', label: l10n.designSystemSizeLarge),
  ];

  List<String> _navDestinations(AppLocalizations l10n) => [
    l10n.homeAppBarTitle,
    l10n.designSystemNavProfile,
  ];

  void _showBottomSheet(BuildContext context) {
    final l10n = context.l10n;
    unawaited(
      AppBottomSheet.show<void>(
        context,
        title: l10n.designSystemBottomSheetTitle,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(l10n.designSystemStatusMessage),
            const AppSizedBox.lg(),
            AppButton(
              label: l10n.okButton,
              onPressed: () => Navigator.of(context).pop(),
            ),
          ],
        ),
      ),
    );
  }

  void _showActionSheet(BuildContext context) {
    final l10n = context.l10n;
    unawaited(
      AppBottomSheet.showActionSheet<String>(
        context,
        title: l10n.designSystemActionSheetTitle,
        actions: [
          AppActionSheetAction(
            label: l10n.designSystemShareAction,
            value: 'share',
            isDefault: true,
          ),
          AppActionSheetAction(
            label: l10n.designSystemDeleteAction,
            value: 'delete',
            isDestructive: true,
          ),
        ],
        cancelLabel: l10n.cancelButton,
      ),
    );
  }

  @override
  void dispose() {
    _textController.dispose();
    super.dispose();
  }
}
