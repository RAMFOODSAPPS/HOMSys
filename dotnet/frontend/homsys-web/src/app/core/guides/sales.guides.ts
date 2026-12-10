import { GuideEntry, GuideStep } from '../services/guide.service';

/** First-time guides of the Sales & master-data pages (user 2026-12-09). Targets = the pages' `sal-` data-guide
 *  attributes plus the page toolbar's `toolbar-<action>`. */

const AGAIN: GuideStep = { target: 'page-guide', title: 'Need it again?',
  text: 'Click Guide (right end of the toolbar above the page) any time to replay this walkthrough.' };

const HOME: GuideStep[] = [
  { title: 'Welcome to HOMSys',
    text: 'This is your Home page: a quick look at sales and a shortcut to every module you have access to.\n\nUse Next / Back (or the arrow keys).' },
  { target: 'sal-home-analytics', optional: true, title: 'Sales Overview',
    text: 'Live sales figures from the orders in HOMSys. Branch users see their own branch\'s figures.' },
  { target: 'anl-dash-filters', optional: true, title: 'Filters',
    text: 'Change the filters here (e.g. the dates); every chart and table below follows them.' },
  { target: 'anl-dash-grid', optional: true, title: 'Charts and tables',
    text: 'Click a bar or a slice to filter the other widgets by it ("Clear all" removes it). "Open in Data Analytics", next to the dashboard name, opens the full version.' },
  { target: 'sal-home-launcher', optional: true, title: 'Module shortcuts',
    text: 'Every page you are allowed to use, grouped by module. Click a card to open it.' },
  AGAIN,
];

const SALES_ORDER: GuideStep[] = [
  { title: 'Encode a Sales Order',
    text: 'Encode a customer\'s order here: customer → PO → products → Save.\n\nAfter saving, the branch\'s BMS downloads the order and gives it its BMS SO#. Allocation, invoice, delivery and returns then show here by themselves.\n\nUse Next / Back (or the arrow keys).' },
  { target: 'sal-so-forbranch', optional: true, title: 'For Branch',
    text: 'Offshore encoders: pick the branch this order is for. It is required on a new order.' },
  { target: 'sal-so-customer', title: 'Customer',
    text: 'Type the Customer Key (or search by name in Customer Name) and pick from the list. The name, term (CASH or TERM) and ship-to address fill in.' },
  { target: 'sal-so-po', title: 'PO details',
    text: 'The SO Date is the branch\'s BMS date. Enter the PO No. and PO Date (both needed before you can add products), the Cancel Date and any Remarks.\nA PO No. already used shows a warning, but you can keep it.' },
  { target: 'sal-so-payment', title: 'Payment',
    text: 'Leave the Document Classification blank for a regular transaction. For a cash customer with a classification, the O.R. details (date, number, amount) appear below it.' },
  { target: 'sal-so-grid', title: 'Products',
    text: 'Type a Prodno or description and pick the product, then enter the Qty in cases.\n• Price/Cs = the customer\'s list price per case, without VAT\n• LP/VAT = Price/Cs × Qty with 12% VAT\n• Add Line adds a row, the ✕ removes one; blank lines are skipped on save.' },
  { target: 'sal-so-totals', title: 'Totals',
    text: 'Total cases and the amount with VAT. Discounts are not included; once invoiced, the actual invoice amounts are shown instead.' },
  { target: 'sal-so-delivery', optional: true, title: 'After it is invoiced',
    text: 'An invoiced order shows its delivery details, the INV CS (what was invoiced) and any RFC returns. It is view-only by then.' },
  { target: 'toolbar-save', optional: true, title: 'Save',
    text: 'Saves the order. It is greyed out until a customer and at least one product are entered.' },
  { target: 'toolbar-list', optional: true, title: 'Sales Orders list',
    text: 'Opens the list of all encoded orders and their status.' },
  AGAIN,
];

const SALES_ORDER_LIST: GuideStep[] = [
  { title: 'Sales Orders',
    text: 'Every order encoded in HOMSys, with its BMS status, invoice, delivery and returns.\n\nUse Next / Back (or the arrow keys).' },
  { target: 'sal-sol-stale', optional: true, title: 'BMS sync delayed',
    text: 'This branch has not synced with HOMSys for a while (often it is offline). Nothing is lost; it catches up when it reconnects. Editing orders already in BMS is blocked until then.' },
  { target: 'toolbar-search', optional: true, title: 'Search',
    text: 'Filter by customer key or name, PO No., SOID or BMS SO#. Several words must all match.' },
  { target: 'toolbar-add', optional: true, title: 'New order',
    text: 'Opens a blank Sales Order to encode.' },
  { target: 'toolbar-import', optional: true, title: 'Import from Excel',
    text: 'Import orders from an Excel file with Customer Codes. Each order opens as a draft in its own tab; check it and Save.\nThe same file, or a PO No. already encoded, can\'t be imported twice.' },
  { target: 'toolbar-importbyname', optional: true, title: 'Import by Customer Name',
    text: 'Same as Import, but the file names the customer instead of the code. You match each name to a Customer Key before the drafts open.' },
  { target: 'sal-sol-sono', optional: true, title: 'BMS SO#',
    text: '• "not pushed" = BMS has not downloaded it yet\n• "downloading…" = BMS is writing it now\n• a green number = it is in BMS; click it to view the order.' },
  { target: 'sal-sol-status', optional: true, title: 'Status',
    text: 'Where the order is in BMS, e.g. Invoiced, Cancelled, Full RFC. Delivery shows whether the customer received it.' },
  { target: 'sal-sol-oos', optional: true, title: 'OOS',
    text: 'Cases ordered but not allocated (out of stock). Click the number to see the products.' },
  { target: 'sal-sol-amount', optional: true, title: 'Amount and returns',
    text: 'Total Amt = the invoice amount; with * it is an estimate from today\'s prices (not invoiced yet).\nRFC = returns posted against the invoice; click the count to see them.' },
  { target: 'sal-sol-actions', optional: true, title: 'View / Edit',
    text: 'The eye opens the order read-only. The pencil edits it, only while it is not yet locked or invoiced in BMS.' },
  AGAIN,
];

const OOS_REPORT: GuideStep[] = [
  { title: 'OOS Report',
    text: 'Orders where BMS allocated less than was ordered (out of stock).\n\nUse Next / Back (or the arrow keys).' },
  { target: 'sal-oos-table', title: 'Orders with OOS',
    text: 'One row per order. Click a column header to sort.' },
  { target: 'sal-oos-sono', optional: true, title: 'See the details',
    text: 'Click the green BMS SO# to see each product: original, allocated and OOS quantity (cases / pieces) and the estimated amount.' },
  { target: 'sal-oos-lines', optional: true, title: 'OOS Lines',
    text: 'How many products of the order are short.' },
  { target: 'toolbar-refresh', optional: true, title: 'Refresh',
    text: 'Reloads the report.' },
  AGAIN,
];

const PRICELIST_EXPORT: GuideStep[] = [
  { title: 'Pricelist Export',
    text: 'Make a pricelist (prices with VAT and SRP) for customers or zones, preview it and export it to Excel.\n\nUse Next / Back (or the arrow keys).' },
  { target: 'sal-pe-mode', title: 'Export Mode',
    text: '• Per Account: chosen customers side by side\n• Per Zone: the price of each zone of a branch\n• Grouped by Price: customers with the same prices grouped together.' },
  { target: 'sal-pe-branch', title: 'Branch',
    text: 'The branch whose prices to use. Branch staff are locked to their own branch. For Per Zone / Grouped with no branch picked, Generate makes one Excel file per branch.' },
  { target: 'sal-pe-zones', optional: true, title: 'Zones',
    text: 'Per Zone: pick the zones to include.' },
  { target: 'sal-pe-baseline', optional: true, title: 'Compare to Customer',
    text: 'Grouped by Price (optional): a customer to compare the groups with.' },
  { target: 'sal-pe-date', title: 'Effectivity Date',
    text: 'Prices are taken as of this date.' },
  { target: 'sal-pe-srp', title: 'SRP Markup %',
    text: 'The markup used to compute the SRP column.' },
  { target: 'sal-pe-allcustomers', optional: true, title: 'Customers',
    text: 'Per Account: tick All Customers, or search and pick customers one by one in the box below.' },
  { target: 'sal-pe-generate', title: 'Generate',
    text: 'Shows the pricelist on the right. It is greyed out until the required fields (*) are filled.' },
  { target: 'sal-pe-export', optional: true, title: 'Export',
    text: 'Downloads the pricelist to Excel. Per Account offers two layouts: Per Comparison (customers side by side) or Per Account.' },
  { target: 'sal-pe-resulttools', optional: true, title: 'Preview tools',
    text: 'Filter by SKU or description, freeze the first columns while scrolling, or view it full screen.' },
  AGAIN,
];

const PRODUCTS: GuideStep[] = [
  { title: 'Products',
    text: 'The product master from BMS, view only. Changes are made in BMS and synced into HOMSys.\n\nUse Next / Back (or the arrow keys).' },
  { target: 'toolbar-search', optional: true, title: 'Search',
    text: 'Find a product by ProdNo, description, brand or barcode.' },
  { selector: 'app-page-toolbar .filter-btn', optional: true, title: 'More filters',
    text: 'The funnel opens Find: filter by category, segment, brand, price range or price date. A badge shows how many filters are on.' },
  { target: 'sal-prd-segment', title: 'Segment',
    text: 'Show only one segment, e.g. "Green Peas".' },
  { target: 'sal-prd-status', title: 'Status',
    text: 'Active products, Phased Out / Delisted ones, or all.' },
  { target: 'sal-prd-table', title: 'Product list',
    text: 'LSP/Case is the list price per case without VAT. Click a row for the details and its price history.' },
  { target: 'toolbar-export', optional: true, title: 'Export / Print',
    text: 'Export the filtered list to PDF, Excel or CSV, or print it.' },
  AGAIN,
];

const CUSTOMERS: GuideStep[] = [
  { title: 'Customers',
    text: 'The customer files of every branch\'s BMS, view only. Changes are made in BMS and synced into HOMSys.\n\nUse Next / Back (or the arrow keys).' },
  { target: 'toolbar-search', optional: true, title: 'Search',
    text: 'Find a customer by key, name, address, zone or TIN.' },
  { selector: 'app-page-toolbar .filter-btn', optional: true, title: 'More filters',
    text: 'The funnel opens Find: filter by region, sales group, chain, servicing branch, zone, terms, invoice block or first order date.' },
  { target: 'sal-cus-branch', title: 'Branch',
    text: 'Show only one branch\'s customer file.' },
  { target: 'sal-cus-status', title: 'Status',
    text: 'Active customers, inactive ones, or all.' },
  { target: 'sal-cus-table', title: 'Customer list',
    text: 'Click a column header to sort. Click a row for the full details: addresses, salesman, warehouse, TIN and flags.' },
  { target: 'toolbar-export', optional: true, title: 'Export / Print',
    text: 'Export every customer matching your filters (up to 20,000) to PDF, Excel or CSV, or print the list.' },
  AGAIN,
];

const LEGACY_MONITORING: GuideStep[] = [
  { title: 'Legacy Monitoring',
    text: 'Shows when HOMSys last received the pricing files from BMS (zones, customer branches, price history).\n\nUse Next / Back (or the arrow keys).' },
  { target: 'sal-leg-status', optional: true, title: 'Last sync',
    text: 'When the pricing masters were last synced, and which branches were read.' },
  { target: 'sal-leg-sync', optional: true, title: 'Sync Now',
    text: 'Runs the sync right away instead of waiting for the next scheduled run.' },
  { target: 'sal-leg-tables', optional: true, title: 'Tables',
    text: 'When each table in HOMSys was last updated.' },
  { target: 'toolbar-refresh', optional: true, title: 'Refresh',
    text: 'Reloads the status.' },
  AGAIN,
];

export const SALES_GUIDES: GuideEntry[] = [
  { route: '/home', key: 'home', steps: HOME },
  // Sales Order form: only on a new order (not when opening a saved one or an imported draft).
  { route: '/sales-orders', key: 'sales-order', steps: SALES_ORDER,
    when: c => !c.state['soId'] && !c.state['draftKey'] },
  { route: '/sales-orders/list', key: 'sales-order-list', steps: SALES_ORDER_LIST },
  { route: '/oos-report', key: 'oos-report', steps: OOS_REPORT },
  { route: '/pricelist-export', key: 'pricelist-export', steps: PRICELIST_EXPORT },
  { route: '/products', key: 'products', steps: PRODUCTS },
  { route: '/customers', key: 'customers', steps: CUSTOMERS },
  { route: '/legacy-monitoring', key: 'legacy-monitoring', steps: LEGACY_MONITORING },
];
