import 'dart:async';
import 'dart:developer';

import 'package:bloc/bloc.dart';
import 'package:flutter/widgets.dart';

class AppBlocObserver extends BlocObserver {
  const AppBlocObserver();

  @override
  void onChange(BlocBase<dynamic> bloc, Change<dynamic> change) {
    super.onChange(bloc, change);
    log('onChange(${bloc.runtimeType}, $change)');
  }

  @override
  void onError(BlocBase<dynamic> bloc, Object error, StackTrace stackTrace) {
    log('onError(${bloc.runtimeType}, $error, $stackTrace)');
    super.onError(bloc, error, stackTrace);
  }
}

void _logErrorOrigin(FlutterErrorDetails details) {
  final context = details.context;
  if (context != null) {
    log('Contexto do erro (widget): $context');
  }

  final stack = details.stack?.toString() ?? '';
  final projectFrame = stack
      .split('\n')
      .where(
        (line) => line.contains('/lib/') && !line.contains('package:flutter/'),
      );
  if (projectFrame.isNotEmpty) {
    log('Origem do erro (tela/widget): ${projectFrame.first.trim()}');
  }
}

Future<void> bootstrap(FutureOr<Widget> Function() builder) async {
  FlutterError.onError = (details) {
    log(details.exceptionAsString(), stackTrace: details.stack);
    debugPrintStack(
      stackTrace: details.stack,
    );
    _logErrorOrigin(details);
  };

  Bloc.observer = const AppBlocObserver();

  // Add cross-flavor configuration here

  runApp(await builder());
}
