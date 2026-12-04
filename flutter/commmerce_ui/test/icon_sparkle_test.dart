import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_drawing/path_drawing.dart';

void main() {
  // sparkle means "AI assistant / AI-generated", so it must not be the star (rating, favourite).
  test('sparkle icon exists, matches the web set and differs from star', () {
    final d = cmIconPaths[CmIcons.sparkle];
    expect(d, isNotNull);
    expect(d, isNot(cmIconPaths[CmIcons.star]));
    expect(cmDottedIcons.contains(CmIcons.sparkle), isFalse);
    final parts = d!.split(RegExp(r'(?=M)')).where((p) => p.trim().isNotEmpty).toList();
    expect(parts, hasLength(2), reason: 'a large and a small four-point sparkle');
    final box = parseSvgPathData(d).getBounds();
    expect(box.left, greaterThanOrEqualTo(2));
    expect(box.top, greaterThanOrEqualTo(2));
    expect(box.right, lessThanOrEqualTo(22));
    expect(box.bottom, lessThanOrEqualTo(22));
  });

  testWidgets('CmIcon draws sparkle with a label', (tester) async {
    await tester.pumpWidget(const MaterialApp(
      home: Scaffold(body: Center(child: CmIcon(CmIcons.sparkle, semanticLabel: 'AI assistant'))),
    ));
    expect(find.byType(CmIcon), findsOneWidget);
    expect(find.bySemanticsLabel('AI assistant'), findsOneWidget);
  });
}
