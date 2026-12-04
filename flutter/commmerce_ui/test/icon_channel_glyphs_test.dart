import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_drawing/path_drawing.dart';

void main() {
  // Monochrome channel glyphs label where an item came from (a social or messaging channel).
  const channels = [CmIcons.instagram, CmIcons.facebook];

  test('channel glyphs exist, are distinct and stay on the 24px grid', () {
    for (final n in channels) {
      final d = cmIconPaths[n];
      expect(d, isNotNull, reason: n);
      expect(cmDottedIcons.contains(n), isFalse);
      expect(cmIconPaths.entries.where((e) => e.key != n && e.value == d), isEmpty, reason: n);
      final box = parseSvgPathData(d!).getBounds();
      expect(box.left, greaterThanOrEqualTo(2));
      expect(box.top, greaterThanOrEqualTo(2));
      expect(box.right, lessThanOrEqualTo(22));
      expect(box.bottom, lessThanOrEqualTo(22));
    }
  });

  testWidgets('CmIcon draws a channel glyph with a label', (tester) async {
    await tester.pumpWidget(const MaterialApp(
      home: Scaffold(
        body: Row(children: [
          CmIcon(CmIcons.instagram, semanticLabel: 'From Instagram'),
          CmIcon(CmIcons.facebook, semanticLabel: 'From Facebook'),
        ]),
      ),
    ));
    expect(find.byType(CmIcon), findsNWidgets(2));
    expect(find.bySemanticsLabel('From Instagram'), findsOneWidget);
    expect(find.bySemanticsLabel('From Facebook'), findsOneWidget);
  });
}
