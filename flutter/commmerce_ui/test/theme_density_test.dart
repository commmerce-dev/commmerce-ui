import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// On desktop platforms Material defaults to a compact visual density, which shrinks an outlined
/// InputDecorator by 8px while the field keeps its control height. The theme pins standard density.
void main() {
  tearDown(() => debugDefaultTargetPlatformOverride = null);

  for (final platform in [TargetPlatform.windows, TargetPlatform.macOS, TargetPlatform.linux]) {
    group('on ${platform.name}', () {
      test('CmTheme uses standard visual density', () {
        debugDefaultTargetPlatformOverride = platform;
        expect(CmTheme.light().visualDensity, VisualDensity.standard);
        expect(CmTheme.dark().visualDensity, VisualDensity.standard);
        debugDefaultTargetPlatformOverride = null;
      });

      testWidgets('fields draw at the control height', (tester) async {
        debugDefaultTargetPlatformOverride = platform;
        await tester.pumpWidget(MaterialApp(
          theme: CmTheme.light(),
          home: Scaffold(
            body: Column(children: [
              CmSelect<int>(
                key: const Key('select'),
                label: 'Status',
                small: true,
                value: 1,
                options: const [CmSelectOption(1, 'One'), CmSelectOption(2, 'Two')],
                onChanged: (_) {},
              ),
              const CmTextField(key: Key('text'), label: 'Name'),
            ]),
          ),
        ));
        final ctx = tester.element(find.byKey(const Key('text')));
        final selectDecorator = find.descendant(of: find.byKey(const Key('select')), matching: find.byType(InputDecorator));
        final textDecorator = find.descendant(of: find.byKey(const Key('text')), matching: find.byType(InputDecorator));
        expect(tester.getSize(selectDecorator).height, CmControlHeight.sm);
        expect(tester.getSize(textDecorator).height, cmFieldHeight(ctx));
        // The 1px outline is painted inset by half its width, so the drawn border is one pixel shorter.
        expect(tester.renderObject(selectDecorator), _paintsBorderOfHeight(CmControlHeight.sm - 1));
        expect(tester.renderObject(textDecorator), _paintsBorderOfHeight(cmFieldHeight(ctx) - 1));
        debugDefaultTargetPlatformOverride = null;
      });
    });
  }
}

PaintPattern _paintsBorderOfHeight(double height) => paints
  ..something((method, args) {
    if (method != #drawRRect) return false;
    final rrect = args.first as RRect;
    if (rrect.height != height) throw 'outline drawn ${rrect.height} tall, expected $height';
    return true;
  });
