// Site-level content: status definitions, packages, and patterns (complete merchant workflows).
// Component docs live in content.js; release notes in releases.js.
import { VERSION } from './vendor/version.js';
import { undoable } from './vendor/commmerce-ui.js';

export const STATUS = {
  ready: { label: 'Ready', tone: 'success', text: 'Documented and usable, in the hosted build and the npm packages.' },
  experimental: { label: 'Experimental', tone: 'attention', text: 'Usable; the API may still change in a minor release.' },
  'in-progress': { label: 'In progress', tone: 'attention', text: 'Next in the build queue. Not usable yet.' },
  planned: { label: 'Planned', tone: 'neutral', text: 'Scheduled, not started. Not usable yet.' },
};

export const SUPPORT_EMAIL = 'support@commmerce.com';

// Hosted build. /v/<version>/ files never change once published; /vendor/ is always the latest release.
const HOST = 'https://commmerce.com/commmerceui';
// 1.0.0 and later are stable; a pre-release suffix (1.0.0-rc.4) means preview. The docs' preview wording follows this,
// so releasing 1.0.0 needs only the version bump and its release note.
export const STABLE = !VERSION.includes('-');
// Snippets load the hosted build from cdn.commmerce.com (Cloudflare Worker commmerceui-proxy, route
// cdn.commmerce.com/commmerceui/*; same files as HOST). /v/<version>/ never changes once published.
// jsDelivr serves the npm packages as a mirror (jsdelivr*).
const CDN = `https://cdn.commmerce.com/commmerceui/v/${VERSION}`;
const NPM_CDN = 'https://cdn.jsdelivr.net/npm/@commmerce';
export const PREVIEW = {
  version: VERSION,
  css: `${CDN}/tokens.css`,
  js: `${CDN}/commmerce-ui.js`,
  jsAll: `${CDN}/cdn.js`,
  font: `${CDN}/fonts.css`,
  bridge: `${CDN}/app-bridge.js`,
  jsdelivrCss: `${NPM_CDN}/tokens@${VERSION}/dist/tokens.css`,
  jsdelivrJs: `${NPM_CDN}/ui@${VERSION}/dist/commmerce-ui.js`,
  latestCss: `${HOST}/vendor/tokens.css`,
  latestJs: `${HOST}/vendor/commmerce-ui.js`,
};

export const packages = [
  { name: `Hosted build v${VERSION}`, status: 'ready', what: 'One stylesheet (tokens), one ES module that loads the components (the everyday ones at once, the rest the first time a page uses them; `cdn.js` registers every one at once), and `app-bridge.js` for apps embedded in the admin. Loads from any website, from cdn.commmerce.com (or jsDelivr as a mirror). A pinned version never changes; `/vendor/` always serves the latest release.' },
  { name: '@commmerce/tokens', status: 'ready', what: 'Colours, type, spacing, radii and shadows as CSS variables (`--cm-*`), JSON and typed JS, plus `fonts.css` for the Poppins typeface. On npm: `npm install @commmerce/tokens`.' },
  { name: '@commmerce/ui', status: 'ready', what: 'The web components as an npm package. On npm: `npm install @commmerce/ui`.' },
  { name: '@commmerce/ui-react', status: 'ready', what: 'React components generated from the web components, with typed props and events. Tested with React 18 and React 19 (every wrapper\'s props and events) in Chromium, Firefox and WebKit. On npm: `npm install @commmerce/ui-react`.' },
  { name: '@commmerce/icons', status: 'ready', what: 'The line icons as SVG files and path data. On npm: `npm install @commmerce/icons` (installed with `@commmerce/ui`).' },
  { name: '@commmerce/app-bridge', status: 'ready', what: 'Lets an app embedded in the admin open toasts and modals, navigate, show the save bar, pick resources and get a session token. Also in the hosted build as `app-bridge.js`. On npm: `npm install @commmerce/app-bridge`.' },
  { name: '@commmerce/cli', status: 'ready', what: 'For coding agents and CI: `init` writes the Commmerce UI rules into AGENTS.md / CLAUDE.md and the look into DESIGN.md, `mcp` runs the MCP server (component lookup, page checks, private reviews), `check` checks a running page. Run with `npx @commmerce/cli`. Its earlier name, `@commmerce/review`, still works. [[Working with AI|/start/ai]]' },
];

/* ---------------- Patterns ---------------- */
// kind: 'example' = a working layout you can copy; 'guidance' = recommended approach, parts not built yet.
// uses: component slugs, so component pages can link back to the patterns that use them.

const ORDERS = [
  ['1042', 'Priya Sharma', '13 Nov, 4:20 pm', 'Rs. 2,340', ['success', 'Paid'], 'placed'],
  ['1041', 'Rahul Mehta', '13 Nov, 1:05 pm', 'Rs. 899', ['information', 'Pending'], 'placed'],
  ['1040', 'Ananya Iyer', '12 Nov, 6:48 pm', 'Rs. 12,499', ['success', 'Paid'], 'processing'],
  ['1039', 'Farhan Ali', '12 Nov, 11:30 am', 'Rs. 1,150', ['critical', 'Failed'], 'placed'],
  ['1038', 'Kavya Reddy', '11 Nov, 9:12 pm', 'Rs. 3,780', ['success', 'Paid'], 'delivered'],
  ['1037', 'Arjun Nair', '11 Nov, 3:44 pm', 'Rs. 640', ['success', 'Paid'], 'delivered'],
];
const orderRow = ([id, name, date, total, [tone, pay], status]) => `    <cm-resource-item value="${id}" data-status="${status}" href="#/patterns/order-list" label="Order #${id}" columns>
      <strong>#${id}</strong><span>${name}</span><span>${date}</span><span>${total}</span><span><cm-badge tone="${tone}">${pay}</cm-badge></span>
    </cm-resource-item>`;

export const orderListHtml = `<cm-page-header heading="Orders" breadcrumbs='[{"label":"Dashboard","href":"#/patterns"}]'>
  <cm-button slot="actions" size="large" variant="primary">Create order</cm-button>
</cm-page-header>
<div style="display:grid;grid-template-columns:minmax(0,1fr);gap:20px;padding:20px">
  <cm-status-tabs controls="orders">
    <option value="all" count="6">All</option>
    <option value="placed" count="3" selected>Order placed</option>
    <option value="processing" count="1">Processing</option>
    <option value="delivered" count="2">Delivered</option>
  </cm-status-tabs>
  <cm-search label="Search orders" placeholder="Search by order number or customer"></cm-search>
  <cm-resource-list id="orders" selectable total="3" resource-name="order" mobile="stack" style="--cm-table-columns: 0.7fr 1.3fr 1.2fr 0.9fr 0.8fr">
    <cm-table-header slot="header">
      <option value="order">Order</option>
      <option value="customer">Customer</option>
      <option value="date">Date</option>
      <option value="total">Total</option>
      <option value="payment">Payment</option>
    </cm-table-header>
    <cm-button slot="bulk-actions" size="medium">Mark as processing</cm-button>
    <cm-button slot="bulk-actions" size="medium">Print invoices</cm-button>
    <cm-button slot="actions" size="medium">Export</cm-button>
    <cm-empty-state slot="empty" size="small" icon="cart" heading="No orders match">Try another status or search.</cm-empty-state>
${ORDERS.map(orderRow).join('\n')}
  </cm-resource-list>
  <cm-pagination total="3" page-size="20" resource-name="orders"></cm-pagination>
</div>`;

// Live behaviour for the order list (tabs and search filter the rows). Not part of the copied markup.
export function wireOrderList(root) {
  const tabs = root.querySelector('cm-status-tabs'), search = root.querySelector('cm-search');
  const list = root.querySelector('cm-resource-list'), pager = root.querySelector('cm-pagination');
  if (!tabs || !list) return;
  const apply = () => {
    const status = tabs.value || 'all', q = (search?.value || '').trim().toLowerCase();
    let n = 0;
    list.querySelectorAll('cm-resource-item').forEach((row) => {
      const show = (status === 'all' || row.dataset.status === status) && (!q || row.textContent.toLowerCase().includes(q));
      row.hidden = !show; if (show) n++;
    });
    list.setAttribute('total', String(n)); pager?.setAttribute('total', String(n));
  };
  tabs.addEventListener('change', apply);
  search?.addEventListener('input', apply);
  apply();
}

export const productEditorHtml = `<cm-page>
<cm-page-header slot="header" heading="Add product" breadcrumbs='[{"label":"Products","href":"#/patterns"}]'></cm-page-header>
<form id="product-form" novalidate>
  <cm-layout>
    <cm-layout-section variant="two-thirds">
      <cm-card heading="Details">
        <cm-stack gap="30">
          <cm-text-field name="title" label="Title" placeholder="Short sleeve t-shirt" required></cm-text-field>
          <cm-text-field name="description" label="Description" multiline rows="4" help-text="Plain text, up to 500 characters"></cm-text-field>
        </cm-stack>
      </cm-card>
      <cm-card heading="Media">
        <cm-file-upload name="images" label="Product images" hint="max. file size 300 KB" accept="image/*" multiple max-size="307200"></cm-file-upload>
      </cm-card>
      <cm-card heading="Pricing">
        <cm-grid columns="2" gap="30">
          <cm-text-field name="price" label="Price" hint="Rs." type="number" required></cm-text-field>
          <cm-text-field name="compare" label="Compare-at price" hint="Rs." type="number" help-text="Shown struck through when it is higher than the price"></cm-text-field>
        </cm-grid>
      </cm-card>
    </cm-layout-section>
    <cm-layout-section variant="one-third">
      <cm-card heading="Status">
        <cm-stack>
          <cm-select name="status" label="Product status" value="draft">
            <option value="active">Active</option>
            <option value="draft">Draft</option>
          </cm-select>
          <cm-toggle name="online" label="Show on online store" checked></cm-toggle>
        </cm-stack>
      </cm-card>
      <cm-card heading="Inventory">
        <cm-stack>
          <cm-text-field name="sku" label="SKU" placeholder="TS-0042"></cm-text-field>
          <cm-checkbox name="track" value="yes" label="Track quantity" checked></cm-checkbox>
        </cm-stack>
      </cm-card>
    </cm-layout-section>
  </cm-layout>
</form>
<cm-save-bar slot="footer" form="product-form" message="Unsaved product"></cm-save-bar>
</cm-page>`;

// Validation on save: required fields get an error message and the first invalid field gets focus.
export function wireProductEditor(root) {
  const form = root.querySelector('#product-form');
  if (!form) return;
  const status = root.querySelector('[data-pattern-status]');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fields = [...form.querySelectorAll('cm-text-field[required]')];
    let firstInvalid = null;
    for (const f of fields) {
      f.error = f.value.trim() ? '' : `Enter a ${f.label.toLowerCase()}`;
      if (f.error && !firstInvalid) firstInvalid = f;
    }
    if (firstInvalid) {
      firstInvalid.focus();
      if (status) { status.tone = 'critical'; status.heading = 'Product not saved'; status.textContent = 'Fix the highlighted fields and save again.'; status.hidden = false; }
      return;
    }
    root.querySelector('cm-save-bar').open = false;
    if (status) { status.tone = 'success'; status.heading = ''; status.textContent = 'Product saved.'; status.hidden = false; }
  });
  form.addEventListener('input', (e) => { const f = e.target.closest?.('cm-text-field'); if (f?.error && f.value.trim()) f.error = ''; });
}

export const statesHtml = {
  empty: `<cm-card heading="Orders" flush>
  <cm-empty-state illustration="no-orders" heading="No orders yet">
    Orders appear here when customers check out.
    <cm-button slot="actions" variant="primary">Share your store</cm-button>
  </cm-empty-state>
</cm-card>`,
  loading: `<cm-resource-list loading resource-name="order" label="Orders">
  <cm-resource-item value="o1">#1042 · Priya Sharma</cm-resource-item>
  <cm-resource-item value="o2">#1041 · Rahul Mehta</cm-resource-item>
  <cm-resource-item value="o3">#1040 · Ananya Iyer</cm-resource-item>
</cm-resource-list>`,
  error: `<cm-banner tone="critical" heading="Orders couldn't load">
  Check your connection and try again. Your orders are safe.
  <cm-button slot="actions" size="slim" variant="primary">Try again</cm-button>
</cm-banner>`,
  success: `<cm-banner tone="success" dismissible>3 orders marked as processing.</cm-banner>`,
};

// Tables on phones: the same CRM tables at a phone's width, one per strategy.
export const tablesOnPhonesHtml = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:var(--cm-space-24);align-items:start">
  <cm-data-table caption="At risk (cards)" mobile="cards"
    columns='[{"key":"name","label":"Account"},{"key":"owner","label":"Owner"},{"key":"reason","label":"Why"},{"key":"value","label":"Value","type":"money"},{"key":"actions","label":"Actions","type":"actions","actions":[{"label":"Call","value":"call"},{"label":"Open","value":"open"}]}]'
    rows='[{"name":"Ravi Stores","owner":"Asha Rao","reason":"No orders in 30 days","value":"Rs. 48,000"},{"name":"Delhi Spice Co.","owner":"Rahul Kumar","reason":"Asked for a discount","value":"Rs. 9,500"}]'></cm-data-table>
  <cm-data-table caption="Team (scroll)" mobile="scroll" sticky-first-column
    columns='[{"key":"name","label":"Name"},{"key":"role","label":"Role"},{"key":"region","label":"Region"},{"key":"accounts","label":"Accounts","type":"numeric"},{"key":"visits","label":"Visits this month","type":"numeric"},{"key":"last","label":"Last active","type":"date"}]'
    rows='[{"name":"Asha Rao","role":"Field sales","region":"Bengaluru","accounts":42,"visits":18,"last":"16 Nov 2026"},{"name":"Meera Iyer","role":"Account manager","region":"Chennai","accounts":35,"visits":11,"last":"15 Nov 2026"},{"name":"Rahul Kumar","role":"Field sales","region":"Delhi","accounts":51,"visits":22,"last":"17 Nov 2026"}]'></cm-data-table>
  <cm-data-table caption="Renewals (priority)" mobile="priority"
    columns='[{"key":"name","label":"Account"},{"key":"owner","label":"Owner","priority":"low"},{"key":"plan","label":"Plan","priority":"low"},{"key":"renewal","label":"Renewal","type":"date"},{"key":"value","label":"Value","type":"money"}]'
    rows='[{"name":"Ravi Stores","owner":"Asha Rao","plan":"Growth","renewal":"1 Dec 2026","value":"Rs. 48,000"},{"name":"Blue Pottery House","owner":"Meera Iyer","plan":"Pro","renewal":"9 Dec 2026","value":"Rs. 1,20,000"}]'></cm-data-table>
</div>`;

export const pickRecordHtml = `<cm-card heading="Link a lead" flush>
  <div style="display:grid;grid-template-columns:minmax(0,1fr);gap:var(--cm-space-12);padding:var(--cm-space-16) var(--cm-space-24) var(--cm-space-24)">
    <cm-search label="Search leads" placeholder="Name, phone or store" value="ravi"></cm-search>
    <cm-resource-list resource-name="lead" aria-label="Matching leads">
      <cm-resource-item value="L-1042" label="Ravi Stores"><div><strong>Ravi Stores</strong><div style="color:var(--cm-text-secondary);font-size:14px">Ravi Kumar · 98450 12345 · Bengaluru</div></div></cm-resource-item>
      <cm-resource-item value="L-1187" label="Ravi Mobiles"><div><strong>Ravi Mobiles</strong><div style="color:var(--cm-text-secondary);font-size:14px">Ravi Shankar · 99001 22334 · Mysuru</div></div></cm-resource-item>
      <cm-resource-item value="L-1203" label="Sri Ravi Traders"><div><strong>Sri Ravi Traders</strong><div style="color:var(--cm-text-secondary);font-size:14px">No phone · Hubballi</div></div></cm-resource-item>
    </cm-resource-list>
    <div style="display:flex;justify-content:flex-end;gap:10px">
      <cm-button>Cancel</cm-button><cm-button variant="primary" disabled>Link lead</cm-button>
    </div>
  </div>
</cm-card>`;

export const fulfilmentHtml = `<cm-card heading="Order statuses">
  <div style="display:grid;grid-template-columns:128px minmax(0,1fr);gap:var(--cm-space-12) var(--cm-space-20);align-items:center">
    <cm-badge tone="information">Order placed</cm-badge><span>Paid, not yet picked or packed.</span>
    <cm-badge tone="attention">Processing</cm-badge><span>Being picked, packed or handed to a courier.</span>
    <cm-badge tone="success">Delivered</cm-badge><span>Confirmed delivered by the courier.</span>
    <cm-badge tone="critical">Cancelled</cm-badge><span>Cancelled and refunded; no further action.</span>
    <cm-badge>Draft</cm-badge><span>Created by staff, not yet sent to the customer.</span>
  </div>
</cm-card>
<cm-card heading="Stock">
  <div style="display:grid;grid-template-columns:128px minmax(0,1fr);gap:var(--cm-space-12) var(--cm-space-20);align-items:center">
    <cm-badge tone="success">In stock</cm-badge><span>Above the low-stock level you set.</span>
    <cm-badge tone="information">Low stock</cm-badge><span>At or below the low-stock level.</span>
    <cm-badge tone="critical">Out of stock</cm-badge><span>Zero available; hidden or marked sold out on the store.</span>
  </div>
</cm-card>`;

// The live admin labels the set-up tiles in Title Case; the docs show them in sentence case, the house rule everywhere.
export const dashboardHtml = `<cm-app-frame panel menu-item="more">
  <cm-header-bar slot="header" store="preprod.commmerce.com" balance="Rs. 2,312" user-name="Demo user">
    <img slot="logo" src="assets/logo-placeholder.svg" alt="Store logo" width="190" height="14">
    <cm-button slot="actions">Hire an expert</cm-button>
    <cm-button slot="actions" variant="primary">My subscription</cm-button>
  </cm-header-bar>

  <cm-side-navigation slot="navigation" label="Admin">
    <cm-nav-item label="Dashboard" icon="home" href="#dashboard" current></cm-nav-item>
    <cm-nav-item label="Catalog" icon="box"><cm-nav-item label="Products" href="#products"></cm-nav-item><cm-nav-item label="Categories" href="#categories"></cm-nav-item></cm-nav-item>
    <cm-nav-item label="Orders" icon="bag"><cm-nav-item label="All orders" href="#orders"></cm-nav-item></cm-nav-item>
    <cm-nav-item label="WebPOS" icon="pos" href="#pos"></cm-nav-item>
    <cm-nav-item label="Customers" icon="users"><cm-nav-item label="All customers" href="#customers"></cm-nav-item></cm-nav-item>
    <cm-nav-item label="Subscriptions" icon="repeat" href="#subscriptions"></cm-nav-item>
    <cm-nav-item label="Website" icon="website"><cm-nav-item label="Themes" href="#themes"></cm-nav-item></cm-nav-item>
    <cm-nav-item label="Apps" icon="apps" href="#apps"></cm-nav-item>
    <cm-nav-item label="Reports" icon="chart" href="#reports"></cm-nav-item>
    <cm-nav-item label="Marketing" icon="megaphone"><cm-nav-item label="Discounts" href="#discounts"></cm-nav-item></cm-nav-item>
    <cm-nav-item label="Staff" icon="staff"><cm-nav-item label="Team members" href="#staff"></cm-nav-item></cm-nav-item>
    <cm-nav-item label="Settings" icon="settings"><cm-nav-item label="Store details" href="#settings"></cm-nav-item></cm-nav-item>
  </cm-side-navigation>

  <cm-page>
    <div style="display:grid;grid-template-columns:minmax(0,1fr);gap:var(--cm-space-32);justify-items:center">
      <h1 style="margin:0;font-size:var(--cm-font-size-24);line-height:var(--cm-line-height-24);font-weight:600;text-align:center">Welcome to your dashboard</h1>
      <section aria-labelledby="share-store" style="width:100%;max-width:860px;display:grid;gap:var(--cm-space-24);justify-items:center;padding:var(--cm-space-32) var(--cm-space-24);background:var(--cm-bg-dashboard);color:var(--cm-text-on-dark);border-radius:var(--cm-radius-md);text-align:center">
        <h2 id="share-store" style="margin:0;font-size:var(--cm-font-size-20);line-height:var(--cm-line-height-20);font-weight:600">Create and share your online store</h2>
        <div style="width:100%;max-width:690px;display:flex;flex-wrap:wrap;gap:var(--cm-space-12);align-items:center;padding:var(--cm-space-8) var(--cm-space-8) var(--cm-space-8) var(--cm-space-16);background:var(--cm-bg-surface);color:var(--cm-text-default);border-radius:var(--cm-radius-md)">
          <span style="flex:1 1 200px;text-align:start;overflow-wrap:anywhere">https://preprod.commmerce.com</span>
          <cm-button href="#website-editor" icon="external">Edit website</cm-button>
          <cm-button href="#website" variant="primary">Go to website</cm-button>
        </div>
        <p style="margin:0">Want an expert to design your website? <a href="#hire-an-expert" style="color:var(--cm-text-on-dark);font-weight:500">Hire an expert</a></p>
        <div role="group" aria-labelledby="share-label" style="display:grid;gap:var(--cm-space-12);justify-items:center">
          <span id="share-label" style="font-weight:500">Share</span>
          <div style="display:flex;flex-wrap:wrap;gap:var(--cm-space-8);justify-content:center">
            <cm-button size="slim">Facebook</cm-button>
            <cm-button size="slim">X</cm-button>
            <cm-button size="slim">LinkedIn</cm-button>
            <cm-button size="slim" icon-only icon="link" label="Copy store link"></cm-button>
          </div>
        </div>
      </section>
      <cm-setup-guide heading="Set up your store" description="A few more steps and your store is ready to sell." style="width:100%;max-width:860px">
        <cm-setup-step heading="Add a category" complete>Group products for your store menu.
          <cm-button slot="actions" variant="primary" href="#categories">Add category</cm-button></cm-setup-step>
        <cm-setup-step heading="Add your first product">Name, price, photos and stock.
          <cm-button slot="actions" variant="primary" href="#products">Add product</cm-button></cm-setup-step>
        <cm-setup-step heading="Connect a domain">Use your own web address instead of the free one.
          <cm-button slot="actions" variant="primary" href="#domain">Connect domain</cm-button></cm-setup-step>
        <cm-setup-step heading="Add a payment gateway">Take UPI and card payments online.
          <cm-button slot="actions" variant="primary" href="#payments">Add payment gateway</cm-button></cm-setup-step>
        <cm-setup-step heading="Add your store address and GST">Optional: shown on invoices.
          <cm-button slot="actions" href="#store-details">Add address</cm-button></cm-setup-step>
      </cm-setup-guide>
    </div>
  </cm-page>

  <cm-bottom-navigation slot="bottom-navigation">
    <cm-nav-item label="Home" icon="home" href="#dashboard" current></cm-nav-item>
    <cm-nav-item label="Orders" icon="bag" href="#orders"></cm-nav-item>
    <cm-nav-item label="Products" icon="box" href="#products"></cm-nav-item>
    <cm-nav-item label="Customers" icon="users" href="#customers"></cm-nav-item>
    <cm-nav-item label="More" icon="more" value="more"></cm-nav-item>
  </cm-bottom-navigation>

  <cm-mobile-menu slot="mobile-menu" store="preprod.commmerce.com" user-name="Demo user" user-email="demo@example.com">
    <cm-nav-item label="Panels">
      <cm-nav-item label="Reports" icon="chart" href="#reports"></cm-nav-item>
      <cm-nav-item label="Marketing" icon="megaphone" href="#discounts"></cm-nav-item>
      <cm-nav-item label="Apps" icon="apps" href="#apps"></cm-nav-item>
    </cm-nav-item>
    <cm-nav-item label="Support">
      <cm-nav-item label="Hire an expert" icon="user" href="#hire-an-expert"></cm-nav-item>
    </cm-nav-item>
    <cm-nav-item>
      <cm-nav-item label="Settings" icon="settings" href="#settings"></cm-nav-item>
    </cm-nav-item>
  </cm-mobile-menu>
</cm-app-frame>`;

/* Search, filtering, sorting and bulk actions: a product list with status tabs, search, the Filter panel,
   applied-filter tags, sortable columns and a confirmed bulk delete. */
const PRODUCTS = [
  ['p1', 'Blue linen kurta', 'Clothing', 'active', 1499, 24],
  ['p2', 'Hand-block printed scarf', 'Accessories', 'active', 650, 3],
  ['p3', 'Brass diya, set of 4', 'Home', 'draft', 899, 0],
  ['p4', 'Cotton bedsheet, king', 'Home', 'active', 2199, 12],
  ['p5', 'Leather sling bag', 'Accessories', 'archived', 3450, 0],
  ['p6', 'Khadi shirt', 'Clothing', 'draft', 1199, 8],
  ['p7', 'Terracotta planter', 'Home', 'active', 540, 2],
];
const stockOf = (n) => (n === 0 ? 'out' : n <= 5 ? 'low' : 'in');
const STOCK = { in: ['success', 'In stock'], low: ['information', 'Low stock'], out: ['critical', 'Out of stock'] };
const productRow = ([id, name, type, status, price, qty]) => { const [tone, word] = STOCK[stockOf(qty)]; return `    <cm-resource-item value="${id}" label="${name}" data-status="${status}" data-type="${type}" data-stock="${stockOf(qty)}" data-price="${price}" data-qty="${qty}" columns>
      <strong>${name}</strong><span>${type}</span><span>${status[0].toUpperCase() + status.slice(1)}</span><span>Rs. ${price.toLocaleString('en-IN')}</span><span>${qty} in stock</span><span><cm-badge tone="${tone}">${word}</cm-badge></span>
    </cm-resource-item>`; };

export const searchFilterHtml = `<cm-page-header heading="Products">
  <cm-button slot="actions" size="large" variant="primary">Add product</cm-button>
</cm-page-header>
<div style="display:grid;grid-template-columns:minmax(0,1fr);gap:20px;padding:20px">
  <cm-status-tabs controls="products">
    <option value="all" selected>All</option>
    <option value="active">Active</option>
    <option value="draft">Draft</option>
    <option value="archived">Archived</option>
  </cm-status-tabs>
  <cm-search label="Search products" placeholder="Search by product name" filter></cm-search>
  <div id="applied-filters" role="group" aria-label="Applied filters" hidden style="display:flex;flex-wrap:wrap;gap:var(--cm-space-8)"></div>
  <cm-resource-list id="products" selectable total="${PRODUCTS.length}" resource-name="product" mobile="stack" style="--cm-table-columns: 2fr 1fr 0.8fr 1fr 0.9fr 1fr">
    <cm-table-header slot="header" sort="name" direction="ascending">
      <option value="name" sortable>Product</option>
      <option value="type">Type</option>
      <option value="status">Status</option>
      <option value="price" sortable>Price</option>
      <option value="qty" sortable>Stock</option>
      <option value="stock">Availability</option>
    </cm-table-header>
    <cm-button slot="bulk-actions" size="medium">Set as active</cm-button>
    <cm-button slot="bulk-actions" size="medium" tone="critical">Delete products</cm-button>
    <cm-empty-state slot="empty" size="small" icon="search" heading="No products match">Try another status, search or filter.</cm-empty-state>
${PRODUCTS.map(productRow).join('\n')}
  </cm-resource-list>
</div>
<cm-filter-panel id="product-filters">
  <form>
    <cm-select label="Product type" name="type"><option value="">Any</option><option>Clothing</option><option>Accessories</option><option>Home</option></cm-select>
    <fieldset style="display:grid;gap:var(--cm-space-10);margin:0;padding:0;border:0">
      <legend style="padding:0;margin-bottom:var(--cm-space-10);font-weight:500">Availability</legend>
      <cm-checkbox name="stock" value="in" label="In stock"></cm-checkbox>
      <cm-checkbox name="stock" value="low" label="Low stock"></cm-checkbox>
      <cm-checkbox name="stock" value="out" label="Out of stock"></cm-checkbox>
    </fieldset>
  </form>
</cm-filter-panel>
<cm-modal id="confirm-bulk-delete" heading="Delete products?" size="small">
  <p style="margin:0" data-message>The selected products will be deleted. This can't be undone.</p>
  <cm-button slot="footer" data-cancel>Cancel</cm-button>
  <cm-button slot="footer" variant="primary" tone="critical" data-confirm>Delete products</cm-button>
</cm-modal>`;

const FILTER_WORDS = { type: 'Type', stock: 'Availability', in: 'In stock', low: 'Low stock', out: 'Out of stock' };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Live behaviour: in a real app, send status, query, filters and sort to your API instead of filtering rows here.
export function wireSearchFilter(root) {
  const list = root.querySelector('#products');
  if (!list) return;
  const tabs = root.querySelector('cm-status-tabs'), search = root.querySelector('cm-search');
  const head = root.querySelector('cm-table-header'), panel = root.querySelector('#product-filters');
  const applied = root.querySelector('#applied-filters'), modal = root.querySelector('#confirm-bulk-delete');
  const status = root.querySelector('[data-pattern-status]');
  let filters = {};
  const say = (text, tone = 'success') => { if (status) { status.tone = tone; status.textContent = text; status.hidden = false; } };
  const rows = () => [...list.querySelectorAll('cm-resource-item')];
  const apply = () => {
    const st = tabs.value || 'all', q = (search.value || '').trim().toLowerCase();
    const stock = [].concat(filters.stock ?? []);
    let n = 0;
    rows().forEach((r) => {
      const show = (st === 'all' || r.dataset.status === st) && (!q || r.label.toLowerCase().includes(q))
        && (!filters.type || r.dataset.type === filters.type) && (!stock.length || stock.includes(r.dataset.stock));
      r.hidden = !show; if (show) n++; else r.selected = false;
    });
    list.total = n;
    const tags = Object.entries(filters).flatMap(([k, v]) => [].concat(v).map((x) => [k, x]));
    search.filterCount = tags.length;
    applied.hidden = !tags.length;
    applied.replaceChildren(...tags.map(([k, v]) => {
      const t = document.createElement('cm-tag');
      t.removable = true; t.textContent = FILTER_WORDS[v] ?? v; t.removeLabel = `Remove filter: ${FILTER_WORDS[k]} is ${t.textContent}`;
      t.addEventListener('cm-remove', () => {
        const left = [].concat(filters[k]).filter((x) => x !== v);
        if (left.length) filters[k] = left; else delete filters[k];
        apply(); search.focus?.();
      });
      return t;
    }));
  };
  tabs.addEventListener('change', apply);
  search.addEventListener('input', apply);
  search.addEventListener('cm-filter', () => panel.show());
  panel.addEventListener('cm-filter-apply', (e) => { filters = { ...e.detail.values }; apply(); });
  panel.addEventListener('cm-filter-reset', () => { filters = {}; apply(); });
  head.addEventListener('cm-sort', (e) => {
    const { key, direction } = e.detail, dir = direction === 'descending' ? -1 : 1;
    const val = (r) => (key === 'name' ? r.label.toLowerCase() : Number(r.dataset[key]));
    rows().sort((a, b) => (val(a) > val(b) ? dir : val(a) < val(b) ? -dir : 0)).forEach((r) => list.append(r));
    head.sort = key; head.direction = direction;
  });
  const [, del] = list.querySelectorAll('[slot="bulk-actions"]');
  let doomed = [];
  del.addEventListener('click', () => {
    doomed = rows().filter((r) => r.selected && !r.hidden);
    if (!doomed.length) return;
    modal.heading = `Delete ${plural(doomed.length, 'product', 'products')}?`;
    modal.querySelector('[data-message]').textContent = `${doomed.length === 1 ? `“${doomed[0].label}” will be deleted` : `${plural(doomed.length, 'product', 'products')} will be deleted`}, with their images and variants. This can't be undone.`;
    modal.querySelector('[data-confirm]').textContent = doomed.length === 1 ? 'Delete product' : `Delete ${doomed.length} products`;
    modal.show();
  });
  modal.querySelector('[data-cancel]').addEventListener('click', () => modal.close());
  modal.querySelector('[data-confirm]').addEventListener('click', () => {
    const n = doomed.length;
    doomed.forEach((r) => r.remove()); doomed = [];
    modal.close(); list.clearSelection?.(); apply();
    say(`${plural(n, 'product', 'products')} deleted.`);
  });
  apply();
}

/* Undo instead of confirm: archive at once, offer Undo in a toast. */
const leadRow = (id, name, detail) => `    <cm-resource-item value="${id}" href="#/patterns/undo-instead-of-confirm"><strong>${name}</strong> · ${detail}
      <cm-button slot="actions" size="slim" data-archive aria-label="Archive ${name}">Archive</cm-button>
    </cm-resource-item>`;
export const undoArchiveHtml = `<cm-page-header heading="Leads"></cm-page-header>
<div style="display:grid;gap:20px;padding:20px">
  <cm-resource-list id="leads" resource-name="lead" label="Leads" tabindex="-1">
${leadRow('l201', 'Ravi Stores', 'New · Asha Rao')}
${leadRow('l202', 'Blue Pottery House', 'Contacted · Asha Rao')}
${leadRow('l203', 'Kiran Foods', 'Demo booked · Rahul Kumar')}
    <cm-empty-state slot="empty" heading="No open leads" size="inline">All leads are archived. Press Undo in the toast to bring one back.</cm-empty-state>
  </cm-resource-list>
</div>`;

export function wireUndoArchive(root) {
  const list = root.querySelector('#leads');
  if (!list) return;
  list.addEventListener('click', (e) => {
    const button = e.target.closest?.('[data-archive]');
    if (!button) return;
    e.preventDefault(); // the button's click, not the row link's
    const row = button.closest('cm-resource-item'), after = row.nextElementSibling;
    const rows = [...list.querySelectorAll('cm-resource-item')], i = rows.indexOf(row);
    const next = (rows[i + 1] ?? rows[i - 1])?.querySelector('[data-archive]');
    // cm-button keeps its <button> in its shadow root: focus that.
    const focus = (el) => (el?.shadowRoot?.querySelector('button') ?? el).focus();
    // Your API calls go here: archive at once (a flag, not a delete), un-archive on Undo.
    undoable(
      () => { row.remove(); focus(next ?? list); },
      () => { list.insertBefore(row, after?.isConnected ? after : list.querySelector('[slot=empty]')); focus(row.querySelector('[data-archive]')); },
      { message: 'Lead archived' },
    );
  });
}

/* Confirm before deleting: one destructive action, one modal that names what goes. */
export const confirmDeleteHtml = `<cm-page-header heading="Linen shirt" breadcrumbs='[{"label":"Products","href":"#/patterns/confirm-delete"}]'>
  <cm-button slot="actions" size="large" tone="critical" data-delete>Delete product</cm-button>
</cm-page-header>
<div style="display:grid;gap:20px;padding:20px">
  <cm-info-panel heading="Details">
    <cm-info-item label="Price">Rs. 1,299</cm-info-item>
    <cm-info-item label="Variants">4 (S, M, L, XL)</cm-info-item>
    <cm-info-item label="Status">Active</cm-info-item>
  </cm-info-panel>
</div>
<cm-modal id="confirm-delete" heading="Delete “Linen shirt”?" size="small">
  <p style="margin:0">The product, its 4 variants and its images will be deleted. Orders that include it keep their details. This can't be undone.</p>
  <cm-button slot="footer" data-cancel>Cancel</cm-button>
  <cm-button slot="footer" variant="primary" tone="critical" data-confirm>Delete product</cm-button>
</cm-modal>`;

export function wireConfirmDelete(root) {
  const modal = root.querySelector('#confirm-delete');
  if (!modal) return;
  const confirm = modal.querySelector('[data-confirm]'), status = root.querySelector('[data-pattern-status]');
  root.querySelector('[data-delete]').addEventListener('click', () => modal.show());
  modal.querySelector('[data-cancel]').addEventListener('click', () => modal.close());
  confirm.addEventListener('click', () => {
    // While the request runs: keep the modal open, show the button as busy, and don't let it close half-way.
    confirm.loading = true;
    const hold = (e) => e.preventDefault();
    modal.addEventListener('cm-close', hold);
    setTimeout(() => {
      confirm.loading = false; modal.removeEventListener('cm-close', hold); modal.close();
      if (status) { status.tone = 'success'; status.textContent = '“Linen shirt” deleted. (Nothing was really deleted in this example.)'; status.hidden = false; }
    }, 800);
  });
}

/* Unsaved changes when leaving: the save bar tracks changes; leaving through a link asks first. */
export const unsavedChangesHtml = `<cm-page-header heading="Edit customer" breadcrumbs='[{"label":"Customers","href":"#/patterns/unsaved-changes"}]'></cm-page-header>
<form id="customer-form" style="display:grid;gap:20px;padding:20px">
  <cm-card heading="Contact">
    <div style="display:grid;gap:30px">
      <cm-text-field name="name" label="Name" value="Priya Sharma"></cm-text-field>
      <cm-text-field name="phone" label="Phone" type="tel" value="+91 98200 12345"></cm-text-field>
      <cm-checkbox name="marketing" value="yes" label="Customer agreed to receive marketing"></cm-checkbox>
    </div>
  </cm-card>
</form>
<cm-save-bar form="customer-form" message="Unsaved changes"></cm-save-bar>
<cm-modal id="confirm-leave" heading="Leave page with unsaved changes?" size="small">
  <p style="margin:0">If you leave, the changes you made to this customer will be lost.</p>
  <cm-button slot="footer" data-stay>Keep editing</cm-button>
  <cm-button slot="footer" variant="primary" data-leave>Leave page</cm-button>
</cm-modal>`;

export function wireUnsavedChanges(root) {
  const form = root.querySelector('#customer-form');
  if (!form) return;
  const bar = root.querySelector('cm-save-bar'), modal = root.querySelector('#confirm-leave');
  const status = root.querySelector('[data-pattern-status]');
  const say = (t) => { if (status) { status.tone = 'success'; status.textContent = t; status.hidden = false; } };
  const dirty = () => bar.open;
  // Closing the tab or reloading: the browser asks with its own prompt (the text can't be changed).
  const onUnload = (e) => { if (form.isConnected && dirty()) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', onUnload);
  window.addEventListener('hashchange', function off() { if (!form.isConnected) { window.removeEventListener('beforeunload', onUnload); window.removeEventListener('hashchange', off); } });
  // Leaving inside the app (breadcrumbs, links, your router): ask with a modal.
  let leave = null;
  root.querySelector('cm-page-header').addEventListener('click', (e) => {
    const a = e.composedPath().find((n) => n.localName === 'a' && n.href);
    if (!a || !dirty()) return;
    e.preventDefault();
    leave = () => say('You left the page; the changes were discarded. (This example stays on the page.)');
    modal.show();
  });
  modal.querySelector('[data-stay]').addEventListener('click', () => modal.close());
  modal.querySelector('[data-leave]').addEventListener('click', () => { modal.close(); form.reset(); leave?.(); leave = null; });
  form.addEventListener('submit', (e) => { e.preventDefault(); bar.open = false; say('Customer saved.'); });
}

/* Embedded app layout: a small "Product reviews" app as it runs in the admin's frame. Three screens (list, detail,
   settings), each starting with a page header; App Bridge keeps the admin's address, save bar, toasts and modals in step. */
export const appLayoutApp = ({ bridge, font, css, ui, hostOrigin }) => `<!doctype html>
<html lang="en-IN" data-cm-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${font}">
<link rel="stylesheet" href="${css}">
<script type="module" src="${ui}"></script>
<style>
  body { margin: 0; background: var(--cm-bg-page); color: var(--cm-text-default); font-family: var(--cm-font-sans); }
  main { display: grid; gap: 20px; padding: 20px; }
  .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 20px; align-items: start; }
  p { margin: 0; }
</style>
</head>
<body>
<div id="view"></div>
<script type="module">
import { createApp } from '${bridge}';
const app = createApp({ hostOrigin: '${hostOrigin}', apiKey: 'product-reviews' });
app.autoResize(); // the admin keeps the frame as tall as the page
const REVIEWS = [
  { id: '1', who: 'Priya Sharma', product: 'Blue linen kurta', stars: 5, text: 'Soft fabric and the fit is perfect.' },
  { id: '2', who: 'Rahul Mehta', product: 'Brass diya, set of 4', stars: 3, text: 'Nice, but one diya arrived dented.' },
  { id: '3', who: 'Kavya Reddy', product: 'Khadi shirt', stars: 4, text: 'Good shirt. Runs a little large.' },
];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const crumbs = JSON.stringify([{ label: 'Product reviews', href: '#/' }]).replace(/'/g, '&#39;');

// One render function per screen. Every screen starts with a page header, then cards.
const screens = {
  list: () => \`<cm-page-header heading="Product reviews">
    <cm-button slot="actions" size="large" href="#/settings">Settings</cm-button>
  </cm-page-header>
  <main>
    <cm-resource-list label="Reviews" resource-name="review" total="\${REVIEWS.length}">
      \${REVIEWS.map((r) => \`<cm-resource-item href="#/reviews/\${r.id}" label="Review from \${esc(r.who)}">
        <strong>\${esc(r.who)}</strong> · \${esc(r.product)} · \${r.stars} of 5
      </cm-resource-item>\`).join('')}
    </cm-resource-list>
  </main>\`,
  review: (r) => \`<cm-page-header heading="Review from \${esc(r.who)}" breadcrumbs='\${crumbs}'>
    <cm-button slot="actions" size="large" id="delete">Delete review</cm-button>
  </cm-page-header>
  <main class="cols">
    <cm-card heading="Review"><p>\${esc(r.text)}</p></cm-card>
    <cm-card heading="Your reply">
      <form id="reply-form"><cm-text-field name="reply" label="Reply" multiline rows="3" help-text="Shown under the review on your store"></cm-text-field></form>
    </cm-card>
  </main>\`,
  settings: () => \`<cm-page-header heading="Settings" breadcrumbs='\${crumbs}'></cm-page-header>
  <main>
    <cm-card heading="Publishing">
      <form id="settings-form"><cm-toggle name="auto" label="Publish new reviews without checking them first"></cm-toggle></form>
    </cm-card>
  </main>\`,
};

// Routing inside the app: the frame's own hash. Each screen change tells the admin its address,
// so reloading the admin page or sharing its link opens the same screen.
let dirty = false;
function render() {
  const path = location.hash.slice(1) || '/';
  const review = REVIEWS.find((r) => path === '/reviews/' + r.id);
  document.getElementById('view').innerHTML = review ? screens.review(review) : path === '/settings' ? screens.settings() : screens.list();
  document.title = review ? 'Review from ' + review.who : path === '/settings' ? 'Settings' : 'Product reviews';
  app.navigate(path, { replace: true }).catch(() => {});
  const form = document.querySelector('form');
  form?.addEventListener('input', () => { dirty = true; app.saveBar.show({ message: 'Unsaved changes' }).catch(() => {}); });
  form?.addEventListener('change', () => { dirty = true; app.saveBar.show({ message: 'Unsaved changes' }).catch(() => {}); });
  document.getElementById('delete')?.addEventListener('click', async () => {
    const choice = await app.modal.open({ title: 'Delete review?', message: 'The review from ' + review.who + ' will be removed from your store. This can\\'t be undone.', primaryAction: { label: 'Delete review', destructive: true }, secondaryAction: { label: 'Cancel' } });
    if (choice !== 'primary') return;
    REVIEWS.splice(REVIEWS.indexOf(review), 1);
    await app.toast.show('Review deleted', { tone: 'success' });
    location.hash = '#/';
  });
}
app.on('saveBar.save', async () => { dirty = false; await app.saveBar.hide(); await app.toast.show('Saved', { tone: 'success' }); });
app.on('saveBar.discard', async () => { dirty = false; document.querySelector('form')?.reset(); await app.saveBar.hide(); });
app.on('theme.change', ({ theme }) => { document.documentElement.dataset.cmTheme = theme; });
// Back or Forward in the admin: show that screen (render() tells the admin again with replace, which is harmless).
app.on('path.change', ({ path }) => { location.hash = '#' + path; });
window.addEventListener('hashchange', () => {
  if (dirty) { dirty = false; app.saveBar.hide().catch(() => {}); }
  render();
});
app.ready.then((info) => {
  document.documentElement.dataset.cmTheme = info.theme;
  // A reload or a shared admin link: open the screen the admin's address points to.
  if (info.path && info.path !== (location.hash.slice(1) || '/')) location.hash = '#' + info.path;
}, () => {});
render();
</script>
</body>
</html>`;

/* Admin frame: cm-app-frame with every part, shown in two real windows (desktop and phone) on its pattern page. */
export const appFrameHtml = `<cm-app-frame panel menu-item="more">
  <cm-header-bar slot="header" store="preprod.commmerce.com" balance="Rs. 2,312" user-name="Demo user">
    <img slot="logo" src="assets/logo-placeholder.svg" alt="Store logo" width="190" height="14">
    <cm-button slot="actions">Hire an expert</cm-button>
  </cm-header-bar>

  <cm-side-navigation slot="navigation" collapsible>
    <cm-nav-item label="Dashboard" icon="home" href="#dashboard"></cm-nav-item>
    <cm-nav-item label="Orders" icon="bag" href="#orders" current badge="12"></cm-nav-item>
    <cm-nav-item label="Catalog" icon="box">
      <cm-nav-item label="Products" href="#products"></cm-nav-item>
      <cm-nav-item label="Categories" href="#categories"></cm-nav-item>
    </cm-nav-item>
    <cm-nav-item label="Customers" icon="users" href="#customers"></cm-nav-item>
    <cm-nav-item label="Reports" icon="chart" href="#reports"></cm-nav-item>
    <cm-nav-item label="Marketing" icon="megaphone" href="#marketing"></cm-nav-item>
    <cm-nav-item label="Apps" icon="apps" href="#apps" badge="New"></cm-nav-item>
    <cm-nav-item label="Settings" icon="settings" href="#settings"></cm-nav-item>
  </cm-side-navigation>

  <cm-page>
    <cm-page-header slot="header" heading="Orders">
      <cm-button slot="actions" variant="primary">Create order</cm-button>
    </cm-page-header>
    <cm-layout>
      <cm-layout-section variant="two-thirds">
        <cm-card heading="Today">12 orders · Rs. 18,400</cm-card>
        <cm-card heading="To fulfil">5 orders are waiting to be packed.</cm-card>
        <cm-card heading="Returns">1 return to approve.</cm-card>
      </cm-layout-section>
      <cm-layout-section variant="one-third">
        <cm-card heading="Payments">Rs. 9,200 to be settled on Friday.</cm-card>
      </cm-layout-section>
    </cm-layout>
  </cm-page>

  <cm-bottom-navigation slot="bottom-navigation">
    <cm-nav-item label="Home" icon="home" href="#dashboard"></cm-nav-item>
    <cm-nav-item label="Orders" icon="bag" href="#orders" current></cm-nav-item>
    <cm-nav-item label="Quick add" icon="plus" primary></cm-nav-item>
    <cm-nav-item label="Products" icon="box" href="#products"></cm-nav-item>
    <cm-nav-item label="More" icon="more" value="more"></cm-nav-item>
  </cm-bottom-navigation>

  <cm-mobile-menu slot="mobile-menu" store="preprod.commmerce.com" user-name="Demo user" user-email="demo@example.com">
    <cm-nav-item label="Panels">
      <cm-nav-item label="Customers" icon="users" href="#customers"></cm-nav-item>
      <cm-nav-item label="Reports" icon="chart" href="#reports"></cm-nav-item>
      <cm-nav-item label="Marketing" icon="megaphone" href="#marketing"></cm-nav-item>
      <cm-nav-item label="Apps" icon="apps" href="#apps" badge="New"></cm-nav-item>
    </cm-nav-item>
    <cm-nav-item>
      <cm-nav-item label="Settings" icon="settings" href="#settings"></cm-nav-item>
    </cm-nav-item>
  </cm-mobile-menu>
</cm-app-frame>`;

// Keeps the merchant's collapsed or expanded side navigation from page to page.
export const appFrameScript = `<script type="module">
  const nav = document.querySelector('cm-side-navigation');
  try { nav.collapsed = localStorage.getItem('nav-collapsed') === '1'; } catch {}
  nav.addEventListener('cm-collapse', (e) => {
    try { localStorage.setItem('nav-collapsed', e.detail.collapsed ? '1' : '0'); } catch {}
  });
</script>`;

export const appFrameReact = `import { useState } from 'react';
import { AppFrame, HeaderBar, SideNavigation, NavItemElement as NavItem, Page, PageHeader, BottomNavigation, MobileMenu } from '@commmerce/ui-react';

export function Shell({ children }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('nav-collapsed') === '1');
  return (
    <AppFrame menuItem="more" panel>
      <HeaderBar slot="header" store="preprod.commmerce.com" userName="Demo user" />
      <SideNavigation slot="navigation" collapsible collapsed={collapsed}
        onCollapse={(e) => { setCollapsed(e.detail.collapsed); localStorage.setItem('nav-collapsed', e.detail.collapsed ? '1' : '0'); }}>
        <NavItem label="Dashboard" icon="home" href="/dashboard" />
        <NavItem label="Orders" icon="bag" href="/orders" current />
      </SideNavigation>
      <Page>
        <PageHeader slot="header" heading="Orders" />
        {children}
      </Page>
      <BottomNavigation slot="bottom-navigation">
        <NavItem label="Home" icon="home" href="/dashboard" />
        <NavItem label="Orders" icon="bag" href="/orders" current />
        <NavItem label="More" icon="more" value="more" />
      </BottomNavigation>
      <MobileMenu slot="mobile-menu" store="preprod.commmerce.com" userName="Demo user">
        <NavItem label="Panels">
          <NavItem label="Reports" icon="chart" href="/reports" />
        </NavItem>
      </MobileMenu>
    </AppFrame>
  );
}`;

// Board or list: a CRM pipeline with a Board / List switch over the same records.
const pipeCard = (id, name, owner, place, grade) => `      <cm-board-card value="${id}" heading="${name}" href="#/patterns/pipeline-board">
        <span>${owner}</span><span>${place}</span>
        <cm-badge slot="badges">Grade ${grade}</cm-badge>
      </cm-board-card>`;
export const pipelineHtml = `<div style="display:grid;grid-template-columns:minmax(0,1fr);gap:var(--cm-space-16);min-width:0">
  <cm-status-tabs controls="pipeline-view">
    <option value="board" selected>Board</option>
    <option value="list">List</option>
  </cm-status-tabs>
  <div id="pipeline-view" style="min-width:0">
  <cm-board label="Merchants by status" style="height:480px" data-view="board">
    <cm-board-column value="new" heading="New" total="12">
${pipeCard('m101', 'Ravi Stores', 'Asha Rao', 'Bengaluru', 'A')}
${pipeCard('m102', 'Lakshmi Textiles', 'Rahul Kumar', 'Chennai', 'B')}
    </cm-board-column>
    <cm-board-column value="contacted" heading="Contacted" total="5">
${pipeCard('m104', 'Blue Pottery House', 'Asha Rao', 'Jaipur', 'A')}
${pipeCard('m105', 'Kiran Foods', 'Rahul Kumar', 'Pune', 'C')}
    </cm-board-column>
    <cm-board-column value="demo" heading="Demo booked" total="1">
${pipeCard('m106', 'Delhi Spice Co.', 'Meera Iyer', 'New Delhi', 'A')}
    </cm-board-column>
    <cm-board-column value="lost" heading="Lost" total="0"></cm-board-column>
  </cm-board>
  <cm-resource-list resource-name="merchant" label="Merchants" data-view="list" hidden>
    <cm-resource-item value="m101" href="#/patterns/pipeline-board"><strong>Ravi Stores</strong> · New · Asha Rao</cm-resource-item>
    <cm-resource-item value="m104" href="#/patterns/pipeline-board"><strong>Blue Pottery House</strong> · Contacted · Asha Rao</cm-resource-item>
    <cm-resource-item value="m106" href="#/patterns/pipeline-board"><strong>Delhi Spice Co.</strong> · Demo booked · Meera Iyer</cm-resource-item>
  </cm-resource-list>
  </div>
</div>`;

export function wirePipelineBoard(root) {
  const board = root.querySelector('cm-board'), list = root.querySelector('cm-resource-list'), tabs = root.querySelector('cm-status-tabs');
  const status = root.querySelector('[data-pattern-status]');
  if (!board) return;
  const say = (text, tone = 'success') => { if (status) { status.tone = tone; status.textContent = text; status.hidden = false; } };
  tabs?.addEventListener('change', () => { board.hidden = tabs.value !== 'board'; list.hidden = tabs.value !== 'list'; });
  board.addEventListener('cm-move', (e) => {
    const { card, to, toColumn } = e.detail;
    // Your API call goes here. In this example a move to Lost fails, to show the card going back.
    const save = new Promise((resolve, reject) => setTimeout(() => (to === 'lost' ? reject(new Error('A reason is required')) : resolve()), 700));
    e.detail.waitUntil(save);
    save.then(() => say(`Saved: ${card.heading} is now in ${toColumn.heading}.`),
      () => say(`Couldn't move ${card.heading} to Lost: choose a reason on the merchant's page first. The card went back.`, 'critical'));
  });
  board.addEventListener('cm-load-more', (e) => {
    const col = e.detail.column;
    col.loading = true;
    setTimeout(() => { col.loading = false; col.hasMore = false; col.total = col.cards.length; say(`No more merchants in ${col.heading} in this example.`, 'information'); }, 600);
  });
}

// Record page (1.7): the standard layout of every CRM record (lead, contact, deal, account, ticket) and of order and
// product detail pages, shown in a real admin frame at desktop and phone width.
export const recordPageHtml = `<cm-app-frame panel>
  <cm-header-bar slot="header" store="preprod.commmerce.com" user-name="Ravi Kumar">
    <img slot="logo" src="assets/logo-placeholder.svg" alt="Store logo" width="190" height="14">
  </cm-header-bar>

  <cm-side-navigation slot="navigation">
    <cm-nav-item label="Dashboard" icon="home" href="#dashboard"></cm-nav-item>
    <cm-nav-item label="Leads" icon="users" href="#leads" current badge="24"></cm-nav-item>
    <cm-nav-item label="Deals" icon="handshake" href="#deals"></cm-nav-item>
    <cm-nav-item label="Accounts" icon="building" href="#accounts"></cm-nav-item>
    <cm-nav-item label="Tickets" icon="inbox" href="#tickets"></cm-nav-item>
    <cm-nav-item label="Tasks" icon="tasks" href="#tasks"></cm-nav-item>
  </cm-side-navigation>

  <cm-page>
    <cm-page-header slot="header" heading="Asha Rao" back-href="#leads" back-label="Leads"
      description="Owner Ravi Kumar · Created 12 Nov 2026 · Source Website form">
      <cm-badge slot="title-adornment" tone="attention">Qualified</cm-badge>
      <cm-button slot="actions">Log call</cm-button>
      <cm-button slot="actions" variant="primary">Convert</cm-button>
    </cm-page-header>

    <cm-layout variant="record" sticky-aside>
      <!-- Key facts: first in the source, so phones show them first (aside-position="above", the default). -->
      <cm-layout-section variant="aside">
        <cm-info-panel heading="Details" action="Edit" action-label="Edit details" variant="compact" layout="rows">
          <cm-info-item label="Email"><a href="mailto:asha@raotextiles.in">asha@raotextiles.in</a></cm-info-item>
          <cm-info-item label="Phone"><a href="tel:+919845012345">+91 98450 12345</a></cm-info-item>
          <cm-info-item label="Company">Rao Textiles</cm-info-item>
          <cm-info-item label="City">Bengaluru</cm-info-item>
          <cm-info-item label="Lead source">Website form</cm-info-item>
          <cm-info-item label="Deal value">Rs. 1,80,000</cm-info-item>
        </cm-info-panel>
        <cm-info-panel heading="Owner" action="Change" action-label="Change owner" variant="compact" layout="rows">
          <div style="display:flex;align-items:center;gap:var(--cm-space-8)">
            <cm-avatar name="Ravi Kumar" size="small" decorative></cm-avatar>
            <span>Ravi Kumar</span>
          </div>
        </cm-info-panel>
        <cm-info-panel heading="Tags" action="Add" action-label="Add tag" variant="compact" layout="rows">
          <div style="display:flex;flex-wrap:wrap;gap:var(--cm-space-8)">
            <cm-tag>Wholesale</cm-tag><cm-tag>Bengaluru</cm-tag><cm-tag>Diwali 2026</cm-tag>
          </div>
        </cm-info-panel>
      </cm-layout-section>

      <cm-layout-section>
        <cm-card variant="compact">
          <cm-status-tabs controls="record-tab-panel" value="overview">
            <option value="overview">Overview</option>
            <option value="activity" count="4">Activity</option>
            <option value="emails" count="2">Emails</option>
          </cm-status-tabs>
          <div id="record-tab-panel" role="tabpanel" style="padding-block-start:var(--cm-space-16)">
            <cm-timeline label="Activity for Asha Rao" data-show="overview activity">
              <cm-timeline-item icon="mail" tone="information" heading="Quote for 200 cotton tote bags" datetime="2026-11-16T11:20" meta="by Ravi Kumar · sent" data-kind="emails">
                <cm-badge slot="badge" tone="information">Email</cm-badge>
                Hi Asha, here is the quote for 200 printed cotton tote bags. Prices include GST and delivery to Bengaluru.
              </cm-timeline-item>
              <cm-timeline-item icon="phone" tone="success" heading="Call: discussed bulk pricing" datetime="2026-11-15T16:05" meta="by Ravi Kumar · outgoing · 12 min">
                <cm-badge slot="badge" tone="success">Call</cm-badge>
                Needs 200 bags by 5 December for a store opening.
              </cm-timeline-item>
              <cm-timeline-item icon="mail" heading="Welcome email opened" datetime="2026-11-13T09:40" meta="by Asha Rao · 2 times" data-kind="emails"></cm-timeline-item>
              <cm-timeline-item icon="note" heading="Lead created from the website form" datetime="2026-11-12T18:02" meta="System"></cm-timeline-item>
            </cm-timeline>
          </div>
        </cm-card>
        <cm-card heading="Deals" variant="compact">
          <cm-button slot="actions" size="slim">Add deal</cm-button>
          <cm-empty-state size="inline" heading="No deals yet" icon="handshake">Convert the lead or add a deal to track the order value.</cm-empty-state>
        </cm-card>
        <cm-card heading="Tasks" variant="compact">
          <cm-button slot="actions" size="slim">Add task</cm-button>
          <cm-empty-state size="inline" heading="No open tasks" icon="tasks">Follow-ups you schedule appear here.</cm-empty-state>
        </cm-card>
      </cm-layout-section>
    </cm-layout>
  </cm-page>

  <cm-bottom-navigation slot="bottom-navigation">
    <cm-nav-item label="Home" icon="home" href="#dashboard"></cm-nav-item>
    <cm-nav-item label="Leads" icon="users" href="#leads" current></cm-nav-item>
    <cm-nav-item label="Deals" icon="handshake" href="#deals"></cm-nav-item>
    <cm-nav-item label="Tasks" icon="tasks" href="#tasks"></cm-nav-item>
  </cm-bottom-navigation>
</cm-app-frame>`;

// Status tabs over the activity: Overview and Activity show everything, Emails only the emails.
export const recordPageScript = `<script type="module">
  const tabs = document.querySelector('cm-status-tabs');
  const show = () => document.querySelectorAll('#record-tab-panel cm-timeline-item').forEach((item) => {
    item.hidden = tabs.value === 'emails' && item.dataset.kind !== 'emails';
  });
  tabs.addEventListener('change', show);
</script>`;

export const recordPageReact = `import { useState } from 'react';
import { Page, PageHeader, Badge, Button, Layout, LayoutSection, InfoPanel, InfoItem, Card, Avatar, Tag,
  StatusTabs, Timeline, TimelineItem, EmptyState } from '@commmerce/ui-react';

export function LeadPage({ lead, activity }) {
  const [tab, setTab] = useState('overview');
  const shown = tab === 'emails' ? activity.filter((a) => a.kind === 'email') : activity;
  return (
    <Page>
      <PageHeader slot="header" heading={lead.name} backHref="/leads" backLabel="Leads"
        description={\`Owner \${lead.owner} · Created \${lead.created} · Source \${lead.source}\`}>
        <Badge slot="title-adornment" tone="attention">{lead.status}</Badge>
        <Button slot="actions">Log call</Button>
        <Button slot="actions" variant="primary">Convert</Button>
      </PageHeader>
      <Layout variant="record" stickyAside>
        <LayoutSection variant="aside">
          <InfoPanel heading="Details" action="Edit" actionLabel="Edit details" variant="compact" layout="rows">
            <InfoItem label="Email"><a href={\`mailto:\${lead.email}\`}>{lead.email}</a></InfoItem>
            <InfoItem label="Phone">{lead.phone}</InfoItem>
            <InfoItem label="Company">{lead.company}</InfoItem>
          </InfoPanel>
          <InfoPanel heading="Owner" action="Change" actionLabel="Change owner" variant="compact" layout="rows"><div><Avatar name={lead.owner} size="small" decorative /> {lead.owner}</div></InfoPanel>
          <InfoPanel heading="Tags" action="Add" actionLabel="Add tag" variant="compact" layout="rows"><div>{lead.tags.map((t) => <Tag key={t}>{t}</Tag>)}</div></InfoPanel>
        </LayoutSection>
        <LayoutSection>
          <Card variant="compact">
            <StatusTabs controls="record-tab-panel" value={tab} onChange={(e) => setTab(e.target.value)}
              tabs={[{ value: 'overview', label: 'Overview' }, { value: 'activity', label: 'Activity', count: activity.length }, { value: 'emails', label: 'Emails' }]} />
            <div id="record-tab-panel" role="tabpanel" style={{ paddingBlockStart: 16 }}>
              <Timeline label={\`Activity for \${lead.name}\`}>
                {shown.map((a) => <TimelineItem key={a.id} icon={a.icon} heading={a.title} datetime={a.at} meta={a.meta} />)}
              </Timeline>
            </div>
          </Card>
          <Card heading="Deals" variant="compact">
            <EmptyState size="inline" heading="No deals yet" icon="handshake">Convert the lead or add a deal.</EmptyState>
          </Card>
        </LayoutSection>
      </Layout>
    </Page>
  );
}`;

// Finance dashboard (1.32): one person's money across banks, cards, loans, customers, vendors and tax, in INR. Sample
// data; names and companies are invented.
export const financeDashboardHtml = `<cm-stack gap="16" lang="en-IN">
  <cm-page-header heading="Good morning" description="Everything you own and owe, across all three books.">
    <cm-button-group slot="actions"><cm-button variant="secondary" icon="upload">Add a document</cm-button><cm-button variant="primary" icon="plus">New invoice</cm-button></cm-button-group>
  </cm-page-header>
  <cm-grid min-column-width="160px" gap="12">
    <cm-money-tile label="Cash in banks" value="4030000" kind="bank" icon="building" hint="5 accounts · updated 9:40" href="#banks"></cm-money-tile>
    <cm-money-tile label="Card dues" value="397000" kind="card" icon="credit-card" hint="Next bill 22 Dec" href="#cards"></cm-money-tile>
    <cm-money-tile label="Loans left" value="4184000" kind="loan" icon="key" hint="EMI ₹48,300 on 5 Jan" href="#loans"></cm-money-tile>
    <cm-money-tile label="Owed to you" value="1337000" kind="customer" icon="users" hint="₹5.54 L overdue" href="#customers"></cm-money-tile>
    <cm-money-tile label="You owe vendors" value="520000" kind="vendor" icon="truck" hint="₹60,420 overdue" href="#vendors"></cm-money-tile>
    <cm-money-tile label="Tax due this month" value="197270" kind="tax" icon="shield" hint="3 filings by 20 Dec" href="#tax"></cm-money-tile>
  </cm-grid>
  <cm-grid min-column-width="320px" gap="16">
    <cm-card heading="Money in and out" description="All books, last 6 months" variant="compact">
      <cm-chart type="bar" format="currency" currency="INR" label="Money in and out by month" labels="Jul,Aug,Sep,Oct,Nov,Dec"
        series='[{"name":"Money in","values":[1640000,1480000,1790000,1920000,1850000,1610000],"color":3},{"name":"Money out","values":[1390000,1240000,1460000,1530000,1480000,1290000],"color":2}]'></cm-chart>
    </cm-card>
    <cm-card heading="Where personal money went" description="December so far" variant="compact">
      <cm-donut-chart format="currency" currency="INR" center-label="Spent" label="Personal spending by category, December"
        segments='[{"name":"Home and EMI","value":48300},{"name":"Travel","value":26800},{"name":"Food and groceries","value":21400},{"name":"Shopping","value":18900},{"name":"Bills and utilities","value":9600},{"name":"Health","value":7200}]'></cm-donut-chart>
    </cm-card>
  </cm-grid>
  <cm-grid min-column-width="320px" gap="16">
    <cm-card heading="Owed to you" description="₹13.37 L across 6 customers" variant="compact">
      <cm-button slot="actions" variant="tertiary" href="#customers">All customers</cm-button>
      <cm-aging-bar label="Owed to you" kind="customer" buckets="[783000, 54200, 212000, 118000, 169360]"></cm-aging-bar>
    </cm-card>
    <cm-card heading="You owe" description="₹5.20 L across 5 vendors" variant="compact">
      <cm-button slot="actions" variant="tertiary" href="#vendors">All vendors</cm-button>
      <cm-aging-bar label="You owe" kind="vendor" buckets="[460000, 42000, 18420, 0, 0]"></cm-aging-bar>
    </cm-card>
  </cm-grid>
  <cm-grid min-column-width="320px" gap="16">
    <cm-card heading="Card spending by category" description="All cards, December" variant="compact">
      <cm-bar-list label="Card spending by category, December" format="currency" currency="INR" color="7"
        items='[{"label":"Software and cloud","value":96400},{"label":"Travel","value":68200},{"label":"Food and dining","value":41800},{"label":"Shopping","value":38900},{"label":"Fuel","value":14300}]'></cm-bar-list>
    </cm-card>
    <cm-card heading="Recent bank lines" description="Current account ·· 0932" variant="compact">
      <cm-ledger label="Current account, recent lines" group-by="none" opening='{"date":"2026-12-01","balance":1480820}'
        rows='[{"date":"2026-12-02","description":"NEFT from Northwind Retail Pvt Ltd","in":212400,"status":"matched"},{"date":"2026-12-04","description":"Pixel and Co Design","out":100000,"status":"matched"},{"date":"2026-12-09","description":"Payment gateway settlement","in":402300,"status":"unmatched"}]'></cm-ledger>
    </cm-card>
  </cm-grid>
</cm-stack>`;

const INVOICE_LINES = '[{"item":"Retail analytics platform, December","code":"998314","quantity":1,"rate":150000,"tax":18},{"item":"Store dashboard set-up, 4 locations","code":"998313","quantity":4,"rate":18500,"tax":18},{"item":"Support hours","code":"998316","quantity":12,"rate":1800,"tax":18}]';

export const invoiceViewHtml = `<cm-stack gap="16" lang="en-IN">
  <style>
    .iv-list { display: flex; flex-direction: column; }
    .iv-list a { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 8px; padding: 12px 16px; color: inherit; text-decoration: none; border-block-end: 1px solid var(--cm-border-subtle); border-inline-start: 3px solid transparent; }
    .iv-list a[aria-current="page"] { background: var(--cm-bg-hover); border-inline-start-color: var(--cm-fin-customer); }
    .iv-list b { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .iv-list small { font-size: 12px; color: var(--cm-text-tertiary); }
    .iv-list .a { font-weight: 600; font-variant-numeric: tabular-nums; text-align: end; }
    .iv-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; flex: 1; }
    .iv-bar h2 { margin: 0; margin-inline-end: auto; font-size: 18px; }
    .iv { font-size: 13px; line-height: 18px; color: var(--cm-text-default); }
    .iv-top { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 24px; margin-block-end: 24px; }
    .iv-k { font-size: 12px; color: var(--cm-text-tertiary); }
    .iv-items { inline-size: 100%; border-collapse: collapse; margin-block: 16px; font-variant-numeric: tabular-nums; }
    .iv-items th { background: var(--cm-bg-panel-header); color: var(--cm-text-on-dark); font-size: 12px; font-weight: 600; padding: 8px; text-align: start; white-space: nowrap; }
    .iv-items td { padding: 8px; border-block-end: 1px solid var(--cm-border-subtle); vertical-align: top; }
    .iv-items .r { text-align: end; }
    .iv-kv { display: flex; justify-content: space-between; gap: 12px; padding-block: 4px; }
    .iv > .iv-top:first-child { padding-inline-end: 56px; } /* room for the status ribbon */
  @media (max-width: 560px) { .iv-items .iv-code, .iv-items .iv-n { display: none; } .iv-items { font-size: 12px; } .iv-items th, .iv-items td { padding: 8px 4px; } }
  </style>
  <cm-page-header heading="Invoices">
    <cm-button slot="actions" variant="primary" icon="plus">New invoice</cm-button>
  </cm-page-header>
  <cm-document-view paper status="Sent" status-tone="attention" list-label="Invoices">
    <div slot="list">
      <div style="padding:12px;border-block-end:1px solid var(--cm-border-subtle)"><cm-search size="small" label="Search invoices" placeholder="Search invoices"></cm-search></div>
      <nav class="iv-list" aria-label="Invoices">
        <a href="#/patterns/invoice-view" aria-current="page"><b>Northwind Retail Pvt Ltd</b><span class="a">₹2,89,808</span><small>MRL/26-27/0158 · 15 Dec</small><span><cm-badge tone="attention">Sent</cm-badge></span></a>
        <a href="#/patterns/invoice-view"><b>Sunrise Diagnostics</b><span class="a">₹1,00,000</span><small>MRL/26-27/0157 · 12 Dec</small><span><cm-badge tone="information">Part paid</cm-badge></span></a>
        <a href="#/patterns/invoice-view"><b>Harbour Logistics</b><span class="a">₹1,10,900</span><small>MRL/26-27/0156 · 10 Dec</small><span><cm-badge tone="success">Paid</cm-badge></span></a>
        <a href="#/patterns/invoice-view"><b>Bluepeak Foods LLP</b><span class="a">₹3,18,900</span><small>MRL/26-27/0155 · 6 Dec</small><span><cm-badge tone="attention">Sent</cm-badge></span></a>
        <a href="#/patterns/invoice-view"><b>Arcadia Interiors</b><span class="a">₹1,18,000</span><small>MRL/26-27/0149 · 2 Sep</small><span><cm-badge tone="critical">Overdue</cm-badge></span></a>
      </nav>
    </div>
    <div slot="toolbar" class="iv-bar">
      <h2>MRL/26-27/0158</h2>
      <cm-badge tone="attention">Sent · due 14 Jan</cm-badge>
      <cm-button-group label="Invoice actions" overflow="menu">
        <cm-button size="slim" icon="edit">Edit</cm-button>
        <cm-button size="slim" icon="send">Send again</cm-button>
        <cm-button size="slim" icon="download">PDF</cm-button>
        <cm-button size="slim" variant="primary" icon="rupee">Record payment</cm-button>
      </cm-button-group>
    </div>
    <div class="iv" data-cm-theme="light">
      <div class="iv-top">
        <div><div style="font-size:18px;font-weight:600">Meridian Labs Pvt Ltd</div><div class="iv-k">No. 14, 3rd Cross, Indiranagar, Bengaluru 560038<br>GSTIN 29AAKCM4821Q1Z3</div></div>
        <div style="text-align:end"><div style="font-size:24px;font-weight:600;line-height:32px">Tax invoice</div><div class="iv-k"># MRL/26-27/0158</div></div>
      </div>
      <div class="iv-top">
        <div><div class="iv-k">Bill to</div><b>Northwind Retail Pvt Ltd</b><div class="iv-k">Plot 22, MIDC Andheri East, Mumbai 400093<br>GSTIN 27AAFCN7731L1ZP · Place of supply Maharashtra (27)</div></div>
        <div style="display:grid;grid-template-columns:auto auto;gap:4px 16px;align-content:start"><span class="iv-k">Invoice date</span><span>15 Dec 2026</span><span class="iv-k">Terms</span><span>Net 30</span><span class="iv-k">Due date</span><span>14 Jan 2027</span></div>
      </div>
      <table class="iv-items">
        <thead><tr><th class="iv-n">#</th><th>Item</th><th class="iv-code">HSN/SAC</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead>
        <tbody>
          <tr><td class="iv-n">1</td><td>Retail analytics platform, December</td><td class="iv-code">998314</td><td class="r">1</td><td class="r">1,50,000.00</td><td class="r">1,50,000.00</td></tr>
          <tr><td class="iv-n">2</td><td>Store dashboard set-up, 4 locations</td><td class="iv-code">998313</td><td class="r">4</td><td class="r">18,500.00</td><td class="r">74,000.00</td></tr>
          <tr><td class="iv-n">3</td><td>Support hours</td><td class="iv-code">998316</td><td class="r">12</td><td class="r">1,800.00</td><td class="r">21,600.00</td></tr>
        </tbody>
      </table>
      <cm-totals supply="inter" style="max-width:320px;margin-inline-start:auto" lines='${INVOICE_LINES}'></cm-totals>
      <p class="iv-k" style="margin:16px 0 0">Two lakh eighty-nine thousand eight hundred and eight rupees only. Pay to ICICI Bank, current account ending 0932, IFSC ICIC0000932.</p>
    </div>
    <cm-card slot="aside" heading="Payment" variant="compact">
      <div class="iv-kv"><span>Total</span><cm-amount value="289808" decimals="0"></cm-amount></div>
      <div class="iv-kv"><span>Received</span><cm-amount value="0" decimals="0"></cm-amount></div>
      <div class="iv-kv"><span>TDS expected (10%, 194J)</span><cm-amount value="24560" decimals="0"></cm-amount></div>
      <div class="iv-kv" style="font-weight:600;border-block-start:1px solid var(--cm-border-subtle);margin-block-start:4px;padding-block-start:8px"><span>Balance</span><cm-amount value="289808" decimals="0"></cm-amount></div>
    </cm-card>
    <cm-card slot="aside" heading="Customer" variant="compact">
      <div class="iv-kv"><span>Also owes</span><cm-amount value="212400" decimals="0" tone="out"></cm-amount></div>
      <div class="iv-kv"><span>Usually pays in</span><span>41 days</span></div>
      <a href="#/components/ledger">Open ledger</a>
    </cm-card>
    <cm-card slot="aside" heading="History" variant="compact">
      <cm-timeline label="Invoice history">
        <cm-timeline-item heading="Viewed by customer" time="16 Dec, 11:02"></cm-timeline-item>
        <cm-timeline-item heading="Emailed to accounts@northwind.example" time="15 Dec, 18:40"></cm-timeline-item>
        <cm-timeline-item heading="Created" time="15 Dec, 18:31"></cm-timeline-item>
      </cm-timeline>
    </cm-card>
  </cm-document-view>
</cm-stack>`;

export const createInvoiceHtml = `<form method="post" action="#/patterns/create-an-invoice" lang="en-IN">
  <cm-stack gap="16">
    <cm-page-header heading="New invoice" description="Meridian Labs Pvt Ltd · next number MRL/26-27/0159"></cm-page-header>
    <cm-card heading="Customer and dates">
      <cm-grid min-column-width="200px" gap="16">
        <cm-combobox label="Customer" name="customer" value="Northwind Retail Pvt Ltd" options='["Northwind Retail Pvt Ltd","Bluepeak Foods LLP","Harbour Logistics","Sunrise Diagnostics"]'></cm-combobox>
        <cm-text-field label="Invoice number" name="number" value="MRL/26-27/0159"></cm-text-field>
        <cm-date-picker label="Invoice date" name="date" value="2026-12-17"></cm-date-picker>
        <cm-select label="Terms" name="terms" value="30" options='[{"label":"Due on receipt","value":"0"},{"label":"Net 15","value":"15"},{"label":"Net 30","value":"30"},{"label":"Net 45","value":"45"}]'></cm-select>
      </cm-grid>
      <p style="margin:12px 0 0;font-size:12px;color:var(--cm-text-tertiary)">Place of supply Maharashtra (27): IGST applies because it is outside Karnataka.</p>
    </cm-card>
    <cm-card heading="Items">
      <cm-line-items id="new-lines" name="lines" code-label="SAC" required
        item-options='[{"label":"Support hours","code":"998316","rate":1800,"tax":18},{"label":"Store dashboard set-up","code":"998313","rate":18500,"tax":18},{"label":"Retail analytics platform","code":"998314","rate":150000,"tax":18}]'
        value='${INVOICE_LINES}'></cm-line-items>
      <cm-grid min-column-width="280px" gap="24" style="margin-block-start:16px;padding-block-start:16px;border-block-start:1px solid var(--cm-border-subtle)">
        <cm-stack gap="12">
          <cm-text-field label="Note to customer" name="note" multiline rows="3" value="Thank you for your business."></cm-text-field>
          <cm-checkbox name="tds" checked>Customer holds TDS (10%, 194J)</cm-checkbox>
        </cm-stack>
        <cm-totals for="new-lines" supply="inter" tds-rate="10" tds-label="194J" round></cm-totals>
      </cm-grid>
    </cm-card>
    <cm-stack direction="inline" gap="8" justify="end" wrap>
      <cm-button type="submit" name="action" value="draft">Save as draft</cm-button>
      <cm-button type="submit" variant="primary" icon="send" name="action" value="send">Save and send</cm-button>
    </cm-stack>
  </cm-stack>
</form>`;

export const reconcileHtml = `<cm-stack gap="16" lang="en-IN">
  <cm-page-header heading="Reconcile" description="ICICI Current · Meridian Labs. Pick a bank line, then confirm what it pays.">
    <cm-button slot="actions">Rules</cm-button>
  </cm-page-header>
  <cm-match-panel split
    lines='[{"id":"b1","date":"15 Dec","description":"IMPS from Harbour Logistics","amount":110900},{"id":"b2","date":"09 Dec","description":"Payment gateway settlement","amount":402300},{"id":"b3","date":"30 Nov","description":"Bank charges","amount":-590},{"id":"b4","date":"28 Nov","description":"UPI to Metro Courier","amount":-18420}]'
    candidates-by-line='{"b1":[{"id":"i156","title":"Invoice MRL/26-27/0156","detail":"Harbour Logistics · 10 Dec","amount":110900,"confidence":96},{"id":"i150","title":"Invoice MRL/26-27/0150","detail":"Harbour Logistics · 2 Nov","amount":94400,"confidence":31}],"b2":[{"id":"p81","title":"Gateway payout #pout_Q81","detail":"51 payments, fees ₹2,412","amount":402300,"confidence":99}],"b3":[{"id":"c11","title":"Bank charge, November","detail":"Book to Bank and payment fees","amount":590,"confidence":88}],"b4":[{"id":"mc7731","title":"Bill MC-7731","detail":"Metro Courier Services · 21 Nov","amount":18420,"confidence":92}]}'>
    <cm-card slot="summary" variant="compact">
      <cm-grid min-column-width="240px" gap="12">
        <cm-stack gap="4"><strong>14 lines to match</strong><span style="font-size:13px;color:var(--cm-text-tertiary)">Statement closing <cm-amount value="1956420"></cm-amount> · books <cm-amount value="1462230"></cm-amount> · difference <cm-amount value="494190"></cm-amount></span></cm-stack>
        <cm-progress-bar label="Matched this month" value="78" show-value></cm-progress-bar>
      </cm-grid>
    </cm-card>
    <p slot="more" style="margin:0;font-size:13px">Not here? <a href="#/patterns/reconcile-a-bank-account">Search invoices and bills</a> or <a href="#/patterns/reconcile-a-bank-account">create a new entry</a>.</p>
  </cm-match-panel>
</cm-stack>`;

export const patterns = [
  {
    slug: 'admin-frame', name: 'Admin frame: header, navigation and page', kind: 'example',
    task: 'Find the same menu, header and page layout on every screen of a Commmerce product, on a desktop and on a phone.',
    uses: ['app-frame', 'header-bar', 'side-navigation', 'bottom-navigation', 'mobile-menu', 'page', 'page-header', 'layout', 'card', 'button'],
    frames: true,
    layout: [
      '`cm-app-frame` is the top element of the page. Put each part in its slot: `header` (Header bar), `navigation` (Side navigation), the page itself (no slot, usually a `cm-page`), `bottom-navigation` and `mobile-menu`.',
      'At 1024px and wider: the header bar across the top, sticking as the page scrolls; the side navigation on the start side, inset `space-20`, sticking under the header and scrolling on its own when it is taller than the window; the page beside it, scrolling with the window.',
      'Below 1024px: the side navigation is hidden and the bottom navigation is fixed to the bottom of the window. The page gets bottom padding as tall as the bar, so its last line is never hidden. The header bar keeps sticking to the top and drops to logo, store and avatar on its own.',
      'More (`value="more"`, with `menu-item="more"` on the frame) opens the mobile menu as a full-screen layer above the page and header and below the bottom bar; the page behind it doesn\'t scroll while it is open. Esc, More again or a choice in the menu closes it. Without `menu-item`, listen for `cm-navigate` and set `menu-open` yourself.',
      'Collapsing: `collapsible` on the side navigation adds a button that shrinks it to a 72px rail of icons; the page grows into the space. Store the choice from `cm-collapse` (the example keeps it in `localStorage`) and set `collapsed` on the next page.',
      'Notches and home indicators: the header sits below `env(safe-area-inset-top)` and the bottom bar pads for `env(safe-area-inset-bottom)`. Add `viewport-fit=cover` to your viewport meta tag to use the whole screen.',
      'Landmarks: the frame adds `main` around the page; the header bar is the `banner` and the navigations are `nav`s. Don\'t add your own around them.',
    ],
    notes: ['Both previews are real windows running the code below: the desktop one is 1440px wide, scaled to fit this page. Collapse the side navigation in the desktop one, and press More in the phone one.', 'For Commmerce products only: apps never draw the admin frame. In right-to-left languages the side navigation moves to the right.'],
  },
  {
    slug: 'record-page', name: 'Record page', kind: 'example',
    task: 'Open a lead, contact, deal, account, ticket, order or product and see its status, key facts and history in the same place on every record.',
    uses: ['app-frame', 'page', 'page-header', 'badge', 'button', 'layout', 'info-panel', 'card', 'avatar', 'tag', 'status-tabs', 'timeline', 'empty-state'],
    frames: { html: recordPageHtml, script: recordPageScript, react: recordPageReact, label: 'record page' },
    layout: [
      'One layout for every record: `cm-page` (default width) with a `cm-page-header`, then `cm-layout variant="record"`: a main section and a `cm-layout-section variant="aside"`.',
      'Header: the record\'s name as the title, its status as a badge in `title-adornment` (it stays beside the title), the owner, created date and source in `description` ("Owner Ravi Kumar · Created 12 Nov 2026 · Source Website form"), secondary actions then the one primary action. `back-href` and `back-label` add a back arrow to the list the record was opened from, at every width.',
      'From 880px of the layout\'s own width (a 1280px laptop with the side navigation) the aside is a 320px column on the end side (on the left in right-to-left languages) and the main column takes the rest, 24px apart. Narrower (a 1024px window with the side navigation, tablets, phones) the aside stacks above the main content, so the key facts come first; `aside-position="below"` puts it under instead. On phones (640px or less) the gap is 16px.',
      'Put the sections in the source in their stacked order: the aside first with the default, the main section first with `aside-position="below"`. On wide layouts the aside moves to the end column wherever it is in the source.',
      '`sticky-aside` keeps the aside in view under the header while the main column scrolls, but only while the whole aside fits in the window; a taller aside scrolls with the page so nothing in it is out of reach. Set `--cm-layout-sticky-top` if your page has its own sticky bar.',
      'Aside: a Details `cm-info-panel variant="compact" layout="rows"` (13px labels beside 14px values, Edit as its action), then compact info panels for the owner (avatar and name, Change) and tags (Add), each with a text action like Edit. Keep the aside to facts and short lists; anything long goes in the main column.',
      'Main: `cm-status-tabs` (Overview, Activity, Emails) over a `cm-timeline` of the record\'s history, newest first, then related lists (deals, tasks, orders) as compact cards with an Add action in the header and an inline empty state (`cm-empty-state size="inline"`) when there is nothing yet.',
      'Orders and products use the same layout: the order\'s items and timeline in the main column, customer, payment and shipping facts in the aside.',
    ],
    notes: ['Both previews are real windows running the code below: the desktop one is 1440px wide, scaled to fit this page. Scroll the desktop one to see the aside stay in view, and pick Emails to filter the activity.', 'Learned from the Commmerce CRM, whose record pages had a main column and a 310px "On this record" column; the standard is 320px.'],
  },
  {
    slug: 'admin-dashboard', name: 'Admin dashboard and onboarding', kind: 'example',
    task: 'Land in the admin, see where everything is, and finish setting up the store.',
    uses: ['app-frame', 'header-bar', 'side-navigation', 'bottom-navigation', 'mobile-menu', 'page', 'card', 'setup-guide', 'button'],
    frames: { html: dashboardHtml, label: 'admin dashboard' },
    layout: [
      'The admin frame (`cm-app-frame panel`): header bar across the top with the logo, store switcher, "Hire an expert" and "My subscription", wallet balance and the user; side navigation on the left; the page in the frame\'s white panel.',
      'A welcome heading, then one dark card for the most important setup step: the store address, "Edit website" and "Go to website", and ways to share the store.',
      'A setup guide under it for the remaining steps (category, product, domain, payment gateway, store address and GST): the next step open with its action, finished steps ticked, and "1 of 5 done" with a ring.',
      'On phones the frame swaps the side navigation for Bottom navigation, whose "More" opens the Mobile menu.',
    ],
    notes: [
      'For Commmerce products only: apps never draw the header bar or side navigation.',
      'Both previews are real windows running the code below: the desktop one is 1440px wide, scaled to fit this page. [[Admin frame|/patterns/admin-frame]] shows the frame on its own.',
      'The share buttons are text, not brand logos: Facebook, X and LinkedIn marks are not part of the Commmerce icon set. Copy link uses the `link` icon.',
      'Mark a step `complete` from the store\'s real data (a product exists, a domain is connected), and prevent `cm-step-toggle` so merchants can\'t tick steps by hand. Hide the guide once every step is done (`cm-complete`).',
    ],
  },
  {
    slug: 'order-list', name: 'Order and product lists', kind: 'example',
    task: 'Find the orders that need attention, check their state at a glance, and act on several at once.',
    uses: ['page-header', 'status-tabs', 'search', 'resource-list', 'table-header', 'badge', 'pagination', 'empty-state', 'button'],
    html: orderListHtml, wire: wireOrderList,
    layout: [
      'Page header with the list name and one primary action (Create order). Actions on the list itself, such as Export, go in the list toolbar.',
      'Status tabs directly under the header, with counts, so the default view is the work to do ("Order placed"), not everything. The tabs use the standard order status words (see [[Inventory and fulfilment states|/patterns/inventory-fulfilment]]).',
      'Search above the list. Results update as the merchant types; Enter commits the query.',
      'A selectable resource list. Bulk actions appear only once rows are selected; "Select all" offers every matching order, not just the page.',
      'One badge per row for the state the merchant acts on (payment here). Don\'t stack several badges in one row.',
      'Pagination under the list, with rows per page.',
    ],
    notes: ['On phones, give each row two columns (the example does this under 600px wide) instead of squeezing every field into one line.', 'Products use the same layout: swap the columns for image, title, stock and price, and the tabs for Active, Draft and Archived.', 'Tabs and search in this example filter rows in the browser. In a real app, send the status and query to your API and set `total` from its response.'],
  },
  {
    slug: 'product-editor', name: 'Product creation and editing', kind: 'example',
    task: 'Create or change a product without losing work, and fix any mistakes before it goes live.',
    uses: ['page', 'layout', 'page-header', 'card', 'stack', 'grid', 'text-field', 'file-upload', 'select', 'toggle', 'checkbox', 'save-bar', 'banner'],
    html: productEditorHtml, wire: wireProductEditor, banner: true,
    layout: [
      '`cm-page` and `cm-layout`: a two-thirds main column for what customers see (details, media, pricing) and a one-third side column for settings (status, inventory). The columns stack below 768px.',
      'Save bar appears as soon as anything changes and stays until the merchant saves or discards. Discard resets the form.',
      'Validate when the merchant saves, not while they type. Each invalid field says what to enter, and focus moves to the first one. Since 1.14 the fields do this themselves when the form is submitted; this example uses `novalidate` and sets `error` itself, which you need for checks the fields can\'t make ("Enter a product title" instead of the general message). See [[Validation|/apps/guidelines?s=validation]].',
      'Clear an error as soon as the field is fixed.',
      'After saving, confirm with a short success banner; after a failed save, keep everything the merchant typed.',
    ],
    notes: ['Try it: change any field to see the save bar, then press Save with the title empty.', 'Warn before leaving a page with unsaved changes with the browser\'s `beforeunload` prompt. Inside the admin, ask with a Modal: see [[Unsaved changes when leaving|/patterns/unsaved-changes]].'],
  },
  {
    slug: 'states', name: 'Empty, loading, error and success states', kind: 'example',
    task: 'Always know what is happening: nothing here yet, still loading, something went wrong, or it worked.',
    uses: ['empty-state', 'resource-list', 'skeleton', 'skeleton-display', 'banner', 'button'],
    states: true,
    layout: [
      'Empty: say what will appear and give the one action that fills it. Different from "no results", which should suggest changing the search or filters.',
      'Loading: keep the layout in place with skeletons or the list\'s `loading` state; don\'t show a spinner over a blank page.',
      'Error: say what failed, that nothing was lost, and offer to try again. Use a critical banner at the top of the affected area.',
      'Success: confirm briefly and specifically ("3 orders marked as processing"). Let the merchant dismiss it.',
    ],
    notes: [],
  },
  {
    slug: 'pipeline-board', name: 'Board or list: records by status', kind: 'example',
    task: 'See where every record stands in a process and move it to the next status, or switch to a list to search and act on many.',
    uses: ['board', 'status-tabs', 'resource-list', 'badge', 'banner'],
    html: pipelineHtml, wire: wirePipelineBoard, banner: true,
    layout: [
      'Use a board when the status is the main thing people change, there are three to eight statuses, and people move one record at a time (a sales pipeline, support tickets, onboarding steps). Use a list or table to search, sort, filter, compare fields, or act on many records at once.',
      'Offer both views of the same records with a Board / List switch above them, and remember the choice. Filters and search apply to both.',
      'One column per status, in process order. Each column shows its full count (`total`) and its first page of cards; Load more fetches the next page of that column only.',
      'A card shows the name (a link to the record), then two or three short lines and a badge. Everything else belongs on the record page.',
      'Save each move as it happens in `cm-move` and pass the request to `waitUntil()`: the card shows as saving and goes back with an announcement if the save fails. Say what went wrong in a banner or toast.',
      'Statuses that need more information (a reason for Lost, a value for Won) can\'t be completed by a drop: cancel the move and open the record or a modal to ask.',
      'On phones the board shows one column at a time and snaps between them; the list view is often easier there, so make it the default on small screens if most work happens on phones.',
    ],
    notes: ['Try it: drag a card or move one with the keyboard (Space, arrow keys, Enter); moves to Lost fail on purpose. Switch to List to see the same merchants as a list.', 'Learned from the Commmerce CRM, where every module with a status (merchants, partners, deals, tickets) has a board view.'],
  },
  {
    slug: 'pick-record', name: 'Pick a record from a search', kind: 'guidance',
    task: 'Choose one existing record (a lead, a customer, a product) without leaving the page you are on.',
    uses: ['modal', 'search', 'resource-list', 'button', 'empty-state'],
    html: pickRecordHtml,
    layout: [
      'A Modal titled with the action ("Link a lead"), holding a Search at the top and a Resource list of matches under it. The preview shows the contents; in your app they sit inside `cm-modal`.',
      'Search as the merchant types (wait about 250 ms between requests) and show the first matches at once, so the list is never empty on open when there are recent or likely records.',
      'Each row shows enough to tell similar records apart: name, then a second line with phone and city. Choosing a row selects it; the confirming button names the action ("Link lead") and stays disabled until a row is chosen.',
      'No matches: a compact Empty state in the list ("No leads match “ravi”"), with an action to create one only if that makes sense here.',
      'Confirm closes the modal and shows the result where it belongs (the linked lead on the page) with a toast; Cancel and Esc close it without changes.',
    ],
    notes: ['Learned from the Commmerce CRM, which uses this for linking leads, contacts and partners.', 'Focus starts in the search box. Arrow keys move through the list; the chosen row is announced. Keep the modal\'s height steady while results load, so the buttons don\'t jump.'],
  },
  {
    slug: 'inventory-fulfilment', name: 'Inventory and fulfilment states', kind: 'guidance',
    task: 'Tell, in one glance, where an order is in fulfilment and whether a product can be sold.',
    uses: ['badge', 'status-tabs', 'info-panel', 'action-bar'],
    html: fulfilmentHtml,
    layout: [
      'Use one badge per state and the same word everywhere: list rows, the detail page and notifications.',
      'Pick the tone by meaning, as in the preview: success when nothing is left to do (Delivered, In stock), critical when something failed or stopped (Cancelled, Out of stock), information for new items and things the merchant should look at (Order placed, Low stock), attention for work in progress (Processing), and no tone for drafts.',
      'On the order page, show the next step as the primary action in the action bar ("Mark as processing").',
    ],
    notes: ['These words and tones are the proposed standard for every Commmerce platform. Platforms use different words today; they will move to these as they adopt Commmerce UI. Map your backend\'s states onto them rather than inventing new ones.'],
  },
  {
    slug: 'search-filter-sort', name: 'Search, filtering, sorting and bulk actions', kind: 'example',
    task: 'Narrow a long list down to the records to act on, then act on them together.',
    uses: ['page-header', 'status-tabs', 'search', 'filter-panel', 'tag', 'table-header', 'resource-list', 'select', 'checkbox', 'badge', 'modal', 'empty-state'],
    html: searchFilterHtml, wire: wireSearchFilter, banner: true,
    layout: [
      'Order of controls: status tabs, then search, then the applied filters, then the list. Sorting lives in the table header.',
      'Search matches the fields merchants know (product name, order number, customer name, phone), not internal IDs. Results update as the merchant types.',
      'The search\'s filter button opens the Filter panel. Filters apply when the merchant presses Search, not field by field.',
      'Show each applied filter as a removable tag under the search, and the number of filters on the filter button (`filter-count`). Removing a tag updates the list at once.',
      'Sort by clicking a sortable column; clicking it again reverses the order. Only make a column sortable if your API can sort by it.',
      'Bulk actions act on the selected rows. A destructive bulk action asks first and says how many records it affects ("Delete 3 products?").',
      'When nothing matches, say so and suggest changing the status, search or filters (the list\'s `empty` slot).',
    ],
    notes: ['Try it: search "shirt", open the filters and tick "Low stock", sort by Price, then select rows and delete them.', 'Tabs, search, filters and sorting run in the browser in this example. In a real app, send them to your API, set the list\'s `total` from the response, and keep them in the page address so the view survives a reload.'],
  },
  {
    slug: 'tables-on-phones', name: 'Tables on phones', kind: 'guidance',
    task: 'Read and act on a table on a phone without zooming, losing columns by surprise or missing that it scrolls.',
    uses: ['data-table', 'resource-list', 'pagination'],
    html: tablesOnPhonesHtml,
    layout: [
      'Every table picks one strategy for narrow screens with `mobile` on `cm-data-table`, and the choice is part of the design review. The table switches by its own width (640px or less), so a table in a narrow card or side panel switches on a desktop too.',
      '**Cards** (`mobile="cards"`): each row becomes a card with the primary column as its title, the other columns as label and value pairs, and the row\'s actions at the bottom, always visible. Use it for short lists people act on one record at a time, where each record matters more than comparing columns: a to-do list, accounts at risk, renewals due. Keep it to about five fields; hide the rest with the column picker or `visible: false`.',
      '**Scroll** (`mobile="scroll"`, the default): every column stays and the table scrolls sideways, and shows that it does: the far edge fades and "Scroll for more" sits under the table until the end is reached. Add `sticky-first-column` so each row keeps its name. Use it when people compare values across rows and columns (a team\'s numbers, a log of system events, a report), where splitting rows into cards would hide the comparison.',
      '**Priority** (`mobile="priority"`): columns marked `priority: "low"` hide, and each row gets "View all fields", which shows them under the row. Use it when two or three columns tell most of the story and the rest are details (owner, plan, notes). For a server-rendered table, mark headings `data-priority="low"` and link each row to its record instead.',
      'For example, a CRM dashboard: cards for At risk, Tasks and Renewals; visible scroll for Team and for a system events log.',
      'Whatever the strategy: numbers stay right-aligned and never wrap, dates never wrap, and text that doesn\'t fit ends in "…" (the full value is read by screen readers and shows on hover). Put Pagination under the table; on phones it keeps only the page field and the arrows.',
      'A list people select and act on in bulk is a [[Resource list|/components/resource-list]], not a table: on phones its rows already stack, with column cells left out.',
    ],
    notes: ['The preview shows each strategy in a 390px column: cards (At risk), scroll (Team) and priority (Renewals). Open "View all fields" on a renewal, and scroll the Team table sideways.', 'Since 1.6.'],
  },
  {
    slug: 'undo-instead-of-confirm', name: 'Undo instead of confirm', kind: 'example',
    task: 'Archive, move or remove things in one step, and take it back if it was a slip.',
    uses: ['toast', 'resource-list', 'button', 'modal'],
    html: undoArchiveHtml, wire: wireUndoArchive,
    layout: [
      'Reversible actions (archive, mark done, move to another status or list, remove from a list, hide) happen at once, with no question first. Then a toast says what happened, in the past tense, with Undo: "Lead archived. Undo".',
      'Ask first, with [[Confirm before deleting|/patterns/confirm-delete]], only when the action can\'t be undone: deleting for good, sending a message, charging or refunding money, anything that leaves the store. Never both a confirmation and Undo for one action.',
      'In code: `undoable(doIt, undoIt, { message: \'Lead archived\' })` runs `doIt` at once and `undoIt` if Undo is pressed, and resolves with how the toast closed (`action`, `timeout`, `close` or `removed`). Or call `showToast(message, { action: { label: \'Undo\', onAction } })` and `await toast.closed` yourself.',
      'Make undo cheap on your server: archive with a flag (or soft-delete) and clear it on Undo. If the record must really be deleted later, do it only once the toast has closed without Undo, and on the server, not in the page.',
      'Move focus somewhere sensible when the row goes (the next row\'s button, or the list), never leave it on nothing. On Undo, put the row back where it was and focus it again.',
      'One toast per action: for a bulk action, one toast for the lot ("3 leads archived. Undo"), and Undo restores all of them.',
      'If the action fails, show no Undo: say what went wrong (a critical toast plus a banner or field error) and leave things as they were.',
      'The toast stays 10 seconds with Undo and pauses while the pointer or focus is on it. Keyboard users press F6 to reach Undo and F6 again to go back; Esc closes it; screen readers hear the message, the action and "Press F6 to reach it." politely.',
    ],
    notes: ['Try it: press Archive on a lead, then Undo in the toast, or press F6 and then Enter.'],
  },
  {
    slug: 'confirm-delete', name: 'Confirm before deleting', kind: 'example',
    task: 'Delete something on purpose, never by accident, and know exactly what will go.',
    uses: ['modal', 'button', 'page-header', 'info-panel', 'banner', 'resource-list'],
    html: confirmDeleteHtml, wire: wireConfirmDelete, banner: true,
    layout: [
      'Ask only when the action can\'t be undone. If it can be undone (archive, mark done, move, remove from a list, hide), do it at once and offer Undo in a toast instead: see [[Undo instead of confirm|/patterns/undo-instead-of-confirm]].',
      'A small Modal whose title names the thing: "Delete “Linen shirt”?". For several records, give the count: "Delete 3 products?".',
      'Say what goes with it (variants, images) and what stays (past orders keep their details), then "This can\'t be undone."',
      'Cancel first, the main action last, named with the same verb as the button that opened it ("Delete product", never "OK" or "Yes").',
      'While the request runs, keep the modal open and the button busy (`loading`); cancel `cm-close` so Esc can\'t close it half-way. On success, close it and confirm in a banner; on failure, keep it open and say what went wrong.',
    ],
    notes: ['Try it: press Delete product, then Delete product in the modal.', 'Focus starts on the modal itself, so its title is read, and returns to the Delete button when it closes. Don\'t put `autofocus` on the destructive button: Enter should never delete by accident.'],
  },
  {
    slug: 'unsaved-changes', name: 'Unsaved changes when leaving', kind: 'example',
    task: 'Leave a form without losing work by accident, or throw changes away on purpose.',
    uses: ['save-bar', 'modal', 'page-header', 'card', 'text-field', 'checkbox'],
    html: unsavedChangesHtml, wire: wireUnsavedChanges, banner: true,
    layout: [
      'The save bar shows as soon as anything changes; Save and Discard live there, so there is no Cancel button on the page.',
      'Leaving inside the admin (a breadcrumb, a link, the navigation) while the save bar is open asks with a small Modal: "Leave page with unsaved changes?", with Keep editing and Leave page.',
      'Closing the tab or reloading asks with the browser\'s own `beforeunload` prompt; its text can\'t be changed.',
      'Don\'t ask when nothing changed, after a successful save, or after Discard.',
    ],
    notes: ['Try it: change the name, then press the "Customers" breadcrumb.', 'Embedded apps: when your app shows the admin save bar through App Bridge, the admin asks before leaving your app; inside your app\'s own pages, use this pattern.'],
  },
  {
    slug: 'app-layout', name: 'Embedded app layout and navigation', kind: 'example',
    task: 'Open your app inside the Commmerce admin and find your way around it like any other admin page.',
    uses: ['page-header', 'card', 'resource-list', 'text-field', 'toggle', 'save-bar', 'modal', 'empty-state'],
    app: appLayoutApp,
    layout: [
      'The admin draws its own header and navigation. Your app fills the page area: start each screen with a page header, then cards on `bg-page`.',
      'Keep your own navigation shallow: a first page that lists things, a page per thing, and settings. Link back with breadcrumbs; don\'t draw a side navigation or tabs that copy the admin\'s.',
      'Route inside your frame (here: its `#` address) and call `app.navigate(path)` on every screen change, so the admin\'s address, reloads and shared links open the same screen.',
      'Use the admin\'s save bar (`app.saveBar.show()`) for unsaved changes and the admin\'s modal (`app.modal.open()`) for confirmations: they cover the whole admin, not just your frame.',
      'Confirm finished actions with `app.toast.show()`. Follow the admin\'s theme from `app.ready` and `theme.change`.',
      'Design for the admin\'s content width at desktop and for 390px phones (the width the review tools test); every ready component already adapts.',
    ],
    notes: ['Try it: open a review, type a reply (the save bar above the frame appears), save, then delete the review. Watch the admin address above the frame.', 'This page plays the admin with App Bridge\'s reference host; your app\'s code is exactly what runs in the frame. Before relying on App Bridge in a store, confirm with support that your store\'s admin is connected (see [[App Bridge|/apps/app-bridge]]).'],
  },
  {
    slug: 'finance-dashboard', name: 'Finance dashboard', kind: 'example',
    task: 'See everything one person owns and owes, across personal and business books, and what needs attention first.',
    uses: ['money-tile', 'aging-bar', 'chart', 'donut-chart', 'bar-list', 'ledger', 'amount', 'grid', 'card', 'page-header'],
    html: financeDashboardHtml,
    layout: [
      'A page header with the two actions people take most (add a document, new invoice), then the money strip: six [[Money tiles|/components/money-tile]] in `cm-grid min-column-width="160px"`, one per kind of money, each linking to its page. Six sit on one row on a wide screen and wrap on narrower ones.',
      'Each kind of money keeps one colour everywhere (`--cm-fin-*`, see [[Colour|/foundations/colors]]): the tile\'s top edge and chip, its chart series (`"color": 3` for money in, the customer colour; `2` for money out, the vendor colour; `7` for cards), its aging bar and its ledger.',
      'Then pairs of compact cards in `cm-grid min-column-width="320px"`: money in and out by month ([[Chart|/components/chart]], bars) beside where personal money went ([[Donut chart|/components/donut-chart]]); receivables beside payables ([[Aging bar|/components/aging-bar]], each card linking to its full list); card spending by category ([[Bar list|/components/bar-list]]) beside the latest bank lines ([[Ledger|/components/ledger]]).',
      'Headline amounts are compact (₹40.30 L); tables and statements show full amounts. Screen readers always hear the full amount.',
      'Red and green keep their meaning across the page: money out and overdue are red, money in is green. Kind colours are never used for text.',
      'On phones every grid drops to one column; the ledger switches to two-line rows and nothing scrolls sideways.',
    ],
    notes: ['Sample data: names, numbers and companies are invented. The page uses `lang="en-IN"`, so amounts use lakh and crore.', 'The finance components are experimental in 1.32: their attributes may still change in a minor release. Web only for now: there are no Flutter widgets for them yet.'],
  },
  {
    slug: 'invoice-view', name: 'Invoice view', kind: 'example',
    task: 'Open an invoice from the list, read it as the customer sees it, and act on it: send it again, download it, record a payment.',
    uses: ['document-view', 'totals', 'amount', 'search', 'badge', 'button-group', 'card', 'timeline', 'page-header'],
    html: invoiceViewHtml,
    layout: [
      '[[Document view|/components/document-view]] holds the screen: the invoice list on the start side (a search, then one link per invoice with the customer, amount, number, date and a status badge), the open invoice\'s toolbar, the paper preview and an aside of three compact cards (Payment, Customer, History).',
      'The toolbar starts with the invoice number and its status badge, then the actions in a [[Button group|/components/button-group]] that moves extra actions into a More menu when space runs out; the one action people take most (Record payment) is primary.',
      'The paper preview is the light-DOM recipe from the Document view page: letterhead with GSTIN, Tax invoice and number, bill to with the place of supply, dates and terms, the item table with HSN/SAC, [[Totals|/components/totals]] (IGST for an inter-state invoice), the amount in words and the bank details. `data-cm-theme="light"` keeps it a white printed page in the dark theme.',
      '`status="Sent"` draws the ribbon on the paper in the same word as the toolbar badge. Colours: attention for sent, success for paid, information for part paid, critical for overdue.',
      'Below 820px the list hides behind "Back to list" and the cards drop under the paper; at 1400px and wider the cards sit beside it.',
    ],
    notes: ['Sample data: names, numbers and companies are invented; amounts in Indian English (`lang="en-IN"`).', 'For an invoice your app renders as a PDF, put an `<iframe>` or page images in the default slot instead of the paper recipe, and leave out `paper`.', 'The finance components are experimental in 1.32 and web only for now.'],
  },
  {
    slug: 'create-an-invoice', name: 'Create an invoice', kind: 'example',
    task: 'Write an invoice: pick the customer, enter the lines, see GST and TDS worked out, and save it as a draft or send it.',
    uses: ['line-items', 'totals', 'combobox', 'text-field', 'date-picker', 'select', 'checkbox', 'card', 'grid', 'page-header', 'button'],
    html: createInvoiceHtml,
    layout: [
      'A plain `<form method="post">`: every field, [[Line items|/components/line-items]] included, submits with the page, so a Django view reads `request.POST["lines"]` as JSON next to the customer, number, date and terms, and the button pressed (`action=draft` or `send`).',
      'First card, Customer and dates: customer ([[Combobox|/components/combobox]]), invoice number, date and terms in `cm-grid min-column-width="200px"`, with the place of supply under them in supporting text. When the customer changes, set `supply` on the totals: `intra` when their state is yours (CGST + SGST), `inter` otherwise (IGST).',
      'Second card, Items: the lines with SAC codes and saved items, then a rule, the note to the customer and the TDS checkbox on the start side, and [[Totals|/components/totals]] on the end side, following the lines with `for`. Toggle `tds-rate` from the checkbox.',
      'Save as draft and Save and send at the end, the primary one last. Validation messages show under the lines\' fields when Save is pressed, and focus moves to the first one.',
      'On a phone the cards are full width, each line becomes a stacked block, and fields are 16px so iOS does not zoom.',
    ],
    notes: ['Work the totals out again on the server with the same rule (see Totals) before saving: the browser\'s numbers are for display.', 'Sample data: names, numbers and companies are invented.', 'The finance components are experimental in 1.32 and web only for now.'],
  },
  {
    slug: 'reconcile-a-bank-account', name: 'Reconcile a bank account', kind: 'example',
    task: 'Go through the bank statement line by line and confirm which invoice, bill or payout each line pays, until books and bank agree.',
    uses: ['match-panel', 'progress-bar', 'amount', 'card', 'grid', 'page-header'],
    html: reconcileHtml,
    layout: [
      'A page header naming the account and the book, with the rules people set for automatic matching as a secondary action.',
      'The [[Match panel|/components/match-panel]]\'s summary slot holds a compact card: how many lines are left, the statement closing balance against the books and the difference, and a [[Progress bar|/components/progress-bar]] of how much of the month is matched.',
      'Bank lines on the start side with money in in green and money out in red; the suggested matches for the selected line on the end side, best first, with how sure each is. Match on the best one is primary; "Split across several" opens your split screen.',
      'On `cm-match`, record the match on the server, remove the line from `lines` and move the selection to the next line. Under the candidates, the `more` slot links to searching your books and creating a new entry.',
      'Below 720px it is one column: the bank lines, then the matches for the selected line.',
    ],
    notes: ['Here every line\'s candidates are in the page, in `candidates-by-line`; a large account loads them into `candidates` on `cm-line-select` instead and sets `loading` meanwhile.', 'Sample data: names, numbers and companies are invented.', 'The finance components are experimental in 1.32 and web only for now.'],
  },
];
