import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path_drawing/path_drawing.dart';

void main() {
  // sparkle means the AI assistant (launchers, AI-generated content); star keeps meaning rating or favourite.
  test('sparkle is its own icon, not star, drawn inside the 24px grid', () {
    expect(CmIcons.sparkle, 'sparkle');
    final d = cmIconPaths[CmIcons.sparkle]!;
    expect(d, isNot(cmIconPaths[CmIcons.star]));
    expect(cmDottedIcons, isNot(contains(CmIcons.sparkle)));
    final b = parseSvgPathData(d).getBounds();
    expect(b.left, greaterThanOrEqualTo(2));
    expect(b.top, greaterThanOrEqualTo(2));
    expect(b.right, lessThanOrEqualTo(22));
    expect(b.bottom, lessThanOrEqualTo(22));
  });

  testWidgets('CmIcon(CmIcons.sparkle) with a label is named for its meaning', (tester) async {
    final handle = tester.ensureSemantics();
    await tester.pumpWidget(const Directionality(
      textDirection: TextDirection.ltr,
      child: Center(child: CmIcon(CmIcons.sparkle, semanticLabel: 'AI-generated')),
    ));
    expect(find.bySemanticsLabel('AI-generated'), findsOneWidget);
    handle.dispose();
  });
}
