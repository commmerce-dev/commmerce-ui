import 'package:commmerce_ui/commmerce_ui.dart';
import 'package:flutter/material.dart';

import 'calendar_page.dart';
import 'components_page.dart';
import 'crm_page.dart';
import 'record_page.dart';
import 'release_1_7_page.dart';
import 'signature_page.dart';
import 'standard_page.dart';

void main() => runApp(const ExampleApp());

/// The Commmerce admin, rebuilt with commmerce_ui: dashboard, orders, a product editor and a components gallery.
class ExampleApp extends StatefulWidget {
  const ExampleApp({super.key});
  @override
  State<ExampleApp> createState() => _ExampleAppState();
}

class _ExampleAppState extends State<ExampleApp> {
  ThemeMode _mode = ThemeMode.light;
  String _page = Uri.base.fragment.isEmpty ? 'dashboard' : Uri.base.fragment;

  // Same items, order and icons as the live admin (docs/reference/admin-dashboard.png).
  static const _nav = [
    CmNavItem(id: 'dashboard', label: 'Dashboard', icon: CmIcons.home),
    CmNavItem(id: 'catalog', label: 'Catalog', icon: CmIcons.box, children: [
      CmNavItem(id: 'products', label: 'Products'),
      CmNavItem(id: 'add-product', label: 'Add product'),
      CmNavItem(id: 'categories', label: 'Categories'),
    ]),
    CmNavItem(id: 'orders-group', label: 'Orders', icon: CmIcons.bag, children: [
      CmNavItem(id: 'orders', label: 'All orders', count: 3),
      CmNavItem(id: 'abandoned', label: 'Abandoned carts'),
    ]),
    CmNavItem(id: 'webpos', label: 'WebPOS', icon: CmIcons.pos),
    CmNavItem(id: 'customers', label: 'Customers', icon: CmIcons.users, children: [CmNavItem(id: 'customer-list', label: 'All customers')]),
    CmNavItem(id: 'subscriptions', label: 'Subscriptions', icon: CmIcons.repeat),
    CmNavItem(id: 'website', label: 'Website', icon: CmIcons.website, children: [CmNavItem(id: 'themes', label: 'Themes')]),
    CmNavItem(id: 'apps', label: 'Apps', icon: CmIcons.apps),
    CmNavItem(id: 'reports', label: 'Reports', icon: CmIcons.chart),
    CmNavItem(id: 'marketing', label: 'Marketing', icon: CmIcons.megaphone, children: [CmNavItem(id: 'discounts', label: 'Discounts')]),
    CmNavItem(id: 'staff', label: 'Staff', icon: CmIcons.staff, children: [CmNavItem(id: 'staff-list', label: 'Staff')]),
    CmNavItem(id: 'settings', label: 'Settings', icon: CmIcons.settings, children: [CmNavItem(id: 'store-settings', label: 'Store details')]),
    // Not in the live admin: a gallery of the newer widgets.
    CmNavItem(id: 'components', label: 'Components', icon: CmIcons.apps),
    // The 1.1 and 1.2 additions made for the Commmerce CRM.
    CmNavItem(id: 'crm', label: 'CRM widgets', icon: CmIcons.handshake),
    // The owner standard (1.6): card variants, segmented control, density, the panel frame.
    CmNavItem(id: 'standard', label: '1.6 standard', icon: CmIcons.check),
    // 1.7: command palette (Ctrl/⌘+K), undo toasts and the rest of the 1.6 standard.
    CmNavItem(id: 'release17', label: '1.7 additions', icon: CmIcons.search),
    // 1.7: the record page pattern (a CRM lead) with the record layout, back link and info rows.
    CmNavItem(id: 'record', label: 'Record page', icon: CmIcons.user),
    // The signature field (CRM issue #26): draw or type a signature.
    CmNavItem(id: 'signature', label: 'Signature field', icon: CmIcons.edit),
    // The calendar (web cm-calendar): month, week and day views with moves by drag and keyboard.
    CmNavItem(id: 'calendar', label: 'Calendar', icon: CmIcons.calendar),
  ];

  void _go(String page) => setState(() => _page = page);

  /// The menu label of [id], for pages the demo has no screen for.
  static String _labelOf(String id) {
    for (final item in _nav) {
      if (item.id == id) return item.label;
      for (final child in item.children) {
        if (child.id == id) return child.label;
      }
    }
    return 'This page';
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Commmerce admin (commmerce_ui example)',
      debugShowCheckedModeBanner: false,
      theme: CmTheme.light(),
      darkTheme: CmTheme.dark(),
      themeMode: _mode,
      home: Builder(builder: (context) {
        final dark = Theme.of(context).brightness == Brightness.dark;
        // Ctrl+K (⌘K on a Mac) opens the command palette from any page.
        return CmCommandPaletteShortcut(
          onOpen: () => openExamplePalette(context, onNavigate: _go),
          child: CmAdminScaffold(
          navItems: _nav,
          selectedId: _page,
          onNavSelected: (i) => setState(() => _page = i.id),
          header: (context, openMenu) => CmHeaderBar(
            logo: Image.asset(dark ? 'assets/logo-placeholder-white.png' : 'assets/logo-placeholder-black.png', semanticLabel: 'Store logo'),
            storeName: 'preprod.commmerce.com',
            onStoreTap: () {},
            actions: [
              const CmButton(label: 'Hire an expert', onPressed: _noop),
              const CmButton(label: 'My subscription', variant: CmButtonVariant.primary, onPressed: _noop),
            ],
            // The theme switch is at every width, after the user pill.
            end: [
              CmButton.iconOnly(
                icon: dark ? CmIcons.sun : CmIcons.moon,
                label: dark ? 'Switch to light theme' : 'Switch to dark theme',
                onPressed: () => setState(() => _mode = dark ? ThemeMode.light : ThemeMode.dark),
              ),
            ],
            walletBalance: '₹ 2,312',
            userName: 'Demo user',
            onMenuTap: openMenu,
          ),
          body: switch (_page) {
            'orders' => const OrdersPage(),
            'components' => const ComponentsPage(),
            'crm' => const CrmPage(),
            'standard' => const StandardPage(),
            'release17' => Release17Page(onNavigate: _go),
            'record' => RecordPage(onBack: () => _go('crm')),
            'signature' => const SignaturePage(),
            'calendar' => const CalendarPage(),
            'add-product' || 'products' => const ProductEditorPage(),
            'dashboard' => DashboardPage(onNavigate: _go),
            _ => NotInDemoPage(label: _labelOf(_page), onBack: () => _go('dashboard')),
          },
        ));
      }),
    );
  }
}

void _noop() {}

/// The admin's dashboard: a welcome header, the store card (address, edit, visit, share) and the setup checklist.
class DashboardPage extends StatelessWidget {
  const DashboardPage({super.key, this.onNavigate});

  /// Opens another page of the demo (the setup steps that have one).
  final ValueChanged<String>? onNavigate;

  static const _store = 'preprod.commmerce.com';

  @override
  Widget build(BuildContext context) {
    final phone = CmBreakpoints.of(context) == CmScreen.phone;
    // The page header spans the page; the content lines up with its 24px (16px on phones) padding.
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const CmPageHeader(title: 'Welcome back', description: 'Your store is live. Finish setting it up to start taking orders.'),
      Expanded(
        child: SingleChildScrollView(
          padding: EdgeInsets.all(phone ? CmSpace.s16 : CmSpace.s24),
          child: Align(
            alignment: AlignmentDirectional.topStart,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 1120),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                const _StoreCard(store: _store),
                SizedBox(height: phone ? CmSpace.s16 : CmSpace.s24),
                _SetupCard(onNavigate: onNavigate),
              ]),
            ),
          ),
        ),
      ),
    ]);
  }
}

/// The store card: black in both themes, as in the admin.
class _StoreCard extends StatelessWidget {
  const _StoreCard({required this.store});
  final String store;

  @override
  Widget build(BuildContext context) {
    final c = CmTheme.colorsOf(context);
    final t = CmText.of(context);
    final phone = CmBreakpoints.of(context) == CmScreen.phone;
    final onDark = CmTheme.dark();
    const shares = [
      (CmIcons.chat, 'Share on WhatsApp'),
      (CmIcons.facebook, 'Share on Facebook'),
      (CmIcons.mail, 'Share by email'),
      (CmIcons.copy, 'Copy store link'),
    ];
    return Container(
      padding: EdgeInsets.all(phone ? CmSpace.s20 : CmSpace.s32),
      decoration: BoxDecoration(color: c.bgDashboard, borderRadius: BorderRadius.circular(CmRadius.lg)),
      child: Theme(
        data: onDark,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Wrap(spacing: CmSpace.s24, runSpacing: CmSpace.s16, crossAxisAlignment: WrapCrossAlignment.center, alignment: WrapAlignment.spaceBetween, children: [
            Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
              Text('Your online store', style: t.bodySm.copyWith(color: c.textOnDarkSecondary)),
              const SizedBox(height: CmSpace.s4),
              Row(mainAxisSize: MainAxisSize.min, children: [
                CmIcon(CmIcons.globe, size: 20, color: c.textOnDark),
                const SizedBox(width: CmSpace.s8),
                Flexible(child: SelectableText('https://$store', style: t.headingSm.copyWith(color: c.textOnDark))),
              ]),
            ]),
            const Wrap(spacing: CmSpace.s12, runSpacing: CmSpace.s8, children: [
              CmButton(label: 'Edit website', icon: CmIcons.edit, onPressed: _noop),
              CmButton(label: 'Visit website', icon: CmIcons.external, variant: CmButtonVariant.primary, onPressed: _noop),
            ]),
          ]),
          Padding(
            padding: EdgeInsets.symmetric(vertical: phone ? CmSpace.s20 : CmSpace.s24),
            child: Divider(height: 1, color: c.textOnDark.withValues(alpha: 0.16)),
          ),
          Wrap(spacing: CmSpace.s24, runSpacing: CmSpace.s16, crossAxisAlignment: WrapCrossAlignment.center, alignment: WrapAlignment.spaceBetween, children: [
            Wrap(spacing: CmSpace.s12, runSpacing: CmSpace.s8, crossAxisAlignment: WrapCrossAlignment.center, children: [
              Text('Share your store', style: t.label.copyWith(color: c.textOnDark)),
              for (final (icon, label) in shares) CmButton.iconOnly(icon: icon, label: label, onPressed: _noop),
            ]),
            Text.rich(
              TextSpan(text: 'Want an expert to design it? ', children: [
                WidgetSpan(
                  alignment: PlaceholderAlignment.baseline,
                  baseline: TextBaseline.alphabetic,
                  child: Semantics(
                    link: true, label: 'Hire an expert', excludeSemantics: true, onTap: _noop,
                    child: InkWell(onTap: _noop, child: Text('Hire an expert', style: t.bodyMd.copyWith(color: c.textOnDark, fontWeight: FontWeight.w600, decoration: TextDecoration.underline, decorationColor: c.textOnDark))),
                  ),
                ),
              ]),
              style: t.bodyMd.copyWith(color: c.textOnDarkSecondary),
            ),
          ]),
        ]),
      ),
    );
  }
}

class _SetupStep {
  const _SetupStep(this.icon, this.title, this.description, this.action, {this.done = false, this.optional = false, this.page});
  final String icon, title, description, action;
  final bool done, optional;
  final String? page;
}

/// The setup checklist: what is done, what is left, one action per step.
class _SetupCard extends StatelessWidget {
  const _SetupCard({this.onNavigate});
  final ValueChanged<String>? onNavigate;

  static const _steps = [
    _SetupStep(CmIcons.tag, 'Add a category', 'Group your products so shoppers can browse them.', 'Add category', done: true),
    _SetupStep(CmIcons.box, 'Add a product', 'A name, a price and a photo are enough to start.', 'Add product', done: true, page: 'add-product'),
    _SetupStep(CmIcons.globe, 'Connect your domain', 'Use your own address, such as yourstore.in.', 'Add domain'),
    _SetupStep(CmIcons.creditCard, 'Add a payment gateway', 'Take UPI, card and wallet payments at checkout.', 'Add gateway'),
    _SetupStep(CmIcons.building, 'Add your store address and GST', 'Printed on your invoices. Needed for GST invoices.', 'Add details', optional: true),
  ];

  @override
  Widget build(BuildContext context) {
    final c = CmTheme.colorsOf(context);
    final t = CmText.of(context);
    final done = _steps.where((s) => s.done).length;
    return CmCard(
      heading: 'Set up your store',
      description: '$done of ${_steps.length} steps done',
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        CmProgressBar(label: 'Store setup', value: done / _steps.length * 100, labelHidden: true),
        const SizedBox(height: CmSpace.s8),
        for (final (i, s) in _steps.indexed) ...[
          if (i > 0) Divider(height: 1, color: c.borderSubtle),
          LayoutBuilder(builder: (context, box) {
            final narrow = box.maxWidth < 560;
            final mark = Container(
              width: 36, height: 36,
              decoration: BoxDecoration(shape: BoxShape.circle, color: s.done ? c.bgSuccess : c.bgIcon),
              child: Center(child: CmIcon(s.done ? CmIcons.check : s.icon, size: 18, color: s.done ? c.textSuccess : c.textDefault)),
            );
            final text = Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Wrap(spacing: CmSpace.s8, runSpacing: CmSpace.s4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                Text(s.title, style: t.bodyMd.copyWith(fontWeight: FontWeight.w600, color: s.done ? c.textTertiary : c.textDefault, decoration: s.done ? TextDecoration.lineThrough : null)),
                if (s.optional) const CmBadge('Optional'),
                if (s.done) const CmBadge('Done', tone: CmTone.success),
              ]),
              const SizedBox(height: 2),
              Text(s.description, style: t.bodySm.copyWith(color: c.textTertiary)),
            ]);
            final action = s.done
                ? null
                : CmButton(label: s.action, icon: CmIcons.plus, onPressed: () { if (s.page != null) onNavigate?.call(s.page!); });
            return Padding(
              padding: const EdgeInsets.symmetric(vertical: CmSpace.s16),
              child: Row(crossAxisAlignment: narrow ? CrossAxisAlignment.start : CrossAxisAlignment.center, children: [
                mark,
                const SizedBox(width: CmSpace.s16),
                Expanded(child: narrow && action != null ? Column(crossAxisAlignment: CrossAxisAlignment.start, children: [text, const SizedBox(height: CmSpace.s12), action]) : text),
                if (!narrow && action != null) ...[const SizedBox(width: CmSpace.s16), action],
              ]),
            );
          }),
        ],
      ]),
    );
  }
}

/// A menu item the demo has no screen for: says so, instead of showing the dashboard under another item's name.
class NotInDemoPage extends StatelessWidget {
  const NotInDemoPage({super.key, required this.label, required this.onBack});
  final String label;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(CmSpace.s32),
          child: CmEmptyState(
            heading: '$label isn\u2019t in this demo',
            message: 'The demo has the dashboard, orders, the product editor and the widget galleries. Everything in the menu is there to show the navigation.',
            icon: CmIcons.rocket,
            actionLabel: 'Go to the dashboard',
            onAction: onBack,
          ),
        ),
      );
}

class _Order {
  const _Order(this.id, this.name, this.date, this.total, this.pay, this.tone, this.status);
  final String id, name, date, total, pay, status;
  final CmTone tone;
}

const _orders = [
  _Order('1042', 'Priya Sharma', '13 Nov, 4:20 pm', 'Rs. 2,340', 'Paid', CmTone.success, 'unprocessed'),
  _Order('1041', 'Rahul Mehta', '13 Nov, 1:05 pm', 'Rs. 899', 'Pending', CmTone.information, 'unprocessed'),
  _Order('1040', 'Ananya Iyer', '12 Nov, 6:48 pm', 'Rs. 12,499', 'Paid', CmTone.success, 'processing'),
  _Order('1039', 'Farhan Ali', '12 Nov, 11:30 am', 'Rs. 1,150', 'Failed', CmTone.critical, 'unprocessed'),
  _Order('1038', 'Kavya Reddy', '11 Nov, 9:12 pm', 'Rs. 3,780', 'Paid', CmTone.success, 'fulfilled'),
];

/// The order list pattern: status tabs, search, selectable rows, bulk actions, pagination.
class OrdersPage extends StatefulWidget {
  const OrdersPage({super.key});
  @override
  State<OrdersPage> createState() => _OrdersPageState();
}

class _OrdersPageState extends State<OrdersPage> {
  String _status = 'unprocessed', _query = '', _payment = '';
  bool _highValue = false;
  Set<String> _selected = {};

  int get _filterCount => (_payment.isEmpty ? 0 : 1) + (_highValue ? 1 : 0);

  static int _amount(String total) => int.parse(total.replaceAll(RegExp(r'[^0-9]'), ''));

  /// The Search field's filter button opens the filter panel; values apply only on Search.
  Future<void> _openFilters() async {
    var payment = _payment, highValue = _highValue;
    final applied = await showCmFilterPanel(
      context: context,
      appliedCount: _filterCount,
      fields: (context, setState) => [
        CmSelect<String>(
          label: 'Payment status',
          value: payment,
          onChanged: (v) => setState(() => payment = v ?? ''),
          options: const [CmSelectOption('', 'Any'), CmSelectOption('Paid', 'Paid'), CmSelectOption('Pending', 'Pending'), CmSelectOption('Failed', 'Failed')],
        ),
        CmCheckbox(label: 'Over Rs. 2,000', value: highValue, onChanged: (v) => setState(() => highValue = v ?? false)),
      ],
      onReset: () {
        payment = '';
        highValue = false;
      },
    );
    if (applied == null) return;
    setState(() {
      _payment = payment;
      _highValue = highValue;
      _selected = {};
    });
  }

  @override
  Widget build(BuildContext context) {
    final rows = _orders
        .where((o) =>
            (_status == 'all' || o.status == _status) &&
            '${o.id} ${o.name}'.toLowerCase().contains(_query.toLowerCase()) &&
            (_payment.isEmpty || o.pay == _payment) &&
            (!_highValue || _amount(o.total) > 2000))
        .toList();
    int count(String s) => _orders.where((o) => s == 'all' || o.status == s).length;
    final phone = CmBreakpoints.of(context) == CmScreen.phone;
    return Column(children: [
      const CmPageHeader(title: 'Orders', breadcrumbs: [CmBreadcrumb('Dashboard')], actions: [CmButton(label: 'Create order', variant: CmButtonVariant.primary, size: CmButtonSize.large, onPressed: _noop)]),
      Expanded(
        child: ListView(padding: const EdgeInsets.all(CmSpace.s20), children: [
          CmStatusTabs(
            value: _status,
            onChanged: (v) => setState(() { _status = v; _selected = {}; }),
            tabs: [for (final s in ['all', 'unprocessed', 'processing', 'fulfilled']) CmStatusTab(s, s[0].toUpperCase() + s.substring(1), count: count(s))],
          ),
          const SizedBox(height: CmSpace.s20),
          CmSearch(label: 'Search orders', placeholder: 'Search by order number or customer', onChanged: (v) => setState(() => _query = v), onFilter: _openFilters, filterCount: _filterCount),
          const SizedBox(height: CmSpace.s20),
          CmResourceList(
            resourceName: 'order',
            selected: _selected,
            onSelectionChanged: (s) => setState(() => _selected = s),
            bulkActions: const [CmButton(label: 'Mark as processing', onPressed: _noop), CmButton(label: 'Print invoices', onPressed: _noop)],
            empty: const CmEmptyState(heading: 'No orders match', message: 'Try another status or search.', icon: CmIcons.cart, small: true),
            items: [
              for (final o in rows)
                CmResourceItem(
                  id: o.id,
                  semanticLabel: 'Order #${o.id}',
                  child: phone
                      ? Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text('#${o.id} · ${o.name}', style: const TextStyle(fontWeight: FontWeight.w600)),
                          const SizedBox(height: 4),
                          Row(children: [Expanded(child: Text('${o.date} · ${o.total}')), CmBadge(o.pay, tone: o.tone)]),
                        ])
                      : Row(children: [
                          Expanded(child: Text('#${o.id}', style: const TextStyle(fontWeight: FontWeight.w600))),
                          Expanded(flex: 2, child: Text(o.name)),
                          Expanded(flex: 2, child: Text(o.date)),
                          Expanded(child: Text(o.total)),
                          Expanded(child: Align(alignment: Alignment.centerLeft, child: CmBadge(o.pay, tone: o.tone))),
                        ]),
                ),
            ],
          ),
          CmPagination(page: 1, pageSize: 20, total: rows.length, resourceName: 'orders', onPageChanged: (_) {}),
        ]),
      ),
    ]);
  }
}

/// The product editor pattern: cards in two columns, validation on save, and a save bar.
class ProductEditorPage extends StatefulWidget {
  const ProductEditorPage({super.key});
  @override
  State<ProductEditorPage> createState() => _ProductEditorPageState();
}

class _ProductEditorPageState extends State<ProductEditorPage> {
  final _title = TextEditingController();
  final _price = TextEditingController();
  String? _titleError, _priceError, _status = 'draft';
  bool _dirty = false, _online = true, _track = true, _saved = false;

  void _changed() => setState(() { _dirty = true; _saved = false; });

  void _save() {
    setState(() {
      _titleError = _title.text.trim().isEmpty ? 'Enter a title' : null;
      _priceError = _price.text.trim().isEmpty ? 'Enter a price' : null;
      if (_titleError == null && _priceError == null) { _dirty = false; _saved = true; }
    });
  }

  @override
  void dispose() { _title.dispose(); _price.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final wide = CmBreakpoints.of(context) == CmScreen.desktop;
    final main = Column(children: [
      CmCard(heading: 'Details', child: Column(children: [
        CmTextField(label: 'Title', required: true, placeholder: 'Short sleeve t-shirt', controller: _title, error: _titleError, onChanged: (_) => _changed()),
        const SizedBox(height: CmSpace.s32),
        CmTextField(label: 'Description', multiline: true, helpText: 'Plain text, up to 500 characters', onChanged: (_) => _changed()),
      ])),
      const SizedBox(height: CmSpace.s20),
      CmCard(heading: 'Pricing', child: CmTextField(label: 'Price', hint: 'rs.', required: true, controller: _price, error: _priceError, keyboardType: TextInputType.number, onChanged: (_) => _changed())),
    ]);
    final side = Column(children: [
      CmCard(heading: 'Status', child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        CmSelect<String>(label: 'Product status', value: _status, options: const [CmSelectOption('active', 'Active'), CmSelectOption('draft', 'Draft')], onChanged: (v) { _status = v; _changed(); }),
        const SizedBox(height: CmSpace.s20),
        CmToggle(label: 'Show on online store', value: _online, onChanged: (v) { _online = v; _changed(); }),
      ])),
      const SizedBox(height: CmSpace.s20),
      CmCard(heading: 'Inventory', child: CmCheckbox(label: 'Track quantity', value: _track, onChanged: (v) { _track = v ?? false; _changed(); })),
    ]);
    return Column(children: [
      const CmPageHeader(title: 'Add product', breadcrumbs: [CmBreadcrumb('Products')]),
      Expanded(
        child: ListView(padding: const EdgeInsets.all(CmSpace.s20), children: [
          if (_saved) const Padding(padding: EdgeInsets.only(bottom: CmSpace.s20), child: CmBanner(tone: CmTone.success, message: 'Product saved.')),
          if (_titleError != null || _priceError != null)
            const Padding(padding: EdgeInsets.only(bottom: CmSpace.s20), child: CmBanner(tone: CmTone.critical, heading: 'Product not saved', message: 'Fix the highlighted fields and save again.')),
          wide
              ? Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(flex: 2, child: main), const SizedBox(width: CmSpace.s20), Expanded(child: side)])
              : Column(children: [main, const SizedBox(height: CmSpace.s20), side]),
        ]),
      ),
      CmSaveBar(visible: _dirty, message: 'Unsaved product', onSave: _save, onDiscard: () => setState(() { _title.clear(); _price.clear(); _dirty = false; _titleError = _priceError = null; })),
    ]);
  }
}
