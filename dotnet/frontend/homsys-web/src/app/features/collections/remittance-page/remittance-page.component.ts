import { Component, computed, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { interval, Observable, Subscription } from 'rxjs';
import { filter, switchMap, take } from 'rxjs/operators';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { DatePickerModule } from 'primeng/datepicker';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { DialogModule } from 'primeng/dialog';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { MessageService } from 'primeng/api';
import { ApiResponse } from '../../../core/models/auth.model';
import { GlobalToolbarService } from '../../../core/services/global-toolbar.service';
import { TabBarService } from '../../../core/services/tab-bar.service';
import { AuthService } from '../../../core/services/auth.service';
import { CollectionService } from '../../../core/services/collection.service';
import { RemittanceService } from '../../../core/services/remittance.service';
import { BankStatementService } from '../../../core/services/bank-statement.service';
import { ExportService } from '../../../core/services/export.service';
import { GuideService } from '../../../core/services/guide.service';
import {
  ADJUST_REMARKS, ADJUST_STATUS_LABELS, adjustRemarkLabel, BankAccountOptionDto, CollectionSiteDto, DEDUCTION_TYPES, FLAG_LABELS,
  HomsPostingDto, RemittanceAdjustmentDto, RemittanceCrDto, RemittanceDto, RemittanceFlag, RemittanceLineDto, RemittanceListItemDto,
  SaveRemittanceDto, statusLabel
} from '../../../core/models/collection.model';

const NEW_KEY = '/collections/remittance';

interface CrEdit { receiptNo: string; dcrNo: string; receiptDate: Date | null; }
type LineFilter = 'review' | 'ok' | 'all';

/** Status filter chips of the RA list (Returned / Voided only show up when there are some). */
const LIST_STATUSES: [string, string][] = [
  ['all', 'All'], ['Draft', 'Draft'], ['ForVerification', 'For verification'], ['Returned', 'Returned'], ['Verified', 'Verified'], ['Voided', 'Voided'],
];
/** Flags the uploader can't clear by correcting the Excel alone (red, like the design's "hard" lines). */
const HARD_FLAGS: RemittanceFlag[] = ['OverBalance', 'Duplicate', 'NotFound', 'BirNotFound', 'BirAmbiguous'];
/** Shown, but the line is applied and the RA can be submitted: its OR waits in HOMSys until each return's RFC is linked. */
const SOFT_FLAGS: RemittanceFlag[] = ['RfcDiff'];
/** Line table columns (num = summable); widths are the design's defaults, resizable and remembered per browser. */
const LINE_COLS: { label: string; num: boolean; w: number; tip?: string }[] = [
  { label: 'Row', num: false, w: 56 }, { label: 'Invoice', num: false, w: 100 }, { label: 'Branch', num: false, w: 70 },
  { label: 'Customer', num: false, w: 240 }, { label: 'Date', num: false, w: 96 },
  { label: 'Gross (RA)', num: true, w: 104 }, { label: 'System', num: true, w: 104 },
  { label: 'Deductions', num: true, w: 100, tip: 'CEWT + RFC/BO/RTV + Other (hover a cell for the breakdown)' },
  { label: 'Net', num: true, w: 100 },
  { label: 'Variance', num: true, w: 82, tip: "Gross (RA) − System: 0.00 = they match; negative = the RA shows less than RAM's invoice" },
  { label: 'RFC (A/R)', num: true, w: 96, tip: "RFCs posted on the invoice in HOMS A/R, negative as in A/R (red when they differ from the RA's RFC/BO/RTV)" },
  { label: 'Other receipts', num: true, w: 110, tip: 'Other live receipts already on the invoice (drafts included)' },
  { label: 'Open balance', num: true, w: 108, tip: 'What this CR may still apply = System + RFC (A/R) − Other receipts' },
  { label: 'Expected amt.', num: true, w: 108, tip: 'The Net the Excel should show for this invoice: Open balance − CEWT − Other (returns excluded; their RFC settles them)' },
  { label: 'Over by', num: true, w: 96, tip: 'Expected amt. − Net (= Open balance − what the RA applies): negative = the RA pays more than A/R has open (returns excluded; their RFC settles them)' },
  { label: 'Check', num: false, w: 380 },
];
const WIDTHS_KEY = 'ra-line-widths-v1';
/** The two lead columns of "Escalate for adjustment" (fixed width, before LINE_COLS): tickbox, Remarks. */
const ADJ_COLS_W = [34, 200];

/**
 * Remittance Advice (NKA chains): one payment, 1+ CRs, each filled from the chain's RA Excel and counter-checked
 * against the system invoices. The Custodian Verifier encodes and submits; the Finance Verifier verifies or returns it as a whole.
 * Layout: claude.ai/design "Remittance Advice" — RA list, payment / history column, collection receipts with their lines.
 */
@Component({
  selector: 'app-remittance-page',
  standalone: true,
  providers: [MessageService],
  imports: [FormsModule, DatePipe, DecimalPipe, InputTextModule, InputNumberModule, DatePickerModule, SelectModule,
    ToastModule, DialogModule, TextareaModule, TooltipModule],
  template: `
    <p-toast position="top-right" />
    <div class="ra">
        <aside class="ra-list" data-guide="ra-list">
          <div class="ra-list-top">
            <div class="ra-list-h">
              <span><b>Remittance Advices</b> <small>{{ visibleList().length }}</small></span>
              @if (canEncode) { <button type="button" class="ra-btn brand sm" (click)="newRa()">+ New</button> }
            </div>
            <input class="ra-in" [ngModel]="listQuery()" (ngModelChange)="listQuery.set($event)" placeholder="Search RA, chain, OR no." />
            <div class="ra-chipset">
              @for (s of listChips(); track s.v) {
                <button type="button" [class.on]="listStatus() === s.v" (click)="listStatus.set(s.v)">{{ s.label }}<small>{{ s.n }}</small></button>
              }
            </div>
          </div>
          <div class="ra-list-body">
            @for (g of listGroups(); track g.label) {
              <div class="ra-list-group"><b>{{ g.label }}</b><span>{{ g.items.length }} RA · <span class="mono">{{ g.total | number:'1.2-2' }}</span></span></div>
              @for (x of g.items; track x.id) {
                <button type="button" class="ra-item" [class.on]="x.id === ra()?.id" (click)="selectRa(x.id)">
                  <span class="ra-item-row"><b><span class="mono">#{{ x.id }}</span> · {{ x.chainName || '—' }}</b><small>{{ whenLabel(x.createdAt) }}</small></span>
                  <span class="ra-item-row mono"><span class="ra-ell">{{ x.receiptNos || 'No CRs yet' }}</span><span>{{ x.crTotal | number:'1.2-2' }}</span></span>
                  <span class="ra-item-row">
                    <span class="ra-pills">
                      <span [class]="'ra-st st-' + x.verificationStatus">{{ statusLabel(x.verificationStatus) }}</span>
                      @if (x.openFlags) { <span class="ra-fixn">{{ x.openFlags }} to fix</span> }
                    </span>
                    <small class="ra-ell">{{ x.createdBy }}</small>
                  </span>
                </button>
              }
            } @empty { <div class="ra-empty">No Remittance Advices match.</div> }
          </div>
          <div class="ra-list-foot">↑ ↓ to move between RAs</div>
        </aside>

      <main class="ra-detail">
        <div class="ra-head" data-guide="ra-head">
          @if (ra(); as r) {
            <b class="ra-title">RA #{{ r.id }} · {{ r.chainName || '—' }}</b>
            <span [class]="'ra-st st-' + r.verificationStatus">{{ statusLabel(r.verificationStatus) }}</span>
            @if (r.canEdit && r.missing.length) {
              <div class="ra-notice">
                <b>Not ready to submit</b>
                @if (!r.deposit) { <button type="button" (click)="openPayment()">Payment · enter the deposit</button> }
                @for (c of r.crs; track c.id) {
                  @if (toFix(c)) { <button type="button" (click)="pickCr(c.id, 'review')"><span class="mono">CR {{ c.receiptNo }}</span> · {{ toFix(c) }} to fix</button> }
                }
                @for (m of otherMissing(r); track $index) { <button type="button" (click)="goMissing(m.crId)">{{ m.text }}</button> }
              </div>
            }
            <span class="ra-grow"></span>
            <button type="button" class="ra-btn" (click)="historyOpen.set(true)">History <small>{{ r.history.length }}</small></button>
            @if (r.canVoid) { <button type="button" class="ra-btn danger" (click)="voidVisible = true">Void</button> }
            @if (r.canSubmit) {
              <span [pTooltip]="r.missing.length ? 'Not ready: ' + r.missing.join(' ') : (dirtyHeader() ? 'Save the payment first.' : undefined)" tooltipPosition="bottom">
                <button type="button" class="ra-btn go" [class.dim]="r.missing.length > 0 || dirtyHeader()"
                  [disabled]="busy() || r.missing.length > 0 || dirtyHeader()" (click)="submit()">Submit for verification</button>
              </span>
            }
            @if (r.canVerify) {
              <button type="button" class="ra-btn danger" (click)="returnVisible = true">Return for correction</button>
              <button type="button" class="ra-btn go" [disabled]="busy()" (click)="verify()">Verify Remittance Advice</button>
            }
          } @else {
            <b class="ra-title">New Remittance Advice</b>
          }
        </div>

        @if (error()) { <div class="ra-msg err">{{ error() }}</div> }
        @if (ra(); as r) {
          @if (r.verificationStatus === 'Returned' && r.returnReason) { <div class="ra-msg warn">Returned by finance: {{ r.returnReason }}</div> }
          @if (r.verificationStatus === 'Voided') { <div class="ra-msg err">Voided: {{ r.voidReason }}</div> }
          @if (r.bankLine; as b) {
            <div class="ra-msg" [class.ok]="b.confirmed">
              Bank credit {{ b.account }} · {{ b.txnDate | date:'MM/dd/yyyy' }} · <span class="mono">{{ b.credit | number:'1.2-2' }}</span>@if (b.reference) { · ref {{ b.reference }} }
              — {{ b.confirmed ? 'approved by ' + b.confirmedBy : 'verifying the RA approves it.' }}
            </div>
          }
          @if (fetching()) { <div class="ra-msg">Getting {{ fetchCount() }} invoice(s) and their RFCs from HO — the lines re-check by themselves every few seconds.</div> }
        }

        <section class="ra-box" data-guide="ra-payment">
          <div class="ra-pay-h" [class.static]="!ra()" (click)="ra() && paymentOpen.set(!paymentOpen())">
            <b class="ra-pay-t">@if (ra()) { <span class="ra-chev">{{ paymentOpen() ? '▾' : '▸' }}</span> }Payment</b>
            @if (ra(); as r) {
              @if (!paymentOpen()) {
                <div class="ra-pay-sum">
                  <span><small>Mode </small>{{ r.paymentMode === 'Check' ? 'Cheque' : 'Bank transfer' }}@if (r.bank) { · {{ r.bank }} }</span>
                  @if (r.paymentMode === 'Check') {
                    <span><small>Check </small><span class="mono">{{ r.checkNo || '—' }} · {{ r.checkDate ? (r.checkDate | date:'MM/dd/yyyy') : '—' }}</span></span>
                  }
                  <span><small>Deposited </small>@if (r.deposit; as d) { {{ depLabel(d.bankAccountId, d.bank) }} · <span class="mono">{{ d.depositDate | date:'MM/dd/yyyy' }}</span> } @else { <span class="bad">not entered</span> }</span>
                  <span><small>Amount </small><span class="mono strong">{{ r.checkAmount | number:'1.2-2' }}</span></span>
                </div>
              } @else { <span class="ra-grow"></span> }
              <span class="ra-recon" [class.ok]="r.crTotal === r.checkAmount">CRs <span class="mono">{{ r.crTotal | number:'1.2-2' }}</span> of <span class="mono">{{ r.checkAmount | number:'1.2-2' }}</span>@if (r.crTotal === r.checkAmount) { ✓ }</span>
              <span class="ra-pay-act">{{ paymentOpen() ? 'Collapse' : (r.canEdit ? 'Edit' : 'View') }}</span>
            }
          </div>
          @if (paymentOpen() || !ra()) {
            <div class="ra-form">
              <div class="ra-f"><span>Chain</span><input pInputText [(ngModel)]="hdr.chainName" maxlength="50" placeholder="From the RA Excel (e.g. SVI)" [disabled]="!canEdit()" /></div>
              <div class="ra-f"><span>Payment mode</span>
                <p-select [(ngModel)]="hdr.paymentMode" [options]="modes" optionLabel="label" optionValue="value" styleClass="w-full" appendTo="body" [disabled]="!canEdit()" /></div>
              @if (hdr.paymentMode === 'Check') {
                <div class="ra-f"><span>Bank (drawee)</span><input pInputText [(ngModel)]="hdr.bank" maxlength="50" [disabled]="!canEdit()" /></div>
                <div class="ra-f"><span>Check no.</span><input pInputText [(ngModel)]="hdr.checkNo" maxlength="20" class="mono" [disabled]="!canEdit()" /></div>
                <div class="ra-f"><span>Check date</span>
                  <p-datepicker [(ngModel)]="hdr.checkDate" dateFormat="mm/dd/yy" appendTo="body" styleClass="w-full" inputStyleClass="mono" [disabled]="!canEdit()" /></div>
              }
              <div class="ra-f"><span>Amount of the payment</span>
                <p-inputnumber [(ngModel)]="hdr.checkAmount" mode="decimal" [minFractionDigits]="2" [maxFractionDigits]="2" [min]="0"
                  styleClass="w-full" inputStyleClass="mono num-in" [disabled]="!canEdit()" /></div>
              <div class="ra-f" [class.req]="canEdit() && !hdr.depAccountId"><span>Deposited into *</span>
                <p-select [(ngModel)]="hdr.depAccountId" [options]="accounts()" optionLabel="label" optionValue="id" [showClear]="canEdit()"
                  placeholder="Company account" styleClass="w-full" appendTo="body" [disabled]="!canEdit()" /></div>
              <div class="ra-f"><span>Slip / transfer ref. no. (optional)</span>
                <input pInputText [(ngModel)]="hdr.depSlip" maxlength="30" class="mono" placeholder="Optional" [disabled]="!canEdit()" /></div>
              <div class="ra-f" [class.req]="canEdit() && !hdr.depDate"><span>Deposit date *</span>
                <p-datepicker [(ngModel)]="hdr.depDate" dateFormat="mm/dd/yy" appendTo="body" styleClass="w-full" inputStyleClass="mono" [disabled]="!canEdit()" /></div>
              <div class="ra-f"><span>Remarks (optional)</span><input pInputText [(ngModel)]="hdr.remarks" maxlength="500" [disabled]="!canEdit()" /></div>
              @if (canEdit()) {
                <div class="ra-form-act">
                  <button type="button" class="ra-btn go" [disabled]="busy()" (click)="saveHeader()">{{ ra() ? 'Save payment' : 'Create Remittance Advice' }}</button>
                </div>
              }
            </div>
          }
        </section>

        <section class="ra-main" data-guide="ra-crs">
          @if (ra(); as r) {
            <div class="ra-main-h">
              <b>Collection receipts</b>
              <div class="ra-cards">
                @if (r.canEdit) {
                  <button type="button" class="ra-card ra-card-add" data-guide="ra-add" [class.on]="addOpen()" (click)="addOpen.set(!addOpen())"
                    pTooltip="Add CR — upload an RA Excel (one per RA Excel)" tooltipPosition="bottom" aria-label="Add CR">+</button>
                }
                @for (c of r.crs; track c.id) {
                  <button type="button" class="ra-card" [class.on]="c.id === selCr()?.id" (click)="pickCr(c.id)"
                    [pTooltip]="(c.deskLabel || '—') + ' desk · ' + c.lines.length + ' invoices · ' + (c.amount | number:'1.2-2')" tooltipPosition="bottom">
                    <span class="mono no">CR {{ c.receiptNo }}</span>
                    @if (r.canEdit) { <span class="ra-st" [class.st-review]="toFix(c)" [class.st-Verified]="!toFix(c)">{{ toFix(c) ? toFix(c) + ' to fix' : 'Ready' }}</span> }
                    @else { <span [class]="'ra-st st-' + c.verificationStatus">{{ statusLabel(c.verificationStatus) }}</span> }
                  </button>
                }
              </div>
              <span class="ra-grow"></span>
              @if (selCr(); as c) {
                <div class="ra-metrics" data-guide="ra-metrics">
                  <span><small>CR amount</small><span class="mono">{{ c.amount | number:'1.2-2' }}</span></span>
                  <span><small>Applied</small><span class="mono">{{ c.applied | number:'1.2-2' }}</span></span>
                  <span pTooltip="Only the net is applied on the OR (like HOMS's Auto CR); the RA's deductions stay open on the invoices in HOMS A/R and are recorded in ordeduc2 / ordeduct with the OR" tooltipPosition="bottom">
                    <small>RA deductions (left open)</small><span class="mono">{{ c.deductions | number:'1.2-2' }}</span></span>
                  <span pTooltip="CR amount not applied to any invoice" tooltipPosition="bottom"><small>Unapplied</small>
                    <span class="mono" [class.bad]="c.unapplied > 0.005" [class.good]="c.unapplied <= 0.005">{{ (c.unapplied > 0.005 ? -c.unapplied : 0) | number:'1.2-2' }}</span></span>
                </div>
              }
            </div>
            @if (r.canEdit && addOpen()) {
              <div class="ra-add">
                <div class="ra-f"><span>RA Excel</span><input type="file" accept=".xls,.xlsx" (change)="pickNew($event)" /></div>
                <div class="ra-f"><span>OR no.</span><input pInputText [(ngModel)]="newCr.receiptNo" maxlength="20" class="mono w140" placeholder="From the Excel" /></div>
                <div class="ra-f"><span>DCR no.</span><input pInputText [(ngModel)]="newCr.dcrNo" maxlength="9" class="mono w140" placeholder="From the Excel" /></div>
                <button type="button" class="ra-btn go sm" [disabled]="busy() || !newCr.file" (click)="addCr()">Upload &amp; apply</button>
                <small class="ra-add-hint">OR no. and DCR no. fill in from the Excel and stay editable.</small>
              </div>
            }
            @if (selCr(); as c) {
              <div class="ra-cr">
                <label class="ra-fi">OR no.<input pInputText [(ngModel)]="edit(c).receiptNo" maxlength="20" class="mono w90" [disabled]="!r.canEdit" /></label>
                <label class="ra-fi">DCR no.<input pInputText [(ngModel)]="edit(c).dcrNo" maxlength="9" class="mono w90" [disabled]="!r.canEdit" /></label>
                <div class="ra-fi">OR date<p-datepicker [(ngModel)]="edit(c).receiptDate" dateFormat="mm/dd/yy" appendTo="body" styleClass="w120" inputStyleClass="mono" [disabled]="!r.canEdit" /></div>
                <div class="ra-fi">RA Excel
                  @if (c.excelFile; as x) {
                    @if (x.missing) {
                      <span class="file-miss">{{ x.fileName }} — file missing</span>
                      @if (x.canReupload) { <label class="ra-lnk">Upload again<input type="file" accept=".xls,.xlsx" hidden (change)="reupload(c, x.id, $event)" /></label> }
                    } @else { <a class="ra-link" (click)="open(c.id, x.id, x.fileName)">{{ x.fileName }}</a> }
                  }
                  @if (r.canEdit) { <label class="ra-lnk">Replace<input type="file" accept=".xls,.xlsx" hidden (change)="replaceExcel(c, $event)" /></label> }
                </div>
                <span class="ra-grow"></span>
                @if (r.canEdit) {
                  <span class="ra-cr-act">
                    <label class="ra-btn xs">+ OR soft copy<input type="file" accept=".pdf,.jpg,.jpeg,.png" hidden (change)="addSoftCopy(c, $event)" /></label>
                    <button type="button" class="ra-btn xs" [disabled]="busy()" (click)="saveCr(c)">Save OR / DCR</button>
                    @if (removing() === c.id) {
                      <button type="button" class="ra-btn xs danger" [disabled]="busy()" (click)="removeCr(c)">Confirm remove</button>
                      <button type="button" class="ra-btn xs" (click)="removing.set(null)">Keep</button>
                    } @else { <button type="button" class="ra-btn xs" [disabled]="busy()" (click)="removing.set(c.id)">Remove CR</button> }
                  </span>
                }
              </div>
              @if (c.attachments.length || hasPostings(c)) {
                <div class="ra-cr-extra">
                  @if (c.attachments.length) {
                    <div class="ra-files">
                      @for (a of c.attachments; track a.id) {
                        <span><i class="pi pi-file"></i>
                          @if (a.missing) {
                            <span class="file-miss">{{ a.fileName }} — file missing</span>
                            @if (a.canReupload) { <label class="ra-lnk">Upload again<input type="file" accept=".pdf,.jpg,.jpeg,.png" hidden (change)="reupload(c, a.id, $event)" /></label> }
                          } @else { <a (click)="open(c.id, a.id, a.fileName)">{{ a.fileName }}</a> }
                          @if (r.canEdit) { <i class="pi pi-times" pTooltip="Remove" (click)="removeFile(c, a.id)"></i> }</span>
                      }
                    </div>
                  }
                  @for (p of c.homsPostings; track p.id) {
                    @if (p.status !== 'Cancelled') { <div class="ra-msg" [class.ok]="p.status === 'Done'" [class.err]="p.status === 'Held' || p.status === 'Failed'">{{ homsText(p) }}</div> }
                  }
                </div>
              }

              @if (c.openAdjustment; as a) {
                <div class="ra-adj">
                  <span [class]="'ra-st adj-' + a.status">{{ adjLabel(a.status) }}</span>
                  <span><b>Adjustment #{{ a.id }}</b> · {{ a.lines.length }} line(s), net <span class="mono">{{ a.net | number:'1.2-2' }}</span>
                    · requested by {{ a.requestedBy }} {{ a.requestedAt | date:'MM/dd/yyyy hh:mm a' }}
                    @if (a.cncBy) { · CNC Manager {{ a.cncBy }} approved{{ a.cncComment ? ': ' + a.cncComment : '' }} }
                    @if (a.note) { · <i>{{ a.note }}</i> }</span>
                  <span class="ra-grow"></span>
                  @if (a.canApproveCnc || a.canApproveFinance) { <button type="button" class="ra-btn go xs" [disabled]="busy()" (click)="openDecision('approve', a)">Approve</button> }
                  @if (a.canReject) { <button type="button" class="ra-btn danger xs" [disabled]="busy()" (click)="openDecision('reject', a)">Reject</button> }
                  @if (a.canCancel) { <button type="button" class="ra-btn xs" [disabled]="busy()" (click)="openDecision('cancel', a)">Cancel request</button> }
                </div>
              }
              @if (!c.openAdjustment && lastRejected(c); as a) {
                <div class="ra-msg warn">Adjustment #{{ a.id }} was rejected by {{ a.closedBy }}: {{ a.closeReason }} — its lines are back in Needs review.</div>
              }
              @if (c.excess > 0.005) {
                <div class="ra-msg">Accepted lines leave <span class="mono">{{ c.excess | number:'1.2-2' }}</span> unapplied on this CR (the customer's excess).
                  Its HOMS document comes with the adjustment documents (to follow).</div>
              }

              <div class="ra-filter" data-guide="ra-filter">
                <div class="ra-seg">
                  @for (f of lineFilters(c); track f.v) {
                    <button type="button" [class.on]="lineFilter() === f.v" (click)="setFilter(f.v)">{{ f.label }}<span class="mono">{{ f.n }}</span></button>
                  }
                </div>
                @if (canTickCr(c)) {
                  <span [pTooltip]="escalateHint(c)" tooltipPosition="bottom">
                    <button type="button" class="ra-btn go sm" [disabled]="busy() || !escalateReady(c)" (click)="openEscalate(c)">
                      Escalate for adjustment@if (tickedLines(c).length) { ({{ tickedLines(c).length }}) }</button>
                  </span>
                }
                <input class="ra-in w260" [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="Search invoice, customer, branch" />
              </div>

              <div class="ra-tbl-wrap" data-guide="ra-lines">
                <table class="ra-tbl" [style.width.px]="tableW()">
                  <colgroup>@for (w of adjColsW; track $index) { <col [style.width.px]="w" /> }@for (w of colW(); track $index) { <col [style.width.px]="w" /> }</colgroup>
                  <thead (mouseleave)="hoverCol.set(null)"><tr>
                    <th class="ra-tick" pTooltip="Proceed with payment: tick a Needs-review line to escalate it for adjustment" tooltipPosition="top" [showDelay]="400">
                      @if (canTickCr(c)) { <input type="checkbox" [checked]="allTicked(c)" [disabled]="!tickable(c).length" (change)="tickAll(c, $any($event.target).checked)" /> }
                    </th>
                    <th pTooltip="Why the ticked line should be paid anyway (approved by the CNC Manager, then the Finance Manager)" tooltipPosition="top" [showDelay]="400">Remarks</th>
                    @for (h of lineCols; track h.label; let k = $index) {
                      <th [class.num]="h.num" [attr.data-c]="headState(k)" (mouseenter)="hoverCol.set(k)" (click)="pickCol(k)"
                        [pTooltip]="h.tip" tooltipPosition="top" [showDelay]="400">
                        @if (k === 15) {
                          <span class="ra-th-chk">Check<button type="button" class="ra-xls" [disabled]="!rows().length" (click)="$event.stopPropagation(); exportLines(c)"
                            pTooltip="Export the lines shown to Excel" tooltipPosition="left"><i class="pi pi-file-excel"></i> Export</button></span>
                        } @else { {{ h.label }} }
                        <span class="ra-rz" (mousedown)="startResize(k, $event)" (click)="$event.stopPropagation()"></span>
                      </th>
                    }
                  </tr></thead>
                  <tbody (mouseleave)="hoverCol.set(null)">
                    @for (l of rows(); track l.id) {
                      <tr [class]="'t-' + rowTone(l)" [class.t-go]="isTicked(l) || l.adjustStatus === 'Approved'" [class.t-pend]="l.adjustStatus === 'Pending'">
                        <td class="ra-tick">
                          @if (canTick(c, l)) { <input type="checkbox" [checked]="isTicked(l)" (change)="tick(l, $any($event.target).checked)" /> }
                          @else if (l.adjustStatus === 'Approved') { <i class="pi pi-check-circle good" pTooltip="Accepted by the Finance Manager"></i> }
                          @else if (l.adjustStatus === 'Pending') { <i class="pi pi-hourglass" pTooltip="Waiting for the adjustment approval"></i> }
                        </td>
                        <td class="ra-rem">
                          @if (l.adjustStatus) {
                            <span [class]="'ra-st adj-' + (l.adjustStatus === 'Approved' ? 'Approved' : (c.openAdjustment?.status ?? 'ForCnc'))">{{ l.adjustStatus === 'Approved' ? 'Accepted' : adjLabel(c.openAdjustment?.status ?? 'ForCnc') }}</span>
                            <span class="ra-rem-t" [title]="remarkLabel(l.adjustRemark)">{{ remarkLabel(l.adjustRemark) }}</span>
                          } @else if (canTick(c, l)) {
                            <p-select [ngModel]="remarkOf(l)" (ngModelChange)="setRemark(l, $event)" [options]="remarks" optionLabel="label" optionValue="code"
                              placeholder="Choose remark" [disabled]="!isTicked(l)" appendTo="body" styleClass="ra-rem-sel" />
                          }
                        </td>
                        <td class="mono dim" [attr.data-c]="cellState(l.id, 0)" (mouseenter)="hoverCol.set(0)" (click)="pickCell(l.id, 0, $event)">{{ l.rowNo }}</td>
                        <td class="mono" [attr.data-c]="cellState(l.id, 1)" (mouseenter)="hoverCol.set(1)" (click)="pickCell(l.id, 1, $event)"
                          [title]="l.docNoFromBir || (!l.docNo && l.birSeries) ? 'BIR ' + l.birSeries + ' — ' + birTip : ''">{{ l.docNo || '—' }}@if (l.docNoFromBir || (!l.docNo && l.birSeries)) { <span class="dim"> · BIR {{ l.birSeries }}</span> }</td>
                        <td [attr.data-c]="cellState(l.id, 2)" (mouseenter)="hoverCol.set(2)" (click)="pickCell(l.id, 2, $event)">{{ l.siteCode ?? l.whseNo }}</td>
                        <td [attr.data-c]="cellState(l.id, 3)" (mouseenter)="hoverCol.set(3)" (click)="pickCell(l.id, 3, $event)" [title]="l.systemCustName ?? ''">
                          <span class="mono code" [class.bad]="custDiff(l)">{{ l.custKey }}@if (custDiff(l)) { ≠ {{ l.systemCustKey }} }</span>{{ l.systemCustName }}</td>
                        <td class="mono" [class.bad]="dateDiff(l)" [attr.data-c]="cellState(l.id, 4)" (mouseenter)="hoverCol.set(4)" (click)="pickCell(l.id, 4, $event)"
                          [title]="dateDiff(l) ? 'System date ' + (l.systemDocDate | date:'MM/dd/yyyy') : ''">{{ l.docDate | date:'MM/dd/yyyy' }}@if (dateDiff(l)) { · sys {{ l.systemDocDate | date:'MM/dd/yyyy' }} }</td>
                        <td class="mono num" [attr.data-c]="cellState(l.id, 5)" (mouseenter)="hoverCol.set(5)" (click)="pickCell(l.id, 5, $event)">{{ l.gross | number:'1.2-2' }}</td>
                        <td class="mono num" [class.bad]="l.systemTotal !== null && l.systemTotal !== l.gross" [attr.data-c]="cellState(l.id, 6)" (mouseenter)="hoverCol.set(6)" (click)="pickCell(l.id, 6, $event)">{{ l.systemTotal === null ? '—' : (l.systemTotal | number:'1.2-2') }}</td>
                        <td class="mono num dim" [pTooltip]="dedTip(l)" [attr.data-c]="cellState(l.id, 7)" (mouseenter)="hoverCol.set(7)" (click)="pickCell(l.id, 7, $event)">{{ dedTotal(l) ? (neg(dedTotal(l)) | number:'1.2-2') : '—' }}</td>
                        <td class="mono num" [attr.data-c]="cellState(l.id, 8)" (mouseenter)="hoverCol.set(8)" (click)="pickCell(l.id, 8, $event)">{{ l.net | number:'1.2-2' }}</td>
                        <td class="mono num" [class.bad]="!!variance(l)" [class.dim]="variance(l) === 0" [attr.data-c]="cellState(l.id, 9)" (mouseenter)="hoverCol.set(9)" (click)="pickCell(l.id, 9, $event)">{{ variance(l) === null ? '—' : (variance(l) | number:'1.2-2') }}</td>
                        <td class="mono num" [class.bad]="rfcDiffers(l)" [class.dim]="!rfcAr(l)" [pTooltip]="rfcTip(l)" [attr.data-c]="cellState(l.id, 10)" (mouseenter)="hoverCol.set(10)" (click)="pickCell(l.id, 10, $event)">{{ rfcAr(l) ? (rfcAr(l) | number:'1.2-2') : '—' }}</td>
                        <td class="mono num" [class.dim]="!otherReceipts(l)" [pTooltip]="l.appliedElsewhere ?? undefined" [attr.data-c]="cellState(l.id, 11)" (mouseenter)="hoverCol.set(11)" (click)="pickCell(l.id, 11, $event)">{{ otherReceipts(l) ? (otherReceipts(l) | number:'1.2-2') : '—' }}</td>
                        <td class="mono num" [attr.data-c]="cellState(l.id, 12)" (mouseenter)="hoverCol.set(12)" (click)="pickCell(l.id, 12, $event)">{{ l.openBalance === null ? '—' : (l.openBalance | number:'1.2-2') }}</td>
                        <td class="mono num strong" [attr.data-c]="cellState(l.id, 13)" (mouseenter)="hoverCol.set(13)" (click)="pickCell(l.id, 13, $event)">{{ expectedAmt(l) === null ? '—' : (expectedAmt(l) | number:'1.2-2') }}</td>
                        <td class="mono num" [class.bad]="!!overBy(l)" [class.dim]="!overBy(l)" [attr.data-c]="cellState(l.id, 14)" (mouseenter)="hoverCol.set(14)" (click)="pickCell(l.id, 14, $event)">{{ overBy(l) ? (overBy(l) | number:'1.2-2') : '—' }}</td>
                        <td [attr.data-c]="cellState(l.id, 15)" (mouseenter)="hoverCol.set(15)" (click)="pickCell(l.id, 15, $event)">
                          @if (!l.flags.length) { <span class="tone-ok" [pTooltip]="l.exVat ? exVatTip(l) : undefined">Matched@if (l.exVat) { (ex-VAT)}</span> }
                          @for (f of l.flags; track f; let last = $last) {
                            <span [class]="'tone-' + flagTone(f)" [pTooltip]="flagTip(l, f)">{{ flagLabel(f, l) }}@if (f === 'RfcDiff') { <span class="rfc-nos">({{ rfcNos(l) }})</span> }</span>@if (!last) { <span class="dim"> · </span> }
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
                @if (!rows().length) {
                  <div class="ra-empty">{{ query().trim() ? 'No lines match your search.' : lineFilter() === 'review' ? 'Nothing to fix in this CR — every line matches its invoice.' : 'No lines.' }}</div>
                }
              </div>
              <div class="ra-foot">
                <span>Showing {{ rows().length }} of {{ c.lines.length }} lines</span>
                <span class="ra-foot-r">
                  <span class="ra-sum">Sum: <b class="mono">{{ sel().value }}</b><small>{{ sel().hint }}</small></span>
                  <span>Deductions = CEWT + RFC/BO/RTV + Other (hover for breakdown)</span>
                </span>
              </div>
            } @else {
              <div class="ra-empty">No CRs yet — use the <b>+</b> tile to upload the first RA Excel.</div>
            }
          } @else {
            <div class="ra-main-h"><b>Collection receipts</b><small>One CR per RA Excel</small></div>
            <div class="ra-empty">{{ canEncode
              ? 'Fill in the payment and create the Remittance Advice, then add one CR per RA Excel.'
              : 'Pick a Remittance Advice from the list.' }}</div>
          }
        </section>

        @if (historyOpen() && ra(); as r) {
          <div class="ra-drawer-bg" (click)="historyOpen.set(false)"></div>
          <aside class="ra-drawer">
            <div class="ra-drawer-h"><b>History <small>{{ r.history.length }} events</small></b>
              <button type="button" (click)="historyOpen.set(false)" aria-label="Close">×</button></div>
            <div class="ra-drawer-body">
              @for (h of historyDesc(); track $index) {
                <div class="ra-hist-row"><span class="mono">{{ h.at | date:'MM/dd/yyyy hh:mm a' }}</span><b>{{ h.action }}</b><span>{{ h.reason }}</span><small>{{ h.by }}</small></div>
              }
            </div>
          </aside>
        }
      </main>
    </div>

    <p-dialog header="Return for correction" [modal]="true" [(visible)]="returnVisible" [style]="{ width: '28rem' }">
      <textarea pTextarea [(ngModel)]="returnReason" rows="3" maxlength="500" class="w-full" placeholder="What the Custodian Verifier has to fix"></textarea>
      <ng-template #footer>
        <button type="button" class="ra-btn" (click)="returnVisible = false">Cancel</button>
        <button type="button" class="ra-btn danger" [disabled]="busy() || !returnReason.trim()" (click)="doReturn()">Return all CRs</button>
      </ng-template>
    </p-dialog>
    <p-dialog header="Escalate for adjustment" [modal]="true" [(visible)]="escalateVisible" [style]="{ width: '52rem' }">
      @if (escalateCr(); as c) {
        <p class="ra-dlg-p">CR <b class="mono">{{ c.receiptNo }}</b>: these lines will be paid despite their check, once the <b>CNC Manager</b>
          and then the <b>Finance Manager</b> approve. Each applies at most its Expected amt.; the rest stays unapplied on the CR.</p>
        <table class="ra-dlg-tbl">
          <thead><tr><th>Invoice</th><th>Customer</th><th class="num">Net</th><th class="num">Expected amt.</th><th class="num">Over by</th><th>Check</th><th>Remark</th></tr></thead>
          <tbody>
            @for (l of tickedLines(c); track l.id) {
              <tr><td class="mono">{{ l.docNo || l.birSeries }}</td><td>{{ l.systemCustName ?? l.custKey }}</td>
                <td class="mono num">{{ l.net | number:'1.2-2' }}</td>
                <td class="mono num">{{ expectedAmt(l) === null ? '—' : (expectedAmt(l) | number:'1.2-2') }}</td>
                <td class="mono num bad">{{ overBy(l) ? (overBy(l) | number:'1.2-2') : '—' }}</td>
                <td>{{ flagsText(l) }}</td><td>{{ remarkLabel(remarkOf(l)) }}</td></tr>
            }
          </tbody>
        </table>
        <textarea pTextarea [(ngModel)]="escalateNote" rows="2" maxlength="500" class="w-full" placeholder="Note for the approvers (optional)"></textarea>
      }
      <ng-template #footer>
        <button type="button" class="ra-btn" (click)="escalateVisible = false">Back</button>
        <button type="button" class="ra-btn go" [disabled]="busy()" (click)="doEscalate()">Escalate to the CNC Manager</button>
      </ng-template>
    </p-dialog>
    <p-dialog [header]="decisionTitle()" [modal]="true" [(visible)]="decisionVisible" [style]="{ width: '30rem' }">
      @if (decisionAdj; as a) {
        <p class="ra-dlg-p">Adjustment #{{ a.id }} · CR <span class="mono">{{ a.receiptNo }}</span> · {{ a.lines.length }} line(s), net
          <span class="mono">{{ a.net | number:'1.2-2' }}</span>@if (decision === 'approve' && a.canApproveFinance) {: the lines are accepted and the CR re-applied. }</p>
      }
      <textarea pTextarea [(ngModel)]="decisionComment" rows="3" maxlength="500" class="w-full"
        [placeholder]="decision === 'reject' ? 'Reason (required)' : 'Comment (optional)'"></textarea>
      <ng-template #footer>
        <button type="button" class="ra-btn" (click)="decisionVisible = false">Back</button>
        <button type="button" class="ra-btn" [class.go]="decision === 'approve'" [class.danger]="decision !== 'approve'"
          [disabled]="busy() || (decision === 'reject' && !decisionComment.trim())" (click)="doDecision()">{{ decisionTitle() }}</button>
      </ng-template>
    </p-dialog>
    <p-dialog header="Void Remittance Advice" [modal]="true" [(visible)]="voidVisible" [style]="{ width: '28rem' }">
      <textarea pTextarea [(ngModel)]="voidReason" rows="3" maxlength="500" class="w-full" placeholder="Reason"></textarea>
      <ng-template #footer>
        <button type="button" class="ra-btn" (click)="voidVisible = false">Cancel</button>
        <button type="button" class="ra-btn danger" [disabled]="busy() || !voidReason.trim()" (click)="doVoid()">Void RA and its CRs</button>
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    /* Page styles live in styles.scss under .ra (Remittance Advice design). */
    :host { display: block; height: 100%; }
  `]
})
export class RemittancePageComponent implements OnInit, OnDestroy {
  private api = inject(RemittanceService);
  private cols = inject(CollectionService);
  private bank = inject(BankStatementService);
  private exporter = inject(ExportService);
  private toolbar = inject(GlobalToolbarService);
  private tabBar = inject(TabBarService);
  private router = inject(Router);
  private toast = inject(MessageService);
  private auth = inject(AuthService);

  protected readonly statusLabel = statusLabel;
  protected readonly modes = [{ label: 'Cheque', value: 'Check' }, { label: 'Bank transfer / direct deposit', value: 'BankTransfer' }];
  protected readonly canEncode = this.auth.isAdmin() || this.auth.hasPermission('collections-ra-encode');
  private tour = inject(GuideService);

  ra = signal<RemittanceDto | null>(null);
  list = signal<RemittanceListItemDto[]>([]);
  ho = signal<CollectionSiteDto | null>(null);
  accounts = signal<BankAccountOptionDto[]>([]);
  busy = signal(false);
  refreshing = signal(false);
  error = signal<string | null>(null);
  /** CR whose "Remove" waits for a second click. */
  removing = signal<number | null>(null);
  returnVisible = false; returnReason = '';
  voidVisible = false; voidReason = '';
  // Escalate for adjustment: ticked lines (id → remark code, '' = none yet), the dialog, and the approver's decision.
  readonly remarks = ADJUST_REMARKS;
  readonly adjColsW = ADJ_COLS_W;
  ticks = signal<ReadonlyMap<number, string>>(new Map());
  escalateVisible = false; escalateNote = '';
  escalateCr = signal<RemittanceCrDto | null>(null);
  decisionVisible = false; decisionComment = '';
  decision: 'approve' | 'reject' | 'cancel' = 'approve';
  decisionAdj: RemittanceAdjustmentDto | null = null;

  hdr = this.blankHeader();
  private savedHeader = '';
  private crEdits: Record<number, CrEdit> = {};
  newCr: { receiptNo: string; dcrNo: string; file: File | null } = { receiptNo: '', dcrNo: '', file: null };

  canEdit = computed(() => this.ra()?.canEdit ?? this.canEncode);
  fetchCount = computed(() => this.ra()?.crs.reduce((n, c) => n + c.lines.filter(l => l.flags.includes('Fetching')).length, 0) ?? 0);
  fetching = computed(() => this.fetchCount() > 0);

  // ── view state (presentation only) ──
  selCrId = signal<number | null>(null);
  /** Line table, Excel-like (screen aid only): hovered / picked column, picked cells ("lineId:col"), resizable widths. */
  readonly lineCols = LINE_COLS;
  hoverCol = signal<number | null>(null);
  selCol = signal<number | null>(null);
  selCells = signal<ReadonlySet<string>>(new Set());
  colW = signal<number[]>(this.savedWidths());
  tableW = computed(() => this.colW().reduce((a, b) => a + b, 0) + ADJ_COLS_W[0] + ADJ_COLS_W[1]);
  private resizing = false;
  lineFilter = signal<LineFilter>('review');
  query = signal('');
  paymentOpen = signal(true);
  historyOpen = signal(false);
  addOpen = signal(false);
  listQuery = signal('');
  listStatus = signal('all');

  selCr = computed(() => {
    const r = this.ra();
    return r ? r.crs.find(c => c.id === this.selCrId()) ?? r.crs[0] ?? null : null;
  });
  rows = computed(() => {
    const c = this.selCr(), f = this.lineFilter(), q = this.query().trim().toLowerCase();
    if (!c) return [];
    return c.lines.filter(l => {
      const ok = this.matches(l);
      if ((f === 'review' && ok) || (f === 'ok' && !ok)) return false;
      return !q || [String(l.docNo), l.birSeries ?? '', l.custKey, l.systemCustName ?? '', l.siteCode ?? ''].some(x => x.toLowerCase().includes(q));
    });
  });
  historyDesc = computed(() => [...(this.ra()?.history ?? [])].reverse());
  listChips = computed(() => {
    const l = this.list();
    return LIST_STATUSES.map(([v, label]) => ({ v, label, n: v === 'all' ? l.length : l.filter(x => x.verificationStatus === v).length }))
      .filter(x => !['Returned', 'Voided'].includes(x.v) || x.n > 0);
  });
  visibleList = computed(() => {
    const s = this.listStatus(), q = this.listQuery().trim().toLowerCase();
    return this.list().filter(x => (s === 'all' || x.verificationStatus === s)
      && (!q || `#${x.id} ${x.chainName} ${x.receiptNos} ${x.checkNo ?? ''}`.toLowerCase().includes(q)));
  });
  /** The list grouped by the day the RA was made ("Tue, Dec 1, 2026"), with each day's count and CR total. */
  listGroups = computed(() => {
    const groups: { label: string; items: RemittanceListItemDto[]; total: number }[] = [];
    for (const x of this.visibleList()) {
      const label = new Date(x.createdAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
      let g = groups.find(y => y.label === label);
      if (!g) groups.push(g = { label, items: [], total: 0 });
      g.items.push(x);
      g.total += x.crTotal;
    }
    return groups;
  });
  /** Sum of the picked column / cells over the lines shown (signed as shown). */
  sel = computed(() => {
    const rows = this.rows(), col = this.selCol(), cells = this.selCells();
    let sum = 0, n = 0, numeric = true;
    if (col !== null) {
      numeric = LINE_COLS[col].num;
      for (const l of rows) { n++; if (numeric) sum += this.cellNum(l, col) ?? 0; }
    } else if (cells.size) {
      for (const l of rows) for (let k = 0; k < LINE_COLS.length; k++) {
        if (!cells.has(`${l.id}:${k}`)) continue;
        n++;
        if (LINE_COLS[k].num) sum += this.cellNum(l, k) ?? 0; else numeric = false;
      }
    }
    return {
      value: n === 0 || !numeric ? '—' : this.money(Math.round(sum * 100) / 100),
      hint: n === 0 ? 'Click a column or cell · Shift+click to add' : `${n} ${n === 1 ? 'cell' : 'cells'}${numeric ? '' : ' (non-numeric)'}`,
    };
  });

  private openCrId: number | null = null;
  private navSub?: Subscription;
  private pollSub?: Subscription;

  ngOnInit() {
    this.api.headOffice().subscribe(res => {
      this.ho.set(res.data ?? null);
      if (res.data) this.bank.depositAccounts(res.data.id).subscribe({ next: a => this.accounts.set(a.data ?? []), error: () => { /* view-only approver */ } });
    });
    this.loadList();
    this.handleNavState();
    this.navSub = this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.handleNavState());
    // One tab for the page (the list picks the RA in place): unsaved payment edits of the new or open RA.
    this.tabBar.registerDirtyChecker(NEW_KEY, () => this.ra()
      ? this.dirtyHeader()
      : !!(this.hdr.chainName.trim() || this.hdr.checkNo.trim() || this.hdr.checkAmount));
    this.syncToolbar();
  }

  ngOnDestroy() {
    this.tabBar.unregisterDirtyChecker(NEW_KEY);
    this.toolbar.clear();
    this.navSub?.unsubscribe();
    this.pollSub?.unsubscribe();
  }

  /** ↑ / ↓ move between the RAs of the list (not while typing). */
  @HostListener('window:keydown', ['$event'])
  onKey(e: KeyboardEvent) {
    if (this.tour.active()) return; // the guide owns the keys while it runs
    if (e.key === 'Escape' && this.historyOpen()) { this.historyOpen.set(false); return; }
    const tag = (e.target as HTMLElement)?.tagName;
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || (e.target as HTMLElement)?.isContentEditable || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const ids = this.visibleList().map(x => x.id), i = ids.indexOf(this.ra()?.id ?? -1);
    const next = ids[i < 0 ? 0 : Math.max(0, Math.min(ids.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
    if (next != null && next !== this.ra()?.id) { e.preventDefault(); this.selectRa(next); }
  }

  private handleNavState() {
    const st = history.state as Record<string, unknown>;
    const id = st?.['remittanceId'] as number | undefined;
    // "For adjustment" opens the RA on the request's CR.
    this.openCrId = (st?.['crId'] as number | undefined) ?? null;
    if (id) { if (id !== this.ra()?.id) this.load(id); else if (this.openCrId) this.pickCr(this.openCrId); return; }
    this.reset();
  }

  private reset() {
    this.pollSub?.unsubscribe();
    this.ra.set(null);
    this.error.set(null);
    this.hdr = this.blankHeader();
    this.crEdits = {};
    this.paymentOpen.set(true);
    this.tabBar.updateTabState(NEW_KEY, undefined);
    this.loadList();
    this.syncToolbar();
  }

  private loadList() { this.api.list().subscribe(res => this.list.set(res.data ?? [])); }

  private load(id: number) {
    this.refreshing.set(true);
    this.api.get(id).subscribe({
      next: res => { this.refreshing.set(false); if (res.data) this.show(res.data, true); },
      error: err => { this.refreshing.set(false); this.error.set(err?.error?.message ?? 'Could not load the Remittance Advice.'); }
    });
  }

  /** reset = take the server's payment and OR / DCR values; otherwise unsaved edits survive the refresh. */
  private show(r: RemittanceDto, reset = false) {
    const sameRa = this.ra()?.id === r.id;
    const keepHeader = sameRa && !reset && this.dirtyHeader();
    this.ra.set(r);
    this.error.set(null);
    const server = {
      chainName: r.chainName, paymentMode: r.paymentMode, bank: r.bank ?? '', checkNo: r.checkNo ?? '', checkDate: this.toDate(r.checkDate),
      checkAmount: r.checkAmount, depAccountId: r.deposit?.bankAccountId ?? null, depSlip: r.deposit?.slipRefNo ?? '',
      depDate: this.toDate(r.deposit?.depositDate ?? null), remarks: r.remarks ?? '',
    };
    if (!keepHeader) this.hdr = server;
    this.savedHeader = JSON.stringify(server);
    if (!sameRa || reset) this.crEdits = {};
    // Ticks survive a refresh only on lines that can still be ticked.
    if (sameRa && this.ticks().size) {
      const ok = new Set(r.crs.flatMap(c => c.lines.filter(l => this.canTick(c, l, r)).map(l => l.id)));
      this.ticks.set(new Map([...this.ticks()].filter(([id]) => ok.has(id))));
    }
    else for (const id of Object.keys(this.crEdits)) if (!r.crs.some(c => c.id === +id)) delete this.crEdits[+id];
    if (!sameRa) {
      // A different RA: start on its first CR, on the lines to fix when it has any.
      const first = r.crs.find(c => c.id === this.openCrId) ?? r.crs[0];
      this.openCrId = null;
      this.selCrId.set(first?.id ?? null);
      this.ticks.set(new Map());
      this.lineFilter.set(first && this.toFix(first) ? 'review' : 'all');
      this.query.set('');
      this.clearSel();
      // Payment folds into its summary strip; it opens by itself while an editable RA still needs its deposit.
      this.paymentOpen.set(r.canEdit && !r.deposit);
      this.historyOpen.set(false);
      this.addOpen.set(r.canEdit && !r.crs.length);
      this.removing.set(null);
    }
    // The page's tab remembers the RA (switching tabs and back reopens it).
    this.tabBar.updateTabState(NEW_KEY, { remittanceId: r.id });
    this.syncToolbar();
    this.watchFetch();
    if (!sameRa && r.canEdit && !this.fetching() && r.crs.some(c => c.lines.some(l => l.flags.includes('RfcDiff')))) {
      // "RFC differs": have HO re-read those invoices' RFCs (BMS may have posted them since; the server does it at most every 30 min).
      this.api.rematch(r.id).subscribe(res => { if (res.data && this.ra()?.id === r.id) { this.ra.set(res.data); this.watchFetch(); } });
    }
  }

  /** While HO is fetching invoices, re-check the lines every 8 s (up to ~5 min). */
  private watchFetch() {
    this.pollSub?.unsubscribe();
    const r = this.ra();
    if (!r || !r.canEdit || !this.fetching()) return;
    this.pollSub = interval(8000).pipe(take(40), switchMap(() => this.api.rematch(r.id))).subscribe({
      next: res => {
        if (!res.data) return;
        this.ra.set(res.data);
        if (!this.fetching()) { this.pollSub?.unsubscribe(); this.toast.add({ severity: 'success', summary: 'RA', detail: 'All invoices are in — lines re-checked.' }); }
      },
      error: () => this.pollSub?.unsubscribe()
    });
  }

  private syncToolbar() {
    const r = this.ra();
    this.toolbar.set({
      title: r ? `Remittance Advice #${r.id}` : 'Remittance Advice',
      add: this.canEncode ? { onClick: () => this.newRa() } : undefined,
      refresh: { onClick: () => { this.loadList(); if (r) this.load(r.id); }, loading: this.refreshing },
      list: { onClick: () => this.router.navigate(['/collections/list']) },
    });
  }

  newRa() {
    if (this.dirtyHeader()) { this.toast.add({ severity: 'warn', summary: 'RA', detail: 'Save the payment first (or refresh to drop the changes).' }); return; }
    this.reset();
  }

  /** Opens an RA from the list in place (same tab). */
  selectRa(id: number) {
    if (id === this.ra()?.id) return;
    if (this.dirtyHeader()) { this.toast.add({ severity: 'warn', summary: 'RA', detail: 'Save the payment first (or refresh to drop the changes).' }); return; }
    this.load(id);
  }

  dirtyHeader() { return !!this.ra() && this.ra()!.canEdit && JSON.stringify(this.hdr) !== this.savedHeader; }

  // ── actions ──

  private run(call: Observable<ApiResponse<RemittanceDto>>, done?: string, after?: () => void, reset = false, refreshOnError = false) {
    this.busy.set(true);
    call.subscribe({
      next: res => {
        this.busy.set(false);
        if (!res.data) return;
        this.show(res.data, reset);
        this.loadList();
        if (done) this.toast.add({ severity: 'success', summary: 'Remittance Advice', detail: done });
        after?.();
      },
      error: err => {
        this.busy.set(false);
        this.toast.add({ severity: 'error', summary: 'Remittance Advice', detail: err?.error?.message ?? 'Request failed.', life: 8000 });
        // Submit re-checks every line first: show the refreshed flags (unsaved edits are kept).
        if (refreshOnError && this.ra()) this.api.get(this.ra()!.id).subscribe(r => r.data && this.show(r.data));
      }
    });
  }

  saveHeader() {
    const h = this.hdr;
    if ((h.depAccountId || h.depSlip.trim() || h.depDate) && !(h.depAccountId && h.depDate)) {
      this.toast.add({ severity: 'warn', summary: 'RA', detail: 'Complete the deposit: bank account and date (the slip / ref. no. is optional).' });
      return;
    }
    const dto: SaveRemittanceDto = {
      chainName: h.chainName.trim() || null, paymentMode: h.paymentMode as 'Check' | 'BankTransfer',
      bank: h.paymentMode === 'Check' ? h.bank.trim() || null : null, checkNo: h.paymentMode === 'Check' ? h.checkNo.trim() || null : null,
      checkDate: h.paymentMode === 'Check' ? this.iso(h.checkDate) : null, checkAmount: h.checkAmount ?? 0,
      deposit: h.depAccountId && h.depDate ? { bankAccountId: h.depAccountId, slipRefNo: h.depSlip.trim(), depositDate: this.iso(h.depDate)! } : null,
      remarks: h.remarks.trim() || null,
    };
    const r = this.ra();
    this.run(r ? this.api.update(r.id, dto) : this.api.create(dto), r ? 'Payment saved.' : 'Remittance Advice created — add its CRs.', undefined, true);
  }

  edit(c: RemittanceCrDto): CrEdit {
    return this.crEdits[c.id] ??= { receiptNo: c.receiptNo, dcrNo: c.dcrNo?.toString() ?? '', receiptDate: this.toDate(c.receiptDate) };
  }

  pickNew(e: Event) { this.newCr.file = (e.target as HTMLInputElement).files?.[0] ?? null; }

  addCr() {
    const r = this.ra();
    if (!r || !this.newCr.file) return;
    if (this.dirtyHeader()) { this.toast.add({ severity: 'warn', summary: 'RA', detail: 'Save the payment first.' }); return; }
    this.run(this.api.uploadCr(r.id, null, this.newCr.file, this.newCr.receiptNo.trim(), this.newCr.dcrNo.trim(), null), 'CR added from the RA Excel.',
      () => {
        this.newCr = { receiptNo: '', dcrNo: '', file: null };
        this.addOpen.set(false);
        const added = this.ra()?.crs.at(-1);
        if (added) this.pickCr(added.id);
      });
  }

  replaceExcel(c: RemittanceCrDto, e: Event) {
    const input = e.target as HTMLInputElement, file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (c.lines.some(l => l.adjustStatus === 'Approved')
        && !confirm(`CR ${c.receiptNo} has accepted lines (approved adjustment). A new RA Excel rebuilds its lines and drops those acceptances. Replace it?`)) return;
    const x = this.edit(c);
    this.run(this.api.uploadCr(this.ra()!.id, c.id, file, x.receiptNo.trim(), x.dcrNo.trim(), this.iso(x.receiptDate)), `CR ${c.receiptNo}: RA Excel replaced, lines re-checked.`,
      () => delete this.crEdits[c.id]);
  }

  saveCr(c: RemittanceCrDto) {
    const x = this.edit(c);
    this.run(this.api.updateCr(this.ra()!.id, c.id, { receiptNo: x.receiptNo.trim(), dcrNo: x.dcrNo.trim(), receiptDate: this.iso(x.receiptDate) }), 'CR saved.',
      () => delete this.crEdits[c.id]);
  }

  removeCr(c: RemittanceCrDto) {
    this.removing.set(null);
    this.run(this.api.removeCr(this.ra()!.id, c.id), `CR ${c.receiptNo} removed.`);
  }

  addSoftCopy(c: RemittanceCrDto, e: Event) {
    const input = e.target as HTMLInputElement, file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.busy.set(true);
    this.cols.addAttachment(c.id, file).subscribe({
      next: () => { this.busy.set(false); this.load(this.ra()!.id); },
      error: err => { this.busy.set(false); this.toast.add({ severity: 'error', summary: 'Attachment', detail: err?.error?.message ?? 'Upload failed.' }); }
    });
  }

  /** "Upload again": the file behind this attachment is gone; put a copy back (any status, Voided too). */
  reupload(c: RemittanceCrDto, attachmentId: number, e: Event) {
    const input = e.target as HTMLInputElement, file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.busy.set(true);
    this.cols.reuploadAttachment(c.id, attachmentId, file).subscribe({
      next: () => { this.busy.set(false); this.load(this.ra()!.id); this.toast.add({ severity: 'success', summary: 'Attachment', detail: 'File uploaded again.' }); },
      error: err => { this.busy.set(false); this.toast.add({ severity: 'error', summary: 'Attachment', detail: err?.error?.message ?? 'Upload failed.' }); }
    });
  }

  removeFile(c: RemittanceCrDto, attachmentId: number) {
    this.busy.set(true);
    this.cols.deleteAttachment(c.id, attachmentId).subscribe({
      next: () => { this.busy.set(false); this.load(this.ra()!.id); },
      error: err => { this.busy.set(false); this.toast.add({ severity: 'error', summary: 'Attachment', detail: err?.error?.message ?? 'Could not remove it.' }); }
    });
  }

  open(collectionId: number, attachmentId: number, fileName: string) {
    this.cols.attachment(collectionId, attachmentId).subscribe(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      if (!/\.(pdf|png|jpe?g)$/i.test(fileName)) a.download = fileName; else a.target = '_blank';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });
  }

  submit() { this.run(this.api.submit(this.ra()!.id), 'Submitted to the Finance Verifier.', undefined, false, true); }
  verify() { this.run(this.api.verify(this.ra()!.id), 'Verified — one OR per CR is queued for HOMS.'); }
  doReturn() { this.run(this.api.returnRa(this.ra()!.id, this.returnReason.trim()), 'Returned to the Custodian Verifier.', () => { this.returnVisible = false; this.returnReason = ''; }); }
  doVoid() { this.run(this.api.voidRa(this.ra()!.id, this.voidReason.trim()), 'Voided.', () => { this.voidVisible = false; this.voidReason = ''; }); }

  // ── Escalate for adjustment (Custodian Verifier → CNC Manager → Finance Manager) ──

  /** A Needs-review line of an editable RA, not being fetched, in no request, while its CR has no open request. */
  canTick(c: RemittanceCrDto, l: RemittanceLineDto, r: RemittanceDto | null = this.ra()) {
    return !!r?.canEdit && !c.openAdjustment && !l.adjustStatus && !this.matches(l) && !l.flags.includes('Fetching');
  }
  canTickCr(c: RemittanceCrDto) { return !!this.ra()?.canEdit && !c.openAdjustment && c.lines.some(l => this.canTick(c, l)); }
  tickable(c: RemittanceCrDto) { return this.rows().filter(l => this.canTick(c, l)); }
  isTicked(l: RemittanceLineDto) { return this.ticks().has(l.id); }
  remarkOf(l: RemittanceLineDto) { return this.ticks().get(l.id) || null; }
  tick(l: RemittanceLineDto, on: boolean) {
    const m = new Map(this.ticks());
    if (on) m.set(l.id, m.get(l.id) ?? ''); else m.delete(l.id);
    this.ticks.set(m);
  }
  allTicked(c: RemittanceCrDto) { const t = this.tickable(c); return t.length > 0 && t.every(l => this.isTicked(l)); }
  tickAll(c: RemittanceCrDto, on: boolean) {
    const m = new Map(this.ticks());
    for (const l of this.tickable(c)) { if (on) m.set(l.id, m.get(l.id) ?? ''); else m.delete(l.id); }
    this.ticks.set(m);
  }
  setRemark(l: RemittanceLineDto, code: string | null) {
    const m = new Map(this.ticks());
    m.set(l.id, code ?? '');
    this.ticks.set(m);
  }
  tickedLines(c: RemittanceCrDto) { return c.lines.filter(l => this.isTicked(l)); }
  escalateReady(c: RemittanceCrDto) { const t = this.tickedLines(c); return t.length > 0 && t.every(l => !!this.remarkOf(l)); }
  escalateHint(c: RemittanceCrDto) {
    const t = this.tickedLines(c);
    return !t.length ? 'Tick the Needs-review lines to proceed with payment'
      : t.some(l => !this.remarkOf(l)) ? 'Choose a remark for every ticked line'
      : this.dirtyHeader() ? 'Save the payment first' : `Send ${t.length} line(s) to the CNC Manager, then the Finance Manager`;
  }
  openEscalate(c: RemittanceCrDto) {
    if (this.dirtyHeader()) { this.toast.add({ severity: 'warn', summary: 'RA', detail: 'Save the payment first.' }); return; }
    this.escalateCr.set(c);
    this.escalateNote = '';
    this.escalateVisible = true;
  }
  doEscalate() {
    const c = this.escalateCr(), r = this.ra();
    if (!c || !r) return;
    const lines = this.tickedLines(c).map(l => ({ lineId: l.id, remark: this.remarkOf(l)! }));
    this.run(this.api.escalate(r.id, c.id, lines, this.escalateNote.trim() || null), `${lines.length} line(s) escalated to the CNC Manager.`,
      () => { this.escalateVisible = false; this.ticks.set(new Map()); });
  }
  openDecision(kind: 'approve' | 'reject' | 'cancel', a: RemittanceAdjustmentDto) {
    this.decision = kind;
    this.decisionAdj = a;
    this.decisionComment = '';
    this.decisionVisible = true;
  }
  decisionTitle() {
    const a = this.decisionAdj;
    return this.decision === 'reject' ? 'Reject adjustment' : this.decision === 'cancel' ? 'Cancel adjustment request'
      : a?.canApproveFinance ? 'Approve and accept the lines' : 'Approve (CNC Manager)';
  }
  doDecision() {
    const a = this.decisionAdj;
    if (!a) return;
    const note = this.decisionComment.trim() || null;
    const call = this.decision === 'approve' ? this.api.approveAdjustment(a.id, note)
      : this.decision === 'reject' ? this.api.rejectAdjustment(a.id, note ?? '') : this.api.cancelAdjustment(a.id, note);
    const done = this.decision === 'approve' ? (a.canApproveFinance ? 'Approved — the lines are accepted.' : 'Approved — sent to the Finance Manager.')
      : this.decision === 'reject' ? 'Rejected — the lines are back in Needs review.' : 'Request cancelled.';
    this.run(call, done, () => { this.decisionVisible = false; this.decisionAdj = null; });
  }
  adjLabel(s: string) { return ADJUST_STATUS_LABELS[s as keyof typeof ADJUST_STATUS_LABELS] ?? s; }
  remarkLabel(code: string | null) { return adjustRemarkLabel(code); }
  /** The CR's latest request, when it was rejected (shown until a new one is made). */
  lastRejected(c: RemittanceCrDto) { const a = c.adjustments?.[0]; return a?.status === 'Rejected' ? a : null; }
  flagsText(l: RemittanceLineDto) { return l.flags.map(f => this.flagLabel(f, l)).join(' · '); }

  // ── view helpers ──

  pickCr(id: number, f?: LineFilter) {
    const c = this.ra()?.crs.find(x => x.id === id);
    if (!c) return;
    if (id !== this.selCr()?.id) this.ticks.set(new Map());
    this.selCrId.set(id);
    this.clearSel();
    this.lineFilter.set(f ?? (this.toFix(c) ? 'review' : 'all'));
    this.query.set('');
    this.removing.set(null);
  }
  setFilter(f: LineFilter) { this.lineFilter.set(f); this.clearSel(); }

  // ── line table: column / cell picking (Sum), hover, resize — screen aid only ──
  private clearSel() { this.selCol.set(null); this.selCells.set(new Set()); }
  pickCol(k: number) {
    if (this.resizing) return;
    this.selCells.set(new Set());
    this.selCol.set(this.selCol() === k ? null : k);
  }
  pickCell(id: number, k: number, e: MouseEvent) {
    const key = `${id}:${k}`, cur = this.selCells();
    this.selCol.set(null);
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      const n = new Set(cur);
      if (n.has(key)) n.delete(key); else n.add(key);
      this.selCells.set(n);
    } else this.selCells.set(cur.size === 1 && cur.has(key) ? new Set() : new Set([key]));
  }
  headState(k: number) { return this.selCol() === k ? 'col' : this.hoverCol() === k ? 'hov' : null; }
  cellState(id: number, k: number) {
    return this.selCells().has(`${id}:${k}`) ? 'sel' : this.selCol() === k ? 'col' : this.hoverCol() === k ? 'hov' : null;
  }
  startResize(k: number, e: MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX, w0 = this.colW()[k];
    this.resizing = true;
    const move = (ev: MouseEvent) => this.colW.update(w => w.map((x, i) => i === k ? Math.max(40, w0 + ev.clientX - x0) : x));
    const up = () => {
      setTimeout(() => this.resizing = false);
      window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
      document.body.style.cursor = '';
      try { localStorage.setItem(WIDTHS_KEY, JSON.stringify(this.colW())); } catch { /* private mode */ }
    };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    document.body.style.cursor = 'col-resize';
  }
  private savedWidths(): number[] {
    try {
      const w = JSON.parse(localStorage.getItem(WIDTHS_KEY) ?? 'null');
      if (Array.isArray(w) && w.length === LINE_COLS.length && w.every(x => typeof x === 'number' && x >= 40)) return w;
    } catch { /* ignore */ }
    return LINE_COLS.map(c => c.w);
  }
  /** A cell's number as shown (null = blank / not numeric). */
  private cellNum(l: RemittanceLineDto, k: number): number | null {
    switch (k) {
      case 5: return l.gross;
      case 6: return l.systemTotal;
      case 7: return this.neg(this.dedTotal(l));
      case 8: return l.net;
      case 9: return this.variance(l);
      case 10: return this.rfcAr(l);
      case 11: return this.otherReceipts(l);
      case 12: return l.openBalance;
      case 13: return this.expectedAmt(l);
      case 14: return this.overBy(l);
      default: return null;
    }
  }
  depLabel(accountId: number | null, bank?: string | null) {
    return this.accounts().find(a => a.id === accountId)?.label ?? bank ?? '—';
  }
  hasPostings(c: RemittanceCrDto) { return c.homsPostings.some(p => p.status !== 'Cancelled'); }

  openPayment() { this.paymentOpen.set(true); }

  /** "Not ready" items other than the deposit and the lines to fix (those have their own chips). */
  otherMissing(r: RemittanceDto) {
    return r.missing.filter(m => !m.includes('Enter the deposit') && !m.includes("don't match their invoice")).map(m => {
      const no = /^CR ([^:]+): /.exec(m)?.[1];
      const cr = no ? r.crs.find(c => c.receiptNo === no) : undefined;
      return { text: cr ? `CR ${no} · ${m.slice(no!.length + 5)}` : m, crId: cr?.id ?? null };
    });
  }
  goMissing(crId: number | null) { if (crId) this.pickCr(crId); else this.openPayment(); }

  /** Lines of a CR that don't match their invoice (submit is blocked until the Excel is corrected). */
  toFix(c: RemittanceCrDto) { return c.lines.filter(l => !this.matches(l)).length; }
  lineFilters(c: RemittanceCrDto) {
    const fix = this.toFix(c);
    return [
      { v: 'review' as LineFilter, label: 'Needs review', n: fix },
      { v: 'ok' as LineFilter, label: 'Matched', n: c.lines.length - fix },
      { v: 'all' as LineFilter, label: 'All', n: c.lines.length },
    ];
  }
  /** No flags but the RFC one: it matches its invoice, so it's applied (its returns wait for their RFC). */
  matches(l: RemittanceLineDto) { return l.flags.every(f => SOFT_FLAGS.includes(f)) || l.adjustStatus === 'Approved'; }
  /** The RFC flag says which side is missing (user 2026-12-03): the RFC issued in BMS (posted in A/R) vs the return
   *  declared in the RA Excel (RFC/BO/RTV deduction). */
  flagLabel(f: RemittanceFlag, l?: RemittanceLineDto) {
    if (f !== 'RfcDiff' || !l) return FLAG_LABELS[f] ?? f;
    const issued = l.systemRfc ?? 0, declared = l.rfcBoRtv;
    if (issued > declared) return declared ? 'RFC in BMS more than declared in Excel' : 'RFC issued in BMS, not declared in Excel';
    return issued ? 'Declared in Excel more than the RFC in BMS' : 'Declared in Excel, RFC not issued in BMS';
  }
  flagTone(f: RemittanceFlag) { return f === 'Fetching' || SOFT_FLAGS.includes(f) ? 'wait' : HARD_FLAGS.includes(f) ? 'hard' : 'fix'; }
  rowTone(l: RemittanceLineDto) { return this.matches(l) ? 'ok' : l.flags.some(f => HARD_FLAGS.includes(f)) ? 'hard' : 'fix'; }
  custDiff(l: RemittanceLineDto) { return !!l.systemCustKey && l.systemCustKey !== l.custKey; }
  dateDiff(l: RemittanceLineDto) { return !!l.systemDocDate && !!l.docDate && l.systemDocDate !== l.docDate; }
  dedTotal(l: RemittanceLineDto) { return l.cewt + l.rfcBoRtv + l.other; }
  /** Deductions are shown negative (they reduce the gross to the net). */
  neg(n: number) { return n ? -n : 0; }
  dedTip(l: RemittanceLineDto) {
    return l.deductions.length
      ? l.deductions.map(x => `${DEDUCTION_TYPES.find(t => t.value === x.type)?.label ?? x.type} ${this.money(x.amount)}`
          + (x.type === 'Ewt2307' ? (l.ttc ? ' (With TTC: on the OR, 10507)' : ' (recorded, left open on A/R)') : '')
          + (x.ref && x.ref !== x.remark ? ` [${x.ref}]` : '')
          + (x.type === 'RfcBoRtv' ? (x.rfcLinked ? ` → RFC ${x.rfcLinked} linked` : ' → waits for its RFC (CNC)') : '')
          + (x.remark && x.type !== 'Ewt2307' ? ' — ' + x.remark : '')).join(' · ')
      : 'No deductions';
  }
  /** Gross (RA) − System; null when the invoice isn't in HOMSys. */
  variance(l: RemittanceLineDto) { return l.systemTotal === null ? null : Math.round((l.gross - l.systemTotal) * 100) / 100; }
  /** Recon columns, signed as in A/R: System + RFC (A/R, negative) − Other receipts = Open balance;
   *  Over by = Open balance − what the RA applies (negative = the RA pays more than is open). */
  private r2(n: number) { return Math.round(n * 100) / 100; }
  rfcAr(l: RemittanceLineDto) { return l.systemTotal === null || !l.systemRfc ? 0 : -l.systemRfc; }
  rfcDiffers(l: RemittanceLineDto) { return l.systemTotal !== null && Math.abs(l.rfcBoRtv - (l.systemRfc ?? 0)) > 0.01; }
  rfcTip(l: RemittanceLineDto) {
    if (l.systemTotal === null) return undefined;
    const list = (l.rfcs ?? []).map(x => `${x.rfcNo ? 'RFC ' + x.rfcNo : 'RFC (no. not synced yet)'}${x.rfcDate ? ' ' + this.shortDate(x.rfcDate) : ''} ${this.money(-x.amount)}`).join(', ');
    return (list || 'No RFC posted in A/R') + ` — the RA deducts RFC/BO/RTV ${this.money(l.rfcBoRtv)}`;
  }
  otherReceipts(l: RemittanceLineDto) {
    if (l.systemTotal === null || l.openBalance === null) return null;
    const v = this.r2(l.systemTotal - (l.systemRfc ?? 0) - l.openBalance);
    return Math.abs(v) < 0.005 ? 0 : v;
  }
  /** The Net the Excel should show: Open balance − CEWT − Other (null when the invoice isn't in HOMSys). */
  expectedAmt(l: RemittanceLineDto) { return l.openBalance === null ? null : this.r2(l.openBalance - l.cewt - l.other); }
  overBy(l: RemittanceLineDto) {
    if (l.openBalance === null) return null;
    const v = this.r2(l.openBalance - (l.net + l.cewt + l.other));
    return v < -0.005 ? v : 0;
  }
  /** Labels that explain themselves on hover. */
  readonly birTip = "BIR series in the RA Excel; the invoice no. comes from HOMS's BIR files (B1)";
  /** Puregold shows invoices without VAT (user 2026-11-25): it's a match; the VAT stays open on the invoice. */
  exVatTip(l: RemittanceLineDto) {
    return l.systemTotal === null ? undefined
      : `RA ${this.money(l.gross)} = invoice ${this.money(l.systemTotal)} without its 12% VAT (this chain reports without VAT) — the VAT ${this.money(l.systemTotal - l.gross)} stays open on the invoice`;
  }
  flagTip(l: RemittanceLineDto, f: RemittanceFlag) {
    if (f === 'BirNotFound')
      return `BIR series ${l.birSeries} isn't an invoice of customer ${l.custKey} in HOMS's BIR files (B1) yet — check the BIR series, or try again after HO's next update`;
    if (f === 'BirAmbiguous')
      return `Several invoices carry BIR series ${l.birSeries} — type the Docno in the RA Excel and upload it again`;
    if (f === 'VatExcluded' && l.systemTotal !== null)
      return `RA ${this.money(l.gross)} = invoice ${this.money(l.systemTotal)} without its 12% VAT — short ${this.money(l.systemTotal - l.gross)}`;
    if (f === 'RfcDiff')
      return `Declared in the Excel (RFC/BO/RTV): ${this.money(-l.rfcBoRtv)}; RFCs issued in BMS (A/R): `
        + (l.rfcs?.length ? `${l.rfcs.length} RFC${l.rfcs.length === 1 ? '' : 's'}, total ` : '') + this.money(-(l.systemRfc ?? 0))
        + (l.rfcs?.length ? ' — ' + l.rfcs.map(x => `${x.rfcNo ? 'RFC ' + x.rfcNo : 'RFC (no. not synced yet)'}${x.rfcDate ? ' ' + this.shortDate(x.rfcDate) : ''} ${this.money(-x.amount)}`).join(', ') : '')
        + ' — the line is applied, but its OR stays out of HOMS A/R until each return is linked to its RFC: posted in HOMS and'
        + ' tagged by the CNC Verifier (PDC › Returns awaiting RFC), or linked by itself when one of the same amount is there';
    if (f === 'OverBalance' && l.openBalance !== null)
      return `Open balance ${this.money(l.openBalance)}, less than the net ${this.money(l.net)}`
        + (l.appliedElsewhere ? ` — already applied: ${l.appliedElsewhere}` : '')
        + (l.systemRfc ? ` — RFCs posted in BMS: ${this.money(-l.systemRfc)}` : '');
    return undefined;
  }
  private money(n: number) { return n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  /** The invoice's RFC #s for the "RFC differs" label: first two, then "+N"; all of them (with dates / amounts) on hover. */
  rfcNos(l: RemittanceLineDto) {
    const nos = (l.rfcs ?? []).filter(x => x.rfcNo).map(x => String(x.rfcNo));
    if (!nos.length) return l.rfcs?.length ? 'RFC # not synced yet' : 'no RFC posted';
    return `${nos.length} RFC${nos.length === 1 ? '' : 's'}: ` + nos.slice(0, 2).join(', ') + (nos.length > 2 ? ` +${nos.length - 2}` : '');
  }
  private shortDate(iso: string) { const [y, m, d] = iso.slice(0, 10).split('-'); return `${m}/${d}/${y}`; }
  private fullDate(iso: string | null) { if (!iso) return null; const [y, m, d] = iso.slice(0, 10).split('-'); return `${m}/${d}/${y}`; }
  /** The lines shown (current filter + search) as an Excel sheet, one row per line, with the full check text and RFC #s. */
  exportLines(c: RemittanceCrDto) {
    const r = this.ra();
    if (!r) return;
    const headers = ['Row', 'Invoice', 'BIR series', 'Branch', 'Cust key (RA)', 'Cust key (system)', 'Customer', 'Date (RA)', 'Date (system)',
      'Gross (RA)', 'System', 'CEWT', 'RFC/BO/RTV', 'Other', 'Deductions', 'Net', 'Variance',
      'RFC (A/R)', 'Other receipts', 'Open balance', 'Expected amt.', 'Over by', 'Check',
      'RFC #s', 'Other receipts (who)', 'Deduction details', 'With TTC', 'Adjustment', 'Adjustment remark', 'Accepted amount'];
    const rows = this.rows().map(l => [
      l.rowNo, l.docNo || null, l.birSeries, l.siteCode ?? l.whseNo, l.custKey, l.systemCustKey, l.systemCustName, this.fullDate(l.docDate), this.fullDate(l.systemDocDate),
      l.gross, l.systemTotal, this.neg(l.cewt), this.neg(l.rfcBoRtv), this.neg(l.other), this.neg(this.dedTotal(l)), l.net, this.variance(l),
      l.systemTotal === null ? null : this.rfcAr(l), this.otherReceipts(l), l.openBalance, this.expectedAmt(l), this.overBy(l),
      l.flags.length ? l.flags.map(f => this.flagLabel(f, l)).join(' · ') : l.exVat ? 'Matched (ex-VAT)' : 'Matched',
      (l.rfcs ?? []).map(x => `${x.rfcNo || '(no. not synced)'} (${x.rfcDate ? this.shortDate(x.rfcDate) + ', ' : ''}${this.money(-x.amount)})`).join(', '),
      l.appliedElsewhere ?? '',
      l.deductions.length ? this.dedTip(l) : '',
      l.ttc ? 'T' : '',
      l.adjustStatus === 'Approved' ? 'Accepted' : l.adjustStatus === 'Pending' ? 'Waiting for approval' : '',
      l.adjustRemark ? this.remarkLabel(l.adjustRemark) : '',
      l.acceptedAmount,
    ]);
    const view = this.lineFilter() === 'review' ? 'needs review' : this.lineFilter() === 'ok' ? 'matched' : '';
    const name = `RA ${r.id} ${r.chainName || ''} - CR ${c.receiptNo || c.id}` + (view ? ` (${view})` : '') + (this.query().trim() ? ' (search)' : '');
    this.exporter.exportExcelRows(name.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim(), 'Lines', headers, rows, [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 29]);
  }
  homsText(p: HomsPostingDto) {
    const name = `HOMS ${p.kind}${p.docNo ? ' ' + p.docNo : ''}`;
    switch (p.status) {
      case 'Done': return `${name}: posted${p.file ? ' in ' + p.file : ''}.`;
      case 'Held': return `${name}: on hold — ${p.message}`;
      case 'Failed': return `${name}: failed — ${p.message}`;
      default: return `${name}: queued — the HO watcher writes it within a minute.`;
    }
  }
  private daysAgo(iso: string) {
    const d = new Date(iso), t = new Date();
    return Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 864e5);
  }
  /** Today: the time; this week: the weekday; older: the date. */
  whenLabel(iso: string) {
    const d = new Date(iso), days = this.daysAgo(iso);
    if (days === 0) return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    if (days < 7) return d.toLocaleDateString('en-US', { weekday: 'short' });
    return d.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
  }

  private blankHeader() {
    return { chainName: '', paymentMode: 'Check', bank: '', checkNo: '', checkDate: null as Date | null, checkAmount: null as number | null,
      depAccountId: null as number | null, depSlip: '', depDate: null as Date | null, remarks: '' };
  }
  private toDate(s: string | null) { return s ? new Date(s + 'T00:00:00') : null; }
  private iso(d: Date | null) {
    return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null;
  }
}
