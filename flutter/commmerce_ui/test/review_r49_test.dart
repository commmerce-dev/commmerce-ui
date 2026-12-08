// Review R49: Flutter contrast, focus and text-scale fixes.
import 'dart:math' as math;

import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/foundation.dart' show listEquals;
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'board_test.dart' show Pipeline;

Widget app(Widget child, {ThemeData? theme, double textScale = 1}) => MaterialApp(
      theme: theme ?? CmTheme.light(),
      home: MediaQuery(
        data: MediaQueryData(textScaler: TextScaler.linear(textScale)),
        child: Scaffold(body: Align(alignment: Alignment.topLeft, child: Padding(padding: const EdgeInsets.all(16), child: child))),
      ),
    );

double _lum(Color c) {
  double ch(double v) => v <= 0.04045 ? v / 12.92 : math.pow((v + 0.055) / 1.055, 2.4).toDouble();
  return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
}

double contrast(Color a, Color b) {
  final x = _lum(a), y = _lum(b);
  return (math.max(x, y) + 0.05) / (math.min(x, y) + 0.05);
}

bool hasFocusRing(WidgetTester t, Finder within, Color ring) => t
    .widgetList<DecoratedBox>(find.descendant(of: within, matching: find.byType(DecoratedBox)))
    .map((w) => w.decoration)
    .whereType<BoxDecoration>()
    .any((d) => d.boxShadow?.any((s) => s.color == ring && s.spreadRadius == 4) ?? false);

void main() {
  for (final dark in [false, true]) {
    final mode = dark ? 'dark' : 'light';
    test('ColorScheme on-colours reach 4.5:1 on error and secondary ($mode)', () {
      final s = (dark ? CmTheme.dark() : CmTheme.light()).colorScheme;
      expect(contrast(s.onError, s.error), greaterThanOrEqualTo(4.5), reason: 'onError on error');
      expect(contrast(s.onSecondary, s.secondary), greaterThanOrEqualTo(4.5), reason: 'onSecondary on secondary');
      expect(contrast(s.onPrimary, s.primary), greaterThanOrEqualTo(4.5), reason: 'onPrimary on primary');
    });
  }

  testWidgets('CmToggle shows a focus ring on keyboard focus, and none before', (t) async {
    final c = CmColors.light;
    var on = false;
    await t.pumpWidget(app(StatefulBuilder(builder: (context, set) => CmToggle(value: on, label: 'Email me', onChanged: (v) => set(() => on = v)))));
    final toggle = find.byType(CmToggle);
    expect(hasFocusRing(t, toggle, c.borderStrong), isFalse);
    FocusManager.instance.highlightStrategy = FocusHighlightStrategy.alwaysTraditional;
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.pumpAndSettle();
    expect(hasFocusRing(t, toggle, c.borderStrong), isTrue);
    await t.sendKeyEvent(LogicalKeyboardKey.space);
    await t.pumpAndSettle();
    expect(on, isTrue);
    FocusManager.instance.highlightStrategy = FocusHighlightStrategy.automatic;
  });

  testWidgets('CmCheckbox is one Tab stop, and the keyboard still toggles it', (t) async {
    bool? v = false;
    await t.pumpWidget(app(StatefulBuilder(builder: (context, set) => Column(mainAxisSize: MainAxisSize.min, children: [
          CmCheckbox(label: 'First', value: v, onChanged: (x) => set(() => v = x)),
          const CmCheckbox(label: 'Second', value: false, onChanged: _noop),
        ]))));
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.pump();
    final first = FocusManager.instance.primaryFocus;
    expect(find.descendant(of: find.widgetWithText(CmCheckbox, 'First'), matching: find.byType(Checkbox)), findsOneWidget);
    expect(first?.context?.findAncestorWidgetOfExactType<CmCheckbox>()?.label, 'First');
    await t.sendKeyEvent(LogicalKeyboardKey.space);
    await t.pump();
    expect(v, isTrue);
    // The next Tab goes straight to the second checkbox: no second stop inside the first.
    await t.sendKeyEvent(LogicalKeyboardKey.tab);
    await t.pump();
    expect(FocusManager.instance.primaryFocus?.context?.findAncestorWidgetOfExactType<CmCheckbox>()?.label, 'Second');
    // Clicking the label still toggles.
    await t.tap(find.text('First'));
    await t.pump();
    expect(v, isFalse);
  });

  for (final scale in [2.0, 3.0]) {
    for (final iconOnly in [false, true]) {
      testWidgets('CmButton grows at text scale $scale instead of clipping (iconOnly: $iconOnly)', (t) async {
        await t.pumpWidget(app(
          CmButton(label: 'Save changes', icon: iconOnly ? CmIcons.settings : null, iconOnly: iconOnly, count: 12, onPressed: () {}),
          textScale: scale,
        ));
        expect(t.takeException(), isNull);
        final button = find.byType(CmButton);
        // The count badge is at least as tall as its digits.
        final digits = find.descendant(of: button, matching: find.text('12'));
        final badge = find.ancestor(of: digits, matching: find.byType(DecoratedBox)).first;
        // (A Text's own size is clamped to its box, so compare with the scaled font size: these styles use height 1.)
        double need(Text w) => w.style!.fontSize! * scale * (w.style!.height ?? 1);
        expect(t.getSize(badge).height, greaterThanOrEqualTo(need(t.widget<Text>(digits))));
        if (!iconOnly) {
          // The drawn box is at least as tall as its label, and never below the control height.
          final label = find.text('Save changes');
          final box = find.ancestor(of: label, matching: find.byType(DecoratedBox)).first;
          expect(t.getSize(box).height, greaterThanOrEqualTo(math.max(need(t.widget<Text>(label)), CmControlHeight.md)));
        }
      });
    }
  }

  testWidgets('CmButton keeps its normal height at text scale 1', (t) async {
    await t.pumpWidget(app(CmButton(label: 'Save', onPressed: () {})));
    // The drawn box (not the touch hit area around it): 36 on desktops, 40 on touch screens, as before.
    final drawn = t.getSize(find.descendant(of: find.byType(CmButton), matching: find.byType(DecoratedBox)).first).height;
    expect(drawn, anyOf(CmControlHeight.md, CmControlHeight.lg));
  });

  testWidgets('a dragged board card uses CmShadow.lg', (t) async {
    await t.pumpWidget(MaterialApp(theme: CmTheme.light(), home: const Scaffold(body: Align(alignment: Alignment.topLeft, child: Pipeline()))));
    final g = await t.startGesture(t.getCenter(find.text('Asha Mart')), kind: PointerDeviceKind.mouse);
    await g.moveBy(const Offset(10, 0));
    await t.pump();
    final shadows = t.widgetList<DecoratedBox>(find.byType(DecoratedBox)).map((w) => w.decoration).whereType<BoxDecoration>().map((d) => d.boxShadow).whereType<List<BoxShadow>>();
    expect(shadows.any((s) => listEquals(s, CmShadow.lg)), isTrue);
    expect(shadows.any((s) => s.any((x) => x.color == const Color(0x2E000000))), isFalse);
    await g.up();
    await t.pump();
  });
}

void _noop(bool? _) {}
