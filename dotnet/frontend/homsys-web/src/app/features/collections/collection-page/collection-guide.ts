import { GuideStep } from '../../../core/services/guide.service';

/** Key of the Collections receipt guide (GuideService / api/guides). */
export const COLLECTION_GUIDE = 'collection-entry';

/** First-time guide of the Collections receipt page (user 2026-12-09). Targets = the page's data-guide attributes. */
export const COLLECTION_GUIDE_STEPS: GuideStep[] = [
  { title: 'Welcome to Collections',
    text: 'This short guide shows how to encode a customer payment, from the receipt to the invoices it pays.\n\nUse Next / Back (or the arrow keys). You can replay it any time with the Guide button at the right end of the toolbar above the page.' },
  { target: 'col-receipt-type', title: 'Receipt type',
    text: 'Pick the receipt you issued:\n• CR — Collection Receipt (cash, check or bank transfer already received)\n• PR / AR — Provisional / Acknowledgement Receipt for a post-dated check (PDC).' },
  { target: 'col-receipt-no', title: 'Receipt no. and date',
    text: 'Type the receipt number and date exactly as printed on the receipt.' },
  { target: 'col-mode', title: 'Payment mode',
    text: 'How the customer paid: bank transfer / direct deposit or check. A PR / AR is always a post-dated check.' },
  { target: 'col-branch', title: 'Branch and DCR no.',
    text: 'Pick the branch that collected the payment, then type the DCR no. — it is required before you can save.' },
  { target: 'col-check', optional: true, title: 'Check details',
    text: 'For a check: the drawee bank, check no., check date and the amount on the check.' },
  { target: 'col-deposit', optional: true, title: 'Deposit / depository bank',
    text: 'Pick the company bank account the money went into and the deposit date. The slip / transfer ref. no. is optional.\nFor a PDC, pick the depository bank now; the deposit date comes later, once the check is deposited.' },
  { target: 'col-amount', optional: true, title: 'Amount received',
    text: 'The total amount the customer paid on this receipt.' },
  { target: 'col-fetch', optional: true, title: 'Add the invoices it pays',
    text: 'Type an invoice no. — it is found by itself (or press Fetch). Check the customer and open balance shown, then click Add. Repeat for every invoice on the receipt.\nThe Customer field fills in from the first invoice.' },
  { target: 'col-invoices', title: 'Applied to invoices',
    text: 'Each invoice shows its open balance and the amount applied. Use "Add deduction" for EWT, discounts, returns and the like.\nTick "Multiple customer payment" only when one payment covers invoices of several customers (e.g. a chain paying for its branches).' },
  { target: 'col-allocation', title: 'Allocation',
    text: 'Received − Applied − Deductions. When it says "Fully allocated" everything is applied; anything left stays on-account. Applying more than received is not allowed.' },
  { target: 'col-docs', title: 'Supporting documents',
    text: 'Attach the scanned receipt, the check or deposit slip, and the 2307 for EWT (PDF, JPG or PNG). On a new receipt the files upload right after the first Save.' },
  { target: 'toolbar-save', optional: true, title: 'Save, then submit',
    text: 'Save keeps the receipt as a Draft — you can still change it. When it is complete, click "Submit for verification" (top of the page) so Finance can verify it. Once verified, HOMSys writes the OR / PDC documents into HOMS by itself.' },
  { target: 'page-guide', title: 'Need it again?',
    text: 'Click Guide any time to replay this walkthrough. That\'s it — you\'re ready to encode your first collection.' },
];
