import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// CmMenuItem.detail (web `cm-menu-item detail`, 1.27): short trailing text at the end of a menu row.
Widget app(Widget child, {TextDirection dir = TextDirection.ltr}) => MaterialApp(
      theme: CmTheme.light(),
      home: Directionality(textDirection: dir, child: Scaffold(body: Align(alignment: AlignmentDirectional.topStart, child: child))),
    );

const items = [
  CmMenuItem(label: 'Asha Rao', value: 'asha', detail: '3 open'),
  CmMenuItem(label: 'Ben Ortiz', detail: 'Away', shortcut: 'B'),
  CmMenuItem(label: 'Chen Li'),
];

Future<void> open(WidgetTester t, {TextDirection dir = TextDirection.ltr, ValueChanged<CmMenuItem>? onSelected}) async {
  t.view.physicalSize = const Size(1200, 800);
  t.view.devicePixelRatio = 1;
  addTearDown(t.view.reset);
  await t.pumpWidget(const SizedBox());
  await t.pumpWidget(app(CmActionMenu(label: 'Assign to', items: items, onSelected: onSelected), dir: dir));
  await t.tap(find.text('Assign to'));
  await t.pumpAndSettle();
}

void main() {
  testWidgets('defaults to null; rows without it show no detail', (t) async {
    expect(const CmMenuItem(label: 'Archive').detail, isNull);
    expect(const CmMenuItem.divider().detail, isNull);
    expect(const CmMenuItem.heading('Team').detail, isNull);
    await open(t);
    expect(find.byKey(const ValueKey('cm-menu-detail')), findsNWidgets(2));
  });

  testWidgets('12px text after the label and before the shortcut; read after the label', (t) async {
    final handle = t.ensureSemantics();
    await open(t);
    expect(t.widget<Text>(find.text('3 open')).style?.fontSize, 12);
    expect(t.getTopLeft(find.text('3 open')).dx, greaterThan(t.getTopRight(find.text('Asha Rao')).dx - 1));
    expect(t.getTopLeft(find.text('B')).dx, greaterThan(t.getTopRight(find.text('Away')).dx - 1));
    expect(find.bySemanticsLabel('Asha Rao, 3 open'), findsOneWidget);
    expect(find.bySemanticsLabel('Ben Ortiz, Away, B'), findsOneWidget);
    expect(find.bySemanticsLabel('Chen Li'), findsOneWidget);
    handle.dispose();
  });

  testWidgets('choosing still reports the item, detail included', (t) async {
    CmMenuItem? got;
    await open(t, onSelected: (it) => got = it);
    await t.tap(find.text('Asha Rao'));
    await t.pumpAndSettle();
    expect(got?.id, 'asha');
    expect(got?.detail, '3 open');
  });

  testWidgets('right-to-left: the detail sits left of the label', (t) async {
    await open(t, dir: TextDirection.rtl);
    expect(t.getTopRight(find.text('3 open')).dx, lessThanOrEqualTo(t.getTopLeft(find.text('Asha Rao')).dx + 1));
  });
}
