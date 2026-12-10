import { GuideEntry, GuideStep } from '../services/guide.service';

/**
 * First-time guides of the TASAF module pages (user 2026-12-09: "add to all modules that guide"). The TASAF form itself
 * (/tasafs) has its own steps file (features/tasafs/tasaf-page/tasaf-guide.ts). Targets = `data-guide="tsf-…"` on the
 * pages, `toolbar-<action>` on the page toolbar, `page-guide` (Guide button) on the page toolbar.
 */

const AGAIN: GuideStep = {
  target: 'page-guide', title: 'Need it again?',
  text: 'Click Guide (right end of the toolbar above the page) any time to replay this walkthrough.',
};

// ── TASAF List (/tasafs/list) ──
const TASAF_LIST_STEPS: GuideStep[] = [
  { title: 'TASAF List',
    text: 'Every TASAF you can see: the ones you filed, the ones you sign, and (COO / TMM) all of them.\n\nUse it to follow up a TASAF or to find the ones waiting for your approval.' },
  { target: 'tsf-list-views', optional: true, title: 'Which TASAFs',
    text: '• Awaiting my action — waiting for your signature (the count is in brackets)\n• My TASAFs — the ones you filed\n• All — everything you may see' },
  { target: 'toolbar-search', optional: true, title: 'Quick search',
    text: 'Type part of a document no., TPAR no., title, customer or proponent to narrow the list.' },
  { selector: '.filter-btn', optional: true, title: 'More filters',
    text: 'Filter by status, sales group, program type, proponent, who it is waiting on, total cost, program dates or created date. The number on the icon shows how many filters are on.' },
  { target: 'tsf-list-table', optional: true, title: 'The list',
    text: 'Rows marked "Your action" are waiting for you. The With column shows who has it now: the approver and step, or the proponent for a Draft / Returned one.\n\nDouble-click a row to open the TASAF.' },
  { target: 'toolbar-add', optional: true, title: 'New TASAF',
    text: 'Opens a blank TASAF form.' },
  { target: 'toolbar-edit', optional: true, title: 'Open the selected one',
    text: 'Click a row, then Edit to open it (same as a double-click).' },
  { target: 'toolbar-export', optional: true, title: 'Export',
    text: 'Download the rows shown (with your search and filters) to PDF, Excel or CSV.' },
  AGAIN,
];

// ── Post Evaluation (/tasafs/post-eval): the list, or one post evaluation (form steps are skipped on the list) ──
const POST_EVAL_STEPS: GuideStep[] = [
  { title: 'Post Evaluation',
    text: 'When a TASAF is Completed (its approved TPARs reach the approved amount, or it is completed by hand), its post evaluation is created here as a Draft and the proponent is notified.\n\nThe proponent fills in the actual results, the TASAF\'s approvers sign it, and the last approval Closes the TASAF.' },
  { target: 'tsf-pe-list', optional: true, title: 'The list',
    text: 'For Approval first, then Draft / Returned, then Approved; the ones waiting for you are highlighted. PROMO program types use the Promo Post Eval form, other types the Post Activity form.\n\nClick a row to open it.' },
  { target: 'tsf-pe-header', optional: true, title: 'The TASAF',
    text: 'What was approved: sales group, customer, program type and mechanics. "Open TASAF" shows the whole form.' },
  { target: 'tsf-pe-execution', optional: true, title: 'Execution',
    text: 'Enter the actual start and end dates (and, for a promo, the actual number of doors), then explain what worked and what didn\'t.' },
  { target: 'tsf-pe-sales', optional: true, title: 'Sales Evaluation',
    text: 'Promo only. The SKUs come from the TASAF; type the Actual promo-period cases and the 1-month post-promo cases. Pesos and incremental % are computed.' },
  { target: 'tsf-pe-cost', optional: true, title: 'Cost Evaluation',
    text: 'Actual Cost starts as the total of the approved TPARs. Within the approved budget shows green; over it shows a red flag for the approvers.' },
  { target: 'tsf-pe-attachments', optional: true, title: 'Attachments',
    text: 'Optional proof of execution: photos, receipts, PDF, Excel, Word or PowerPoint, up to 10 MB each. Files can be added while it is Draft or Returned.' },
  { target: 'tsf-pe-conclusion', optional: true, title: 'Conclusion',
    text: 'Promo only, required: your conclusion and recommendation.' },
  { target: 'tsf-pe-approval', optional: true, title: 'Approval',
    text: 'The TASAF\'s approvers sign in order. Each can Approve or Return it to you (a comment is required). The last approval closes the TASAF.' },
  { target: 'toolbar-submit', optional: true, title: 'Save and submit',
    text: 'Save keeps your changes as you go. When everything is filled in, Submit sends it to the first approver.' },
  AGAIN,
];

// ── Worksheets (/tasafs/worksheets) ──
const WORKSHEET_STEPS: GuideStep[] = [
  { title: 'TASAF Worksheets',
    text: 'The Listing Fee (LF Breakdown) and Near Ex Moveout sheets. Fill one out and attach it to your TASAF.\n\nA worksheet has no approval of its own; it is approved together with the TASAF.' },
  { target: 'tsf-ws-new', optional: true, title: 'Start a worksheet',
    text: 'Click New Listing Fee or New Near Ex Moveout.' },
  { target: 'tsf-ws-list', optional: true, title: 'Your worksheets',
    text: 'Type, total and the TASAF each one is attached to. Click a row to open it. A worksheet not attached yet is seen only by the person who made it.' },
  { target: 'tsf-ws-attach', optional: true, title: 'Attach to a TASAF',
    text: 'Save the worksheet first, then pick one of your Draft TASAFs that hasn\'t been submitted yet and click Attach. Once the TASAF is submitted, the worksheet can\'t be attached or detached.' },
  { target: 'tsf-ws-header', optional: true, title: 'Header (required)',
    text: 'Sales Group, Channel (Listing Fee only), Account / Store and Category are entered once for the whole sheet. Account / Store can be typed when the store isn\'t listed.' },
  { target: 'tsf-ws-grid', optional: true, title: 'Product rows',
    text: 'One row per product. Pick the Prod No. (from the header\'s Category) and the SKU fills in. The shaded columns are computed:\n• Listing Fee: TOTAL = LF / SKU × doors or × SKUs; CTS = TOTAL ÷ Projected Annual Sales\n• Near Ex: Total Value = Price per Pc × pieces; Moveout Cost = Total Value × Discount' },
  { target: 'tsf-ws-addrow', optional: true, title: 'Add Row',
    text: 'Adds another product line. Rows left completely blank are ignored.' },
  { target: 'toolbar-save', optional: true, title: 'Save',
    text: 'All fields marked * must be filled in; missing ones turn red. A saved worksheet opens read-only: click Edit in the toolbar to change it.' },
  AGAIN,
];

// ── New TPAR form (/tpars) ──
const TPAR_ENTRY_STEPS: GuideStep[] = [
  { title: 'New TPAR',
    text: 'A TPAR (Trade Promo Analysis Report) records spend against an Approved TASAF. One TASAF can have several TPARs, entered by different branches.\n\nEach TPAR goes Draft → Submitted → Approved. For now, the person who entered it (or an Admin) does each step.' },
  { target: 'tsf-tpar-tasaf', optional: true, title: 'TASAF',
    text: 'Pick the Approved TASAF. Only TASAFs with a balance left, for your servicing branches, are listed.' },
  { target: 'tsf-tpar-tparNo', optional: true, title: 'TPAR No.',
    text: 'The TPAR number. It can\'t be one another TPAR (not cancelled) already uses.' },
  { target: 'tsf-tpar-branch', optional: true, title: 'Branch',
    text: 'One of the TASAF\'s branches (any branch when the TASAF covers ALL …). It starts as your own branch when the TASAF has it.' },
  { target: 'tsf-tpar-amount', optional: true, title: 'Amount',
    text: 'The TPAR\'s amount. All the TASAF\'s TPARs together can\'t go over its approved amount.' },
  { target: 'tsf-tpar-balance', optional: true, title: 'Balance',
    text: 'The TASAF\'s approved amount, its TPAR total and what is still available. A red note shows when your amount is more than the balance.' },
  { target: 'toolbar-save', optional: true, title: 'Save',
    text: 'Saves it as a Draft. A Draft already holds its amount on the TASAF.' },
  { target: 'toolbar-submit', optional: true, title: 'Submit, then Approve',
    text: 'Submit the saved TPAR, then Approve it (the check icon next to it). When the Approved TPARs reach the approved amount, the TASAF becomes Completed.' },
  { target: 'toolbar-revert', optional: true, title: 'Revert or Cancel',
    text: '• Revert sends a Submitted / Approved TPAR back to Draft so it can be changed (a reason is needed).\n• Cancel TPAR keeps it as Cancelled and frees its amount and its number.' },
  { target: 'toolbar-list', optional: true, title: 'TPAR List',
    text: 'All Approved TASAFs with their balance, and every TPAR entered.' },
  AGAIN,
];

// ── TPAR List (/tpars/list) ──
const TPAR_LIST_STEPS: GuideStep[] = [
  { title: 'TPAR List',
    text: 'The Approved TASAFs open for TPARs, with their totals and balance, and the TPARs entered against them.' },
  { target: 'tsf-tparlist-tasafs', optional: true, title: 'Approved TASAFs',
    text: 'Approved Amount, TPAR Total, TPAR Approved and the Balance left. Click a TASAF to see only its TPARs below.' },
  { target: 'tsf-tparlist-completed', optional: true, title: 'Show Completed',
    text: 'Tick to also list Completed TASAFs.' },
  { target: 'tsf-tparlist-newfor', optional: true, title: 'New TPAR for a TASAF',
    text: 'The + on a TASAF row opens a new TPAR with that TASAF already picked.' },
  { target: 'tsf-tparlist-tpars', optional: true, title: 'TPARs',
    text: 'All TPARs, or those of the TASAF you clicked. Click a TPAR to open it in its own tab. Cancelled ones are struck through.' },
  { target: 'toolbar-search', optional: true, title: 'Search',
    text: 'Narrows both tables: document or TPAR no., title, branch, remarks, status…' },
  { target: 'toolbar-add', optional: true, title: 'New TPAR',
    text: 'Opens a blank TPAR form.' },
  AGAIN,
];

// ── TASAF Dashboard (/tasaf-dashboard) ──
const DASHBOARD_STEPS: GuideStep[] = [
  { title: 'Budget Dashboard',
    text: 'The year\'s approved TASAF budget against the TASAFs created, approved, completed and closed, and the balance left.' },
  { target: 'tsf-dash-year', optional: true, title: 'Year',
    text: 'Pick the year. A TASAF counts in the year of its start date.' },
  { target: 'tsf-dash-note', optional: true, title: 'How it is counted',
    text: '• Created = all but Draft / Cancelled\n• Approved = Approved + Completed\n• Completed = their approved TPARs\n• Closed = actual spend, once the post evaluation closes the TASAF\n• Balance = Budget − Approved' },
  { target: 'tsf-dash-group', optional: true, title: 'By Sales Group',
    text: 'One row per sales group; LKA is shown by Area. A TASAF with several chains or areas splits its amount evenly.' },
  { target: 'tsf-dash-chain', optional: true, title: 'By Account Chain',
    text: 'The same figures per chain within each sales group. A budget in grey italics is worked out (e.g. a group without its own budget shows its chains\' total); hover it to see why.' },
  { target: 'tsf-dash-scope', optional: true, title: 'Your view',
    text: 'The budget is confidential: you see only what is shared with you (NSM: the total of each sales group; GKAM: your group; KAM: your accounts).' },
  { target: 'tsf-dash-pending', optional: true, title: 'Budget change waiting',
    text: 'Budgets are locked. A change takes effect only once the approver (COO) approves it; until then the old amounts stay.' },
  { target: 'toolbar-edit', optional: true, title: 'Edit budgets',
    text: 'Admin / Trade Marketing: click Edit budgets, type the new amounts, then Save. You give a reason and the change goes for approval; it applies once approved.' },
  { target: 'tsf-dash-access', optional: true, title: 'KAM accounts',
    text: 'Admin / Trade Marketing: pick which accounts each KAM may see on this dashboard.' },
  { target: 'tsf-dash-history', optional: true, title: 'Budget changes',
    text: 'Every budget change of the year: who entered it, why, old → new, and who approved or rejected it.' },
  { target: 'toolbar-export', optional: true, title: 'Export',
    text: 'Both views to one Excel sheet.' },
  AGAIN,
];

// ── TASAF Setup (/tasaf-setup) ──
const SETUP_STEPS: GuideStep[] = [
  { title: 'TASAF Setup',
    text: 'The lists the TASAF form uses (sales groups, chains, areas, program types and more) and who approves TASAFs.' },
  { target: 'tsf-setup-lists', optional: true, title: 'Pick a list',
    text: 'Click a list on the left to see its entries: Sales Groups, Customers / Chains, Areas, Program Types, Objectives, Target Markets, Channels, Cost Descriptions, Approval Types and Approval Roles.' },
  { target: 'tsf-setup-table', optional: true, title: 'Entries',
    text: 'The list\'s active entries. Double-click one (or select it and click Edit) to change it. An entry a TASAF already uses can\'t be deleted: turn Active off instead.' },
  { target: 'tsf-setup-inactive', optional: true, title: 'Show inactive',
    text: 'Also show the entries that were turned off.' },
  { target: 'toolbar-add', optional: true, title: 'Add an entry',
    text: 'Adds an entry to the list shown. Some lists ask for more, e.g. a sales group\'s users and areas, a chain\'s sales group, areas and name keywords, or a program type\'s approval type and Max CTS %.' },
  { target: 'tsf-setup-rules', optional: true, title: 'Approval Rules',
    text: 'For each approval type, when each role signs: Not required, Always, or only when the total cost is over an amount. Save with the button below the grid.' },
  { target: 'tsf-setup-matrix', optional: true, title: 'Approval Matrix',
    text: 'Who holds each role, per sales group. Leave a cell empty when the position is vacant: that step is skipped.' },
  { target: 'tsf-setup-numbering', optional: true, title: 'Numbering',
    text: 'The Document No. series (e.g. 2026-RKA-ER-03). Set the next number to continue an existing series; it can\'t be one already used.' },
  { target: 'toolbar-export', optional: true, title: 'Export',
    text: 'Download the list shown to PDF, Excel or CSV.' },
  AGAIN,
];

// ── Product Categories (/product-categories, the TASAF Setup page showing only that list) ──
const PRODUCT_CATEGORY_STEPS: GuideStep[] = [
  { title: 'Product Categories',
    text: 'The product categories the TASAF form and worksheets offer. Here you choose which segments, or whole categories, TASAFs leave out.' },
  { target: 'tsf-setup-table', optional: true, title: 'The categories',
    text: 'Code = the product master group no. Excluded segments = the segments TASAFs don\'t offer. "Not in TASAF" marks a category left out of TASAF altogether.' },
  { target: 'tsf-setup-inactive', optional: true, title: 'Show inactive',
    text: 'Also show the categories that were turned off.' },
  { selector: '.filter-btn', optional: true, title: 'Filters',
    text: 'Filter by status, or by whether a category has excluded segments.' },
  { target: 'toolbar-edit', optional: true, title: 'Edit a category',
    text: 'Select a row and click Edit (or double-click it). In the dialog:\n• Excluded segments: hidden from the TASAF Segment picker, and their SKUs aren\'t offered when the whole category is picked\n• Exclude from TASAF: not offered on the TASAF form or worksheets, but still active for other modules\n• Active: the general on / off switch' },
  { title: 'Already used',
    text: 'TASAFs and worksheets that already name an excluded segment or category keep it, with its SKUs.' },
  { target: 'toolbar-add', optional: true, title: 'New category',
    text: 'Adds a category. Use the product master group no. as its Code so its segments can be listed.' },
  AGAIN,
];

export const TASAF_MODULE_GUIDES: GuideEntry[] = [
  { route: '/tasafs/list',        key: 'tasaf-list',         steps: TASAF_LIST_STEPS },
  { route: '/tasafs/post-eval',   key: 'tasaf-post-eval',    steps: POST_EVAL_STEPS },
  { route: '/tasafs/worksheets',  key: 'tasaf-worksheets',   steps: WORKSHEET_STEPS },
  // New TPAR form: starts by itself only on a new TPAR (not when one is opened from the list).
  { route: '/tpars',              key: 'tpar-entry',         steps: TPAR_ENTRY_STEPS, when: c => !c.state['tparId'] },
  { route: '/tpars/list',         key: 'tpar-list',          steps: TPAR_LIST_STEPS },
  { route: '/tasaf-dashboard',    key: 'tasaf-dashboard',    steps: DASHBOARD_STEPS },
  { route: '/tasaf-setup',        key: 'tasaf-setup',        steps: SETUP_STEPS },
  { route: '/product-categories', key: 'product-categories', steps: PRODUCT_CATEGORY_STEPS },
];
