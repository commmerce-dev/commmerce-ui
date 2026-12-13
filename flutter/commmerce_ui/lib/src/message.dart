import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'generated/icons.g.dart';
import 'generated/tokens.g.dart';
import 'icon.dart';
import 'media.dart';
import 'strings.dart';
import 'theme.dart';

/// Who a [CmMessage] is from. Mirrors `variant` on `<cm-message>`.
enum CmMessageVariant {
  /// From someone else: at the start, with an avatar and the author's name.
  incoming,

  /// The merchant's own: at the end, in a tinted bubble, with its delivery status.
  outgoing,

  /// A centred note: "Asha Rao joined the conversation".
  system,
}

/// Delivery of a [CmMessage]. Mirrors `status` on `<cm-message>`: `stopped` is a reply the merchant stopped while it
/// was arriving.
enum CmMessageStatus { sent, sending, failed, stopped }

/// Why a [CmMessage] failed. Mirrors `reason` on `<cm-message>`. [tooLong] and [blocked] hide Retry, because sending
/// the same thing again cannot work.
enum CmMessageFailure { none, network, rateLimit, tooLong, blocked }

/// A file shown under a [CmMessage] or waiting in a [CmMessageComposer].
class CmMessageFile {
  const CmMessageFile({required this.name, this.size, this.isImage = false, this.onTap});

  /// File name, as shown.
  final String name;

  /// Size in bytes.
  final int? size;

  /// Shows the image icon instead of the file icon.
  final bool isImage;

  /// Opens or downloads the file. Without it the file is shown, not a link.
  final VoidCallback? onTap;
}

/// "240 KB" or "1.4 MB", with the strings of the nearest [CmLocalizations].
String _size(CmStrings s, int bytes) => bytes >= 1024 * 1024
    ? s.megabytes(_trim((bytes / (1024 * 1024)).toStringAsFixed(1)))
    : s.kilobytes('${(bytes / 1024).round().clamp(1, 1023)}');
String _trim(String n) => n.endsWith('.0') ? n.substring(0, n.length - 2) : n;

/// One message in a [CmMessageThread]: who wrote it and when, the text in a bubble, files and actions.
/// Mirrors `<cm-message>` (experimental, 1.27).
///
/// Screen readers hear the author (or "You" for outgoing messages), the time and the text as one node.
class CmMessage extends StatelessWidget {
  const CmMessage({
    super.key,
    this.text,
    this.child,
    this.variant = CmMessageVariant.incoming,
    this.author,
    this.avatar,
    this.time,
    this.status = CmMessageStatus.sent,
    this.reason = CmMessageFailure.none,
    this.continued = false,
    this.attachments = const [],
    this.actions = const [],
    this.onRetry,
  });

  /// The message text.
  final String? text;

  /// Rich content (paragraphs, a list), instead of [text].
  final Widget? child;

  /// Incoming (default), outgoing or system.
  final CmMessageVariant variant;

  /// Who wrote it: a person, "Assistant" or an app name.
  final String? author;

  /// Photo or logo of the author of an incoming message. Without it the avatar shows their initials.
  final ImageProvider? avatar;

  /// The time as shown: "10:42".
  final String? time;

  /// Sending ("Sending" under an outgoing message), failed ("Not sent", or "Couldn't finish this reply" under an
  /// incoming one, with Retry) or stopped ("Stopped").
  final CmMessageStatus status;

  /// Why it failed, with [CmMessageStatus.failed]: adds a sentence on what to do.
  final CmMessageFailure reason;

  /// A follow-on message from the same author: hides the avatar, name and time.
  final bool continued;

  /// Files sent with the message.
  final List<CmMessageFile> attachments;

  /// Small buttons under the bubble, such as Copy on an assistant's answer.
  final List<Widget> actions;

  /// Called when Retry is pressed under a failed message.
  final VoidCallback? onRetry;

  String? _reasonText(CmStrings s) => switch (reason) {
        CmMessageFailure.network => s.messageReasonNetwork,
        CmMessageFailure.rateLimit => s.messageReasonRateLimit,
        CmMessageFailure.tooLong => s.messageReasonTooLong,
        CmMessageFailure.blocked => s.messageReasonBlocked,
        CmMessageFailure.none => null,
      };

  @override
  Widget build(BuildContext context) {
    final c = CmTheme.colorsOf(context);
    final s = CmStrings.of(context);
    final small = CmType.bodySm.copyWith(height: 16 / 12, color: c.textTertiary);
    if (variant == CmMessageVariant.system) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: CmSpace.s4),
        child: Text([if (text != null) text!, if (time != null) time!].join(' · '), textAlign: TextAlign.center, style: small),
      );
    }
    final out = variant == CmMessageVariant.outgoing;
    final who = author ?? (out ? s.messageYou : null);
    final showMeta = !continued && (time != null || (!out && author != null));
    final hasBody = child != null || (text != null && text!.trim().isNotEmpty);
    final align = out ? CrossAxisAlignment.end : CrossAxisAlignment.start;
    final bubble = hasBody
        ? Container(
            padding: const EdgeInsets.symmetric(horizontal: CmSpace.s12, vertical: CmSpace.s8),
            decoration: BoxDecoration(
              color: out ? Color.alphaBlend(c.bgInformationSoft, c.bgSurface) : c.bgSurface,
              border: Border.all(color: out ? Colors.transparent : c.borderSubtle),
              borderRadius: BorderRadius.circular(CmRadius.lg),
            ),
            child: DefaultTextStyle.merge(
              style: CmType.bodyMd.copyWith(height: 20 / 14, color: c.textDefault),
              child: child ?? Text(text!),
            ),
          )
        : null;
    final column = Column(crossAxisAlignment: align, mainAxisSize: MainAxisSize.min, children: [
      if (showMeta)
        Padding(
          padding: const EdgeInsets.only(bottom: CmSpace.s4),
          child: Wrap(spacing: CmSpace.s8, crossAxisAlignment: WrapCrossAlignment.end, children: [
            if (!out && author != null) Text(author!, style: CmType.bodySm.copyWith(fontSize: 13, height: 18 / 13, fontWeight: FontWeight.w600, color: c.textDefault)),
            if (time != null) Text(time!, style: small),
          ]),
        ),
      if (bubble != null)
        Semantics(
          label: who != null && (out || !showMeta || author == null) ? '$who:' : null,
          child: bubble,
        ),
      if (attachments.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(top: CmSpace.s4),
          child: Semantics(
            container: true,
            label: s.messageAttachments,
            child: Wrap(spacing: CmSpace.s8, runSpacing: CmSpace.s8, alignment: out ? WrapAlignment.end : WrapAlignment.start, children: [
              for (final f in attachments) _FileChip(file: f),
            ]),
          ),
        ),
      if (out && status == CmMessageStatus.sending) Padding(padding: const EdgeInsets.only(top: CmSpace.s4), child: Text(s.messageSending, style: small)),
      if (status == CmMessageStatus.stopped) Padding(padding: const EdgeInsets.only(top: CmSpace.s4), child: Text(s.messageStopped, style: small)),
      if (status == CmMessageStatus.failed)
        Padding(
          padding: const EdgeInsets.only(top: CmSpace.s4),
          child: Wrap(crossAxisAlignment: WrapCrossAlignment.center, spacing: CmSpace.s4, runSpacing: CmSpace.s4, children: [
            CmIcon(CmIcons.alert, size: 16, color: c.textCritical),
            Text(out ? s.messageFailed : s.messageFailedIncoming, style: small.copyWith(color: c.textCritical)),
            if (_reasonText(s) != null) Text(_reasonText(s)!, style: small.copyWith(color: c.textDefault)),
            if (onRetry != null && reason != CmMessageFailure.tooLong && reason != CmMessageFailure.blocked)
              TextButton(
                onPressed: onRetry,
                style: TextButton.styleFrom(
                  minimumSize: const Size(0, 24),
                  padding: const EdgeInsets.symmetric(horizontal: CmSpace.s4),
                  tapTargetSize: MaterialTapTargetSize.padded,
                  foregroundColor: c.textDefault,
                  textStyle: small.copyWith(fontWeight: FontWeight.w600, decoration: TextDecoration.underline),
                ),
                child: Text(s.messageRetry),
              ),
          ]),
        ),
      if (actions.isNotEmpty) Padding(padding: const EdgeInsets.only(top: CmSpace.s4), child: Wrap(spacing: CmSpace.s4, children: actions)),
    ]);
    return LayoutBuilder(builder: (context, box) {
      final maxW = box.maxWidth.isFinite ? (box.maxWidth * 0.85).clamp(0.0, 560.0) : 560.0;
      final main = ConstrainedBox(constraints: BoxConstraints(maxWidth: maxW), child: column);
      if (out) return Align(alignment: AlignmentDirectional.centerEnd, child: main);
      return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          width: 24,
          child: !continued && (author != null || avatar != null)
              ? Padding(padding: const EdgeInsets.only(top: CmSpace.s4), child: CmAvatar(name: author ?? '', image: avatar, size: CmAvatarSize.small, decorative: true))
              : null,
        ),
        const SizedBox(width: CmSpace.s8),
        Flexible(child: main),
      ]);
    });
  }
}

class _FileChip extends StatelessWidget {
  const _FileChip({required this.file, this.onRemove, this.removeLabel});
  final CmMessageFile file;
  final VoidCallback? onRemove;
  final String? removeLabel;

  @override
  Widget build(BuildContext context) {
    final c = CmTheme.colorsOf(context);
    final s = CmStrings.of(context);
    final body = Container(
      constraints: const BoxConstraints(minHeight: 36, maxWidth: 280),
      padding: EdgeInsetsDirectional.only(start: CmSpace.s8, end: onRemove != null ? 2 : CmSpace.s12, top: 2, bottom: 2),
      decoration: BoxDecoration(color: c.bgSurface, border: Border.all(color: c.borderSubtle), borderRadius: BorderRadius.circular(CmRadius.md)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        CmIcon(file.isImage ? CmIcons.image : CmIcons.note, size: 16, color: c.iconSelected),
        const SizedBox(width: CmSpace.s8),
        Flexible(child: Text(file.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: CmType.bodySm.copyWith(fontSize: 13, height: 18 / 13, color: c.textDefault))),
        if (file.size != null) ...[
          const SizedBox(width: CmSpace.s8),
          Text(_size(s, file.size!), style: CmType.bodySm.copyWith(height: 16 / 12, color: c.textTertiary)),
        ],
        if (onRemove != null) ...[
          const SizedBox(width: CmSpace.s4),
          IconButton(
            onPressed: onRemove,
            tooltip: removeLabel,
            iconSize: 16,
            constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
            padding: EdgeInsets.zero,
            icon: CmIcon(CmIcons.close, size: 16, color: c.iconSelected),
          ),
        ],
      ]),
    );
    if (file.onTap == null) return body;
    return Semantics(link: true, child: InkWell(onTap: file.onTap, borderRadius: BorderRadius.circular(CmRadius.md), child: body));
  }
}

/// A conversation: messages from the merchant, customers, staff or an assistant, oldest at the top. It scrolls on
/// its own, opens at the newest message and follows new ones while the merchant is at the end; when they have
/// scrolled up it stays put and shows a "New messages" button. Put a [CmMessageComposer] under it.
/// Mirrors `<cm-message-thread>` (experimental, 1.27).
class CmMessageThread extends StatefulWidget {
  const CmMessageThread({super.key, required this.messages, this.label, this.typing = false, this.typingName, this.empty, this.padding = const EdgeInsets.all(CmSpace.s16)});

  /// The [CmMessage]s, oldest first.
  final List<Widget> messages;

  /// Name of the conversation for screen readers. Default: [CmStrings.messageThreadLabel] ("Conversation").
  final String? label;

  /// Shows that a reply is on its way: three dots and "Typing".
  final bool typing;

  /// Who is typing: "Asha Rao is typing".
  final String? typingName;

  /// Shown when there are no messages.
  final Widget? empty;

  /// Space around the messages.
  final EdgeInsets padding;

  @override
  State<CmMessageThread> createState() => _CmMessageThreadState();
}

class _CmMessageThreadState extends State<CmMessageThread> {
  final _scroll = ScrollController();
  bool _atEnd = true;
  bool _unseen = false;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_onScroll);
    WidgetsBinding.instance.addPostFrameCallback((_) => _toEnd());
  }

  @override
  void didUpdateWidget(CmMessageThread old) {
    super.didUpdateWidget(old);
    final added = widget.messages.length > old.messages.length;
    if ((added || (widget.typing && !old.typing)) && _atEnd) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _toEnd());
    } else if (added) {
      _unseen = true;
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_scroll.hasClients) return;
    final p = _scroll.position;
    final atEnd = p.maxScrollExtent - p.pixels < 32;
    if (atEnd != _atEnd || (atEnd && _unseen)) setState(() { _atEnd = atEnd; if (atEnd) _unseen = false; });
  }

  void _toEnd() {
    if (!mounted || !_scroll.hasClients) return;
    _scroll.jumpTo(_scroll.position.maxScrollExtent);
    setState(() { _atEnd = true; _unseen = false; });
  }

  @override
  Widget build(BuildContext context) {
    final c = CmTheme.colorsOf(context);
    final s = CmStrings.of(context);
    final small = CmType.bodySm.copyWith(height: 16 / 12, color: c.textTertiary);
    final list = widget.messages.isEmpty && widget.empty != null
        ? Center(child: Padding(padding: widget.padding, child: DefaultTextStyle.merge(style: CmType.bodyMd.copyWith(color: c.textTertiary), textAlign: TextAlign.center, child: widget.empty!)))
        : ListView.separated(
            controller: _scroll,
            padding: widget.padding,
            itemCount: widget.messages.length,
            separatorBuilder: (_, i) {
              final next = widget.messages[i + 1];
              return SizedBox(height: next is CmMessage && next.continued ? CmSpace.s4 : CmSpace.s16);
            },
            itemBuilder: (_, i) => widget.messages[i],
          );
    final typingText = widget.typingName != null ? s.messageTypingName(widget.typingName!) : s.messageTyping;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Expanded(
        child: Stack(children: [
          Positioned.fill(child: Semantics(container: true, label: widget.label ?? s.messageThreadLabel, child: list)),
          if (_unseen)
            PositionedDirectional(
              start: 0,
              end: 0,
              bottom: CmSpace.s16,
              child: Center(
                child: Material(
                  color: c.bgSurface,
                  elevation: 2,
                  shape: StadiumBorder(side: BorderSide(color: c.borderSubtle)),
                  child: InkWell(
                    customBorder: const StadiumBorder(),
                    onTap: _toEnd,
                    child: Padding(
                      padding: const EdgeInsetsDirectional.only(start: CmSpace.s12, end: CmSpace.s8),
                      child: SizedBox(
                        height: 32,
                        child: Row(mainAxisSize: MainAxisSize.min, children: [
                          Text(s.messageNewMessages, style: CmType.bodySm.copyWith(fontSize: 13, fontWeight: FontWeight.w500, color: c.textDefault)),
                          const SizedBox(width: CmSpace.s4),
                          CmIcon(CmIcons.chevronDown, size: 16, color: c.textDefault),
                        ]),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ]),
      ),
      Semantics(
        liveRegion: true,
        label: widget.typing ? typingText : null,
        child: widget.typing
            ? Padding(
                padding: const EdgeInsets.fromLTRB(CmSpace.s16, 0, CmSpace.s16, CmSpace.s12),
                child: ExcludeSemantics(
                  child: Row(children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: CmSpace.s12, vertical: CmSpace.s8),
                      decoration: BoxDecoration(color: c.bgSurface, border: Border.all(color: c.borderSubtle), borderRadius: BorderRadius.circular(CmRadius.lg)),
                      child: Row(mainAxisSize: MainAxisSize.min, children: [
                        for (var i = 0; i < 3; i++) ...[
                          if (i > 0) const SizedBox(width: CmSpace.s4),
                          Container(width: 4, height: 4, decoration: BoxDecoration(color: c.textTertiary, shape: BoxShape.circle)),
                        ],
                      ]),
                    ),
                    const SizedBox(width: CmSpace.s8),
                    Text(typingText, style: small),
                  ]),
                ),
              )
            : const SizedBox.shrink(),
      ),
    ]);
  }
}

/// Writes a message in a conversation or to an assistant: a text box that grows up to six lines, Send and, with
/// [onAttach], a button to attach files. Enter sends; Shift+Enter starts a new line. While [busy], Send becomes Stop.
/// Mirrors `<cm-message-composer>` (experimental, 1.27).
///
/// Choosing files is up to the app (a file picker package): [onAttach] opens it, and [attachments] lists the files
/// to send, each with a remove button ([onRemoveAttachment]).
class CmMessageComposer extends StatefulWidget {
  const CmMessageComposer({
    super.key,
    this.controller,
    this.label,
    this.placeholder,
    this.onSend,
    this.onStop,
    this.busy = false,
    this.enabled = true,
    this.onAttach,
    this.attachments = const [],
    this.onRemoveAttachment,
    this.error,
  });

  /// The text. Created and owned by the composer when null.
  final TextEditingController? controller;

  /// Name of the text box for screen readers: "Reply to Asha Rao". Default: [CmStrings.composerLabel] ("Message").
  final String? label;

  /// Text in the empty box. Default: [CmStrings.composerPlaceholder] ("Write a message").
  final String? placeholder;

  /// Called with the trimmed text when the message is sent with text or files. The composer then clears the text;
  /// clear [attachments] yourself.
  final ValueChanged<String>? onSend;

  /// Called when Stop is pressed while [busy].
  final VoidCallback? onStop;

  /// A reply is on its way: Send becomes Stop and Enter doesn't send. The merchant can keep typing.
  final bool busy;

  /// False blocks typing, attaching and sending.
  final bool enabled;

  /// Shows the attach button, which calls this to choose files.
  final VoidCallback? onAttach;

  /// Files to send with the message.
  final List<CmMessageFile> attachments;

  /// Called when a file's remove button is pressed.
  final ValueChanged<CmMessageFile>? onRemoveAttachment;

  /// A message under the box, such as a refused file.
  final String? error;

  @override
  State<CmMessageComposer> createState() => _CmMessageComposerState();
}

class _CmMessageComposerState extends State<CmMessageComposer> {
  TextEditingController? _own;
  TextEditingController get _text => widget.controller ?? (_own ??= TextEditingController());
  final _focus = FocusNode();

  @override
  void initState() {
    super.initState();
    _text.addListener(_changed);
    _focus.addListener(_changed);
  }

  @override
  void didUpdateWidget(CmMessageComposer old) {
    super.didUpdateWidget(old);
    if (old.controller != widget.controller) {
      (old.controller ?? _own)?.removeListener(_changed);
      _text.addListener(_changed);
    }
  }

  @override
  void dispose() {
    _text.removeListener(_changed);
    _own?.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _changed() => setState(() {});

  bool get _canSend => widget.enabled && !widget.busy && (_text.text.trim().isNotEmpty || widget.attachments.isNotEmpty);

  void _send() {
    if (!_canSend) return;
    widget.onSend?.call(_text.text.trim());
    _text.clear();
  }

  @override
  Widget build(BuildContext context) {
    final c = CmTheme.colorsOf(context);
    final s = CmStrings.of(context);
    final rtl = Directionality.of(context) == TextDirection.rtl;
    final touch = Theme.of(context).platform == TargetPlatform.android || Theme.of(context).platform == TargetPlatform.iOS;
    final btn = touch ? 44.0 : 36.0;
    Widget sendButton;
    if (widget.busy) {
      sendButton = _SquareButton(
        size: btn,
        label: s.composerStop,
        background: widget.enabled ? c.actionPrimary : c.actionDisabled,
        onPressed: widget.enabled ? widget.onStop : null,
        child: Container(width: 12, height: 12, decoration: BoxDecoration(color: widget.enabled ? c.actionPrimaryText : c.actionDisabledText, borderRadius: BorderRadius.circular(CmRadius.xs))),
      );
    } else {
      final can = _canSend;
      sendButton = _SquareButton(
        size: btn,
        label: s.composerSend,
        background: can ? c.actionPrimary : c.actionDisabled,
        onPressed: can ? _send : null,
        child: Transform.flip(flipX: rtl, child: CmIcon(CmIcons.send, size: 20, color: can ? c.actionPrimaryText : c.actionDisabledText)),
      );
    }
    final field = CallbackShortcuts(
      bindings: {const SingleActivator(LogicalKeyboardKey.enter): _send},
      child: TextField(
        controller: _text,
        focusNode: _focus,
        enabled: widget.enabled,
        minLines: 1,
        maxLines: 6,
        keyboardType: TextInputType.multiline,
        textInputAction: TextInputAction.newline,
        style: CmType.bodyMd.copyWith(height: 20 / 14, color: widget.enabled ? c.textDefault : c.textSecondary),
        decoration: InputDecoration(
          isDense: true,
          filled: false,
          border: InputBorder.none,
          enabledBorder: InputBorder.none,
          focusedBorder: InputBorder.none,
          disabledBorder: InputBorder.none,
          contentPadding: const EdgeInsets.symmetric(horizontal: CmSpace.s4, vertical: CmSpace.s8),
          hintText: widget.placeholder ?? s.composerPlaceholder,
          hintStyle: CmType.bodyMd.copyWith(height: 20 / 14, color: c.textTertiary),
        ),
      ),
    );
    final focused = _focus.hasFocus;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
      Container(
        padding: const EdgeInsets.all(CmSpace.s8),
        decoration: BoxDecoration(
          color: widget.enabled ? c.bgSurface : c.bgInputFilled,
          border: Border.all(color: focused ? c.borderStrong : c.borderInput, width: focused ? 2 : 1),
          borderRadius: BorderRadius.circular(CmRadius.md),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          if (widget.attachments.isNotEmpty)
            Padding(
              padding: const EdgeInsets.all(CmSpace.s4),
              child: Semantics(
                container: true,
                label: s.composerAttachments,
                child: Wrap(spacing: CmSpace.s8, runSpacing: CmSpace.s8, children: [
                  for (final f in widget.attachments)
                    _FileChip(
                      file: CmMessageFile(name: f.name, size: f.size, isImage: f.isImage),
                      removeLabel: s.removeFile(f.name),
                      onRemove: widget.enabled && widget.onRemoveAttachment != null ? () { widget.onRemoveAttachment!(f); _focus.requestFocus(); } : null,
                    ),
                ]),
              ),
            ),
          Semantics(label: widget.label ?? s.composerLabel, hint: s.composerKeyboardHint, textField: true, child: field),
          const SizedBox(height: CmSpace.s4),
          Row(children: [
            if (widget.onAttach != null)
              _SquareButton(
                size: btn,
                label: s.composerAttach,
                onPressed: widget.enabled ? widget.onAttach : null,
                child: CmIcon(CmIcons.plus, size: 20, color: widget.enabled ? c.iconSelected : c.actionDisabledText),
              ),
            const Spacer(),
            sendButton,
          ]),
        ]),
      ),
      if (widget.error != null && widget.error!.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(top: CmSpace.s4),
          child: Semantics(liveRegion: true, child: Text(widget.error!, style: CmType.bodySm.copyWith(height: 16 / 12, color: c.textCritical))),
        ),
    ]);
  }
}

class _SquareButton extends StatelessWidget {
  const _SquareButton({required this.size, required this.label, required this.onPressed, required this.child, this.background});
  final double size;
  final String label;
  final VoidCallback? onPressed;
  final Widget child;
  final Color? background;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      enabled: onPressed != null,
      label: label,
      excludeSemantics: true,
      onTap: onPressed,
      child: Tooltip(
        message: label,
        excludeFromSemantics: true,
        child: Material(
          color: background ?? Colors.transparent,
          borderRadius: BorderRadius.circular(CmRadius.sm),
          child: InkWell(
            onTap: onPressed,
            borderRadius: BorderRadius.circular(CmRadius.sm),
            child: SizedBox.square(dimension: size, child: Center(child: child)),
          ),
        ),
      ),
    );
  }
}
