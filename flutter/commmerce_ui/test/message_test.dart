import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

Widget app(Widget child, {TextDirection dir = TextDirection.ltr, double width = 600, double height = 400, CmStrings? strings}) {
  Widget home = Directionality(
    textDirection: dir,
    child: Scaffold(body: Align(alignment: AlignmentDirectional.topStart, child: SizedBox(width: width, height: height, child: child))),
  );
  if (strings != null) home = CmLocalizations(strings: strings, child: home);
  return MaterialApp(theme: CmTheme.light(), home: home);
}

List<Widget> messages(int n) => [
      for (var i = 0; i < n; i++)
        CmMessage(author: 'Asha Rao', time: '10:${10 + i}', variant: i.isOdd ? CmMessageVariant.outgoing : CmMessageVariant.incoming, text: 'Message ${i + 1} with enough text to take a line.'),
    ];

void main() {
  group('message thread', () {
    testWidgets('a named conversation that opens at the newest message', (t) async {
      final handle = t.ensureSemantics();
      await t.pumpWidget(app(CmMessageThread(label: 'Conversation with Asha Rao', messages: messages(20))));
      await t.pumpAndSettle();
      expect(find.bySemanticsLabel('Conversation with Asha Rao'), findsOneWidget);
      expect(find.text('Message 20 with enough text to take a line.'), findsOneWidget);
      final pos = t.state<ScrollableState>(find.byType(Scrollable)).position;
      expect(pos.pixels, pos.maxScrollExtent);
      handle.dispose();
    });

    testWidgets('follows new messages at the end; scrolled up, it offers "New messages"', (t) async {
      var list = messages(20);
      late StateSetter set;
      await t.pumpWidget(app(StatefulBuilder(builder: (context, s) { set = s; return CmMessageThread(messages: list); })));
      await t.pumpAndSettle();
      set(() => list = [...list, const CmMessage(text: 'A new one')]);
      await t.pumpAndSettle();
      var pos = t.state<ScrollableState>(find.byType(Scrollable)).position;
      expect(pos.pixels, pos.maxScrollExtent);
      expect(find.text('New messages'), findsNothing);
      pos.jumpTo(0);
      await t.pumpAndSettle();
      set(() => list = [...list, const CmMessage(text: 'Another while reading')]);
      await t.pumpAndSettle();
      pos = t.state<ScrollableState>(find.byType(Scrollable)).position;
      expect(pos.pixels, 0);
      await t.tap(find.text('New messages'));
      await t.pumpAndSettle();
      expect(pos.pixels, pos.maxScrollExtent);
      expect(find.text('New messages'), findsNothing);
    });

    testWidgets('typing line with a name; empty state without messages', (t) async {
      await t.pumpWidget(app(const CmMessageThread(messages: [], typing: true, typingName: 'Assistant', empty: Text('Ask about orders'))));
      expect(find.text('Assistant is typing'), findsOneWidget);
      expect(find.text('Ask about orders'), findsOneWidget);
    });
  });

  group('message', () {
    testWidgets('incoming shows the author and time; outgoing is at the end, read as "You"; failed retries', (t) async {
      final handle = t.ensureSemantics();
      var retried = 0;
      await t.pumpWidget(app(Column(children: [
        const CmMessage(author: 'Asha Rao', time: '10:42', text: 'Is my order on its way?'),
        CmMessage(variant: CmMessageVariant.outgoing, status: CmMessageStatus.failed, text: 'Yes, today.', onRetry: () => retried++),
        const CmMessage(variant: CmMessageVariant.outgoing, status: CmMessageStatus.sending, text: 'Sending this'),
        const CmMessage(variant: CmMessageVariant.system, text: 'Asha joined'),
      ])));
      expect(find.text('Asha Rao'), findsOneWidget);
      expect(find.text('10:42'), findsOneWidget);
      expect(find.byType(CmAvatar), findsOneWidget);
      expect(find.bySemanticsLabel(RegExp(r'^You:')), findsNWidgets(2));
      expect(t.getTopRight(find.text('Yes, today.')).dx, greaterThan(500));
      expect(find.text('Not sent'), findsOneWidget);
      expect(find.text('Sending'), findsOneWidget);
      await t.tap(find.text('Retry'));
      expect(retried, 1);
      expect(find.text('Asha joined'), findsOneWidget);
      handle.dispose();
    });

    testWidgets('stopped says so without Retry; a failed answer names the reason; Retry only where it can work', (t) async {
      await t.pumpWidget(app(Column(children: [
        const CmMessage(author: 'Assistant', status: CmMessageStatus.stopped, text: 'Here is a dra'),
        CmMessage(author: 'Assistant', status: CmMessageStatus.failed, reason: CmMessageFailure.network, text: 'Your best', onRetry: () {}),
        CmMessage(variant: CmMessageVariant.outgoing, status: CmMessageStatus.failed, reason: CmMessageFailure.tooLong, text: 'Long', onRetry: () {}),
      ])));
      expect(find.text('Stopped'), findsOneWidget);
      expect(find.text("Couldn't finish this reply"), findsOneWidget);
      expect(find.text('Check your connection and try again.'), findsOneWidget);
      expect(find.text('Not sent'), findsOneWidget);
      expect(find.text('Too long to handle. Shorten it or start a new conversation.'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget); // the network failure only
    });

    testWidgets('attachments show name and size; a linked file is tappable', (t) async {
      var opened = 0;
      await t.pumpWidget(app(CmMessage(text: 'Here you go', attachments: [
        CmMessageFile(name: 'invoice.pdf', size: 245760, onTap: () => opened++),
        const CmMessageFile(name: 'photo.jpg', size: 2097152, isImage: true),
      ])));
      expect(find.text('240 KB'), findsOneWidget);
      expect(find.text('2 MB'), findsOneWidget);
      await t.tap(find.text('invoice.pdf'));
      expect(opened, 1);
    });

    testWidgets('right to left: incoming avatar at the right, outgoing at the left', (t) async {
      await t.pumpWidget(app(dir: TextDirection.rtl, const Column(children: [
        CmMessage(author: 'أحمد', text: 'مرحبا'),
        CmMessage(variant: CmMessageVariant.outgoing, text: 'أهلا'),
      ])));
      expect(t.getCenter(find.byType(CmAvatar)).dx, greaterThan(t.getCenter(find.text('مرحبا')).dx));
      // The bubble (padding 12 + border 1) starts at the message's left edge.
      expect(t.getTopLeft(find.text('أهلا')).dx - t.getTopLeft(find.byType(CmMessage).last).dx, lessThan(16));
    });
  });

  group('message composer', () {
    testWidgets('Enter sends the trimmed text and clears; Send is disabled while empty', (t) async {
      final handle = t.ensureSemantics();
      final sent = <String>[];
      await t.pumpWidget(app(CmMessageComposer(onSend: sent.add)));
      expect(find.bySemanticsLabel('Message'), findsWidgets);
      expect(find.text('Write a message'), findsOneWidget);
      expect(t.getSemantics(find.bySemanticsLabel('Send')), matchesSemantics(isButton: true, hasEnabledState: true, isEnabled: false));
      await t.enterText(find.byType(TextField), '  Hello  ');
      await t.pump();
      expect(t.getSemantics(find.bySemanticsLabel('Send')), matchesSemantics(isButton: true, hasEnabledState: true, isEnabled: true, hasTapAction: true));
      await t.sendKeyEvent(LogicalKeyboardKey.enter);
      await t.pump();
      expect(sent, ['Hello']);
      expect(find.text('  Hello  '), findsNothing);
      handle.dispose();
    });

    testWidgets('busy: Stop instead of Send, Enter does not send', (t) async {
      final sent = <String>[];
      var stops = 0;
      await t.pumpWidget(app(CmMessageComposer(busy: true, onSend: sent.add, onStop: () => stops++)));
      await t.enterText(find.byType(TextField), 'Next question');
      await t.sendKeyEvent(LogicalKeyboardKey.enter);
      expect(sent, isEmpty);
      await t.tap(find.byTooltip('Stop'));
      expect(stops, 1);
    });

    testWidgets('attachments: attach button, chips with remove, sends with files only; strings translate', (t) async {
      final files = [const CmMessageFile(name: 'a.pdf', size: 2048)];
      var attach = 0;
      final sent = <String>[];
      late StateSetter set;
      await t.pumpWidget(app(
        strings: const CmStrings(composerAttach: 'Joindre des fichiers', composerSend: 'Envoyer'),
        StatefulBuilder(builder: (context, s) {
          set = s;
          return CmMessageComposer(
            onAttach: () => attach++,
            attachments: files,
            onRemoveAttachment: (f) => set(() => files.remove(f)),
            onSend: sent.add,
            error: 'list.csv is not an allowed file type',
          );
        }),
      ));
      await t.tap(find.byTooltip('Joindre des fichiers'));
      expect(attach, 1);
      expect(find.text('a.pdf'), findsOneWidget);
      expect(find.text('2 KB'), findsOneWidget);
      expect(find.text('list.csv is not an allowed file type'), findsOneWidget);
      await t.tap(find.byTooltip('Envoyer'));
      expect(sent, ['']);
      await t.tap(find.byTooltip('Remove a.pdf'));
      await t.pump();
      expect(find.text('a.pdf'), findsNothing);
    });
  });
}
