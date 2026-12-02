import 'package:isometric_cs/app.dart';
import 'package:isometric_cs/bootstrap.dart';
import 'package:isometric_cs/config/app_initializer.dart';
import 'package:isometric_cs/config/inject/app_injector.dart';

Future<void> main() async {
  await AppInitializer.initialize(AppFlavor.development);
  await bootstrap(() => const App());
}
