// Page templates: complete pages to start from, so every product and app lays its pages out the same way. One source
// for the docs (Templates section, live previews), `commmerce add <template>` and the MCP tool get_template.
// Plain strings only (no browser APIs): the CLI build imports this file in Node.
//
// Each template: `html` is the page markup (what goes in <body>, starting at cm-page), `script` its behaviour as a module
// script (demo data and the places to call your API are marked), `react` the same page as one React component.
// Rules for editing: only Ready components and their documented attributes; inline styles only to set documented --cm-*
// custom properties (column widths), never colours, sizes or spacing (a test checks); sentence case; Indian merchant data; every list, field and button has a name.

const ORDER_ROWS = [
  ['1042', 'Priya Sharma', '13 Nov, 4:20 pm', '₹2,340', 'success', 'Paid', 'placed'],
  ['1041', 'Rahul Mehta', '13 Nov, 1:05 pm', '₹899', 'information', 'Pending', 'placed'],
  ['1040', 'Ananya Iyer', '12 Nov, 6:48 pm', '₹12,499', 'success', 'Paid', 'processing'],
  ['1039', 'Farhan Ali', '12 Nov, 11:30 am', '₹1,150', 'critical', 'Failed', 'placed'],
  ['1038', 'Kavya Reddy', '11 Nov, 9:12 pm', '₹3,780', 'success', 'Paid', 'delivered'],
];

const listHtml = `<cm-page>
  <cm-page-header slot="header" heading="Orders">
    <cm-button slot="actions" variant="primary" href="orders/new">Create order</cm-button>
  </cm-page-header>

  <cm-stack gap="16">
    <cm-status-tabs controls="orders" aria-label="Order status">
      <option value="all" count="5">All</option>
      <option value="placed" count="3" selected>Order placed</option>
      <option value="processing" count="1">Processing</option>
      <option value="delivered" count="1">Delivered</option>
    </cm-status-tabs>

    <cm-search label="Search orders" placeholder="Search by order number, customer or phone"></cm-search>

    <cm-resource-list id="orders" label="Orders" selectable resource-name="order" mobile="stack" style="--cm-table-columns: 0.7fr 1.3fr 1.2fr 0.9fr 0.8fr">
      <cm-table-header slot="header">
        <option value="order">Order</option>
        <option value="customer">Customer</option>
        <option value="date">Date</option>
        <option value="total" align="end">Total</option>
        <option value="payment">Payment</option>
      </cm-table-header>
      <cm-button slot="actions">Export</cm-button>
      <cm-button slot="bulk-actions">Mark as processing</cm-button>
      <cm-button slot="bulk-actions">Print invoices</cm-button>
      <cm-empty-state slot="empty" size="small" icon="cart" heading="No orders match">Try another status, or clear the search.</cm-empty-state>
${ORDER_ROWS.map(([id, name, date, total, tone, pay, status]) => `      <cm-resource-item value="${id}" href="orders/${id}" label="Order #${id}" data-status="${status}" columns>
        <strong>#${id}</strong><span>${name}</span><span>${date}</span><span data-align="end">${total}</span><span><cm-badge tone="${tone}">${pay}</cm-badge></span>
      </cm-resource-item>`).join('\n')}
    </cm-resource-list>

    <cm-pagination resource-name="orders" page-size="20"></cm-pagination>
  </cm-stack>
</cm-page>`;

const listScript = `<script type="module">
  // Demo: filters the rows already on the page. In your app, ask your API for the page of orders that matches the status,
  // search and page, render the rows, and set \`total\` on the list and the pagination from the response.
  const tabs = document.querySelector('cm-status-tabs');
  const search = document.querySelector('cm-search');
  const list = document.querySelector('#orders');
  const pager = document.querySelector('cm-pagination');
  function load() {
    const status = tabs.value, q = search.value.trim().toLowerCase();
    let total = 0;
    for (const row of list.querySelectorAll('cm-resource-item')) {
      const show = (status === 'all' || row.dataset.status === status) && (!q || row.textContent.toLowerCase().includes(q));
      row.hidden = !show;
      if (show) total++;
    }
    list.total = total;
    pager.total = total;
  }
  tabs.addEventListener('change', load);
  search.addEventListener('input', load);
  pager.addEventListener('cm-page-change', load);
  load();
</script>`;

const listReact = `import { useEffect, useState } from 'react';
import { Page, PageHeader, Button, Stack, StatusTabs, Search, ResourceList, ResourceItem, TableHeader, Badge,
  EmptyState, Pagination } from '@commmerce/ui-react';

const STATUSES = [
  { value: 'all', label: 'All' },
  { value: 'placed', label: 'Order placed' },
  { value: 'processing', label: 'Processing' },
  { value: 'delivered', label: 'Delivered' },
];
// Each tab shows how many orders it holds: data.counts from your API, e.g. { all: 128, placed: 12, ... }.
const PAYMENT_TONE = { Paid: 'success', Pending: 'information', Failed: 'critical' };

// fetchOrders({ status, query, page, pageSize }) => Promise<{ orders, total, counts }>: your API.
export function OrdersPage({ fetchOrders }) {
  const [status, setStatus] = useState('placed');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ orders: [], total: 0, counts: {} });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let current = true;
    setLoading(true);
    fetchOrders({ status, query, page, pageSize: 20 })
      .then((d) => { if (current) setData(d); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [status, query, page]);

  return (
    <Page>
      <PageHeader slot="header" heading="Orders">
        <Button slot="actions" variant="primary" href="/orders/new">Create order</Button>
      </PageHeader>
      <Stack gap="16">
        <StatusTabs controls="orders" aria-label="Order status" tabs={STATUSES.map((t) => ({ ...t, count: data.counts?.[t.value] }))} value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }} />
        <Search label="Search orders" placeholder="Search by order number, customer or phone" value={query}
          onInput={(e) => { setQuery(e.target.value); setPage(1); }} />
        <ResourceList id="orders" label="Orders" selectable resourceName="order" mobile="stack" total={data.total} loading={loading}
          style={{ '--cm-table-columns': '0.7fr 1.3fr 1.2fr 0.9fr 0.8fr' }}>
          <TableHeader slot="header" columns={[
            { value: 'order', label: 'Order' }, { value: 'customer', label: 'Customer' }, { value: 'date', label: 'Date' },
            { value: 'total', label: 'Total', align: 'end' }, { value: 'payment', label: 'Payment' }]} />
          <Button slot="actions">Export</Button>
          <Button slot="bulk-actions">Mark as processing</Button>
          <Button slot="bulk-actions">Print invoices</Button>
          <EmptyState slot="empty" size="small" icon="cart" heading="No orders match">Try another status, or clear the search.</EmptyState>
          {data.orders.map((o) => (
            <ResourceItem key={o.id} value={o.id} href={\`/orders/\${o.id}\`} label={\`Order #\${o.id}\`} columns>
              <strong>#{o.id}</strong><span>{o.customer}</span><span>{o.date}</span><span data-align="end">{o.total}</span>
              <span><Badge tone={PAYMENT_TONE[o.payment]}>{o.payment}</Badge></span>
            </ResourceItem>
          ))}
        </ResourceList>
        <Pagination resourceName="orders" pageSize={20} page={page} total={data.total}
          onPageChange={(e) => setPage(e.detail.page)} />
      </Stack>
    </Page>
  );
}`;

const detailHtml = `<cm-page width="detail">
  <cm-page-header slot="header" heading="Order #1042" back-href="orders" back-label="Orders"
    description="Placed 13 Nov 2026, 4:20 pm · Online store">
    <cm-badge slot="title-adornment" tone="information">Order placed</cm-badge>
    <cm-button slot="actions">Print invoice</cm-button>
    <cm-button slot="actions" variant="primary">Mark as processing</cm-button>
  </cm-page-header>

  <cm-layout variant="record" sticky-aside>
    <!-- Key facts first in the source, so phones show them first. -->
    <cm-layout-section variant="aside">
      <cm-info-panel heading="Customer" action="Edit" action-label="Edit customer" variant="compact" layout="rows">
        <cm-info-item label="Name">Priya Sharma</cm-info-item>
        <cm-info-item label="Email"><a href="mailto:priya@example.in">priya@example.in</a></cm-info-item>
        <cm-info-item label="Phone"><a href="tel:+919845012345">+91 98450 12345</a></cm-info-item>
      </cm-info-panel>
      <cm-info-panel heading="Shipping address" action="Edit" action-label="Edit shipping address" variant="compact" layout="rows">
        <cm-info-item label="Address">12, 4th Cross, Indiranagar, Bengaluru 560038, Karnataka</cm-info-item>
      </cm-info-panel>
      <cm-info-panel heading="Payment" variant="compact" layout="rows">
        <cm-info-item label="Method">UPI</cm-info-item>
        <cm-info-item label="Status"><cm-badge tone="success">Paid</cm-badge></cm-info-item>
        <cm-info-item label="Total">₹2,340</cm-info-item>
      </cm-info-panel>
    </cm-layout-section>

    <cm-layout-section>
      <cm-card heading="Items" variant="compact">
        <cm-resource-list label="Items in this order" resource-name="item" mobile="stack" style="--cm-table-columns: 2fr 1fr 1fr">
          <cm-resource-item value="ts-blue-m" label="Cotton kurta, blue, M" columns>
            <span>Cotton kurta, blue, M</span><span>2 × ₹899</span><strong>₹1,798</strong>
          </cm-resource-item>
          <cm-resource-item value="dupatta-red" label="Silk dupatta, red" columns>
            <span>Silk dupatta, red</span><span>1 × ₹542</span><strong>₹542</strong>
          </cm-resource-item>
        </cm-resource-list>
      </cm-card>
      <cm-card heading="Timeline" variant="compact">
        <cm-timeline label="Order timeline">
          <cm-timeline-item icon="check" tone="success" heading="Payment received by UPI" datetime="2026-11-13T16:21" meta="System"></cm-timeline-item>
          <cm-timeline-item icon="bag" heading="Order placed on the online store" datetime="2026-11-13T16:20" meta="Priya Sharma"></cm-timeline-item>
        </cm-timeline>
      </cm-card>
      <cm-card heading="Notes" variant="compact">
        <cm-button slot="actions">Add note</cm-button>
        <cm-empty-state size="inline" icon="note" heading="No notes yet">Notes are only seen by your staff.</cm-empty-state>
      </cm-card>
    </cm-layout-section>
  </cm-layout>
</cm-page>`;

const detailReact = `import { Page, PageHeader, Badge, Button, Layout, LayoutSection, InfoPanel, InfoItem, Card, ResourceList,
  ResourceItem, Timeline, TimelineItem, EmptyState } from '@commmerce/ui-react';

const STATUS_TONE = { 'Order placed': 'information', Processing: 'attention', Delivered: 'success', Cancelled: 'critical' };

export function OrderPage({ order, onMarkProcessing }) {
  return (
    <Page width="detail">
      <PageHeader slot="header" heading={\`Order #\${order.id}\`} backHref="/orders" backLabel="Orders"
        description={\`Placed \${order.placedAt} · \${order.channel}\`}>
        <Badge slot="title-adornment" tone={STATUS_TONE[order.status]}>{order.status}</Badge>
        <Button slot="actions">Print invoice</Button>
        <Button slot="actions" variant="primary" onClick={onMarkProcessing}>Mark as processing</Button>
      </PageHeader>
      <Layout variant="record" stickyAside>
        <LayoutSection variant="aside">
          <InfoPanel heading="Customer" action="Edit" actionLabel="Edit customer" variant="compact" layout="rows">
            <InfoItem label="Name">{order.customer.name}</InfoItem>
            <InfoItem label="Email"><a href={\`mailto:\${order.customer.email}\`}>{order.customer.email}</a></InfoItem>
            <InfoItem label="Phone"><a href={\`tel:\${order.customer.phone}\`}>{order.customer.phone}</a></InfoItem>
          </InfoPanel>
          <InfoPanel heading="Shipping address" action="Edit" actionLabel="Edit shipping address" variant="compact" layout="rows">
            <InfoItem label="Address">{order.address}</InfoItem>
          </InfoPanel>
          <InfoPanel heading="Payment" variant="compact" layout="rows">
            <InfoItem label="Method">{order.payment.method}</InfoItem>
            <InfoItem label="Status"><Badge tone={order.payment.paid ? 'success' : 'information'}>{order.payment.paid ? 'Paid' : 'Pending'}</Badge></InfoItem>
            <InfoItem label="Total">{order.total}</InfoItem>
          </InfoPanel>
        </LayoutSection>
        <LayoutSection>
          <Card heading="Items" variant="compact">
            <ResourceList label="Items in this order" resourceName="item" mobile="stack" style={{ '--cm-table-columns': '2fr 1fr 1fr' }}>
              {order.items.map((i) => (
                <ResourceItem key={i.sku} value={i.sku} label={i.name} columns>
                  <span>{i.name}</span><span>{i.quantity} × {i.price}</span><strong>{i.lineTotal}</strong>
                </ResourceItem>
              ))}
            </ResourceList>
          </Card>
          <Card heading="Timeline" variant="compact">
            <Timeline label="Order timeline">
              {order.events.map((e) => <TimelineItem key={e.id} icon={e.icon} tone={e.tone} heading={e.title} datetime={e.at} meta={e.by} />)}
            </Timeline>
          </Card>
          <Card heading="Notes" variant="compact">
            <Button slot="actions">Add note</Button>
            {order.notes.length === 0 && <EmptyState size="inline" icon="note" heading="No notes yet">Notes are only seen by your staff.</EmptyState>}
          </Card>
        </LayoutSection>
      </Layout>
    </Page>
  );
}`;

const formHtml = `<cm-page width="detail">
  <cm-page-header slot="header" heading="Add product" back-href="products" back-label="Products"></cm-page-header>

  <form id="product-form" novalidate>
    <cm-stack gap="16">
      <cm-banner id="form-status" hidden></cm-banner>
      <cm-layout>
        <!-- What customers see: two thirds. Settings: one third. They stack on narrow screens. -->
        <cm-layout-section variant="two-thirds">
          <cm-card heading="Details">
            <cm-stack gap="16">
              <cm-text-field name="title" label="Title" placeholder="Cotton kurta" required maxlength="120"></cm-text-field>
              <cm-text-field name="description" label="Description" multiline rows="4" maxlength="2000"
                help-text="What it is made of, how it fits and how to care for it"></cm-text-field>
            </cm-stack>
          </cm-card>
          <cm-card heading="Pricing">
            <cm-grid min-column-width="200px" gap="16">
              <cm-text-field name="price" label="Price" hint="₹" type="number" min="0" required></cm-text-field>
              <cm-text-field name="compare" label="Compare-at price" hint="₹" type="number" min="0"
                help-text="Shown struck through when it is higher than the price"></cm-text-field>
            </cm-grid>
          </cm-card>
        </cm-layout-section>
        <cm-layout-section variant="one-third">
          <cm-card heading="Status">
            <cm-stack gap="16">
              <cm-select name="status" label="Product status" value="draft">
                <option value="active">Active</option>
                <option value="draft">Draft</option>
              </cm-select>
              <cm-toggle name="online" label="Show on online store" checked></cm-toggle>
            </cm-stack>
          </cm-card>
          <cm-card heading="Inventory">
            <cm-stack gap="16">
              <cm-text-field name="sku" label="SKU" placeholder="KUR-0042" maxlength="64"></cm-text-field>
              <cm-checkbox name="track" value="yes" label="Track quantity" checked></cm-checkbox>
            </cm-stack>
          </cm-card>
        </cm-layout-section>
      </cm-layout>
    </cm-stack>
  </form>

  <!-- A create page has nothing to lose yet, but still needs its Save: the bar is open from the start, and Cancel goes
       back to the list. (An edit page leaves out open: the bar appears with the first change.) -->
  <cm-save-bar slot="footer" form="product-form" open message="New product, not saved yet" save-label="Save product" discard-label="Cancel"></cm-save-bar>
</cm-page>`;

const formScript = `<script type="module">
  // Validate when the merchant saves, not while they type; focus the first field to fix. Check everything again on the
  // server: browser checks are only for the merchant's convenience.
  const form = document.querySelector('#product-form');
  const status = document.querySelector('#form-status');
  const saveBar = document.querySelector('cm-save-bar');
  const MESSAGES = { title: 'Enter a title', price: 'Enter a price of ₹0 or more' };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    let first = null;
    for (const [name, message] of Object.entries(MESSAGES)) {
      const field = form.querySelector(\`[name="\${name}"]\`);
      field.error = String(field.value).trim() === '' || Number(field.value) < 0 ? message : '';
      if (field.error && !first) first = field;
    }
    if (first) {
      status.tone = 'critical'; status.heading = 'Product not saved'; status.textContent = 'Fix the highlighted fields and save again.';
      status.hidden = false; first.focus();
      return;
    }
    saveBar.loading = true;
    try {
      // Your API: await fetch('/api/products', { method: 'POST', body: new FormData(form) }) and check the response.
      status.tone = 'success'; status.heading = ''; status.textContent = 'Product saved.'; status.hidden = false;
      saveBar.open = false;
    } catch {
      status.tone = 'critical'; status.heading = 'Product not saved'; status.textContent = 'Check your connection and save again. Nothing you typed is lost.';
      status.hidden = false;
    } finally {
      saveBar.loading = false;
    }
  });
  form.addEventListener('input', (e) => { const f = e.target.closest('[name]'); if (f?.error && String(f.value).trim()) f.error = ''; });
  // Cancel on a create page goes back to the list (Discard on an edit page resets the form instead).
  saveBar.addEventListener('cm-discard', (e) => { e.preventDefault(); location.href = 'products'; });
</script>`;

const formReact = `import { useRef, useState } from 'react';
import { Page, PageHeader, Stack, Banner, Layout, LayoutSection, Card, TextField, Grid, Select, Toggle, Checkbox,
  SaveBar } from '@commmerce/ui-react';

// saveProduct(formData) => Promise: your API. Check every value again on the server. onCancel: back to the list.
export function AddProductPage({ saveProduct, onCancel }) {
  const form = useRef(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null);
  // Saved once: the bar closes, so a second Save can't create a second product. Your app would usually go to the new
  // product's edit page here.
  const [saved, setSaved] = useState(false);

  async function save(e) {
    e?.preventDefault();
    const data = new FormData(form.current);
    const next = {};
    if (!String(data.get('title') ?? '').trim()) next.title = 'Enter a title';
    if (String(data.get('price') ?? '') === '' || Number(data.get('price')) < 0) next.price = 'Enter a price of ₹0 or more';
    setErrors(next);
    if (Object.keys(next).length) {
      setStatus({ tone: 'critical', heading: 'Product not saved', text: 'Fix the highlighted fields and save again.' });
      form.current.querySelector(\`[name="\${Object.keys(next)[0]}"]\`)?.focus();
      return;
    }
    setSaving(true);
    try {
      await saveProduct(data);
      setStatus({ tone: 'success', text: 'Product saved.' });
      setSaved(true);
    } catch {
      setStatus({ tone: 'critical', heading: 'Product not saved', text: 'Check your connection and save again. Nothing you typed is lost.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Page width="detail">
      <PageHeader slot="header" heading="Add product" backHref="/products" backLabel="Products" />
      <form ref={form} noValidate onSubmit={save}>
        <Stack gap="16">
          {status && <Banner tone={status.tone} heading={status.heading}>{status.text}</Banner>}
          <Layout>
            <LayoutSection variant="two-thirds">
              <Card heading="Details">
                <Stack gap="16">
                  <TextField name="title" label="Title" placeholder="Cotton kurta" required maxlength={120} error={errors.title} />
                  <TextField name="description" label="Description" multiline rows={4} maxlength={2000}
                    helpText="What it is made of, how it fits and how to care for it" />
                </Stack>
              </Card>
              <Card heading="Pricing">
                <Grid minColumnWidth="200px" gap="16">
                  <TextField name="price" label="Price" hint="₹" type="number" min="0" required error={errors.price} />
                  <TextField name="compare" label="Compare-at price" hint="₹" type="number" min="0"
                    helpText="Shown struck through when it is higher than the price" />
                </Grid>
              </Card>
            </LayoutSection>
            <LayoutSection variant="one-third">
              <Card heading="Status">
                <Stack gap="16">
                  <Select name="status" label="Product status" value="draft">
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                  </Select>
                  <Toggle name="online" label="Show on online store" checked />
                </Stack>
              </Card>
              <Card heading="Inventory">
                <Stack gap="16">
                  <TextField name="sku" label="SKU" placeholder="KUR-0042" maxlength={64} />
                  <Checkbox name="track" value="yes" label="Track quantity" checked />
                </Stack>
              </Card>
            </LayoutSection>
          </Layout>
        </Stack>
      </form>
      {/* A create page shows Save from the start; Cancel goes back to the list. */}
      <SaveBar slot="footer" open={!saved} loading={saving} message="New product, not saved yet" saveLabel="Save product" discardLabel="Cancel"
        onSave={() => form.current.requestSubmit()} onDiscard={(e) => { e.preventDefault(); onCancel?.(); }} />
    </Page>
  );
}`;

const settingsSection = (heading, text, body) => `    <cm-card heading="${heading}" description="${text}">
${body}
    </cm-card>`;

const settingsHtml = `<cm-page width="form">
  <cm-page-header slot="header" heading="Store details" back-href="settings" back-label="Settings"></cm-page-header>

  <form id="settings-form" novalidate>
    <cm-stack gap="24">
      <!-- One card per topic: its heading, one sentence on what it changes, then its fields. -->
${settingsSection('Store', 'Shown to customers on your store, invoices and emails.', `        <cm-stack gap="16">
          <cm-text-field name="storeName" label="Store name" value="Anika's Boutique" required maxlength="80"></cm-text-field>
          <cm-text-field name="email" label="Store email" type="email" value="hello@anikas.in" required
            help-text="Customers reply to this address"></cm-text-field>
          <cm-text-field name="phone" label="Phone" type="tel" value="+91 98450 12345"></cm-text-field>
        </cm-stack>`)}
${settingsSection('Business address', 'Printed on invoices. Used to work out GST and shipping.', `        <cm-stack gap="16">
          <cm-text-field name="address" label="Address" value="12, 4th Cross, Indiranagar" maxlength="200"></cm-text-field>
          <cm-grid columns="2">
            <cm-text-field name="city" label="City" value="Bengaluru"></cm-text-field>
            <cm-text-field name="pin" label="PIN code" value="560038" inputmode="numeric" maxlength="6"></cm-text-field>
          </cm-grid>
          <cm-text-field name="gstin" label="GSTIN" value="29ABCDE1234F1Z5" maxlength="15"
            help-text="15 characters. Leave empty if you are not registered for GST."></cm-text-field>
        </cm-stack>`)}
${settingsSection('Orders', 'How new orders are handled.', `        <cm-stack gap="16">
          <cm-toggle name="autoConfirm" label="Confirm paid orders automatically" checked></cm-toggle>
          <cm-toggle name="cod" label="Offer cash on delivery"></cm-toggle>
        </cm-stack>`)}
    </cm-stack>
  </form>

  <cm-save-bar slot="footer" form="settings-form" message="Unsaved changes"></cm-save-bar>
</cm-page>`;

const settingsScript = `<script type="module">
  // Settings save together from the save bar. Validate on save, then send the form to your API.
  const form = document.querySelector('#settings-form');
  const saveBar = document.querySelector('cm-save-bar');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = form.querySelector('[name="storeName"]'), email = form.querySelector('[name="email"]');
    name.error = name.value.trim() ? '' : 'Enter your store name';
    email.error = /^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(email.value) ? '' : 'Enter an email address like name@example.in';
    const first = [name, email].find((f) => f.error);
    if (first) { first.focus(); return; }
    saveBar.loading = true;
    // Your API: await fetch('/api/settings/store', { method: 'PUT', body: new FormData(form) }) and check the response.
    saveBar.loading = false;
    saveBar.open = false;
  });
</script>`;

const settingsReact = `import { useRef, useState } from 'react';
import { Page, PageHeader, Card, Stack, Grid, TextField, Toggle, SaveBar } from '@commmerce/ui-react';

function Section({ heading, text, children }) {
  return <Card heading={heading} description={text}>{children}</Card>;
}

// settings: the saved values; saveSettings(formData) => Promise: your API (validate again on the server).
export function StoreSettingsPage({ settings, saveSettings }) {
  const form = useRef(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  async function save(e) {
    e?.preventDefault();
    const data = new FormData(form.current);
    const next = {};
    if (!String(data.get('storeName')).trim()) next.storeName = 'Enter your store name';
    if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(String(data.get('email')))) next.email = 'Enter an email address like name@example.in';
    setErrors(next);
    if (Object.keys(next).length) { form.current.querySelector(\`[name="\${Object.keys(next)[0]}"]\`)?.focus(); return; }
    setSaving(true);
    try { await saveSettings(data); setDirty(false); } finally { setSaving(false); }
  }

  return (
    <Page width="form">
      <PageHeader slot="header" heading="Store details" backHref="/settings" backLabel="Settings" />
      <form ref={form} noValidate onSubmit={save}>
        <Stack gap="24">
          <Section heading="Store" text="Shown to customers on your store, invoices and emails.">
            <Stack gap="16">
              <TextField name="storeName" label="Store name" value={settings.storeName} required maxlength={80} error={errors.storeName} />
              <TextField name="email" label="Store email" type="email" value={settings.email} required error={errors.email}
                helpText="Customers reply to this address" />
              <TextField name="phone" label="Phone" type="tel" value={settings.phone} />
            </Stack>
          </Section>
          <Section heading="Business address" text="Printed on invoices. Used to work out GST and shipping.">
            <Stack gap="16">
              <TextField name="address" label="Address" value={settings.address} maxlength={200} />
              <Grid columns={2}>
                <TextField name="city" label="City" value={settings.city} />
                <TextField name="pin" label="PIN code" value={settings.pin} inputmode="numeric" maxlength={6} />
              </Grid>
              <TextField name="gstin" label="GSTIN" value={settings.gstin} maxlength={15}
                helpText="15 characters. Leave empty if you are not registered for GST." />
            </Stack>
          </Section>
          <Section heading="Orders" text="How new orders are handled.">
            <Stack gap="16">
              <Toggle name="autoConfirm" label="Confirm paid orders automatically" checked={settings.autoConfirm} />
              <Toggle name="cod" label="Offer cash on delivery" checked={settings.cod} />
            </Stack>
          </Section>
        </Stack>
      </form>
      <SaveBar slot="footer" open={dirty} loading={saving} message="Unsaved changes"
        onSave={() => form.current.requestSubmit()} onDiscard={() => { form.current.reset(); setErrors({}); setDirty(false); }} />
    </Page>
  );
}`;

const dashboardHtml = `<cm-page>
  <cm-page-header slot="header" heading="Home" description="Anika's Boutique · Today, 13 Nov"></cm-page-header>

  <cm-stack gap="24">
    <cm-setup-guide heading="Set up your store" description="Finish these steps to start selling online." dismissible compact>
      <cm-setup-step heading="Add your first product" complete>
        Add a product with a photo, a price and how many you have in stock.
        <cm-button slot="actions" variant="primary" href="products/new">Add product</cm-button>
      </cm-setup-step>
      <cm-setup-step heading="Set up payments">
        Turn on UPI, cards and cash on delivery, so customers can pay at checkout.
        <cm-button slot="actions" variant="primary" href="settings/payments">Set up payments</cm-button>
      </cm-setup-step>
      <cm-setup-step heading="Connect a domain">
        Use your own address, such as yourstore.in, instead of the free one.
        <cm-button slot="actions" variant="primary" href="settings/domains">Connect domain</cm-button>
      </cm-setup-step>
    </cm-setup-guide>

    <cm-grid min-column-width="160px" gap="16">
      <cm-metric label="Sales today" value="₹41,200" change="+18%" trend="up" hint="vs last Thursday" href="reports/sales"></cm-metric>
      <cm-metric label="Orders to fulfil" value="12" href="orders?status=placed"></cm-metric>
      <cm-metric label="Visitors" value="3420" change="+6%" trend="up" hint="vs last Thursday" href="reports/visitors"></cm-metric>
      <cm-metric label="Returns" value="2" href="returns"></cm-metric>
    </cm-grid>

    <cm-layout>
      <cm-layout-section variant="two-thirds">
        <cm-card heading="Sales" description="Last 14 days, compared with the 14 days before" variant="compact">
          <cm-chart label="Sales, last 14 days" format="currency" currency="INR"
            labels='["31 Oct","1 Nov","2 Nov","3 Nov","4 Nov","5 Nov","6 Nov","7 Nov","8 Nov","9 Nov","10 Nov","11 Nov","12 Nov","13 Nov"]'
            series='[{"name":"Sales","values":[18200,22400,19800,26100,31500,29800,24300,27600,33800,36200,30100,34900,38400,41200]}]'
            compare='{"name":"Previous 14 days","values":[16800,19100,21000,20400,23900,25100,22800,24600,26300,25800,27400,28900,27100,30200]}'></cm-chart>
        </cm-card>
      </cm-layout-section>
      <cm-layout-section variant="one-third">
        <cm-card heading="Needs your attention" variant="compact">
          <cm-resource-list label="Needs your attention" resource-name="task">
            <cm-resource-item value="pay" href="orders?payment=failed" label="2 payments failed"><span>2 payments failed</span></cm-resource-item>
            <cm-resource-item value="stock" href="products?stock=low" label="5 products low on stock"><span>5 products low on stock</span></cm-resource-item>
            <cm-resource-item value="returns" href="returns" label="2 return requests"><span>2 return requests</span></cm-resource-item>
          </cm-resource-list>
        </cm-card>
      </cm-layout-section>
    </cm-layout>
  </cm-stack>
</cm-page>`;

const dashboardScript = `<script type="module">
  // Mark steps complete from your real data (a product exists, payments are on), never by a tick from the merchant, and
  // hide the guide for good when every step is done or it is dismissed (store that on your server).
  const guide = document.querySelector('cm-setup-guide');
  guide.addEventListener('cm-step-toggle', (e) => e.preventDefault());
  guide.addEventListener('cm-dismiss', () => { /* Your API: remember that this store hid the guide. */ });
  guide.addEventListener('cm-complete', () => { guide.hidden = true; });
</script>`;

const dashboardReact = `import { Page, PageHeader, Stack, SetupGuide, SetupStep, Button, Grid, Metric, Layout, LayoutSection, Card, Chart,
  ResourceList, ResourceItem } from '@commmerce/ui-react';

// home: { store, today, setup: { productAdded, paymentsOn, domainConnected, hidden }, metrics, sales, attention }.
export function HomePage({ home, onHideGuide }) {
  const { setup } = home;
  // Steps are marked done from real data, never ticked by hand.
  const lock = (e) => e.preventDefault();
  return (
    <Page>
      <PageHeader slot="header" heading="Home" description={\`\${home.store} · \${home.today}\`} />
      <Stack gap="24">
        {!setup.hidden && (
          <SetupGuide heading="Set up your store" description="Finish these steps to start selling online." dismissible compact
            onDismiss={onHideGuide} onComplete={onHideGuide}>
            <SetupStep onStepToggle={lock} heading="Add your first product" complete={setup.productAdded}>
              Add a product with a photo, a price and how many you have in stock.
              <Button slot="actions" variant="primary" href="/products/new">Add product</Button>
            </SetupStep>
            <SetupStep onStepToggle={lock} heading="Set up payments" complete={setup.paymentsOn}>
              Turn on UPI, cards and cash on delivery, so customers can pay at checkout.
              <Button slot="actions" variant="primary" href="/settings/payments">Set up payments</Button>
            </SetupStep>
            <SetupStep onStepToggle={lock} heading="Connect a domain" complete={setup.domainConnected}>
              Use your own address, such as yourstore.in, instead of the free one.
              <Button slot="actions" variant="primary" href="/settings/domains">Connect domain</Button>
            </SetupStep>
          </SetupGuide>
        )}
        <Grid minColumnWidth="160px" gap="16">
          {home.metrics.map((m) => <Metric key={m.label} label={m.label} value={m.value} change={m.change} trend={m.trend} hint={m.hint} href={m.href} />)}
        </Grid>
        <Layout>
          <LayoutSection variant="two-thirds">
            <Card heading="Sales" description="Last 14 days, compared with the 14 days before" variant="compact">
              <Chart label="Sales, last 14 days" format="currency" currency="INR" labels={home.sales.labels}
                series={[{ name: 'Sales', values: home.sales.values }]} compare={{ name: 'Previous 14 days', values: home.sales.previous }} />
            </Card>
          </LayoutSection>
          <LayoutSection variant="one-third">
            <Card heading="Needs your attention" variant="compact">
              <ResourceList label="Needs your attention" resourceName="task">
                {home.attention.map((a) => <ResourceItem key={a.id} value={a.id} href={a.href} label={a.text}><span>{a.text}</span></ResourceItem>)}
              </ResourceList>
            </Card>
          </LayoutSection>
        </Layout>
      </Stack>
    </Page>
  );
}`;

const wizardHtml = `<cm-page width="form">
  <cm-page-header slot="header" heading="Import products" back-href="products" back-label="Products"></cm-page-header>

  <cm-stack gap="24">
    <cm-stepper label="Import products" current="0"
      steps='[{"label":"Upload file"},{"label":"Match columns"},{"label":"Review"}]'></cm-stepper>

    <form id="wizard" novalidate>
      <!-- One card per step; only the current one is shown. -->
      <cm-card heading="Upload file" data-step="0">
        <cm-file-upload name="file" label="Product file" accept=".csv,text/csv" max-size="5242880" required
          hint="CSV, up to 5 MB and 5,000 products"></cm-file-upload>
      </cm-card>
      <cm-card heading="Match columns" data-step="1" hidden>
        <cm-stack gap="16">
          <cm-select name="titleColumn" label="Product title" value="name">
            <option value="name">name</option><option value="title">title</option>
          </cm-select>
          <cm-select name="priceColumn" label="Price" value="price">
            <option value="price">price</option><option value="mrp">mrp</option>
          </cm-select>
        </cm-stack>
      </cm-card>
      <cm-card heading="Review" data-step="2" hidden>
        <cm-banner tone="information">142 products will be added and 8 updated. Nothing changes until you press Import.</cm-banner>
      </cm-card>
    </form>

    <cm-stack direction="inline" justify="space-between">
      <cm-button id="back" disabled>Back</cm-button>
      <cm-button id="next" variant="primary">Continue</cm-button>
    </cm-stack>
  </cm-stack>
</cm-page>`;

const wizardScript = `<script type="module">
  // Moving on checks the current step only. Nothing is saved until the last step's button; send the whole import then.
  const stepper = document.querySelector('cm-stepper');
  const cards = [...document.querySelectorAll('[data-step]')];
  const back = document.querySelector('#back'), next = document.querySelector('#next');
  let current = 0;
  function show() {
    cards.forEach((c, i) => { c.hidden = i !== current; });
    stepper.current = current;
    back.disabled = current === 0;
    next.textContent = current === cards.length - 1 ? 'Import products' : 'Continue';
  }
  next.addEventListener('click', async () => {
    const file = document.querySelector('cm-file-upload');
    if (current === 0 && !file.files?.length) { file.error = 'Choose a CSV file to import'; file.focus(); return; }
    if (current < cards.length - 1) { current++; show(); cards[current].focus?.(); return; }
    next.loading = true;
    // Your API: send the file and the column choices, then go to the products list and confirm with a toast.
    next.loading = false;
  });
  back.addEventListener('click', () => { if (current > 0) { current--; show(); } });
  show();
</script>`;

const wizardReact = `import { useState } from 'react';
import { Page, PageHeader, Stack, Stepper, Card, FileUpload, Select, Banner, Button } from '@commmerce/ui-react';

const STEPS = [{ label: 'Upload file' }, { label: 'Match columns' }, { label: 'Review' }];

// startImport({ file, columns }) => Promise: your API. preview: { added, updated } after the file is read.
export function ImportProductsPage({ startImport, preview }) {
  const [step, setStep] = useState(0);
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [columns, setColumns] = useState({ title: 'name', price: 'price' });
  const [busy, setBusy] = useState(false);
  const last = step === STEPS.length - 1;

  async function next() {
    if (step === 0 && !file) { setFileError('Choose a CSV file to import'); return; }
    if (!last) { setStep(step + 1); return; }
    setBusy(true);
    try { await startImport({ file, columns }); } finally { setBusy(false); }
  }

  return (
    <Page width="form">
      <PageHeader slot="header" heading="Import products" backHref="/products" backLabel="Products" />
      <Stack gap="24">
        <Stepper label="Import products" current={step} steps={STEPS} />
        {step === 0 && (
          <Card heading="Upload file">
            <FileUpload name="file" label="Product file" accept=".csv,text/csv" maxSize={5242880} required error={fileError}
              hint="CSV, up to 5 MB and 5,000 products" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setFileError(''); }} />
          </Card>
        )}
        {step === 1 && (
          <Card heading="Match columns">
            <Stack gap="16">
              <Select label="Product title" value={columns.title} onChange={(e) => setColumns({ ...columns, title: e.target.value })}>
                <option value="name">name</option><option value="title">title</option>
              </Select>
              <Select label="Price" value={columns.price} onChange={(e) => setColumns({ ...columns, price: e.target.value })}>
                <option value="price">price</option><option value="mrp">mrp</option>
              </Select>
            </Stack>
          </Card>
        )}
        {step === 2 && (
          <Card heading="Review">
            <Banner tone="information">{preview.added} products will be added and {preview.updated} updated. Nothing changes until you press Import.</Banner>
          </Card>
        )}
        <Stack direction="inline" justify="space-between">
          <Button disabled={step === 0} onClick={() => setStep(step - 1)}>Back</Button>
          <Button variant="primary" loading={busy} onClick={next}>{last ? 'Import products' : 'Continue'}</Button>
        </Stack>
      </Stack>
    </Page>
  );
}`;

const shellHtml = `<cm-app-frame menu-item="more">
  <cm-header-bar slot="header" store="Anika's Boutique" user-name="Ravi Kumar">
    <img slot="logo" src="logo.svg" alt="Store logo" width="190" height="14">
  </cm-header-bar>

  <cm-side-navigation slot="navigation" label="Main" collapsible>
    <cm-nav-item label="Home" icon="home" href="/" current></cm-nav-item>
    <cm-nav-item label="Orders" icon="bag" href="/orders" badge="12"></cm-nav-item>
    <cm-nav-item label="Products" icon="box" href="/products"></cm-nav-item>
    <cm-nav-item label="Customers" icon="users" href="/customers"></cm-nav-item>
    <cm-nav-item label="Reports" icon="chart" href="/reports"></cm-nav-item>
    <cm-nav-item label="Settings" icon="settings" href="/settings"></cm-nav-item>
  </cm-side-navigation>

  <!-- Your page goes here: start it from a page template (list, detail, form, settings, dashboard, wizard). -->
  <cm-page>
    <cm-page-header slot="header" heading="Home"></cm-page-header>
  </cm-page>

  <cm-bottom-navigation slot="bottom-navigation" label="Main">
    <cm-nav-item label="Home" icon="home" href="/" current></cm-nav-item>
    <cm-nav-item label="Orders" icon="bag" href="/orders"></cm-nav-item>
    <cm-nav-item label="Products" icon="box" href="/products"></cm-nav-item>
    <cm-nav-item label="More" icon="menu" value="more"></cm-nav-item>
  </cm-bottom-navigation>
  <cm-mobile-menu slot="mobile-menu" label="Main" store="Anika's Boutique">
    <cm-nav-item label="">
      <cm-nav-item label="Customers" icon="users" href="/customers"></cm-nav-item>
      <cm-nav-item label="Reports" icon="chart" href="/reports"></cm-nav-item>
      <cm-nav-item label="Settings" icon="settings" href="/settings"></cm-nav-item>
    </cm-nav-item>
  </cm-mobile-menu>
</cm-app-frame>`;

const shellScript = `<script type="module">
  // Remember a collapsed side navigation between pages.
  const nav = document.querySelector('cm-side-navigation');
  try { nav.collapsed = localStorage.getItem('nav-collapsed') === '1'; } catch { /* storage blocked */ }
  nav.addEventListener('cm-collapse', (e) => { try { localStorage.setItem('nav-collapsed', e.detail.collapsed ? '1' : '0'); } catch { /* storage blocked */ } });
</script>`;

const shellReact = `import { AppFrame, HeaderBar, SideNavigation, NavItemElement as NavItem, BottomNavigation, MobileMenu, Page,
  PageHeader } from '@commmerce/ui-react';

const MAIN = [
  { label: 'Home', icon: 'home', href: '/' },
  { label: 'Orders', icon: 'bag', href: '/orders' },
  { label: 'Products', icon: 'box', href: '/products' },
  { label: 'Customers', icon: 'users', href: '/customers' },
  { label: 'Reports', icon: 'chart', href: '/reports' },
  { label: 'Settings', icon: 'settings', href: '/settings' },
];

// For Commmerce products only: apps inside the admin never draw this frame. Wrap every page in it:
// <AppShell path={location.pathname}><OrdersPage … /></AppShell>
export function AppShell({ path, store, userName, children }) {
  const item = (i) => <NavItem key={i.href} label={i.label} icon={i.icon} href={i.href} current={i.href === path || undefined} />;
  return (
    <AppFrame menuItem="more">
      <HeaderBar slot="header" store={store} userName={userName}>
        <img slot="logo" src="/logo.svg" alt="Store logo" width="190" height="14" />
      </HeaderBar>
      <SideNavigation slot="navigation" label="Main" collapsible>{MAIN.map(item)}</SideNavigation>
      {children ?? <Page><PageHeader slot="header" heading="Home" /></Page>}
      <BottomNavigation slot="bottom-navigation" label="Main">
        {MAIN.slice(0, 3).map(item)}
        <NavItem label="More" icon="menu" value="more" />
      </BottomNavigation>
      <MobileMenu slot="mobile-menu" label="Main" store={store}>
        <NavItem label="">{MAIN.slice(3).map(item)}</NavItem>
      </MobileMenu>
    </AppFrame>
  );
}`;

/**
 * @typedef {{ slug: string, name: string, file: string, component: string, use: string, examples: string,
 *   anatomy: string[], html: string, script?: string, react: string, productsOnly?: boolean, pattern?: string }} Template
 * @type {Template[]}
 */
export const templates = [
  {
    slug: 'list', name: 'List page', file: 'orders', component: 'OrdersPage',
    use: 'A collection people find things in and act on.',
    examples: 'Orders, products, customers, leads, tickets, invoices, staff.',
    anatomy: [
      '`cm-page` (wide), with a `cm-page-header` in its `header` slot: the plural name of the records as the title, and one primary action (Create order).',
      'Under the header, in a `cm-stack gap="16"`: status tabs, then search, then the list, then pagination. Nothing else goes between them.',
      'Status tabs open on the work to do ("Order placed"), not on everything. Use the standard status words.',
      'A `cm-resource-list` with column headings. Actions on the whole list (Export) go in its `actions` slot; bulk actions in `bulk-actions`, shown once rows are selected. Each row links to its record page.',
      'The list\'s `empty` slot says nothing matches and how to change that. A store with no records at all gets a full empty state with the action that adds the first one instead.',
      'Send status, search and page to your API and set `total` from the response; keep them in the page address so a reload or a shared link opens the same view.',
    ],
    html: listHtml, script: listScript, react: listReact, pattern: 'search-filter-sort',
  },
  {
    slug: 'detail', name: 'Detail page', file: 'order', component: 'OrderPage',
    use: 'One record: its status, key facts and history.',
    examples: 'An order, product, customer, lead, deal, ticket or invoice.',
    anatomy: [
      '`cm-page width="detail"` with a `cm-page-header`: the record\'s name as the title, its status as a badge in `title-adornment`, a short description line (when and where it came from), `back-href` to the list, secondary actions then the one primary action (the next step).',
      '`cm-layout variant="record" sticky-aside`: an `aside` section of key facts and a main section. The aside comes first in the source so phones show the facts first; from 880px it is a 320px column on the end side.',
      'Aside: compact `cm-info-panel`s with `layout="rows"` (Customer, Address, Payment), each with a text action such as Edit. Facts and short lists only.',
      'Main: compact cards for the record\'s contents (items), its timeline, and related lists. A related list with nothing in it shows an inline empty state.',
    ],
    html: detailHtml, react: detailReact, pattern: 'record-page',
  },
  {
    slug: 'form', name: 'Create and edit page', file: 'product-form', component: 'AddProductPage',
    use: 'Creating or changing one record with more than a few fields.',
    examples: 'Add product, edit customer, new offer, new invoice.',
    anatomy: [
      '`cm-page width="detail"` with a `cm-page-header` ("Add product") and `back-href` to the list. No Save or Cancel buttons in the header or at the bottom of the page.',
      'A `form` holding a `cm-layout`: a `two-thirds` section for what customers see (details, pricing) and a `one-third` section for settings (status, inventory). They stack on narrow screens.',
      'Fields grouped in cards with headings, a `cm-stack gap="16"` inside each card, and `cm-grid columns="2"` only for pairs of short fields.',
      'The `cm-save-bar` in the page\'s `footer` slot, tied to the form. On a create page it is `open` from the start, with Save and Cancel (back to the list), so the page always has its Save. On an edit page leave `open` out: it appears with the first change and holds Save and Discard.',
      'Validate when the merchant saves: each invalid field says what to enter, a critical banner at the top says the record wasn\'t saved, and focus moves to the first field to fix. Check everything again on the server.',
    ],
    html: formHtml, script: formScript, react: formReact, pattern: 'product-editor',
  },
  {
    slug: 'settings', name: 'Settings page', file: 'settings', component: 'StoreSettingsPage',
    use: 'Settings for one area, saved together.',
    examples: 'Store details, payments, shipping, notifications, an app\'s settings.',
    anatomy: [
      '`cm-page width="form"` (640px) with a `cm-page-header` and `back-href` to the settings list.',
      'One `cm-card` per topic in a `cm-stack gap="24"`: the topic as its `heading`, one sentence on what it changes as its `description`, then its fields.',
      'Toggles for settings that take effect when saved; fields in a `cm-stack gap="16"`; help text under any field whose effect isn\'t obvious.',
      'One `cm-save-bar` for the whole page in the `footer` slot. Settings that act at once (connect an account, delete the store) are buttons in their own row, never mixed with saved fields.',
    ],
    html: settingsHtml, script: settingsScript, react: settingsReact,
  },
  {
    slug: 'dashboard', name: 'Home and dashboard page', file: 'home', component: 'HomePage',
    use: 'Where someone lands: what needs doing today and how things are going.',
    examples: 'The admin home, an app\'s first page, a team\'s overview.',
    anatomy: [
      '`cm-page` (wide) with a `cm-page-header`: the page name and the store or team and date as the description.',
      'In a `cm-stack gap="24"`, top to bottom: the setup guide while setup isn\'t done, a row of `cm-metric` totals in a `cm-grid min-column-width="200px"`, then a `cm-layout` with a chart card (two thirds) and a short "Needs your attention" list (one third). Every card is `compact` (16px), the same padding as the metric tiles, so the boxes line up.',
      'Every number links to the list behind it. Keep it to the four totals people act on; reports live on their own pages.',
      'Mark setup steps done from real data and hide the guide once it is complete or dismissed.',
    ],
    html: dashboardHtml, script: dashboardScript, react: dashboardReact, pattern: 'admin-dashboard',
  },
  {
    slug: 'wizard', name: 'Step-by-step page', file: 'import', component: 'ImportProductsPage',
    use: 'A task done in a fixed order of three to five steps, saved at the end.',
    examples: 'Import products, open a store, connect a payment provider, set up an app.',
    anatomy: [
      '`cm-page width="form"` with a `cm-page-header` and `back-href` to where the task started.',
      'A `cm-stepper` under the header, then one card for the current step, then Back and Continue in a row (`cm-stack direction="inline" justify="space-between"`). The last step\'s button names the action ("Import products").',
      'Continue checks only the current step. Nothing is saved until the last step; going back keeps what was entered.',
      'Use it only when steps depend on each other. A long form whose parts don\'t is a create page with cards.',
    ],
    html: wizardHtml, script: wizardScript, react: wizardReact,
  },
  {
    slug: 'shell', name: 'Admin frame', file: 'shell', component: 'AppShell', productsOnly: true,
    use: 'The header, menu and phone navigation around every page of a Commmerce product.',
    examples: 'CRM, HRMS, analytics, help centre admin. Never apps inside the admin: the admin draws this for them.',
    anatomy: [
      '`cm-app-frame` is the top element. Header bar in `header`, side navigation in `navigation`, the page (a `cm-page`) as its content, bottom navigation and mobile menu for phones.',
      'The same items in the same order in the side navigation and, on phones, the bottom navigation (first three or four) plus More for the rest.',
      'Mark the current page with `current`. Keep a collapsed side navigation collapsed on the next page.',
    ],
    html: shellHtml, script: shellScript, react: shellReact, pattern: 'admin-frame',
  },
];

/** A template by slug, or undefined. @param {string} slug */
export const findTemplate = (slug) => templates.find((t) => t.slug === String(slug ?? '').trim().toLowerCase());
