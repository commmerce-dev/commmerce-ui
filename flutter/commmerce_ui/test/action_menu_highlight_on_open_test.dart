import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// CmActionMenu.highlightOnOpen (web `cm-action-menu highlight-on-open`): with `keyboard`, a tap or click opens the
/// menu with no highlighted first choice; only a keyboard opening highlights it.
Widget app(Widget child) => MaterialApp(
      theme: CmTheme.light(),
      home: Scaffold(body: Align(alignment: AlignmentDirectional.topStart, child: child)),
    );

const items = [
  CmMenuItem(label: 'Export as CSV', value: 'csv'),
  CmMenuItem(label: 'Export as Excel', value: 'xlsx', disabled: true),
  CmMenuItem(label: 'Export as PDF', value: 'pdf'),
];

Future<void> mount(WidgetTester t, {CmMenuHighlight? highlight, ValueChanged<CmMenuItem>? onSelected}) async {
  t.view.physicalSize = const Size(1200, 800);
  t.view.devicePixelRatio = 1;
  addTearDown(t.view.reset);
  await t.pumpWidget(app(highlight == null
      ? CmActionMenu(label: 'Export', items: items, onSelected: onSelected)
      : CmActionMenu(label: 'Export', items: items, onSelected: onSelected, highlightOnOpen: highlight)));
}

String? focusedLabel() => FocusManager.instance.primaryFocus?.debugLabel;

void main() {
  testWidgets('defaults to always: a tap focuses the first choice', (t) async {
    expect(const CmActionMenu(items: items).highlightOnOpen, CmMenuHighlight.always);
    await mount(t);
    await t.tap(find.text('Export'));
    await t.pumpAndSettle();
    expect(focusedLabel(), 'CmActionMenu item 0');
  });

  testWidgets('keyboard: a tap opens with focus on the menu, no choice focused', (t) async {
    await mount(t, highlight: CmMenuHighlight.keyboard);
    await t.tap(find.text('Export'));
    await t.pumpAndSettle();
    expect(find.text('Export as CSV'), findsOneWidget);
    expect(focusedLabel(), 'CmActionMenu menu');
  });

  testWidgets('keyboard: after a tap, ↓ starts at the first choice and ↑ at the last; Esc returns to the trigger', (t) async {
    await mount(t, highlight: CmMenuHighlight.keyboard);
    await t.tap(find.text('Export'));
    await t.pumpAndSettle();
    await t.sendKeyEvent(LogicalKeyboardKey.arrowDown);
    await t.pumpAndSettle();
    expect(focusedLabel(), 'CmActionMenu item 0');
    await t.sendKeyEvent(LogicalKeyboardKey.escape);
    await t.pumpAndSettle();
    expect(find.text('Export as CSV'), findsNothing);
    expect(focusedLabel(), 'CmActionMenu trigger');

    await t.tap(find.text('Export'));
    await t.pumpAndSettle();
    await t.sendKeyEvent(LogicalKeyboardKey.arrowUp);
    await t.pumpAndSettle();
    expect(focusedLabel(), 'CmActionMenu item 2');
  });

  testWidgets('keyboard: Enter and ↓ on the trigger still focus the first choice', (t) async {
    await mount(t, highlight: CmMenuHighlight.keyboard);
    await t.tap(find.text('Export'));
    await t.pumpAndSettle();
    await t.sendKeyEvent(LogicalKeyboardKey.escape);
    await t.pumpAndSettle();
    expect(focusedLabel(), 'CmActionMenu trigger');
    await t.sendKeyEvent(LogicalKeyboardKey.enter);
    await t.pumpAndSettle();
    expect(focusedLabel(), 'CmActionMenu item 0');
    await t.sendKeyEvent(LogicalKeyboardKey.escape);
    await t.pumpAndSettle();
    await t.sendKeyEvent(LogicalKeyboardKey.arrowDown);
    await t.pumpAndSettle();
    expect(focusedLabel(), 'CmActionMenu item 0');
  });

  testWidgets('keyboard: tapping a choice still selects it; tapping the trigger again closes', (t) async {
    CmMenuItem? got;
    await mount(t, highlight: CmMenuHighlight.keyboard, onSelected: (it) => got = it);
    await t.tap(find.text('Export'));
    await t.pumpAndSettle();
    await t.tap(find.text('Export as PDF'));
    await t.pumpAndSettle();
    expect(got?.id, 'pdf');
    expect(find.text('Export as PDF'), findsNothing);
    await t.tap(find.text('Export'));
    await t.pumpAndSettle();
    await t.tap(find.text('Export'));
    await t.pumpAndSettle();
    expect(find.text('Export as PDF'), findsNothing);
  });
}
