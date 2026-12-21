import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

// The header bar keeps its controls against the end edge and its logo at full size (before 1.32.6 the store
// name's loose flex share was left empty after the last control, and the logo got a sliver of the free space).
void main() {
  Future<void> pump(WidgetTester tester, double width, {Widget? logo}) async {
    tester.view.physicalSize = Size(width, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(MaterialApp(
      theme: CmTheme.light(),
      home: Scaffold(
        body: Column(children: [
          CmHeaderBar(
            logo: logo ?? const SizedBox(key: Key('logo'), width: 108, height: 20),
            storeName: 'preprod.commmerce.com',
            onStoreTap: () {},
            actions: [CmButton(label: 'Hire an expert', onPressed: () {}), CmButton(label: 'My subscription', variant: CmButtonVariant.primary, onPressed: () {})],
            walletBalance: '₹ 2,312',
            userName: 'Demo user',
            end: const [SizedBox(key: Key('end'), width: 36, height: 36)],
          ),
        ]),
      ),
    ));
  }

  testWidgets('desktop: the last control ends at the bar padding, the logo keeps its width', (tester) async {
    await pump(tester, 1440);
    expect(tester.getRect(find.byKey(const Key('end'))).right, closeTo(1440 - CmSpace.s20, 0.5));
    expect(tester.getSize(find.byKey(const Key('logo'))).width, 108);
    // The store name sits after the logo, not pushed to the middle.
    expect(tester.getRect(find.text('preprod.commmerce.com')).left, lessThan(108 + 20 + 48 + 1));
  });

  testWidgets('a logo wider than 200px is held to 200px', (tester) async {
    await pump(tester, 1440, logo: const SizedBox(key: Key('logo'), width: 400, height: 20));
    expect(tester.getSize(find.byKey(const Key('logo'))).width, 200);
  });

  testWidgets('narrow window: no overflow, the last control still at the end', (tester) async {
    await pump(tester, 700);
    expect(tester.takeException(), isNull);
    expect(tester.getRect(find.byKey(const Key('end'))).right, closeTo(700 - CmSpace.s20, 0.5));
  });
}
