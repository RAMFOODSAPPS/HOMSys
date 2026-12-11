/** Collections (branch payments applied to EOD-mirrored posted invoices). Dates are 'yyyy-MM-dd'. */

export type ReceiptType = 'CR' | 'PR' | 'AR';
/** Accepted: CR = BankTransfer (bank transfer / direct deposit), PR/AR = PostDatedCheck (user 2026-10-07).
 *  Cash and Check stay in the type only for rows saved before that. */
export type PaymentMode = 'Cash' | 'Check' | 'PostDatedCheck' | 'BankTransfer';
/** RfcBoRtv: returns / bad orders / RTV a chain deducts on its Remittance Advice (RA CRs only). */
export type DeductionType = 'Ewt2307' | 'Discount' | 'Penalty' | 'Other' | 'RfcBoRtv' | 'DisplayAllowance' | 'ServiceInvoice';

export interface CollectionSiteDto { id: number; code: string; name: string; }

export interface OpenInvoiceDto {
  id: number; docNo: number; docDate: string; custKey: string; custName: string; term: number; poNum: string | null;
  total: number; rfcTotal: number; paid: number; balance: number;
  /** HOMS's own balance (AROF4HO DOCBAL): also counts ORs posted in HOMS outside HOMSys; null = unknown. */
  homsBalance?: number | null;
  /** RFCs posted on it in HOMS A/R that no receipt has taken: pre-encoded as "Return from customer" rows (user 2026-11-24). */
  freeRfcs?: RfcCandidateDto[] | null;
}

/** bankAccountId = company account deposited into; bank is its label (set by the server). */
export interface DepositInfoDto { bankAccountId: number | null; bank?: string | null; slipRefNo: string; depositDate: string; }

export const BANK_CODES = ['BDO', 'BPI', 'MBTC', 'PBCOM', 'CBC', 'SBC', 'LBP'];

export interface BankAccountDto {
  id: number; bankCode: string; accountNo: string; accountName: string; label: string; isActive: boolean;
  siteIds: number[]; asOfDate: string | null; lastUploadAt: string | null;
  /** Running balance after the latest statement line (null if the bank's export has none). */
  balance: number | null; lineCount: number; unmatchedCount: number;
  /** HOMS cash-in-bank GL account (BANKS4W); synced = maintained from BANKS4W (name / GL read-only; the number can be corrected). */
  homsAcctNo: number | null; bankAbbr: string | null; synced: boolean;
  /** BANKS4W's number (what HOMS writes in DEPBANK); differs from accountNo when it was corrected in HOMSys. */
  homsBankAc: string | null;
  /** No deposits and no statement uploads: it can be deleted. */
  canDelete: boolean;
}
/** Import preview: read from the file, nothing saved. Opening/Closing from the bank's running balances. */
export interface BankUploadPreviewDto {
  accountLabel: string; fileName: string; fromDate: string; toDate: string; lineCount: number; newLineCount: number;
  creditCount: number; credits: number; debitCount: number; debits: number;
  hasBalance: boolean; balancesAddUp: boolean; order: string | null; opening: number | null; closing: number | null; currentBalance: number | null;
}
export interface BankAccountOptionDto { id: number; label: string; accountName: string; }
export interface BankAsOfDto { asOfDate: string | null; lastUploadAt: string | null; accounts: BankAccountDto[]; }
export interface BankStatementUploadDto {
  id: number; bankAccountId: number; accountLabel: string; fileName: string; asOfDate: string | null;
  lineCount: number; newLineCount: number; uploadedAt: string; uploadedBy: string;
}
export interface BankStatementLineDto {
  id: number; bankAccountId: number; accountLabel: string; txnDate: string; valueDate: string | null; txnTime: string | null;
  description: string; reference: string | null; bankBranch: string | null; checkNo: string | null;
  debit: number; credit: number; balance: number | null;
  matchedDepositBatchId: number | null; matchedSlip: string | null; matchedSiteCode: string | null;
  matchMethod: string | null; matchedAt: string | null; matchedBy: string | null;
  /** false on a matched line = automatic match awaiting the Finance Verifier. */
  matchConfirmed: boolean;
}
export interface DepositCandidateDto {
  id: number; siteCode: string; bank: string; slipRefNo: string; depositDate: string; totalAmount: number;
  collectionCount: number; amountMatches: boolean;
}

export interface SaveCollectionDto {
  siteId: number;
  receiptType: ReceiptType;
  receiptNo: string;
  receiptDate: string;
  custKey: string;
  paymentMode: PaymentMode;
  amount: number;
  bank: string | null;
  checkNo: string | null;
  checkDate: string | null;
  deposit: DepositInfoDto | null;
  /** PDC: the account it will be deposited into (required); deposit = once it is actually deposited. */
  depositoryAccountId?: number | null;
  remarks: string | null;
  invoices: { postedInvoiceId: number; amountApplied: number }[];
  /** with2307 / acctNo: EWT only — "2307 att." and the HOMS GL of its CEWT line (10507 with the 2307, else 10508). */
  /** description: what an "Other" is (required for Other). attachmentId: a Service Invoice's scanned copy (one of the collection's files). */
  deductions: { postedInvoiceId: number; type: DeductionType; amount: number; reference: string | null; with2307: boolean; acctNo: number | null;
    description?: string | null; attachmentId?: number | null; reason?: string | null;
    /** A return pre-encoded from the RFC already posted on the invoice (its amount comes from HOMS A/R). */
    rfcNo?: number | null }[];
  /** Chain account paying several customers' invoices on this one receipt (e.g. SM). */
  multiCustomer?: boolean;
  /** HOMS DCRNO; required. */
  dcrNo: number | null;
}

export interface CollectionListItemDto {
  id: number; siteId: number; siteCode: string; receiptType: ReceiptType; receiptNo: string; receiptDate: string;
  custKey: string; custName: string; paymentMode: PaymentMode; amount: number; unappliedAmount: number; invoiceCount: number;
  paymentStatus: string; verificationStatus: string; pdcState: string | null; checkDate: string | null;
  depositSlipRef: string | null; createdBy: string; createdAt: string; submittedAt: string | null; postedInBms: boolean;
  /** Found = matched to a bank credit, awaiting the verifier; Approved = verifier approved it. */
  bankMatch: 'Found' | 'Approved' | null;
  /** Writing into the HOMS ARCHIVES files. */
  homs: 'Queued' | 'Posted' | 'Held' | 'Failed' | null;
  /** Part of a Remittance Advice: submitted / verified / returned with it. */
  remittanceId: number | null;
  /** Service Invoice deductions still without their scanned copy (not in HOMS's ordeduc2 yet). */
  missingSiDocs: number;
}

/** The BMS posted OR (OH03/OD03 mirror) a collection was found in. */
export interface BmsPostingDto {
  docNo: number; docDate: string | null; posted: string | null; received: number; ewt: number; arApplied: number;
  bounced: boolean; linkMethod: string;
}

export interface CollectionInvoiceDto {
  postedInvoiceId: number; docNo: number; docDate: string; custKey: string; custName: string;
  total: number; rfcTotal: number; amountApplied: number; balance: number; availableBalance: number;
}

export interface CollectionDto {
  id: number; collectionKey: string; siteId: number; siteCode: string; siteName: string;
  receiptType: ReceiptType; receiptNo: string; receiptDate: string; custKey: string; custName: string;
  paymentMode: PaymentMode; amount: number; unappliedAmount: number;
  bank: string | null; checkNo: string | null; checkDate: string | null; deposit: DepositInfoDto | null; depositMatched: boolean;
  paymentStatus: string; verificationStatus: string; pdcState: string | null; pdcOutcome: string | null;
  pdcOutcomeDate: string | null; pdcOutcomeReason: string | null; pdcOutcomeBy: string | null;
  returnReason: string | null; voidReason: string | null; remarks: string | null;
  createdBy: string; createdAt: string; submittedAt: string | null; verifiedAt: string | null; verifiedBy: string | null;
  canEdit: boolean; canSubmit: boolean; canVoid: boolean; canRecordDeposit: boolean; canVerify: boolean;
  invoices: CollectionInvoiceDto[];
  /** homsSentAt: when its row went into HOMS's ordeduc2 (never for EWT, an OR line). */
  deductions: { id: number; postedInvoiceId: number; docNo: number; type: DeductionType; amount: number; reference: string | null;
    with2307: boolean; acctNo: number | null; description: string | null; attachmentId: number | null; homsSentAt: string | null;
    reason: string | null;
    /** "Return from customer": the RFC it's linked to (its OR / RPDC waits until every return has one). */
    isReturn: boolean; rfcNo: number | null; rfcLinkedAt: string | null; rfcLinkedBy: string | null }[];
  attachments: CollectionAttachmentDto[];
  history: CollectionHistoryDto[];
  bms: BmsPostingDto | null;
  multiCustomer: boolean;
  /** The bank credit the slip is matched to; confirmed = approved by a verifier (depositMatched is true only then). */
  bankLine: MatchedLineDto | null;
  canConfirmMatch: boolean;
  /** What a draft still lacks before it can be submitted (empty = complete). */
  missing: string[];
  /** Documents written (or queued) into the HOMS ARCHIVES files: OR (CR), RPDC (PDC), JV (matured PDC). */
  homsPostings: HomsPostingDto[];
  canRetryHoms: boolean;
  /** RA CR: its Remittance Advice and HOMS desk (32 Luzon / 31 VisMin). DCR no.: typed on every receipt (HOMS DCRNO). */
  remittanceId: number | null; homsDeptCode: number | null; dcrNo: number | null;
  /** PDC pulled out / replaced before deposit: its RPDC is cancelled in HOMS, then the PDC is voided. */
  canPulloutPdc: boolean;
  pdcPullout: string | null; pdcPulloutReason: string | null;
  pdcPulloutRequestedAt: string | null; pdcPulloutRequestedBy: string | null;
  /** Service Invoice deductions without their scanned copy; canUpdateDocs = may upload them ("Update supporting documents"). */
  missingSiDocs: number; canUpdateDocs: boolean;
  /** PDC: the account it will be deposited into, named at encoding. */
  depositoryAccountId: number | null; depositoryBank: string | null;
  /** The encoder's full name (createdBy is the username) and assigned branch(es). */
  createdByName: string | null; createdByBranch: string | null;
  /** PDC deposited before verification: the Finance Verifier approves its bank match (verifying); else the CNC Verifier. */
  pdcMatchByFinance: boolean;
  /** username → full name of everyone in its history (the tracker shows names). */
  userNames?: Record<string, string> | null;
}

// ── Remittance Advice (NKA chains) ──────────────────────────────────────────

export interface SaveRemittanceDto {
  chainName: string | null; paymentMode: 'Check' | 'BankTransfer'; bank: string | null; checkNo: string | null; checkDate: string | null;
  checkAmount: number; deposit: DepositInfoDto | null; remarks: string | null;
}

export interface RemittanceListItemDto {
  id: number; chainName: string; paymentMode: PaymentMode; checkNo: string | null; checkDate: string | null; checkAmount: number;
  crCount: number; crTotal: number; receiptNos: string; openFlags: number; verificationStatus: string;
  depositSlipRef: string | null; bankMatch: 'Found' | 'Approved' | null; homs: 'Queued' | 'Posted' | 'Held' | 'Failed' | null;
  createdBy: string; createdAt: string; submittedAt: string | null;
}

/** Every flag but RfcDiff means the line doesn't match its invoice and blocks submit: correct the RA Excel and upload it again.
 *  RfcDiff (the chain's returns vs the RFCs posted in HOMS A/R) doesn't block (2026-11-26): the line is applied and its
 *  returns wait for their RFC — the OR is held from HOMS until the CNC Verifier links each one (or it links itself). */
export type RemittanceFlag = 'Fetching' | 'NotFound' | 'GrossDiff' | 'VatExcluded' | 'CustDiff' | 'DateDiff' | 'RfcDiff' | 'OverBalance' | 'NetMismatch' | 'Duplicate'
  | 'BirNotFound' | 'BirAmbiguous';
export const FLAG_LABELS: Record<RemittanceFlag, string> = {
  Fetching: 'Fetching from HO', NotFound: 'Not found in BMS', GrossDiff: 'Gross differs', VatExcluded: 'VAT excluded?', CustDiff: 'Customer differs',
  DateDiff: 'Date differs', RfcDiff: 'RFC in BMS ≠ Excel', OverBalance: 'Over balance', NetMismatch: 'Net ≠ gross − deductions', Duplicate: 'Listed twice',
  BirNotFound: 'BIR series not found', BirAmbiguous: 'BIR series: several invoices',
};

export interface RemittanceLineDto {
  id: number; rowNo: number; docNo: number; whseNo: number; siteCode: string | null; custKey: string; docDate: string | null; birSeries: string | null;
  gross: number; cewt: number; rfcBoRtv: number; other: number; net: number;
  /** ref: "RFC 87001234" / "RTV …" / "DEAL 123"; rfcLinked: the return's RFC is linked (its OR isn't held for it). */
  deductions: { type: DeductionType; amount: number; remark: string | null; dealCode: number | null; ref: string | null; rfcLinked: number | null }[];
  postedInvoiceId: number | null; systemTotal: number | null; systemRfc: number | null;
  systemCustKey: string | null; systemCustName: string | null; systemDocDate: string | null;
  flags: RemittanceFlag[]; applied: boolean;
  /** What this CR may still apply: total + posted RFCs − other live receipts; appliedElsewhere names those receipts. */
  openBalance: number | null; appliedElsewhere: string | null;
  /** RFCs posted in BMS against the invoice (rfcNo 0 = number not synced yet). */
  rfcs: { rfcNo: number; rfcDate: string | null; amount: number }[] | null;
  /** The invoice no. was looked up from the BIR series (Puregold); exVat = the gross is the invoice without VAT. */
  docNoFromBir: boolean; exVat: boolean;
  /** "With TTC" = T: the CEWIT goes on the OR (DR 10507, A/R credited net + CEWIT). */
  ttc: boolean;
  /** "Escalate for adjustment": 'Pending' while its request waits, 'Approved' once accepted (applied anyway);
   *  adjustRemark = a remark code; acceptedAmount = what an accepted line applies (min(Net, Expected amt.)). */
  adjustStatus: 'Pending' | 'Approved' | null; adjustRemark: string | null; adjustmentId: number | null; acceptedAmount: number | null;
}

export type RemittanceAdjustmentStatus = 'ForCnc' | 'ForFinance' | 'Approved' | 'Rejected' | 'Cancelled';
export const ADJUST_STATUS_LABELS: Record<RemittanceAdjustmentStatus, string> = {
  ForCnc: 'For CNC Manager', ForFinance: 'For Finance Manager', Approved: 'Approved', Rejected: 'Rejected', Cancelled: 'Cancelled',
};
/** The encoder's reasons for accepting a line (user 2026-12-03); the server holds the same list. */
export const ADJUST_REMARKS: { code: string; label: string }[] = [
  { code: 'OVERPAYMENT', label: 'Overpayment – on-account' },
  { code: 'NEXT_RA', label: 'Chain to deduct in next RA' },
  { code: 'WRONG_INVOICE', label: 'RFC on wrong invoice' },
  { code: 'RFC_NOT_ISSUED', label: 'RFC/RTV not yet issued' },
];
export const adjustRemarkLabel = (code: string | null | undefined) => ADJUST_REMARKS.find(r => r.code === code)?.label ?? code ?? '';

export interface RemittanceAdjustmentLineDto {
  lineId: number | null; rowNo: number; docNo: number; custKey: string; custName: string | null; flags: RemittanceFlag[];
  net: number; openBalance: number | null; expected: number | null; remark: string; remarkLabel: string;
}

/** A request of ticked lines: CNC Manager → Finance Manager. can*: what the signed-in user may do now. */
export interface RemittanceAdjustmentDto {
  id: number; remittanceId: number; collectionId: number; receiptNo: string; chainName: string;
  status: RemittanceAdjustmentStatus; note: string | null;
  requestedBy: string; requestedAt: string; cncBy: string | null; cncAt: string | null; cncComment: string | null;
  financeBy: string | null; financeAt: string | null; financeComment: string | null;
  closedBy: string | null; closedAt: string | null; closeReason: string | null;
  net: number; expected: number; lines: RemittanceAdjustmentLineDto[];
  canApproveCnc: boolean; canApproveFinance: boolean; canReject: boolean; canCancel: boolean;
}

/** kind: what the file is (see ATTACHMENT_KINDS); note: a short label. */
export interface CollectionAttachmentDto {
  id: number; fileName: string; contentType: string; size: number; uploadedAt: string; uploadedBy: string; kind: string; note: string | null;
  /** The stored file is gone (live server kept files on a temporary disk until 2026-12-11); canReupload = "Upload again". */
  missing?: boolean; canReupload?: boolean;
}

/** What an uploaded file is: the maintained list of supporting-document types (Finance Manager, user 2026-11-23).
 * receiptTypes: offered only for these (empty = all) — the receipt's own copy shows only for its receipt type.
 * code is what a file stores; 'Unspecified' = uploaded before types existed. */
export interface CollectionDocumentKindDto {
  id: number; code: string; label: string; receiptTypes: string[];
  sortOrder: number; isActive: boolean; isSystem: boolean; inUse: number;
}
export interface SaveDocumentKindDto { label: string; receiptTypes: string[]; sortOrder: number; isActive: boolean; }
export const documentKindLabel = (kinds: CollectionDocumentKindDto[], k: string | null | undefined) =>
  kinds.find(x => x.code === k)?.label ?? (k === 'Unspecified' || !k ? 'Unspecified' : k);

export interface RemittanceCrDto {
  id: number; receiptNo: string; dcrNo: number | null; receiptDate: string; desk: number | null; deskLabel: string | null; amount: number;
  applied: number; deductions: number; unapplied: number; verificationStatus: string; paymentStatus: string;
  excelFile: CollectionAttachmentDto | null; attachments: CollectionAttachmentDto[]; lines: RemittanceLineDto[];
  missing: string[]; homsPostings: HomsPostingDto[];
  /** The request waiting for approval (one per CR), every request (latest first), and what accepted lines leave unapplied. */
  openAdjustment: RemittanceAdjustmentDto | null; adjustments: RemittanceAdjustmentDto[]; excess: number;
}

export interface RemittanceDto {
  id: number; siteId: number; siteCode: string; chainName: string; paymentMode: 'Check' | 'BankTransfer';
  bank: string | null; checkNo: string | null; checkDate: string | null; checkAmount: number;
  deposit: DepositInfoDto | null; bankLine: MatchedLineDto | null; verificationStatus: string;
  returnReason: string | null; voidReason: string | null; remarks: string | null;
  createdBy: string; createdAt: string; submittedAt: string | null; verifiedAt: string | null; verifiedBy: string | null;
  crTotal: number; crs: RemittanceCrDto[]; history: CollectionHistoryDto[]; missing: string[];
  canEdit: boolean; canSubmit: boolean; canVerify: boolean; canVoid: boolean;
}

export interface HomsPostingDto {
  id: number; kind: 'OR' | 'RPDC' | 'JV' | 'DEDUCTIONS' | 'RPDC-CANCEL' | 'REGISTER'; status: 'Pending' | 'Processing' | 'Done' | 'Held' | 'Failed' | 'Cancelled';
  docNo: number | null; file: string | null; message: string | null; createdAt: string; completedAt: string | null;
}

export interface MatchedLineDto {
  id: number; account: string; txnDate: string; credit: number; reference: string | null; description: string;
  method: string | null; confirmed: boolean; confirmedBy: string | null;
}

export interface InvoiceSyncRequestStatusDto {
  id: number; siteId: number; status: 'Pending' | 'Processing' | 'Done' | 'Failed';
  requestedAt: string; completedAt: string | null; message: string | null;
  items: { invoiceNo: number; invoiceDate: string; found: boolean | null }[];
}

/** PDC module row. state: Immature | Matured | Deposited | Succeeded | Bounced. */
export interface PdcItemDto {
  id: number; siteId: number; siteCode: string; receiptType: ReceiptType; receiptNo: string; receiptDate: string;
  custKey: string; custName: string; bank: string | null; checkNo: string | null; checkDate: string;
  daysToMaturity: number; amount: number; state: string; nearMaturity: boolean; verificationStatus: string;
  depositBank: string | null; depositSlipRef: string | null; depositDate: string | null;
  outcome: string | null; outcomeDate: string | null; outcomeReason: string | null; outcomeBy: string | null; canTag: boolean;
  bmsDocNo: number | null; bmsBounced: boolean;
  /** The bank credit the deposit is matched to; confirmed = the CNC Verifier confirmed it (JV posted). */
  bankLine: MatchedLineDto | null; depositBy: string | null;
  canConfirmMatch: boolean; canRecordDeposit: boolean;
  /** Bounced PDCs only: Letter of Dishonor -> settled by a new CR, or endorsed for legal action. */
  dishonor: PdcDishonorDto | null;
  /** The account named at encoding (pre-fills the deposit). */
  depositoryAccountId: number | null; depositoryBank: string | null;
}

/** One posted invoice's payment history; counts = false for voided receipts and bounced PDCs. */
export interface InvoiceHistoryDto {
  id: number; docNo: number; docDate: string; siteCode: string; custKey: string; custName: string; poNum: string | null; term: number;
  total: number; rfcTotal: number; rfcs: number[]; payments: InvoicePaymentDto[]; paid: number; openBalance: number;
}
export interface InvoicePaymentDto {
  collectionId: number; siteCode: string; receiptType: string; receiptNo: string; receiptDate: string; paymentMode: string;
  checkNo: string | null; checkDate: string | null; verificationStatus: string; pdcState: string | null; createdBy: string;
  applied: number; deductions: number; deductionLines: { type: string; amount: number; reference: string | null }[];
  counts: boolean; notCountedReason: string | null;
  /** Deposited = matched to the bank statement. */
  paymentStatus: string;
}

export interface CollectionHistoryDto {
  action: string; fromStatus: string | null; toStatus: string | null; reason: string | null; at: string; by: string;
}

export type DishonorState = 'For LOD' | 'LOD Issued' | 'Awaiting Settlement' | 'Overdue' | 'For Legal Action' | 'Settled';

export interface PdcDishonorDto {
  state: DishonorState; canFollowUp: boolean;
  lodIssuedDate: string | null; lodIssuedBy: string | null; lodSettleDays: number | null;
  lodReceivedDate: string | null; lodCopyAttachmentId: number | null; lodDueDate: string | null;
  settledByCollectionId: number | null; settledByReceipt: string | null; settledReceiptDate: string | null; settledBy: string | null;
  legalEndorsedDate: string | null; legalEndorsedBy: string | null; legalRemarks: string | null;
  /** In-house legal | External counsel. */
  legalEndorsedTo: string | null;
}

export interface SettlementCandidateDto {
  id: number; siteCode: string; receiptType: string; receiptNo: string; receiptDate: string; paymentMode: string; amount: number;
}

export interface LodLetterDto {
  companyName: string; companyAddress: string; companyPhone: string; siteName: string; siteAddress: string;
  custKey: string; custName: string; custAddress1: string | null; custAddress2: string | null;
  receiptType: string; receiptNo: string; bank: string | null; checkNo: string | null; checkDate: string; amount: number;
  depositDate: string | null; bouncedDate: string; bounceReason: string | null;
  issuedDate: string; issuedBy: string; settleDays: number;
}

export const RECEIPT_TYPES: { label: string; value: ReceiptType }[] = [
  { label: 'CR — Collection Receipt', value: 'CR' },
  { label: 'PR — Provisional Receipt (PDC)', value: 'PR' },
  { label: 'AR — Acknowledgement Receipt (PDC)', value: 'AR' },
];

export const PAYMENT_MODES: { label: string; value: PaymentMode }[] = [
  { label: 'Bank transfer / direct deposit', value: 'BankTransfer' },
  { label: 'Cheque', value: 'Check' },
  { label: 'Post-dated check', value: 'PostDatedCheck' },
];

/** HOMS GL of an EWT's CEWT line: 10507 PREPAID CEWIT - WITH CERTIFICATE, 10508 RECEIVABLE DUE TO TAX WITHHELD W/O. */
export const EWT_ACCT_WITH_2307 = 10507;
export const EWT_ACCT_WITHOUT_2307 = 10508;
export const ewtAccount = (with2307: boolean) => with2307 ? EWT_ACCT_WITH_2307 : EWT_ACCT_WITHOUT_2307;

export const DEDUCTION_TYPES: { label: string; value: DeductionType }[] = [
  { label: 'EWT (2307)', value: 'Ewt2307' },
  { label: 'Discount', value: 'Discount' },
  { label: 'Penalty', value: 'Penalty' },
  { label: 'RFC/BO/RTV', value: 'RfcBoRtv' },
  { label: 'Display Allowance', value: 'DisplayAllowance' },
  { label: 'Service Invoice', value: 'ServiceInvoice' },
  { label: 'Other', value: 'Other' },
];

/** Finance's deduction selections (user 2026-11-21), same codes as the server's DeductionReasons: each sets the type and
 *  HOMS's ordeduc2 deduction code (shown as `homs`). EWT (2307) stays an OR line (2307 att. → 10507 / 10508). */
export interface DeductionReason { value: string; label: string; type: DeductionType; homs: string; }
export const DEDUCTION_REASONS: DeductionReason[] = [
  { value: 'EWT', label: 'EWT (2307)', type: 'Ewt2307', homs: 'CEWIT (OR line)' },
  { value: 'RETURN_CUSTOMER', label: 'Return from customer (RUD/RSR/RFC)', type: 'RfcBoRtv', homs: '11 BO RETURNS' },
  { value: 'RFC_AMOUNT_DIFF', label: 'RFC amount difference', type: 'RfcBoRtv', homs: '11 BO RETURNS' },
  { value: 'UNREFLECTED_DISCOUNT', label: 'Unreflected discount (regular, VIP, special, etc.)', type: 'Discount', homs: '1 UNREFLECTED DISCOUNT' },
  { value: 'REBATES', label: 'Rebates (price roll back, in-store bundling, etc.)', type: 'Discount', homs: '1 UNREFLECTED DISCOUNT' },
  { value: 'MERCH_PENALTY', label: 'Merchandisers penalty – charge to APEX', type: 'Penalty', homs: '16 SERVICE PENALTY' },
  { value: 'CUSTOMER_PENALTY', label: 'Customer penalty (confiscated items, late deliveries, etc.)', type: 'Penalty', homs: '16 SERVICE PENALTY' },
  { value: 'SALESMAN_PENALTY', label: 'Penalty to salesman (no unserved letter, price list, etc.)', type: 'Penalty', homs: '16 SERVICE PENALTY' },
  { value: 'SHORT_PAYMENT', label: 'Short payment', type: 'Other', homs: '12 SHORT PAYMENT' },
  { value: 'LISTING_FEE', label: 'Listing fee', type: 'Other', homs: '3 LISTING FEE' },
  { value: 'MASS_DISPLAY', label: 'Mass display', type: 'Other', homs: '2 MASS DISPLAY' },
  { value: 'FREIGHT', label: 'Freight charges / allowance', type: 'Other', homs: '9 FREIGHT CHARGES' },
  { value: 'DISPLAY_RENTAL', label: 'Display rental allowance', type: 'DisplayAllowance', homs: '15 OTHERS' },
  { value: 'PARKING_FEE', label: 'Parking fee', type: 'Other', homs: '15 OTHERS' },
  { value: 'ADDBACK', label: 'Addback – unauthorized deductions', type: 'Other', homs: '15 OTHERS' },
  { value: 'SALARY_WAGE', label: 'Salary wage allowance', type: 'Other', homs: '15 OTHERS' },
  { value: 'TSAC', label: 'TSAC (AFCES to customer / government customer)', type: 'Other', homs: '15 OTHERS' },
  { value: 'PRICE_DISCREPANCY', label: 'Price discrepancy', type: 'Other', homs: '15 OTHERS' },
  { value: 'VENDORS_FEE', label: 'Vendors fee', type: 'Other', homs: '15 OTHERS' },
  { value: 'SUPPORT', label: 'All kinds of support (opening, promo, anniv., Christmas, etc.)', type: 'Other', homs: '15 OTHERS' },
  { value: 'PROCESSING_FEE', label: 'Processing fee', type: 'Other', homs: '15 OTHERS' },
  { value: 'LABOR_CHARGES', label: 'Labor charges', type: 'Other', homs: '15 OTHERS' },
  { value: 'SERVICE_INVOICE', label: 'Service Invoice (scanned copy required)', type: 'ServiceInvoice', homs: '15 OTHERS' },
  { value: 'OTHERS', label: 'Others (unspecified) – describe', type: 'Other', homs: '15 OTHERS' },
];
/** A saved deduction's selection name (rows from before the list fall back to their type's name). */
export const deductionName = (type: string | null | undefined, reason?: string | null) =>
  DEDUCTION_REASONS.find(r => r.value === reason)?.label ?? DEDUCTION_TYPES.find(t => t.value === type)?.label ?? type ?? '—';

/** Tag colour per status (verification, payment or PDC state). */
export function statusSeverity(s: string | null | undefined): 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast' {
  switch (s) {
    case 'Verified': case 'Deposited': case 'Succeeded': case 'Settled': return 'success';
    case 'ForVerification': case 'Matured': case 'Pending': case 'Collected': case 'LOD Issued': case 'Awaiting Settlement': return 'info';
    case 'Returned': case 'Immature': case 'For LOD': return 'warn';
    case 'Voided': case 'Bounced': case 'Overdue': case 'For Legal Action': return 'danger';
    default: return 'secondary';
  }
}

/** 'ForVerification' -> 'For Verification'. */
export function statusLabel(s: string | null | undefined): string {
  return (s ?? '').replace(/([a-z])([A-Z])/g, '$1 $2');
}

/** Local calendar day as yyyy-MM-dd (what the API's DateOnly fields hold). */
export function isoDay(d: Date | null | undefined): string | null {
  return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null;
}

/** Date filter for the collection pages: value (yyyy-MM-dd…) within [from, to]; an open end is unbounded. */
export function inDateRange(value: string | null | undefined, from: string | null, to: string | null): boolean {
  if (!from && !to) return true;
  const d = (value ?? '').slice(0, 10);
  return !!d && (!from || d >= from) && (!to || d <= to);
}
/** PDC › Returns awaiting RFC (CNC follow-up, user 2026-11-24). linkedTo: the receipt another return took the RFC for. */
export interface RfcCandidateDto { rfcNo: number; rfcDate: string | null; amount: number; linkedTo: string | null; }
export interface RfcFollowUpDto {
  deductionId: number; collectionId: number; branch: string; receiptType: string; receiptNo: string; receiptDate: string;
  custKey: string; custName: string; invoiceNo: number; invoiceDate: string; amount: number; reference: string | null;
  status: string; since: string; daysWaiting: number; posting: string | null;
  rfcNo: number | null; rfcLinkedAt: string | null; rfcLinkedBy: string | null; rfcs: RfcCandidateDto[];
}
