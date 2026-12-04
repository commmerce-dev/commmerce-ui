import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  // `sparkle` means the AI assistant (launchers, AI-written content); `star` stays for ratings and favourites.
  test('sparkle icon exists, differs from star and is two closed sparkles', () {
    expect(CmIcons.sparkle, 'sparkle');
    final d = cmIconPaths[CmIcons.sparkle]!;
    expect(d, isNot(cmIconPaths[CmIcons.star]));
    final parts = d.split(RegExp(r'(?=M)')).where((p) => p.trim().isNotEmpty).toList();
    expect(parts, hasLength(2));
    for (final p in parts) {
      expect(p.trim().toLowerCase().endsWith('z'), isTrue);
    }
  });

  testWidgets('CmIcon draws sparkle, with a semantic label when given', (tester) async {
    final handle = tester.ensureSemantics();
    await tester.pumpWidget(const Directionality(
      textDirection: TextDirection.ltr,
      child: Center(child: CmIcon(CmIcons.sparkle, size: 24, semanticLabel: 'Written by the AI assistant')),
    ));
    expect(find.byType(CmIcon), findsOneWidget);
    expect(tester.getSize(find.byType(CustomPaint).last), const Size(24, 24));
    expect(find.bySemanticsLabel('Written by the AI assistant'), findsOneWidget);
    handle.dispose();
  });
}
