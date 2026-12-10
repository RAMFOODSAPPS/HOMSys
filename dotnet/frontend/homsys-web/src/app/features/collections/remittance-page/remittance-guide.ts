import { GuideStep } from '../../../core/services/guide.service';

/** Key of the Remittance Advice guide (GuideService / api/guides). */
export const REMITTANCE_GUIDE = 'remittance-advice';

/** First-time guide of the Remittance Advice page (user 2026-12-09). Targets = the page's data-guide attributes;
 *  steps about CRs / lines show as a centred card on a new RA (nothing uploaded yet). */
export const REMITTANCE_GUIDE_STEPS: GuideStep[] = [
  { title: 'Welcome to Remittance Advice',
    text: 'A Remittance Advice (RA) records ONE chain payment (e.g. an SVI check) that pays several ORs. The chain sends one RA Excel per OR.\n\nHere you enter the payment, upload each RA Excel as a Collection Receipt (CR), fix the lines that don\'t match and submit. Once Finance verifies it, HOMSys writes one OR per CR into HOMS.\n\nUse Next / Back (or ← / →). Replay any time with the Guide button at the right end of the toolbar above the page.' },
  { target: 'ra-list', title: 'Remittance Advices',
    text: 'Every RA, newest first. Search by RA no., chain or OR no., filter by status with the chips, and use ↑ / ↓ to move between RAs. "+ New" starts a new one.' },
  { target: 'ra-payment', title: 'Payment',
    text: 'The chain\'s payment: chain name, payment mode, the check (bank, no., date) and the amount of the payment.\nDeposited into and Deposit date are required; the slip / transfer ref. no. is optional.\nClick "Create Remittance Advice" (or "Save payment") to keep it.' },
  { target: 'ra-crs', title: 'Collection receipts',
    text: 'One CR per RA Excel. Each CR card shows how many lines still need fixing, or "Ready".' },
  { target: 'ra-add', optional: true, title: 'Add a CR',
    text: 'Click + and choose the RA Excel. The OR no. and DCR no. fill in from the Excel (you can still change them), then "Upload & apply".\nThe Excel\'s chain, check no. and deposit account must match this RA.' },
  { target: 'ra-metrics', optional: true, title: 'CR totals',
    text: 'CR amount, what is applied to the invoices, the RA deductions (left open on the invoices, recorded with the OR) and what is still unapplied.' },
  { target: 'ra-filter', title: 'Needs review / Matched',
    text: 'Each line is checked against its invoice in HOMSys. "Needs review" lists the ones that don\'t match (gross, VAT excluded, customer, date, over balance…) — they block Submit.\nFix the RA Excel and Replace it. For a real exception, tick the line, pick a remark and "Escalate for adjustment" (CNC Manager → Finance Manager).' },
  { target: 'ra-lines', optional: true, title: 'The lines',
    text: 'One line per invoice block of the Excel. Variance = RA gross − system (0.00 = match); hover a flag for the reason. The Excel button next to the Check header exports the lines shown.' },
  { target: 'ra-head', title: 'Submit for verification',
    text: '"Not ready to submit" lists what is left — click an item to go to it. When every CR is ready and the CRs add up to the payment, click "Submit for verification". The Finance Verifier verifies it (or returns it to you); returns wait for their RFC before the OR goes to HOMS.' },
  { target: 'page-guide', title: 'Need it again?',
    text: 'Click Guide any time to replay this walkthrough.' },
];
