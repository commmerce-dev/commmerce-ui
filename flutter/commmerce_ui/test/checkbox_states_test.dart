import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Widget app(Widget child, {ThemeData? theme}) =>
    MaterialApp(theme: theme ?? CmTheme.light(), home: Scaffold(body: Center(child: SizedBox(width: 900, child: child))));

/// Every checkbox draws a visible box in every state, with a ticked or mixed one filled, as `<cm-checkbox>` does.
void main() {
  const selected = {WidgetState.selected};
  const disabled = {WidgetState.disabled};
  const selectedDisabled = {WidgetState.selected, WidgetState.disabled};

  for (final dark in [false, true]) {
    final mode = dark ? 'dark' : 'light';
    final c = dark ? CmColors.dark : CmColors.light;
    ThemeData theme() => dark ? CmTheme.dark() : CmTheme.light();

    testWidgets('CmCheckbox: unchecked, checked, mixed and disabled ($mode)', (t) async {
      await t.pumpWidget(app(
        Column(children: [
          CmCheckbox(label: 'Unchecked', value: false, onChanged: (_) {}),
          CmCheckbox(label: 'Checked', value: true, onChanged: (_) {}),
          CmCheckbox(label: 'Mixed', value: null, tristate: true, onChanged: (_) {}),
          const CmCheckbox(label: 'Disabled', value: false, onChanged: null),
          const CmCheckbox(label: 'Disabled checked', value: true, onChanged: null),
        ]),
        theme: theme(),
      ));
      await t.pumpAndSettle();
      final boxes = t.widgetList<Checkbox>(find.byType(Checkbox)).toList();
      expect(boxes, hasLength(5));
      for (final b in boxes) {
        final fill = b.fillColor!;
        // Empty boxes: an outline on the surface (input-filled when disabled).
        expect(fill.resolve(const {}), c.bgSurface);
        expect(fill.resolve(disabled), c.bgInputFilled);
        // Ticked boxes: filled, the mark in the primary action's text colour.
        expect(fill.resolve(selected), c.actionPrimary);
        expect(fill.resolve(selectedDisabled), c.textSecondary);
        expect(b.checkColor, c.actionPrimaryText);
      }
      expect(boxes[0].side!.color, c.borderStrong);
      expect(boxes[3].side!.color, c.textSecondary, reason: 'a disabled box keeps a visible outline');
      expect(c.borderStrong, isNot(c.bgSurface));
      expect(c.textSecondary, isNot(c.bgInputFilled));
      expect(c.actionPrimary, isNot(c.actionPrimaryText));
    });

    testWidgets('the table header select-all box is filled when ticked or mixed ($mode)', (t) async {
      const cols = [CmTableColumn(key: 'name', label: 'Name'), CmTableColumn(key: 'city', label: 'City')];
      for (final v in [false, true, null]) {
        await t.pumpWidget(app(CmTableHeader(columns: cols, selectAll: v, onSelectAll: (_) {}), theme: theme()));
        await t.pumpAndSettle();
        final b = t.widget<Checkbox>(find.byType(Checkbox));
        expect(b.value, v);
        expect(b.fillColor!.resolve(selected), c.actionPrimary);
        expect(b.fillColor!.resolve(const {}), c.bgSurface);
        expect(b.checkColor, c.actionPrimaryText);
        expect(b.side!.color, c.borderStrong);
      }
    });

    testWidgets('row checks in a selectable resource list match ($mode)', (t) async {
      final items = [for (final n in ['Order 1001', 'Order 1002']) CmResourceItem(id: n, semanticLabel: n, child: Text(n))];
      await t.pumpWidget(app(CmResourceList(items: items, selected: const {'Order 1001'}, onSelectionChanged: (_) {}), theme: theme()));
      await t.pumpAndSettle();
      for (final b in t.widgetList<Checkbox>(find.byType(Checkbox))) {
        expect(b.fillColor!.resolve(selected), c.actionPrimary);
        expect(b.fillColor!.resolve(const {}), c.bgSurface);
        expect(b.checkColor, c.actionPrimaryText);
      }
    });
  }

  for (final dark in [false, true]) {
    testWidgets('a ticked box paints its fill (${dark ? 'dark' : 'light'})', (t) async {
      final c = dark ? CmColors.dark : CmColors.light;
      await t.pumpWidget(app(Center(child: CmCheckbox(label: 'Checked', value: true, onChanged: (_) {})), theme: dark ? CmTheme.dark() : CmTheme.light()));
      await t.pumpAndSettle();
      expect(find.byType(Checkbox), paints..path(color: c.actionPrimary));
    });
  }
}
