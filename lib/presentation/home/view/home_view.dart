import 'dart:async';

import 'package:isometric_cs/common/widgets/feedback/app_error_state.dart';
import 'package:isometric_cs/common/widgets/feedback/app_loading_indicator.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:isometric_cs/presentation/home/content/home_design_system_gallery.dart';
import 'package:isometric_cs/presentation/home/view_model/home_cubit.dart';
import 'package:isometric_cs/presentation/home/view_model/home_state.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';

class HomeView extends StatefulWidget {
  const HomeView({super.key});

  @override
  State<HomeView> createState() => _HomeViewState();
}

class _HomeViewState extends State<HomeView> {
  final HomeCubit _cubit = AppInjector.inject.get<HomeCubit>();

  @override
  void initState() {
    super.initState();
    unawaited(_cubit.loadHome());
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;

    return BlocProvider.value(
      value: _cubit,
      child: Scaffold(
        appBar: AppBar(
          title: Text(l10n.homeAppBarTitle),
        ),
        body: SafeArea(
          top: false,
          child: BlocBuilder<HomeCubit, HomeState>(
            builder: (context, state) {
              if (state is HomeLoading) {
                return AppLoadingIndicator(message: l10n.loadingMessage);
              }
              if (state is HomeError) {
                return AppErrorState(
                  message: state.message,
                  retryLabel: l10n.retryButton,
                  onRetry: () => unawaited(_cubit.loadHome()),
                );
              }
              if (state is HomeLoaded) {
                return HomeDesignSystemGallery(message: state.message);
              }
              return const SizedBox.shrink();
            },
          ),
        ),
      ),
    );
  }

  @override
  void dispose() {
    unawaited(_cubit.close());
    super.dispose();
  }
}
