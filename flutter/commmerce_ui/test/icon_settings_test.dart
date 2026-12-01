import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('settings icon is a gear, not a sun with rays', () {
    final d = cmIconPaths[CmIcons.settings]!;
    expect(d, isNot(contains('M4 12h2M18 12h2')));
    final subpaths = d.split(RegExp(r'(?=M)'));
    expect(subpaths, hasLength(2));
    for (final s in subpaths) {
      expect(s.trim().endsWith('z'), isTrue);
    }
  });
}
