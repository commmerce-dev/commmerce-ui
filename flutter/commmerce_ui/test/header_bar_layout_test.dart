import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

// The header bar keeps its controls against the end edge and its logo at full size (before 1.32.6 the store
// name's loose flex share was left empty after the last control, and the logo got a sliver of the free space).
// The logo gives way last and the store name hides rather than overflow when the controls leave little room.
void main() {
  Future<void> pump(
    WidgetTester tester,
    double width, {
    Widget? logo,
    String store = 'preprod.commmerce.com',
    bool search = false,
    bool menu = false,
    int actions = 2,
    String wallet = '₹ 2,312',
    String user = 'Demo user',
    int ends = 1,
    TextDirection dir = TextDirection.ltr,
  }) async {
    tester.view.physicalSize = Size(width, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(MaterialApp(
      theme: CmTheme.light(),
      home: Directionality(
        textDirection: dir,
        child: Scaffold(
          body: Column(children: [
            CmHeaderBar(
              logo: logo ?? const SizedBox(key: Key('logo'), width: 108, height: 20),
              storeName: store,
              onStoreTap: () {},
              onMenuTap: menu ? () {} : null,
              search: search ? const CmGlobalSearch(label: 'Search') : null,
              actions: [for (var i = 0; i < actions; i++) CmButton(label: 'Action ${i + 1}', onPressed: () {})],
              walletBalance: wallet,
              userName: user,
              end: [for (var i = 0; i < ends; i++) SizedBox(key: Key('end$i'), width: 36, height: 36)],
            ),
          ]),
        ),
      ),
    ));
    await tester.pump();
  }

  Rect last(WidgetTester tester, int ends) => tester.getRect(find.byKey(Key('end${ends - 1}')));
  double pad(double width) => width < CmBreakpoints.tablet ? CmSpace.s16 : CmSpace.s20;

  testWidgets('desktop: the last control ends at the bar padding, the logo keeps its width', (tester) async {
    await pump(tester, 1440);
    expect(last(tester, 1).right, closeTo(1440 - CmSpace.s20, 0.5));
    expect(tester.getSize(find.byKey(const Key('logo'))).width, 108);
    // The store name sits after the logo, not pushed to the middle.
    expect(tester.getRect(find.text('preprod.commmerce.com')).left, lessThan(108 + 20 + 48 + 1));
  });

  testWidgets('a logo wider than 200px is held to 200px', (tester) async {
    await pump(tester, 1440, logo: const SizedBox(key: Key('logo'), width: 400, height: 20));
    expect(tester.getSize(find.byKey(const Key('logo'))).width, 200);
  });

  testWidgets('right to left: the last control sits at the start padding on the left', (tester) async {
    await pump(tester, 1440, dir: TextDirection.rtl);
    expect(last(tester, 1).left, closeTo(CmSpace.s20, 0.5));
    expect(tester.getRect(find.byKey(const Key('logo'))).right, closeTo(1440 - CmSpace.s20, 0.5));
  });

  // Crowded bars: nothing overflows and the controls stay against the end edge; the logo and store name give way.
  final crowded = <String, ({double w, bool search, bool menu, int actions, String wallet, String user, int ends, String store, double logoW})>{
    '320px phone: menu, search, two end widgets': (w: 320, search: true, menu: true, actions: 2, wallet: '₹ 2,312', user: 'Demo user', ends: 2, store: 'preprod.commmerce.com', logoW: 120),
    '360px phone: menu, search, two end widgets': (w: 360, search: true, menu: true, actions: 2, wallet: '₹ 2,312', user: 'Demo user', ends: 2, store: 'preprod.commmerce.com', logoW: 120),
    '640px: search, a six-figure wallet and a long user name': (w: 640, search: true, menu: true, actions: 2, wallet: '₹ 1,23,456', user: 'Aishwarya Ramachandran Iyer', ends: 1, store: 'preprod.commmerce.com', logoW: 108),
    '660px: search, a six-figure wallet and a long user name': (w: 660, search: true, menu: true, actions: 2, wallet: '₹ 1,23,456', user: 'Aishwarya Ramachandran Iyer', ends: 1, store: 'preprod.commmerce.com', logoW: 108),
    '901px: inline search, four actions, a 200px logo': (w: 901, search: true, menu: false, actions: 4, wallet: '₹ 2,312', user: 'Demo user', ends: 1, store: 'preprod.commmerce.com', logoW: 200),
    '1024px: inline search, three actions, a 200px logo': (w: 1024, search: true, menu: false, actions: 3, wallet: '₹ 2,312', user: 'Demo user', ends: 1, store: 'preprod.commmerce.com', logoW: 200),
    '1100px: inline search and a long store name': (w: 1100, search: true, menu: false, actions: 2, wallet: '₹ 2,312', user: 'Demo user', ends: 1, store: 'north-india-wholesale-traders-and-distributors.commmerce.com', logoW: 108),
  };
  for (final e in crowded.entries) {
    testWidgets(e.key, (tester) async {
      final v = e.value;
      await pump(tester, v.w,
          logo: SizedBox(key: const Key('logo'), width: v.logoW, height: 20),
          search: v.search, menu: v.menu, actions: v.actions, wallet: v.wallet, user: v.user, ends: v.ends, store: v.store);
      expect(tester.takeException(), isNull);
      expect(last(tester, v.ends).right, closeTo(v.w - pad(v.w), 0.5));
      // The logo never paints past the controls that follow it.
      final logo = tester.getRect(find.byKey(const Key('logo')));
      expect(logo.right, lessThanOrEqualTo(v.w - pad(v.w) + 0.5));
    });
  }
}
