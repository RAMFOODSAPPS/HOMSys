import { GuideEntry, GuideStep } from '../services/guide.service';

/**
 * First-time guides of the Collections & PDC pages (user 2026-12-09: "add to all modules that guide"). The receipt page
 * (/collections) and Remittance Advice (/collections/remittance) keep their own step files. Targets = the pages'
 * `cl-…` data-guide attributes and the page toolbar's `toolbar-…` ones.
 */

const AGAIN: GuideStep = {
  target: 'page-guide', title: 'Need it again?',
  text: 'Click Guide (right end of the toolbar above the page) any time to replay this walkthrough.',
};

/** The page toolbar's Table / Reading pane switch (no data-guide of its own). */
const VIEW_SWITCH = '.view-switch';

const COLLECTIONS_LIST: GuideStep[] = [
  { title: 'Collections list',
    text: 'Every collection receipt in one list. Branch custodians see their own branches; Finance and CNC see all branches.\n\nFind a receipt, see where it is, and act on it from its preview.' },
  { target: 'cl-list-tabs', title: 'Document status',
    text: 'All collections, Draft, Returned, For verification, Verified and Voided. The number on each tab counts the receipts that match your filters.' },
  { target: 'cl-list-filters', title: 'Search and filters',
    text: 'Search by receipt no., customer or deposit ref., then narrow by branch, payment mode, payment status and receipt date. "Clear filters" resets them.' },
  { target: 'cl-list-attention', optional: true, title: 'Needs attention',
    text: 'Shows only receipts someone still has to act on:\n• still a Draft or Returned\n• money left unapplied (on-account)\n• a bounced check\n• a Service Invoice deduction without its scanned copy' },
  { target: 'cl-list-actions', optional: true, title: 'New, Export, Document types',
    text: '• + New collection opens a blank receipt (encoders).\n• Export saves the list shown to Excel.\n• Document types (Finance Manager) keeps the list of supporting document types.' },
  { selector: VIEW_SWITCH, optional: true, title: 'Table or Reading pane',
    text: 'Table: click a row to preview it, double-click to open the full receipt.\nReading pane: the list and the preview side by side. Use ↑ / ↓ to move between receipts.' },
  { target: 'cl-list-table', title: 'The receipts',
    text: 'Each row shows the amount, any unapplied amount, the deposit ref., the document status, the payment status (for a PDC: Immature, Matured, Succeeded or Bounced) and whether it is posted in HOMS.' },
  { target: 'cl-list-preview-actions', optional: true, title: 'Act on a receipt',
    text: 'The preview shows only the actions you are allowed to take: Submit for verification, Edit, Mark as verified, Return for correction, Void (a reason is needed), Approve / Reject bank match, View in PDC Monitor.\n↗ opens the full receipt page.' },
  { target: 'cl-list-progress', optional: true, title: 'Progress and next steps',
    text: 'Where the receipt is, from encoding to deposit, and the next step(s) to finish it.' },
  { target: 'cl-list-homs', optional: true, title: 'HOMS documents',
    text: 'The OR / PDC documents HOMSys writes into HOMS (FoxPro) once the receipt is verified, with the state of each.' },
  AGAIN,
];

const BANK_STATEMENT: GuideStep[] = [
  { title: 'Bank statements',
    text: 'The company bank accounts and their daily statements. Finance imports each account\'s statement from the bank portal; HOMSys then matches the credits to the branches\' deposits by itself.\n\nVerifiers can view; changes are for the Finance Manager.' },
  { target: 'cl-bank-accounts', title: 'Accounts',
    text: 'One card per account with statement lines: the unmatched count (or "All matched") and the date of the latest statement, flagged when it is more than 2 days old.\nClick a card to show only that account\'s lines; click it again for all.' },
  { target: 'cl-bank-balances', optional: true, title: 'Show balances',
    text: 'Balances are hidden until you click Show balances.' },
  { target: 'cl-bank-manage', optional: true, title: 'Bank accounts',
    text: 'Finance Manager: add or edit an account (bank code, account no., name, HOMS GL, the branches that deposit into it). An account can be deleted only while it has no deposits or statements.' },
  { target: 'toolbar-import', optional: true, title: 'Import a statement',
    text: 'Pick the account and choose the portal export as downloaded (.xls, .xlsx or .csv). Check the preview, tick that the balance (or totals) match the bank portal, then Import.\nRe-uploading the same day is fine: only lines not imported yet come in.' },
  { target: 'cl-bank-filters', title: 'Account and dates',
    text: 'Pick one account or all, and a transaction-date range.' },
  { target: 'cl-bank-tabs', optional: true, title: 'Which lines',
    text: 'All lines, Unmatched credits, Matched, Credits or Debits.' },
  { target: 'cl-bank-search', optional: true, title: 'Search',
    text: 'Find a line by its description or reference.' },
  { target: 'cl-bank-lines', title: 'Deposit slip column',
    text: '• Green: matched to a branch deposit.\n• Pending: an automatic match waiting for the Finance Verifier\'s approval.\n• Unmatched: no deposit found yet.\nThe Finance Manager can Match a credit to an open deposit of the same amount, or Unmatch it (its collections go back to Collected).' },
  { target: 'toolbar-export', optional: true, title: 'Export',
    text: 'Save the lines shown as PDF, Excel or CSV.' },
  AGAIN,
];

const RA_ADJUSTMENTS: GuideStep[] = [
  { title: 'For adjustment',
    text: 'Remittance Advice lines the Custodian Verifier escalated to be paid even though they don\'t match their invoice.\n\nThe CNC Manager approves first, then the Finance Manager. The final approval accepts the lines on their CR.' },
  { target: 'cl-raj-stages', title: 'Stages',
    text: 'Waiting (still open), For CNC Manager, For Finance Manager, Approved, Rejected or All.' },
  { target: 'cl-raj-table', title: 'The requests',
    text: 'Each request shows its RA and CR, the escalated lines (invoice, customer, net, the reason picked and what didn\'t match), Net vs Expected, the stage, who asked and the approvals so far.' },
  { selector: '.raj .lnk', optional: true, title: 'Open the RA',
    text: 'Click "RA # · chain" to open the Remittance Advice on that CR and look at the lines in full.' },
  { selector: '.raj td.nw .pdcm-btn', optional: true, title: 'Approve or Reject',
    text: 'The buttons show only when it is your stage. Approve (comment optional) or Reject (reason required).\n• Final approval: each line is applied at most its Expected amount; the rest stays unapplied on the CR.\n• Reject: the lines go back to Needs review on the RA.' },
  AGAIN,
];

const COLLECTIONS_VERIFY: GuideStep[] = [
  { title: 'Verification Queue',
    text: 'The Finance Verifier\'s desk: check each submitted receipt against its soft copy, then Verify it or return it to the branch.\n\nA verified receipt is queued for posting in HOMS.' },
  { target: 'cl-vq-tabs', title: 'Queue tabs',
    text: 'For verification (what is waiting for you), Returned, Verified or All, with counts.' },
  { target: 'cl-vq-filters', title: 'Branch, dates, search',
    text: 'Narrow the queue by branch and receipt date, or search a receipt no. or customer.' },
  { target: 'cl-vq-list', title: 'The queue',
    text: 'Bank transfers first, then PDCs, then checks and cash; oldest submission first. "Waiting" turns red after 3 days.\nA Remittance Advice row (RA # · chain) opens the RA page, where it is verified or returned as a whole.\nJ / K move down / up the queue.' },
  { target: 'cl-vq-invoices', optional: true, title: 'Applied to invoices',
    text: 'Click an invoice to see its total, RFC, applied amount, balance and deductions. A return marked "awaiting RFC" holds the OR until its RFC is linked.' },
  { target: 'cl-vq-checklist', optional: true, title: 'Check against the receipt',
    text: 'Compare each item with the soft copy and tick it: receipt, customer, amount, check, deposit, allocation, attachment. Verify turns on once every item is ticked.' },
  { target: 'cl-vq-deposit', optional: true, title: 'Enter the deposit',
    text: 'A matured PDC the branch left undeposited: pick the account it went into, the deposit date and (optional) the slip ref. no., then Save deposit.' },
  { target: 'cl-vq-bank', optional: true, title: 'Bank match',
    text: 'The deposit was found on the bank statement. Verifying approves the match (a PDC deposited after verification is confirmed by the CNC Verifier on the PDC Monitor). "View in bank statement" shows that day\'s lines.' },
  { target: 'cl-vq-actions', optional: true, title: 'Verify or Return',
    text: 'Verify, or Return to branch with a reason and/or a note, then Confirm return. The next receipt opens by itself.\nYou can\'t verify a receipt you encoded. A bank match found after verification shows Approve / Reject bank match instead.' },
  { target: 'cl-vq-preview', optional: true, title: 'Soft copy',
    text: 'The attached file. Pick another file below it; zoom, rotate, or drag the image to scroll. × hides the preview. The Bank statement tab shows the matched credit.' },
  AGAIN,
];

const PDC_MONITOR: GuideStep[] = [
  { title: 'PDC Monitor',
    text: 'Every post-dated check (PR / AR), from the custodian\'s hands to cleared funds. Each check shows the next step and, when it is yours, a button to take it.\n\nWhat you can do depends on your role (branch custodian, CNC, Finance).' },
  { target: 'cl-pdc-stages', title: 'Four stages',
    text: '• On hand: with the custodian, matured or maturing\n• In deposit: being confirmed, matched and tagged\n• Cleared: funds received\n• Exceptions: bounced checks through LOD and legal\nThe red badge counts the checks that need your action.' },
  { target: 'cl-pdc-status', title: 'Status in the stage',
    text: 'Each stage splits into statuses, e.g. For claim (matured), Upcoming, To confirm (CNC), Deposited, awaiting tag, Bounced — LOD to issue.' },
  { target: 'cl-pdc-today', optional: true, title: "Today's deposits",
    text: 'Jumps to On hand › For claim (matured): the checks due for deposit. Export beside it saves the list to Excel.' },
  { target: 'cl-pdc-filters', title: 'Search and filters',
    text: 'Search a customer, receipt or check no., or filter by customer, branch and drawee bank. Picking a customer shows their totals per stage at the top.' },
  { target: 'cl-pdc-action-only', optional: true, title: 'Needs action only',
    text: 'Shows only the checks you can act on now.' },
  { target: 'cl-pdc-window', optional: true, title: 'Upcoming window',
    text: 'On hand only: checks maturing within these days are "Upcoming"; later ones are "Not yet due".' },
  { target: 'cl-pdc-list', title: 'Next step',
    text: 'The last column is a button when the step is yours: Deposit, Confirm, Tag outcome, Review, Issue LOD, Record receipt, Endorse to legal. Otherwise it says what the check is waiting for.\nClick a row to preview the check.' },
  { selector: VIEW_SWITCH, optional: true, title: 'Table or Reading pane',
    text: 'Switch between a table and a list with the preview beside it. ↑ / ↓ move between checks.' },
  { target: 'cl-pdc-preview-actions', optional: true, title: 'The check preview',
    text: 'The main step and Customer\'s PDCs, then the progress, check details and history. More steps sit under the details (Change tag, Edit deposit, Bounced follow-up, Print LOD). ↗ opens the receipt.' },
  { title: 'Bounced checks',
    text: 'Tagged Bounced, a check moves to Exceptions:\n1. Issue the Letter of Dishonor (LOD)\n2. Record when the customer received it (attach the signed copy)\n3. Settle it with the customer\'s new verified CR for the full amount\n4. Still unsettled after the deadline: endorse to legal' },
  AGAIN,
];

const PDC_RFC_FOLLOW_UP: GuideStep[] = [
  { title: 'Returns awaiting RFC',
    text: 'A receipt with a "Return from customer" deduction goes to HOMS only when every return on it is linked to its RFC posted in HOMS A/R.\n\nThe CNC Verifier follows these up here.' },
  { target: 'cl-rfc-table', title: 'The returns',
    text: 'Each row: the receipt (click to open it), customer, invoice, return amount, days waiting, the HOMS posting state, and the RFCs found on that invoice in HOMS A/R. A different amount shows in orange; an RFC already taken by another return is struck through.\n"None posted yet" = nothing to link until the RFC is posted in HOMS.' },
  { selector: '.rfu td.r .pdcm-btn', optional: true, title: 'Link the RFC',
    text: 'Pick the RFC for this return (a single same-amount one is pre-selected). Once every return on the receipt has its RFC, its OR / RPDC goes to HOMS. A difference in amount stays as it is.' },
  { target: 'cl-rfc-recheck', title: 'Re-check RFCs',
    text: 'Links every return that has exactly one free RFC of the same amount. HOMSys also does this by itself after each HOMS A/R update.' },
  { target: 'cl-rfc-linked', title: 'Recently linked',
    text: 'Tick to also list the returns linked in the last 30 days, with who linked them and when.' },
  AGAIN,
];

export const COLLECTIONS_GUIDES: GuideEntry[] = [
  { route: '/collections/list', key: 'collections-list', steps: COLLECTIONS_LIST },
  { route: '/collections/bank', key: 'bank-statement', steps: BANK_STATEMENT },
  { route: '/collections/ra-adjustments', key: 'ra-adjustments', steps: RA_ADJUSTMENTS },
  { route: '/collections/verify', key: 'collections-verify', steps: COLLECTIONS_VERIFY },
  { route: '/pdc', key: 'pdc-monitor', steps: PDC_MONITOR },
  { route: '/pdc/rfc-follow-up', key: 'pdc-rfc-follow-up', steps: PDC_RFC_FOLLOW_UP },
];
