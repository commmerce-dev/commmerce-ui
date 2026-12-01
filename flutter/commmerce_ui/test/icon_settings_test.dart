import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  // The settings icon was a circle with eight loose rays (it read as a sun). It is a gear: a hole and a toothed rim.
  test('settings icon is a gear, not a sun', () {
    final d = cmIconPaths[CmIcons.settings]!;
    expect(d, isNot(contains('M4 12h2M18 12h2')));
    final parts = d.split(RegExp(r'(?=M)')).where((p) => p.trim().isNotEmpty).toList();
    expect(parts, hasLength(2));
    for (final p in parts) {
      expect(p.trim().toLowerCase().endsWith('z'), isTrue);
    }
  });
}
