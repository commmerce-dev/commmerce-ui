import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// A page with a counter button and, when [open], a docked side panel beside it.
class _Host extends StatefulWidget {
  const _Host({this.dir = TextDirection.ltr});
  final TextDirection dir;
  @override
  State<_Host> createState() => _HostState();
}

class _HostState extends State<_Host> {
  bool open = true;
  int taps = 0;
  @override
  Widget build(BuildContext context) => MaterialApp(
        theme: CmTheme.light(),
        home: Directionality(
          textDirection: widget.dir,
          child: Scaffold(
            body: Row(children: [
              Expanded(child: Center(child: CmButton(label: 'Count $taps', onPressed: () => setState(() => taps++)))),
              if (open)
                CmDockedSidePanel(
                  title: 'Order #1042',
                  onClose: () => setState(() => open = false),
                  actions: [CmButton(label: 'Save note', onPressed: () {})],
                  child: const Text('Gift wrap'),
                ),
            ]),
          ),
        ),
      );
}

void main() {
  testWidgets('sits beside the page at the end edge; the page stays usable', (t) async {
    t.view.physicalSize = const Size(1200, 800);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await t.pumpWidget(const _Host());
    await t.pumpAndSettle();
    final r = t.getRect(find.byType(CmDockedSidePanel));
    expect(r.width, 450);
    expect(r.right, 1200);
    expect(r.height, 800);
    expect(find.text('Order #1042'), findsOneWidget);
    expect(find.text('Save note'), findsOneWidget);
    await t.tap(find.text('Count 0'));
    await t.pump();
    expect(find.text('Count 1'), findsOneWidget);
    expect(find.byType(CmDockedSidePanel), findsOneWidget);
    // Not a route: nothing to pop.
    expect(Navigator.of(t.element(find.text('Count 1'))).canPop(), isFalse);
  });

  testWidgets('Esc inside and the close button call onClose', (t) async {
    t.view.physicalSize = const Size(1200, 800);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await t.pumpWidget(const _Host());
    await t.pumpAndSettle();
    await t.sendKeyEvent(LogicalKeyboardKey.escape);
    await t.pumpAndSettle();
    expect(find.byType(CmDockedSidePanel), findsNothing);

    await t.pumpWidget(const SizedBox());
    await t.pumpWidget(const _Host());
    await t.pumpAndSettle();
    await t.tap(find.bySemanticsLabel('Close'));
    await t.pumpAndSettle();
    expect(find.byType(CmDockedSidePanel), findsNothing);
  });

  testWidgets('docks at the left edge in right-to-left layouts and is named for screen readers', (t) async {
    t.view.physicalSize = const Size(1200, 800);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    final handle = t.ensureSemantics();
    await t.pumpWidget(const _Host(dir: TextDirection.rtl));
    await t.pumpAndSettle();
    expect(t.getRect(find.byType(CmDockedSidePanel)).left, 0);
    expect(find.bySemanticsLabel('Order #1042'), findsWidgets);
    handle.dispose();
  });
}
