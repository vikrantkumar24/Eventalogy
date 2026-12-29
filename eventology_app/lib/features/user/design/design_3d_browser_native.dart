import 'package:flutter/material.dart';

import 'design_3d_browser_screen.dart';

Future<void> openStudio3dInApp(BuildContext context, String designId) async {
  await Navigator.of(context).push(
    MaterialPageRoute(
      builder: (_) => Design3DBrowserScreen(designId: designId),
    ),
  );
}
