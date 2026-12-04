import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Widget app(Widget child) => MaterialApp(
      theme: CmTheme.light(),
      home: Scaffold(body: Center(child: SizedBox(width: 300, child: child))),
    );

const _options = [CmSelectOption('open', 'Open'), CmSelectOption('packed', 'Packed')];

void main() {
  group('CmSelect.semanticLabel', () {
    testWidgets('names the field without drawing a label', (t) async {
      final h = t.ensureSemantics();
      String? picked;
      await t.pumpWidget(app(StatefulBuilder(builder: (context, set) => CmSelect<String>(
            semanticLabel: 'Status for order #1001',
            options: _options,
            value: picked ?? 'open',
            onChanged: (v) => set(() => picked = v),
            small: true,
          ))));
      expect(find.bySemanticsLabel(RegExp('Status for order #1001')), findsOneWidget);
      expect(find.text('Status for order #1001'), findsNothing, reason: 'nothing is drawn');
      // The field is the whole widget: no label row above it.
      final field = t.getRect(find.byType(DropdownButtonFormField<String>));
      final whole = t.getRect(find.byType(CmSelect<String>));
      expect(whole.top, field.top);

      await t.tap(find.text('Open'));
      await t.pumpAndSettle();
      await t.tap(find.text('Packed').last);
      await t.pumpAndSettle();
      expect(picked, 'packed');
      h.dispose();
    });

    testWidgets('a visible label wins and is drawn as before', (t) async {
      await t.pumpWidget(app(CmSelect<String>(
            label: 'Status',
            semanticLabel: 'Status for order #1001',
            options: _options,
            value: 'open',
            onChanged: (_) {},
          )));
      expect(find.text('Status'), findsOneWidget);
      expect(find.bySemanticsLabel(RegExp('Status for order #1001')), findsNothing);
    });

    testWidgets('without semanticLabel the field keeps its label row', (t) async {
      await t.pumpWidget(app(CmSelect<String>(label: 'Status', options: _options, value: 'open', onChanged: (_) {})));
      final field = t.getRect(find.byType(DropdownButtonFormField<String>));
      final whole = t.getRect(find.byType(CmSelect<String>));
      expect(field.top, greaterThan(whole.top));
    });
  });
}
