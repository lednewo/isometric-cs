import 'dart:async';

import 'package:isometric_cs/common/widgets/feedback/app_error_state.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';
import 'package:isometric_cs/config/routes/app_routes.dart';
import 'package:isometric_cs/presentation/splash/content/splash_loading_content.dart';
import 'package:isometric_cs/presentation/splash/view_model/splash_cubit.dart';
import 'package:isometric_cs/presentation/splash/view_model/splash_state.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

class SplashView extends StatefulWidget {
  const SplashView({super.key});

  @override
  State<SplashView> createState() => _SplashViewState();
}

class _SplashViewState extends State<SplashView> {
  final SplashCubit _cubit = AppInjector.inject.get<SplashCubit>();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      unawaited(_cubit.initialize());
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: BlocConsumer<SplashCubit, SplashState>(
          bloc: _cubit,
          listener: (context, state) {
            if (state is SplashLoaded) {
              context.go(AppRoutes.login);
            }
          },
          builder: (context, state) {
            if (state is SplashError) {
              return AppErrorState(message: state.message);
            }

            return const SplashLoadingContent();
          },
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
