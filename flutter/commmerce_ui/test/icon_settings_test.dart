import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('settings icon is a gear: a closed toothed outline and a hub, no loose rays', () {
    final d = cmIconPaths[CmIcons.settings]!;
    expect(d.contains('M4 12h2'), isFalse);
    final subpaths = d.split(RegExp(r'(?=[Mm])')).map((s) => s.trim()).toList();
    expect(subpaths.length, 2);
    for (final s in subpaths) {
      expect(s.toLowerCase().endsWith('z'), isTrue, reason: s);
    }
  });
}
