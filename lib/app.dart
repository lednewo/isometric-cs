import 'package:isometric_cs/common/styles/app_theme.dart';
import 'package:isometric_cs/config/routes/app_router.dart';
import 'package:isometric_cs/l10n/l10n.dart';
import 'package:cupertino_ui/cupertino_ui.dart'
    show GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart'
    show GlobalWidgetsLocalizations;
import 'package:material_ui/material_ui.dart';

class App extends StatelessWidget {
  const App({super.key});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () => FocusScope.of(context).unfocus(),
      child: MaterialApp.router(
        theme: AppTheme.lightTheme,
        darkTheme: AppTheme.darkTheme,
        // AppLocalizations.localizationsDelegates (gerado pelo flutter
        // gen-l10n) importa GlobalMaterialLocalizations/GlobalCupertinoLocalizations
        // de package:flutter_localizations, que ainda implementa as classes
        // MaterialLocalizations/CupertinoLocalizations do flutter/material.dart
        // legado. Como os widgets do app usam package:material_ui e
        // package:cupertino_ui (tipos distintos com o mesmo nome), é preciso
        // montar a lista manualmente com os delegates desses pacotes.
        localizationsDelegates: const [
          AppLocalizations.delegate,
          GlobalMaterialLocalizations.delegate,
          GlobalCupertinoLocalizations.delegate,
          GlobalWidgetsLocalizations.delegate,
        ],
        supportedLocales: AppLocalizations.supportedLocales,
        routerConfig: appRouter,
      ),
    );
  }
}
