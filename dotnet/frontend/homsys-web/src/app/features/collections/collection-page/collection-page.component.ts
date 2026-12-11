import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { from, Subscription } from 'rxjs';
import { concatMap, filter } from 'rxjs/operators';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { DatePickerModule } from 'primeng/datepicker';
import { SelectModule } from 'primeng/select';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ToastModule } from 'primeng/toast';
import { TagModule } from 'primeng/tag';
import { DialogModule } from 'primeng/dialog';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageService } from 'primeng/api';
import { GlobalToolbarService } from '../../../core/services/global-toolbar.service';
import { TabBarService } from '../../../core/services/tab-bar.service';
import { CollectionService } from '../../../core/services/collection.service';
import { AuthService } from '../../../core/services/auth.service';
import { BankStatementService } from '../../../core/services/bank-statement.service';
import {
  CollectionDocumentKindDto, documentKindLabel, BankAccountOptionDto, CollectionDto, CollectionSiteDto, DEDUCTION_REASONS, DeductionType, deductionName, ewtAccount,
  OpenInvoiceDto, PAYMENT_MODES, PaymentMode, RECEIPT_TYPES, ReceiptType, SaveCollectionDto, statusLabel, statusSeverity
} from '../../../core/models/collection.model';
import { CollectionGuide, CollectionStep as Step, HomsDocRow, collectionGuide, collectionSteps, homsDocs } from '../collection-steps';

/** One invoice the collection is applied to, as edited in the grid. */
interface Line {
  postedInvoiceId: number; docNo: number; docDate: string; custKey: string; custName: string;
  total: number; rfcTotal: number; available: number;
  applied: number | null; deds: Ded[];
}

/** One deduction (EWT, discount…) on an invoice line; an invoice may carry several.
 *  EWT only: with2307 = "2307 att.", acctNo = HOMS GL of its CEWT line (10507 with the 2307, 10508 without; editable).
 *  Other: desc (required). Service Invoice: ref = the SI no. (required), attachmentId = its scanned copy, docFile = a copy
 *  picked here, uploaded right after Save; homsSentAt = when it went into HOMS's ordeduc2 (user 2026-11-21). */
interface Ded {
  /** reason = the selection from finance's list (DEDUCTION_REASONS); it sets type. */
  reason: string | null;
  type: DeductionType | null; amount: number | null; ref: string; with2307: boolean; acctNo: number | null;
  desc: string; attachmentId: number | null; homsSentAt: string | null; docFile: File | null;
  /** Saved "Return from customer" rows: the RFC linked to it (CNC follow-up, user 2026-11-24). */
  id?: number; isReturn?: boolean; rfcNo?: number | null; rfcLinkedAt?: string | null; rfcLinkedBy?: string | null;
}

/** A file picked on a new collection, uploaded right after the first Save. */
interface PendingFile { file: File; kind: string; note: string; }



const NEW_KEY = '/collections';

@Component({
  selector: 'app-collection-page',
  standalone: true,
  providers: [MessageService],
  imports: [
    ReactiveFormsModule, FormsModule, DatePipe, DecimalPipe, NgTemplateOutlet, InputTextModule, InputNumberModule, DatePickerModule,
    SelectModule, ButtonModule, MessageModule, ToastModule, TagModule, DialogModule, TextareaModule, TooltipModule, CheckboxModule
  ],
  template: `
    <p-toast position="top-right" />

    <div class="rv">
      <header class="rv-header">
        <div class="rv-header-in">
          <div class="rv-titles">
            <div class="crumb">Collections / Receipts</div>
            <div class="rv-title-row">
              @if (col(); as c) {
                <h1>{{ c.receiptType }} {{ c.receiptNo }} <span class="dot-sep">·</span> {{ c.siteName }}</h1>
                <div class="pills">
                  <span [class]="'pill pill-' + sev(c.verificationStatus)">{{ statusLabel(c.verificationStatus) }}</span>
                  <span [class]="'pill pill-' + sev(c.paymentStatus)">{{ c.paymentStatus }}</span>
                  @if (c.pdcState) { <span [class]="'pill pill-' + sev(c.pdcState)">PDC: {{ c.pdcState }}</span> }
                </div>
              } @else {
                <h1>New collection</h1>
                @if (canEncodeRa) {
                  <div class="pills">
                    <span class="pill pill-contrast">CR</span>
                    <a class="pill ra-pick" (click)="router.navigate(['/collections/remittance'])" pTooltip="NKA chain payment with the chain's RA Excel(s)">Remittance Advice</a>
                  </div>
                }
              }
            </div>
          </div>
          @if (col(); as c) {
            <div class="rv-actions">
              @if (c.canVoid) { <button type="button" class="btn btn-danger" (click)="voidVisible = true">Void</button> }
              @if (c.canPulloutPdc) { <button type="button" class="btn btn-danger" (click)="pulloutVisible = true">Pull out / Replace</button> }
              @if (c.canRecordDeposit) { <button type="button" class="btn" (click)="openDeposit()">Record PDC deposit</button> }
              @if (c.canSubmit) {
                <span [pTooltip]="c.missing.length ? 'Still a draft: ' + c.missing.join(' ') : undefined" tooltipPosition="bottom">
                  <button type="button" class="btn btn-primary" [disabled]="busy() || c.missing.length > 0" (click)="submit()">Submit for verification</button>
                </span>
              }
              @if (c.canConfirmMatch) {
                <button type="button" class="btn btn-danger" [disabled]="busy()" (click)="matchAction(false)">Reject bank match</button>
                <button type="button" class="btn btn-primary" [disabled]="busy()" (click)="matchAction(true)">Approve bank match</button>
              }
              @if (c.canVerify) {
                <button type="button" class="btn btn-danger" (click)="returnVisible = true">Return for correction</button>
                <button type="button" class="btn btn-primary" [disabled]="busy()" (click)="doVerify()">Mark as verified</button>
              }
            </div>
          }
        </div>
      </header>

      <main class="rv-main">
        @if (col(); as c) {
          <div class="cs-prog-row">
          <section class="card steps-card">
            <div class="steps" [style.grid-template-columns]="'repeat(' + steps().length + ', minmax(80px, 1fr))'">
              @for (s of steps(); track $index) {
                <div class="step" [class.done]="s.state === 'done'" [class.bad]="s.state === 'bad'" [class.current]="s.current" [class.linked]="s.linked" [pTooltip]="s.tip ?? undefined">
                  @if ($index > 0) { <div class="line"></div> }
                  <div class="dot">
                    @switch (s.state) {
                      @case ('done') { ✓ }
                      @case ('bad') { ✕ }
                      @default { {{ $index + 1 }} }
                    }
                  </div>
                  <div class="lbl">{{ s.label }}</div>
                  <div class="meta">
                    @if (s.at) {
                      <span>{{ s.at | date:'MM/dd/yy' }}</span>
                      @if (!s.dateOnly) { <span>{{ s.at | date:'hh:mm a' }}</span> }
                    }
                    @if (s.by) { <span class="cs-by">{{ s.by }}</span> }
                  </div>
                </div>
              }
            </div>
            @if (guide(); as g) {
              <div class="cs-guide" [attr.data-tone]="g.tone">
                <div class="cs-guide-st"><small>Status</small><b>{{ g.status }}</b></div>
                @if (g.next.length) {
                  <div class="cs-guide-nx"><small>Next step{{ g.next.length === 1 ? '' : 's' }}</small>
                    <ol>@for (n of g.next; track $index) { <li>{{ n }}</li> }</ol></div>
                }
              </div>
            }
          </section>
          <section class="card cs-hdocs-card">
            <div class="card-h between">HOMS (FoxPro) documents <span class="count">{{ c.homsPostings.length }}</span></div>
            @if (hdocs(); as hd) {
                @if (hd.length) {
                  <ul class="cs-hd-list">
                    @for (x of hd; track $index) {
                      <li [pTooltip]="x.tip"><div class="cs-hd-top"><b>{{ x.text }}</b><span class="cs-doc-st" [attr.data-tone]="x.tone">{{ x.state }}</span></div>
                        <div class="cs-hd-sub">{{ x.step }} · {{ x.at | date:'MM/dd/yy hh:mm a' }}</div></li>
                    }
                  </ul>
                } @else { <p class="cs-hd-none">None yet — generated when the receipt is verified.</p> }
              }
          </section>
          </div>
          @if (c.remittanceId) {
            <p-message severity="info" styleClass="w-full">
              Part of Remittance Advice #{{ c.remittanceId }} — its invoices come from the RA Excel, and it's submitted, verified and voided with the RA.
              <button type="button" class="btn ml-2" (click)="router.navigate(['/collections/remittance'], { state: { remittanceId: c.remittanceId } })">Open RA #{{ c.remittanceId }}</button>
            </p-message>
          }
          @if (c.missingSiDocs > 0) {
            <p-message severity="warn" styleClass="w-full">
              {{ c.missingSiDocs }} Service Invoice deduction{{ c.missingSiDocs === 1 ? '' : 's' }} without the scanned copy — not sent to HOMS
              (it stays a hanging balance there) until the copy is uploaded.
              @if (c.canUpdateDocs) {
                <button type="button" class="btn ml-2" (click)="docsVisible = true">Update supporting documents</button>
              }
            </p-message>
          }
          @if (c.verificationStatus === 'Returned' && c.returnReason) {
            <p-message severity="warn" styleClass="w-full">Returned by finance: {{ c.returnReason }}</p-message>
          }
          @if (c.missing.length) {
            <p-message severity="warn" styleClass="w-full">Draft — complete it to submit: {{ c.missing.join(' ') }}</p-message>
          }
          @if (c.bankLine && !c.bankLine.confirmed) {
            <p-message severity="info" styleClass="w-full">
              Bank match found: {{ c.bankLine.account }} · {{ c.bankLine.txnDate | date:'MM/dd/yyyy' }} · credit {{ c.bankLine.credit | number:'1.2-2' }}
              @if (c.bankLine.reference) { · ref {{ c.bankLine.reference }} } —
              {{ c.paymentMode === 'PostDatedCheck' ? 'awaiting the CNC Verifier\'s confirmation on the PDC Monitor (posts the JV).'
                 : c.canVerify ? 'verifying approves it.' : c.canConfirmMatch ? 'approve or reject it.' : 'awaiting the Finance Verifier.' }}
            </p-message>
          }
          @if (c.verificationStatus === 'Voided') {
            <p-message severity="error" styleClass="w-full">Voided: {{ c.voidReason }}</p-message>
          } @else if (c.pdcPulloutRequestedAt) {
            <p-message severity="warn" styleClass="w-full">
              {{ c.pdcPullout }} ({{ c.pdcPulloutRequestedBy }}, {{ c.pdcPulloutRequestedAt | date:'MM/dd/yy hh:mm a' }}): {{ c.pdcPulloutReason }} —
              cancelling its RPDC in HOMS; the PDC is voided once that's done.
            </p-message>
          }
          @for (p of c.homsPostings; track p.id) {
            @if (p.status !== 'Cancelled') {
              <p-message [severity]="homsSev(p.status)" styleClass="w-full">
                <span>HOMS {{ p.kind }}{{ p.docNo ? ' ' + p.docNo : '' }}:
                  @switch (p.status) {
                    @case ('Done') { posted@if (p.file) { in {{ p.file }} } {{ p.completedAt | date:'MM/dd/yyyy hh:mm a' }}@if (p.message) { — {{ p.message }} } }
                    @case ('Held') { on hold — {{ p.message }} }
                    @case ('Failed') { failed — {{ p.message }} }
                    @default { queued — the HO watcher writes it within a minute@if (p.message) { ({{ p.message }}) } }
                  }
                </span>
                @if (c.canRetryHoms && (p.status === 'Held' || p.status === 'Failed')) {
                  <button type="button" class="btn ml-2" [disabled]="busy()" (click)="retryHoms()">Retry</button>
                }
              </p-message>
            }
          }
          @if (c.bms; as b) {
            <p-message [severity]="b.bounced ? 'error' : 'success'" styleClass="w-full">
              Found in HOMS: OR {{ b.docNo }} dated {{ b.docDate | date:'MM/dd/yyyy' }}, posted {{ b.posted | date:'MM/dd/yyyy' }} —
              collected {{ b.received | number:'1.2-2' }}@if (b.ewt) { + CEWT {{ b.ewt | number:'1.2-2' }} }
              <span class="muted">(matched by {{ b.linkMethod }})</span>@if (b.bounced) { · <b>HOMS flags this check as bounced</b> }
            </p-message>
          }
        } @else if (!canEncode) {
          <p-message severity="info" styleClass="w-full">Open a collection from the Collections list or the Verification Queue.</p-message>
        }
        @if (apiError()) {
          <p-message severity="error" styleClass="w-full">{{ apiError() }}</p-message>
        }

        <div class="rv-grid">
          <div class="rv-col">
            <form [formGroup]="form" autocomplete="off" class="card">
              <div class="card-h">Receipt details</div>
              <div class="fields three">
                <div class="field" data-guide="col-receipt-type">
                  <span>Receipt type</span>
                  <p-select formControlName="receiptType" [options]="receiptTypes" optionLabel="label" optionValue="value"
                    styleClass="w-full" (onChange)="onReceiptTypeChange()" />
                </div>
                <div class="field" data-guide="col-receipt-no">
                  <span>Receipt no.</span>
                  <input pInputText formControlName="receiptNo" maxlength="20" placeholder="As printed on the receipt" class="mono" />
                </div>
                <div class="field">
                  <span>Receipt date</span>
                  <p-datepicker formControlName="receiptDate" dateFormat="mm/dd/yy" appendTo="body" [showIcon]="!readOnly()" styleClass="w-full" inputStyleClass="mono" />
                </div>
                <div class="field" data-guide="col-mode">
                  <span>Payment mode</span>
                  <p-select formControlName="paymentMode" [options]="modeOptions()" optionLabel="label" optionValue="value" styleClass="w-full" />
                </div>
                <div class="field" data-guide="col-branch">
                  <span>Branch</span>
                  <p-select formControlName="siteId" [options]="sites()" optionLabel="name" optionValue="id" placeholder="Select branch" styleClass="w-full" />
                </div>
                <div class="field">
                  <span>DCR no.</span>
                  <p-inputnumber formControlName="dcrNo" [useGrouping]="false" [min]="1" [max]="99999999" placeholder="Required"
                    styleClass="w-full" inputStyleClass="mono" />
                </div>
                <div class="field">
                  <span>Customer</span>
                  <div class="inline nowrap">
                    <!-- Read-only: the customer follows the invoices added below (user 2026-11-12). -->
                    <input pInputText formControlName="custKey" readonly tabindex="-1" placeholder="Filled from the invoices" class="mono grow cust-ro" />
                    @if (!readOnly()) {
                      <p-button icon="pi pi-search" [text]="true" pTooltip="Show this customer's synced open invoices"
                        [disabled]="!raw().custKey" (onClick)="loadCustomerInvoices()" />
                    }
                  </div>
                  @if (custName()) { <small class="muted">{{ custName() }}@if (customersOnReceipt().length > 1) { + {{ customersOnReceipt().length - 1 }} more (chain payment) }</small> }
                </div>
              </div>

              @if (isCheck()) {
                <div class="sub-box" data-guide="col-check">
                  <div class="sub-title">Check</div>
                  <div class="fields auto">
                    <div class="field"><span>Bank (drawee)</span><input pInputText formControlName="bank" maxlength="50" /></div>
                    <div class="field"><span>Check no.</span><input pInputText formControlName="checkNo" maxlength="20" class="mono" /></div>
                    <div class="field"><span>Check date</span>
                      <p-datepicker formControlName="checkDate" dateFormat="mm/dd/yy" appendTo="body" [showIcon]="!readOnly()" styleClass="w-full" inputStyleClass="mono" /></div>
                    <ng-container *ngTemplateOutlet="amountField" />
                  </div>
                </div>
              }

              @if (raw().receiptType === 'CR' || !readOnly()) {
                <div class="sub-box" data-guide="col-deposit">
                  @if (raw().receiptType === 'CR') {
                    <div class="sub-title">Deposit <span class="muted">· bank statement as of {{ asOf() ? (asOf() | date:'MM/dd/yyyy') : '—' }}</span></div>
                  } @else {
                    <div class="sub-title">Depository bank <span class="muted">· slip no. and deposit date only once the matured check is deposited</span></div>
                  }
                  <div class="fields auto">
                    <div class="field"><span>{{ raw().receiptType === 'CR' ? 'Deposited into' : 'Depository bank' }}</span>
                      <p-select formControlName="depAccountId" [options]="depositAccounts()" optionLabel="label" optionValue="id"
                        [showClear]="!readOnly()" placeholder="Company account" styleClass="w-full" appendTo="body" /></div>
                    <div class="field"><span>Slip / transfer ref. no. <span class="muted">(optional)</span></span><input pInputText formControlName="depSlip" maxlength="30" class="mono" /></div>
                    <div class="field"><span>Deposit date @if (raw().receiptType !== 'CR') { <span class="muted">(when deposited)</span> }</span>
                      <p-datepicker formControlName="depDate" dateFormat="mm/dd/yy" appendTo="body" [showIcon]="!readOnly()" styleClass="w-full" inputStyleClass="mono" /></div>
                    @if (!isCheck()) { <ng-container *ngTemplateOutlet="amountField" /> }
                  </div>
                </div>
              } @else if (!col()?.deposit && col()?.depositoryBank) {
                <div class="sub-box">
                  <div class="sub-title">Depository bank</div>
                  <div class="fields auto">
                    <div class="field"><span>Depository bank</span><div class="ro">{{ col()!.depositoryBank }}</div></div>
                    <div class="field"><span>Deposit</span><div class="ro">Not yet deposited</div></div>
                  </div>
                </div>
              } @else if (col()?.deposit) {
                <div class="sub-box">
                  <div class="sub-title">Deposit</div>
                  <div class="fields auto">
                    <div class="field"><span>Deposited into</span><div class="ro">{{ col()!.deposit!.bank }}</div></div>
                    <div class="field"><span>Slip ref. no.</span><div class="ro mono">{{ col()!.deposit!.slipRefNo || '—' }}</div></div>
                    <div class="field"><span>Deposit date</span><div class="ro mono">{{ col()!.deposit!.depositDate | date:'MM/dd/yyyy' }}</div></div>
                    <div class="field"><span>Bank statement</span><div class="ro">{{ bankNote() }}</div></div>
                  </div>
                </div>
              }
              @if (!isCheck() && raw().receiptType !== 'CR') {
                <div class="fields three"><ng-container *ngTemplateOutlet="amountField" /></div>
              }
              <ng-template #amountField>
                <div class="field" data-guide="col-amount">
                  <span>Amount received</span>
                  <p-inputnumber formControlName="amount" mode="decimal" [minFractionDigits]="2" [maxFractionDigits]="2" [min]="0" styleClass="w-full" inputStyleClass="mono num-in" />
                </div>
              </ng-template>
            </form>

            <section class="card clip" data-guide="col-invoices">
              <div class="card-h between"><span>Applied to invoices</span><span class="count">{{ lines().length }} invoice{{ lines().length === 1 ? '' : 's' }}</span></div>
              @if (!readOnly() || multiCustomer()) {
                <label class="multi-cust">
                  <p-checkbox [ngModel]="multiCustomer()" (ngModelChange)="setMultiCustomer($event)" [binary]="true" [disabled]="readOnly()" />
                  <span>Multiple customer payment <span class="muted">(chain accounts, e.g. SM paying for its branches) — invoices of different customers on this one receipt</span></span>
                </label>
              }
              @if (!readOnly()) {
                <div class="fetch-bar" data-guide="col-fetch">
                  <p-inputnumber [(ngModel)]="fetchNo" [useGrouping]="false" placeholder="Invoice no." [disabled]="fetching() || !!fetched()"
                    (onBlur)="autoFetch()" (keydown.enter)="autoFetch()" />
                  <p-datepicker [ngModel]="fetchDate()" dateFormat="mm/dd/yy" placeholder="Invoice date" [showIcon]="true" [disabled]="true"
                    pTooltip="Filled in from the invoice once its no. is found" />
                  @if (fetched(); as fi) {
                    <p-button label="Add" icon="pi pi-plus" [disabled]="hasLine(fi.id) || otherCustomer(fi)" (onClick)="addFetched()" />
                  } @else {
                    <p-button label="Fetch" icon="pi pi-search" [loading]="fetching()" [disabled]="!raw().siteId || !fetchNo" (onClick)="fetch()" pTooltip="Runs by itself once the invoice no. is in" />
                  }
                  <p-button label="Clear" [text]="true" severity="secondary" (onClick)="clearFetch()" />
                  <span class="muted fetch-note">
                    @if (fetched(); as fi) {
                      {{ fi.docNo }} · {{ fi.docDate | date:'MM/dd/yyyy' }} · {{ fi.custName || fi.custKey }} · open balance <b class="mono">{{ fi.balance | number:'1.2-2' }}</b>
                      @if (fi.homsBalance !== null && fi.homsBalance !== undefined && fi.homsBalance !== fi.balance) {
                        <span [class.bad]="fi.homsBalance <= 0" pTooltip="HOMS's own balance (A/R file AROF4HO): it also counts ORs posted in HOMS outside HOMSys"> · HOMS balance <b class="mono">{{ fi.homsBalance | number:'1.2-2' }}</b></span>
                      }
                      @if (hasLine(fi.id)) { · already added }
                      @else if (otherCustomer(fi)) { · <span class="bad">different customer — one receipt covers one customer only</span> }
                    }
                  </span>
                </div>
                @if (custInvoices().length) {
                  <div class="cust-inv">
                    <div class="sub-title">Synced open invoices of {{ raw().custKey }}</div>
                    <table class="tbl">
                      <thead><tr><th>Invoice</th><th>Date</th><th class="num">Balance</th><th></th></tr></thead>
                      <tbody class="mono">
                        @for (i of custInvoices(); track i.id) {
                          <tr>
                            <td>{{ i.docNo }}</td><td>{{ i.docDate | date:'MM/dd/yyyy' }}</td>
                            <td class="num">{{ i.balance | number:'1.2-2' }}</td>
                            <td><p-button label="Add" [text]="true" size="small" [disabled]="hasLine(i.id)" (onClick)="addInvoice(i)" /></td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
              }
              <div class="tbl-wrap">
                <table class="tbl">
                  <thead>
                    <tr>
                      <th>Invoice</th><th>Date</th><th>Customer</th><th class="num">Total</th><th class="num">RFC</th>
                      <th class="num">Open<br>balance</th><th class="num">Applied</th><th class="num">Deduction</th>
                      @if (hasEwt()) {
                        <th class="c2307"><span class="chk-all">
                          @if (!readOnly()) { <p-checkbox [ngModel]="all2307()" (ngModelChange)="setAll2307($event)" [binary]="true" pTooltip="Tick / untick 2307 att. on every EWT" tooltipPosition="top" /> }
                          2307 att.</span></th>
                        <th>ACCTNO</th>
                      }
                      <th class="num">Amount</th><th>Ref.</th>
                      <th class="num" [pTooltip]="balanceHint()" tooltipPosition="top">{{ balanceLabel() }}</th>
                      @if (!readOnly()) { <th></th> }
                    </tr>
                  </thead>
                  <tbody class="mono">
                    @for (l of lines(); track l.postedInvoiceId) {
                      <tr>
                        <td>{{ l.docNo }}</td>
                        <td>{{ l.docDate | date:'MM/dd/yyyy' }}</td>
                        <td [pTooltip]="l.custName">{{ l.custKey }}</td>
                        <td class="num">{{ l.total | number:'1.2-2' }}</td>
                        <td class="num" [class.neg]="l.rfcTotal < 0">{{ l.rfcTotal | number:'1.2-2' }}</td>
                        <td class="num">{{ l.available | number:'1.2-2' }}</td>
                        <td class="num strong">
                          @if (readOnly()) { {{ (l.applied ?? 0) | number:'1.2-2' }} }
                          @else { <p-inputnumber [(ngModel)]="l.applied" (ngModelChange)="touchLines()" mode="decimal" [minFractionDigits]="2" [maxFractionDigits]="2" [min]="0" inputStyleClass="col-num mono" /> }
                        </td>
                        @if (l.deds[0]; as d) {
                          <ng-container *ngTemplateOutlet="dedCells; context: { $implicit: d, l: l }" />
                        } @else if (readOnly()) {
                          <td class="num nil">—</td>@if (hasEwt()) { <td></td><td></td> }<td class="num nil">—</td><td class="nil">—</td>
                        } @else {
                          <td [attr.colspan]="3 + ewtCols()" class="sans"><p-button label="Add deduction" icon="pi pi-plus" [text]="true" size="small" (onClick)="addDed(l)" /></td>
                        }
                        <td class="num strong">{{ balanceAfter(l) | number:'1.2-2' }}</td>
                        @if (!readOnly()) { <td><p-button icon="pi pi-trash" [text]="true" severity="danger" pTooltip="Remove invoice" (onClick)="removeLine(l)" /></td> }
                      </tr>
                      @for (d of l.deds.slice(1); track $index) {
                        <tr class="ded-sub"><td colspan="7"></td><ng-container *ngTemplateOutlet="dedCells; context: { $implicit: d, l: l }" /><td></td>@if (!readOnly()) { <td></td> }</tr>
                      }
                      @if (l.deds.length && !readOnly()) {
                        <tr class="ded-sub"><td colspan="7"></td><td [attr.colspan]="5 + ewtCols()" class="sans"><p-button label="Add deduction" icon="pi pi-plus" [text]="true" size="small" (onClick)="addDed(l)" /></td></tr>
                      }
                    } @empty {
                      <tr><td colspan="12" class="sans muted">No invoices yet — fetch them above. The customer is filled from them, and at least one is needed to submit.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
              <ng-template #dedCells let-d let-l="l">
                @if (readOnly()) {
                  <td class="sans num ded-name">{{ dedName(d) }}</td>
                  @if (hasEwt()) {
                    @if (d.type === 'Ewt2307') {
                      <td class="c2307">@if (d.with2307) { <i class="pi pi-check" pTooltip="2307 attached"></i> } @else { <span class="nil">—</span> }</td>
                      <td>{{ d.acctNo ?? '—' }}</td>
                    } @else { <td></td><td></td> }
                  }
                  <td class="num">{{ (d.amount ?? 0) | number:'1.2-2' }}</td>
                  <td class="ded-ref">
                    @if (d.reason === 'OTHERS' && d.desc) { <span>{{ d.desc }}</span>@if (d.ref) { <span class="muted"> · </span> } }
                    @if (d.type === 'ServiceInvoice') { <span class="muted">SI </span> }
                    {{ d.ref || (d.reason === 'OTHERS' && d.desc ? '' : '—') }}
                    <ng-container *ngTemplateOutlet="siDoc; context: { $implicit: d }" />
                    <!-- A return holds the receipt's OR / RPDC until the CNC Verifier links its RFC (user 2026-11-24). -->
                    @if (d.isReturn && d.id) {
                      @if (d.rfcNo) {
                        <span class="si-doc ok" [pTooltip]="'Linked ' + (d.rfcLinkedAt | date:'MM/dd/yy hh:mm a') + (d.rfcLinkedBy === 'auto' ? ' automatically (same amount)' : d.rfcLinkedBy === 'pre-encoded' ? ' — pre-encoded from the RFC posted on the invoice' : ' by ' + d.rfcLinkedBy)">
                          <i class="pi pi-check-circle"></i>RFC {{ d.rfcNo }}</span>
                      } @else {
                        <span class="si-doc miss" pTooltip="Waiting for its RFC in HOMS A/R — the receipt goes to HOMS once the CNC Verifier links it">
                          <i class="pi pi-clock"></i>Awaiting RFC</span>
                      }
                    }
                  </td>
                } @else if (d.rfcNo) {
                  <!-- Pre-encoded from the RFC already posted on the invoice (user 2026-11-24): amount and RFC come from HOMS A/R. -->
                  <td class="sans num ded-name">{{ dedName(d) }}</td>
                  @if (hasEwt()) { <td></td><td></td> }
                  <td class="num">{{ (d.amount ?? 0) | number:'1.2-2' }}</td>
                  <td class="ded-ref">RFC {{ d.rfcNo }}
                    <span class="si-doc ok" pTooltip="Pre-encoded: this RFC is already posted on the invoice in HOMS A/R, so it is deducted once, here. Remove it only if it was already applied on another OR in HOMS.">
                      <i class="pi pi-lock"></i>Pre-encoded</span>
                    <p-button icon="pi pi-times" [text]="true" size="small" severity="secondary" pTooltip="Remove (already applied on another OR in HOMS)" (onClick)="removeDed(l, d)" /></td>
                } @else {
                  <td class="sans num"><p-select [ngModel]="d.reason" (ngModelChange)="onDedReason(d, $event); onDedChange(l)" [options]="deductionReasons" optionLabel="label" optionValue="value"
                    placeholder="Deduction" appendTo="body" [filter]="true" filterBy="label" styleClass="ded-pick" [panelStyle]="{ maxWidth: '30rem' }">
                    <ng-template let-r pTemplate="item"><div class="ded-opt"><span>{{ r.label }}</span><small>{{ r.homs }}</small></div></ng-template>
                  </p-select></td>
                  @if (hasEwt()) {
                    @if (d.type === 'Ewt2307') {
                      <td class="c2307"><p-checkbox [ngModel]="d.with2307" (ngModelChange)="set2307(d, $event)" [binary]="true" /></td>
                      <td><p-inputnumber [(ngModel)]="d.acctNo" (ngModelChange)="touchLines()" [useGrouping]="false" [min]="1" [max]="99999"
                        pTooltip="HOMS GL: 10507 with the 2307, 10508 without" tooltipPosition="top" inputStyleClass="col-acct mono" /></td>
                    } @else { <td></td><td></td> }
                  }
                  <td class="num"><p-inputnumber [(ngModel)]="d.amount" (ngModelChange)="onDedChange(l)" mode="decimal" [minFractionDigits]="2" [maxFractionDigits]="2" [min]="0" inputStyleClass="col-num mono" /></td>
                  <td class="ded-ref">
                    @if (d.reason === 'OTHERS') {
                      <input pInputText [(ngModel)]="d.desc" (ngModelChange)="touchLines()" maxlength="100" class="col-desc" placeholder="Description (required)" />
                    }
                    <input pInputText [(ngModel)]="d.ref" (ngModelChange)="touchLines()" maxlength="50" class="col-ref"
                      [placeholder]="d.type === 'ServiceInvoice' ? 'SI no. (required)' : 'Ref.'" />
                    @if (d.type === 'ServiceInvoice') {
                      @if (d.attachmentId || d.docFile) {
                        <ng-container *ngTemplateOutlet="siDoc; context: { $implicit: d }" />
                      } @else {
                        <input #siFile type="file" accept=".pdf,.jpg,.jpeg,.png" hidden (change)="pickSiDoc(d, siFile)" />
                        <p-button icon="pi pi-paperclip" [text]="true" size="small" severity="warn" (onClick)="siFile.click()"
                          pTooltip="Attach the scanned Service Invoice — without it this deduction is not sent to HOMS" />
                      }
                    }
                    <p-button icon="pi pi-times" [text]="true" size="small" severity="secondary" pTooltip="Remove deduction" (onClick)="removeDed(l, d)" /></td>
                }
              </ng-template>
              <!-- A Service Invoice's scanned copy: attached (view) / picked, uploaded on Save / missing = not in HOMS yet. -->
              <ng-template #siDoc let-d>
                @if (d.type === 'ServiceInvoice') {
                  @if (d.attachmentId) {
                    <a href="" class="si-doc ok" (click)="$event.preventDefault(); view(d.attachmentId)"
                      [pTooltip]="d.homsSentAt ? 'In HOMS (ordeduc2) since ' + (d.homsSentAt | date:'MM/dd/yy hh:mm a') : 'Scanned copy attached'">
                      <i class="pi pi-paperclip"></i>{{ d.homsSentAt ? 'In HOMS' : 'Scanned' }}</a>
                  } @else if (d.docFile) {
                    <span class="si-doc ok" pTooltip="Uploaded when you save"><i class="pi pi-paperclip"></i>{{ d.docFile.name }}
                      <i class="pi pi-times si-x" (click)="d.docFile = null; touchLines()"></i></span>
                  } @else {
                    <span class="si-doc miss" pTooltip="No scanned copy yet — not sent to HOMS (hanging balance)"><i class="pi pi-exclamation-triangle"></i>No scan</span>
                  }
                }
              </ng-template>
            </section>

            <section class="card remarks">
              <label>Remarks <span class="muted">optional</span></label>
              <textarea pTextarea [formControl]="form.controls.remarks" rows="3" maxlength="500" placeholder="Add a note for the custodian or audit trail"></textarea>
            </section>
          </div>

          <aside class="rv-side">
            <section class="card" data-guide="col-allocation">
              <div class="card-h">Allocation</div>
              <div class="alloc">
                <div><span>Received</span><span class="mono">{{ raw().amount ?? 0 | number:'1.2-2' }}</span></div>
                <div><span>Applied</span><span class="mono">{{ appliedTotal() | number:'1.2-2' }}</span></div>
                <div><span>Deductions</span><span class="mono">{{ deductionTotal() | number:'1.2-2' }}</span></div>
                <div class="total" [class.bad]="unapplied() < 0"><span>Unapplied (on-account)</span><span class="mono">{{ unapplied() | number:'1.2-2' }}</span></div>
              </div>
              @if (raw().amount) {
                @if (unapplied() === 0) {
                  <div class="note ok"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12l5 5 9-10"></path></svg>Fully allocated</div>
                } @else if (unapplied() > 0) {
                  <div class="note info">{{ unapplied() | number:'1.2-2' }} kept on-account</div>
                } @else {
                  <div class="note err">Applied more than received</div>
                }
              }
            </section>

            <section class="card" data-guide="col-docs">
              <div class="card-h between"><span>Supporting documents</span><span class="hint">PDF, JPG, PNG · 10 MB · photos are shrunk</span></div>
              <div class="files">
                @if (col(); as c) {
                  @for (a of c.attachments; track a.id) {
                    <div class="file">
                      <div class="file-ic"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"></path><path d="M14 3v5h5"></path></svg></div>
                      <div class="file-txt">
                        @if (a.missing) {
                          <span class="strong">{{ a.fileName }}</span>
                          <span class="file-miss">File missing — upload it again
                            @if (a.canReupload) {
                              <input #re type="file" [accept]="reuploadAccept(a.fileName)" hidden (change)="reupload(a.id, re)" />
                              <button type="button" class="upload" [disabled]="uploading()" (click)="re.click()">Upload again</button>
                            }
                          </span>
                        } @else {
                          <a href="" (click)="$event.preventDefault(); view(a.id)">{{ a.fileName }}</a>
                        }
                        @if (c.canEdit || c.canUpdateDocs) {
                          <div class="file-kind">
                            <p-select [ngModel]="a.kind === 'Unspecified' ? null : a.kind" (ngModelChange)="relabel(a.id, $event, a.note)" [options]="kindOptionsFor(a.kind)"
                              optionLabel="label" optionValue="value" placeholder="What is it?" appendTo="body" size="small" />
                            <input pInputText #noteIn [value]="a.note ?? ''" maxlength="100" placeholder="Note" class="file-note"
                              (blur)="noteIn.value !== (a.note ?? '') && relabel(a.id, a.kind, noteIn.value)" />
                          </div>
                        } @else {
                          <span class="strong">{{ kindLabel(a.kind) }}@if (a.note) { · {{ a.note }} }</span>
                        }
                        <span>{{ a.size / 1024 | number:'1.0-0' }} KB · {{ a.uploadedBy }}</span>
                      </div>
                      @if (c.canEdit) { <p-button icon="pi pi-trash" [text]="true" severity="danger" (onClick)="removeAttachment(a.id)" /> }
                    </div>
                  } @empty { <div class="muted">No file attached yet.</div> }
                  @if (c.canEdit) {
                    <input #file type="file" accept=".pdf,.jpg,.jpeg,.png" multiple hidden (change)="upload(file)" />
                    <div class="upload-row">
                      <p-select [(ngModel)]="uploadKind" [options]="attachmentKinds()" optionLabel="label" optionValue="value" placeholder="What is it?" appendTo="body" size="small" />
                      <button type="button" class="upload" [disabled]="uploading() || !uploadKind" (click)="file.click()"
                        [title]="uploadKind ? '' : 'Pick what the file is first'">{{ uploading() ? 'Uploading…' : 'Upload file' }}</button>
                    </div>
                  }
                } @else if (canEncode) {
                  <!-- New collection: files wait here and are uploaded right after the first Save. -->
                  @for (f of pendingFiles(); track $index) {
                    <div class="file">
                      <div class="file-ic"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"></path><path d="M14 3v5h5"></path></svg></div>
                      <div class="file-txt"><span class="strong">{{ f.file.name }}</span>
                        <div class="file-kind">
                          <p-select [(ngModel)]="f.kind" [options]="attachmentKinds()" optionLabel="label" optionValue="value" appendTo="body" size="small" />
                          <input pInputText [(ngModel)]="f.note" maxlength="100" placeholder="Note" class="file-note" />
                        </div>
                        <span>{{ f.file.size / 1024 | number:'1.0-0' }} KB · attached when you save</span></div>
                      <p-button icon="pi pi-trash" [text]="true" severity="danger" (onClick)="removePending($index)" />
                    </div>
                  } @empty { <div class="muted">No file attached yet.</div> }
                  <input #newFile type="file" accept=".pdf,.jpg,.jpeg,.png" multiple hidden (change)="upload(newFile)" />
                  <div class="upload-row">
                    <p-select [(ngModel)]="uploadKind" [options]="attachmentKinds()" optionLabel="label" optionValue="value" placeholder="What is it?" appendTo="body" size="small" />
                    <button type="button" class="upload" [disabled]="!uploadKind" (click)="newFile.click()"
                      [title]="uploadKind ? '' : 'Pick what the file is first'">Upload file</button>
                  </div>
                }
              </div>
            </section>
          </aside>
        </div>
      </main>
    </div>

    <p-dialog header="Update supporting documents" [(visible)]="docsVisible" [modal]="true" [style]="{ width: '520px' }">
      <p class="muted mt-0">Upload the scanned Service Invoice of each deduction. Once uploaded it is sent to HOMS (ordeduc2) and leaves the hanging balance.</p>
      @for (d of missingSi(); track d.id) {
        <div class="si-row">
          <span class="mono">Inv {{ d.docNo }}</span><span>SI {{ d.reference || '—' }}</span><span class="mono">{{ d.amount | number:'1.2-2' }}</span>
          <input #docIn type="file" accept=".pdf,.jpg,.jpeg,.png" hidden (change)="uploadSiDoc(d.id, docIn)" />
          <p-button label="Upload scan" icon="pi pi-upload" size="small" [loading]="uploading()" (onClick)="docIn.click()" />
        </div>
      } @empty { <p>All Service Invoices have their scanned copy.</p> }
      <ng-template pTemplate="footer"><p-button label="Close" [text]="true" (onClick)="docsVisible = false" /></ng-template>
    </p-dialog>

    <p-dialog header="Void collection" [(visible)]="voidVisible" [modal]="true" [style]="{ width: '420px' }">
      <textarea pTextarea [(ngModel)]="voidReason" rows="3" class="w-full" placeholder="Reason (required)"></textarea>
      <ng-template pTemplate="footer">
        <p-button label="Cancel" [text]="true" (onClick)="voidVisible = false" />
        <p-button label="Void" severity="danger" [disabled]="!voidReason.trim()" [loading]="busy()" (onClick)="doVoid()" />
      </ng-template>
    </p-dialog>

    <p-dialog header="Pull out / Replace PDC" [(visible)]="pulloutVisible" [modal]="true" [style]="{ width: '440px' }">
      <div class="flex gap-3 mb-2">
        <label class="flex align-items-center gap-1"><input type="radio" name="pullout" value="PulledOut" [(ngModel)]="pulloutType" /> Pulled out</label>
        <label class="flex align-items-center gap-1"><input type="radio" name="pullout" value="Replaced" [(ngModel)]="pulloutType" /> Replaced</label>
      </div>
      <textarea pTextarea [(ngModel)]="pulloutReason" rows="3" class="w-full"
        [placeholder]="pulloutType === 'Replaced' ? 'Reason and the replacing check / receipt (required)' : 'Reason (required)'"></textarea>
      <small class="block mt-2 text-color-secondary">
        Its RPDC is cancelled in HOMS too; the PDC is voided once that's done. Encode a replacing check or payment as its own collection.
      </small>
      <ng-template pTemplate="footer">
        <p-button label="Cancel" [text]="true" (onClick)="pulloutVisible = false" />
        <p-button [label]="pulloutType === 'Replaced' ? 'Replace' : 'Pull out'" severity="danger" [disabled]="!pulloutReason.trim()" [loading]="busy()" (onClick)="doPullout()" />
      </ng-template>
    </p-dialog>

    <p-dialog header="Return to branch" [(visible)]="returnVisible" [modal]="true" [style]="{ width: '420px' }">
      <textarea pTextarea [(ngModel)]="returnReason" rows="3" class="w-full" placeholder="What the custodian must fix (required)"></textarea>
      <ng-template pTemplate="footer">
        <p-button label="Cancel" [text]="true" (onClick)="returnVisible = false" />
        <p-button label="Return" severity="warn" [disabled]="!returnReason.trim()" [loading]="busy()" (onClick)="doReturn()" />
      </ng-template>
    </p-dialog>

    <p-dialog header="Record PDC deposit" [(visible)]="depositVisible" [modal]="true" [style]="{ width: '420px' }">
      <div class="field"><label>Deposited into (company account)</label>
        <p-select [(ngModel)]="dep.accountId" [options]="depositAccounts()" optionLabel="label" optionValue="id" placeholder="Select account" appendTo="body" /></div>
      <div class="field"><label>Deposit slip ref. no. <span class="muted">(optional)</span></label><input pInputText [(ngModel)]="dep.slip" maxlength="30" /></div>
      <div class="field"><label>Deposit date</label><p-datepicker [(ngModel)]="dep.date" dateFormat="mm/dd/yy" appendTo="body" [showIcon]="true" /></div>
      <ng-template pTemplate="footer">
        <p-button label="Cancel" [text]="true" (onClick)="depositVisible = false" />
        <p-button label="Save deposit" [disabled]="!dep.accountId || !dep.date" [loading]="busy()" (onClick)="doDeposit()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    /* Page styles live in styles.scss under .rv (Receipt Verification design). */
    :host { display: block; }
    .ra-pick { cursor: pointer; }
    .ra-pick:hover { background: #e2e8f0; }
    .col-desc { width: 9rem; margin-right: 4px; }
    .si-doc { display: inline-flex; align-items: center; gap: 3px; margin-left: 4px; font-size: 12px; white-space: nowrap; }
    .si-doc.ok { color: #15803d; }
    .si-doc.miss { color: #b45309; }
    .si-x { cursor: pointer; color: #64748b; }
    .ded-opt { display: flex; flex-direction: column; white-space: normal; }
    .ded-opt small { color: #64748b; font-size: 11px; }
    .ded-name { white-space: normal; max-width: 14rem; }
    .file-kind { display: flex; gap: 6px; margin: 2px 0; }
    .file-note { width: 7rem; height: 30px; font-size: 12px; }
    .upload-row { display: flex; gap: 8px; align-items: center; }
    .upload-row .upload { flex: 1; }
    .si-row { display: grid; grid-template-columns: 7rem 1fr 6rem auto; gap: 8px; align-items: center; padding: 6px 0; border-bottom: 1px solid #eef2f6; }
  `]
})
export class CollectionPageComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  protected router = inject(Router);
  private api = inject(CollectionService);
  private toolbar = inject(GlobalToolbarService);
  private tabBar = inject(TabBarService);
  private toast = inject(MessageService);
  private auth = inject(AuthService);
  private bank = inject(BankStatementService);

  protected readonly receiptTypes = RECEIPT_TYPES;
  // Finance's full selection list (user 2026-11-21); each sets the type and HOMS's ordeduc2 code.
  protected readonly deductionReasons = DEDUCTION_REASONS;
  /** Supporting-document types (maintained by the Finance Manager), inactive ones too for older files' labels. */
  protected docKinds = signal<CollectionDocumentKindDto[]>([]);
  /** "What is it?" options: active types offered for the selected receipt type, in the maintained order — a CR shows
   *  Collection Receipt but not the PR / AR copies (user 2026-11-23). */
  protected attachmentKinds = computed(() => {
    const rt = this.raw().receiptType ?? '';
    return this.docKinds().filter(k => k.isActive && (!k.receiptTypes.length || k.receiptTypes.includes(rt)))
      .map(k => ({ label: k.label, value: k.code }));
  });
  /** A saved file's options: also its own type when that isn't offered now (deactivated, or another receipt type). */
  protected kindOptionsFor(code: string | null) {
    const opts = this.attachmentKinds();
    const own = this.docKinds().find(k => k.code === code);
    return !own || opts.some(o => o.value === code) ? opts : [...opts, { label: own.label, value: own.code }];
  }
  protected kindLabel(code: string | null | undefined) { return documentKindLabel(this.docKinds(), code); }

  protected readonly statusLabel = statusLabel;
  protected readonly sev = statusSeverity;
  protected dedName(d: { type: DeductionType | null; reason: string | null }) { return d.type ? deductionName(d.type, d.reason) : '—'; }

  form = this.fb.group({
    siteId: [null as number | null],
    receiptType: ['CR' as ReceiptType],
    receiptNo: [''],
    dcrNo: [null as number | null],
    receiptDate: [new Date() as Date | null],
    paymentMode: ['BankTransfer' as PaymentMode],
    amount: [null as number | null],
    custKey: [''],
    bank: [''],
    checkNo: [''],
    checkDate: [null as Date | null],
    depAccountId: [null as number | null],
    depSlip: [''],
    depDate: [null as Date | null],
    remarks: [''],
  });

  sites = signal<CollectionSiteDto[]>([]);
  col = signal<CollectionDto | null>(null);
  lines = signal<Line[]>([]);
  /** Fetch bar above the invoice table: one invoice at a time; once HO has synced it, Add replaces Fetch. */
  fetchNo: number | null = null;
  fetched = signal<OpenInvoiceDto | null>(null);
  /** Invoice date shown beside the no. (user 2026-11-13): read-only, auto-filled from the invoice once it's found. */
  fetchDate = computed(() => this.toDate(this.fetched()?.docDate));
  /** Soft copies picked before the first Save; uploaded right after it. */
  pendingFiles = signal<PendingFile[]>([]);
  /** What the next uploaded file(s) are (picked before Upload). */
  uploadKind: string | null = null;
  docsVisible = false;
  /** Service Invoice deductions still without their scanned copy ("Update supporting documents"). */
  protected missingSi = computed(() => (this.col()?.deductions ?? []).filter(d => d.type === 'ServiceInvoice' && !d.attachmentId));
  /** Chain account paying several customers on this receipt: invoices of different customers allowed. */
  multiCustomer = signal(false);
  custInvoices = signal<OpenInvoiceDto[]>([]);
  apiError = signal<string | null>(null);
  saving = signal(false);
  busy = signal(false);
  fetching = signal(false);
  uploading = signal(false);
  refreshing = signal(false);
  private formTick = signal(0);   // bumps on form/grid edits so computed totals refresh

  /** Finance (verify / manage only) opens saved collections here but never creates one. */
  protected readonly canEncode = this.auth.isAdmin() || this.auth.hasPermission('collections-encode');
  /** Custodian Verifier: may start a Remittance Advice instead of a CR. */
  protected readonly canEncodeRa = this.auth.isAdmin() || this.auth.hasPermission('collections-ra-encode');
  protected readOnly = computed(() => this.col() ? !this.col()!.canEdit : !this.canEncode);
  /** Raw form values (includes disabled controls, which form.value drops in read-only mode). */
  protected raw = computed(() => { this.formTick(); return this.form.getRawValue(); });
  protected modeOptions = computed(() => {
    this.formTick();
    const rt = this.form.controls.receiptType.value;
    return PAYMENT_MODES.filter(m => (rt === 'CR') === (m.value !== 'PostDatedCheck'));
  });
  protected isCheck = computed(() => { this.formTick(); return ['Check', 'PostDatedCheck'].includes(this.form.controls.paymentMode.value ?? ''); });
  protected custName = computed(() => {
    this.formTick();
    const key = this.form.controls.custKey.value;
    return this.lines().find(l => l.custKey === key)?.custName ?? (this.col()?.custKey === key ? this.col()!.custName : '');
  });
  protected appliedTotal = computed(() => { this.formTick(); return this.round(this.lines().reduce((s, l) => s + (l.applied ?? 0), 0)); });
  /** Status tracker (shared with the Collections list preview): see collectionSteps. */
  protected steps = computed<Step[]>(() => { const c = this.col(); return c ? collectionSteps(c) : []; });
  protected guide = computed<CollectionGuide | null>(() => { const c = this.col(); return c ? collectionGuide(c) : null; });
  protected hdocs = computed<HomsDocRow[]>(() => { const c = this.col(); return c ? homsDocs(c) : []; });

  /** Invoice balance after this receipt (live while editing): open balance − applied − deductions. A voided receipt
   *  or bounced PDC doesn't count, so its invoices keep their open balance. */
  protected balanceAfter(l: { available: number; applied: number | null; deds: { type: DeductionType | null; amount: number | null }[] }) {
    const c = this.col();
    if (c && (c.verificationStatus === 'Voided' || c.pdcOutcome === 'Bounced')) return l.available;
    return this.round(l.available - (l.applied ?? 0) - l.deds.reduce((t, d) => t + (d.type ? d.amount ?? 0 : 0), 0));
  }
  /** "Current Balance" once the receipt is Deposited (on the bank statement), else "Balance To Be". */
  protected balanceLabel() { return this.col()?.paymentStatus === 'Deposited' ? 'Current Balance' : 'Balance To Be'; }
  protected balanceHint() {
    return this.col()?.paymentStatus === 'Deposited'
      ? 'Invoice balance after this receipt — its deposit is on the bank statement'
      : 'Invoice balance once this receipt goes through — not yet deposited';
  }

  /** The 2307 att. / ACCTNO columns show while any deduction on the receipt is an EWT. */
  protected hasEwt = computed(() => { this.formTick(); return this.lines().some(l => l.deds.some(d => d.type === 'Ewt2307')); });
  protected ewtCols = computed(() => this.hasEwt() ? 2 : 0);
  private ewtDeds() { return this.lines().flatMap(l => l.deds.filter(d => d.type === 'Ewt2307')); }
  /** Header "check all": ticked when every EWT on the receipt has its 2307. */
  protected all2307 = computed(() => { this.formTick(); const e = this.ewtDeds(); return e.length > 0 && e.every(d => d.with2307); });

  protected deductionTotal = computed(() => { this.formTick(); return this.round(this.lines().reduce((s, l) => s + l.deds.reduce((t, d) => t + (d.type ? d.amount ?? 0 : 0), 0), 0)); });
  protected unapplied = computed(() => { this.formTick(); return this.round((this.form.controls.amount.value ?? 0) - this.appliedTotal()); });

  voidVisible = false;
  voidReason = '';
  pulloutVisible = false;
  pulloutType: 'PulledOut' | 'Replaced' = 'PulledOut';
  pulloutReason = '';
  returnVisible = false;
  returnReason = '';
  depositVisible = false;
  dep = { accountId: null as number | null, slip: '', date: null as Date | null };
  depositAccounts = signal<BankAccountOptionDto[]>([]);
  asOf = signal<string | null>(null);
  private accountsSite: number | null = null;

  private currentTabKey = NEW_KEY;
  private navSub?: Subscription;
  private formSub?: Subscription;

  ngOnInit() {
    this.api.mySites().subscribe(res => {
      this.sites.set(res.data ?? []);
      if (!this.form.value.siteId && this.sites().length === 1) this.form.patchValue({ siteId: this.sites()[0].id });
    });
    this.formSub = this.form.valueChanges.subscribe(() => {
      this.formTick.update(n => n + 1);
      this.loadAccounts(this.form.getRawValue().siteId);
    });
    this.bank.asOf().subscribe(res => this.asOf.set(res.data?.asOfDate ?? null));
    this.api.documentKinds(true).subscribe(res => this.docKinds.set(res.data ?? []));
    this.handleNavState();
    this.navSub = this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.handleNavState());
    this.tabBar.registerDirtyChecker(NEW_KEY, () => this.isNewDirty());
    this.syncToolbar();
  }

  ngOnDestroy() {
    if (!this.col() && this.isNewDirty()) {
      this.tabBar.updateTabState(NEW_KEY, { draftForm: this.form.getRawValue(), draftLines: this.lines() });
    }
    this.tabBar.unregisterDirtyChecker(NEW_KEY);
    this.tabBar.unregisterDirtyChecker(this.currentTabKey);
    this.toolbar.clear();
    this.navSub?.unsubscribe();
    this.formSub?.unsubscribe();
  }

  private isNewDirty() {
    return !this.col() && (!!this.form.value.receiptNo?.trim() || !!this.form.value.amount || this.lines().length > 0 || this.pendingFiles().length > 0);
  }

  private handleNavState() {
    const state = history.state as Record<string, unknown>;
    const id = state?.['collectionId'] as number | undefined;
    if (id) {
      if (id !== this.col()?.id) this.load(id);
      return;
    }
    if (this.col()) this.resetForm();
    const draft = state?.['draftForm'] as Record<string, unknown> | undefined;
    if (draft) {
      // Tab state round-trips through localStorage, so dates come back as strings.
      for (const k of ['receiptDate', 'checkDate', 'depDate']) if (draft[k]) draft[k] = new Date(draft[k] as string);
      this.form.patchValue(draft);
      this.lines.set((state['draftLines'] as Line[]) ?? []);
      this.tabBar.updateTabState(NEW_KEY, undefined);
    }
  }

  private load(id: number) {
    this.refreshing.set(true);
    this.api.get(id).subscribe({
      next: res => { this.refreshing.set(false); if (res.data) this.show(res.data); },
      error: err => { this.refreshing.set(false); this.apiError.set(err?.error?.message ?? 'Could not load the collection.'); }
    });
  }

  /** Puts a saved collection on the form and opens/updates its edit tab. */
  private show(c: CollectionDto) {
    this.col.set(c);
    this.apiError.set(null);
    this.custInvoices.set([]);
    this.form.patchValue({
      siteId: c.siteId, receiptType: c.receiptType, receiptNo: c.receiptNo, dcrNo: c.dcrNo, receiptDate: this.toDate(c.receiptDate),
      paymentMode: c.paymentMode, amount: c.amount, custKey: c.custKey,
      bank: c.bank ?? '', checkNo: c.checkNo ?? '', checkDate: this.toDate(c.checkDate),
      depAccountId: c.deposit?.bankAccountId ?? c.depositoryAccountId ?? null, depSlip: c.deposit?.slipRefNo ?? '', depDate: this.toDate(c.deposit?.depositDate ?? null),
      remarks: c.remarks ?? '',
    }, { emitEvent: true });
    this.multiCustomer.set(c.multiCustomer);
    this.lines.set(c.invoices.map(i => {
      const ded = c.deductions.filter(d => d.postedInvoiceId === i.postedInvoiceId);
      return {
        postedInvoiceId: i.postedInvoiceId, docNo: i.docNo, docDate: i.docDate, custKey: i.custKey, custName: i.custName,
        total: i.total, rfcTotal: i.rfcTotal, available: i.availableBalance, applied: i.amountApplied,
        deds: ded.map(d => ({ reason: d.reason, type: d.type, amount: d.amount, ref: d.reference ?? '', with2307: d.with2307, acctNo: d.acctNo,
          desc: d.description ?? '', attachmentId: d.attachmentId, homsSentAt: d.homsSentAt, docFile: null,
          id: d.id, isReturn: d.isReturn, rfcNo: d.rfcNo, rfcLinkedAt: d.rfcLinkedAt, rfcLinkedBy: d.rfcLinkedBy })),
      };
    }));
    // Branch and type are fixed once saved; everything is fixed once submitted.
    this.form.controls.siteId.disable({ emitEvent: false });
    if (c.canEdit) this.form.enable({ emitEvent: false }); else this.form.disable({ emitEvent: false });
    this.form.controls.siteId.disable({ emitEvent: false });
    this.form.markAsPristine();

    this.tabBar.unregisterDirtyChecker(this.currentTabKey);
    this.currentTabKey = `/collections#${c.id}`;
    this.tabBar.openTab({ key: this.currentTabKey, label: `${c.receiptType} ${c.receiptNo}`, route: '/collections', icon: 'pi-wallet', state: { collectionId: c.id } });
    this.tabBar.registerDirtyChecker(this.currentTabKey, () => this.form.dirty);
    this.syncToolbar();
  }

  private resetForm() {
    this.tabBar.unregisterDirtyChecker(this.currentTabKey);
    this.col.set(null);
    this.apiError.set(null);
    this.form.enable({ emitEvent: false });
    this.form.reset({ siteId: this.sites().length === 1 ? this.sites()[0].id : null, receiptType: 'CR', paymentMode: 'BankTransfer', receiptDate: new Date() });
    this.lines.set([]);
    this.clearFetch();
    this.pendingFiles.set([]);
    this.multiCustomer.set(false);
    this.custInvoices.set([]);
    this.currentTabKey = NEW_KEY;
    this.tabBar.registerDirtyChecker(NEW_KEY, () => this.isNewDirty());
    this.syncToolbar();
  }

  private syncToolbar() {
    const c = this.col();
    this.toolbar.set({
      title: c ? `Collection — ${c.receiptType} ${c.receiptNo}` : 'New Collection',
      save: this.canEncode ? { onClick: () => this.save(), loading: this.saving, disabled: this.readOnly } : undefined,
      add: this.canEncode ? { onClick: () => this.newCollection() } : undefined,
      refresh: { onClick: () => c ? this.load(c.id) : this.resetForm(), loading: this.refreshing },
      list: { onClick: () => this.router.navigate(['/collections/list']) },
    });
  }

  private newCollection() {
    if (this.col()) this.tabBar.switchToDefaultTab(NEW_KEY);
    else this.resetForm();
  }

  /** Deposit-account picklist of the branch (refetched only when the branch changes). */
  private loadAccounts(siteId: number | null) {
    if (siteId === this.accountsSite) return;
    this.accountsSite = siteId;
    if (!siteId) { this.depositAccounts.set([]); return; }
    this.bank.depositAccounts(siteId).subscribe(res => {
      const list = res.data ?? [];
      // A saved slip keeps showing its account even if it was since unlinked or deactivated.
      const d = this.col()?.deposit;
      if (d?.bankAccountId && !list.some(a => a.id === d.bankAccountId)) list.push({ id: d.bankAccountId, label: d.bank ?? '', accountName: '' });
      this.depositAccounts.set(list);
    });
  }

  onReceiptTypeChange() {
    const rt = this.form.controls.receiptType.value;
    this.form.patchValue({ paymentMode: rt === 'CR' ? 'BankTransfer' : 'PostDatedCheck' });
  }

  // ── fetch invoices (HOMSys holds every invoice in HOMS's A/R file, AROF4HO) ──

  /** Clear: empty the fetch bar and drop a fetched-but-not-added invoice. */
  clearFetch() {
    this.fetching.set(false);
    this.fetched.set(null);
    this.fetchNo = null;
  }

  /** Add: put the fetched invoice on the table, then the bar is ready for the next one. */
  addFetched() {
    const i = this.fetched();
    if (i) this.addInvoice(i);
    this.clearFetch();
  }

  /** Runs by itself once the invoice no. is in (and on Fetch). */
  autoFetch() {
    if (this.fetchNo && !this.fetching() && !this.fetched() && this.form.getRawValue().siteId) this.fetch();
  }

  /**
   * By invoice no. alone (user 2026-11-12): LegacyMasterWatcher copies every invoice and RFC from HOMS's A/R open file
   * (F:\HOMS\RAM\AROF4HO.DBF) into HOMSys, so there is nothing to ask HO for. An invoice shows up once HO has posted
   * the branch's sales to A/R, usually a few days after its end of day.
   */
  fetch() {
    const siteId = this.form.getRawValue().siteId;
    const no = this.fetchNo;
    if (!siteId || !no) {
      this.toast.add({ severity: 'warn', summary: 'Fetch', detail: 'Choose the branch and enter the invoice no.' });
      return;
    }
    this.fetched.set(null);
    this.fetching.set(true);
    this.api.invoices(siteId, { docNos: [no] }).subscribe({
      next: res => {
        this.fetching.set(false);
        const found = res.data?.[0];
        if (found) this.fetched.set(found);
        else this.toast.add({ severity: 'warn', summary: 'Fetch', life: 8000,
          detail: `Invoice ${no} isn't in HOMS's A/R for this branch yet. Check the no.; a new invoice appears once HO has posted the branch's sales to A/R.` });
      },
      error: err => { this.fetching.set(false); this.toast.add({ severity: 'error', summary: 'Fetch', detail: err?.error?.message ?? 'Lookup failed.' }); }
    });
  }

  loadCustomerInvoices() {
    const v = this.form.getRawValue();
    if (!v.siteId || !v.custKey) return;
    this.api.invoices(v.siteId, { custKey: v.custKey.trim(), openOnly: true }).subscribe({
      next: res => {
        this.custInvoices.set(res.data ?? []);
        if (!res.data?.length) this.toast.add({ severity: 'info', summary: 'Invoices', detail: 'No synced open invoices for this customer — fetch them by invoice no.' });
      },
      error: err => this.toast.add({ severity: 'error', summary: 'Invoices', detail: err?.error?.message ?? 'Lookup failed.' })
    });
  }

  hasLine(id: number) { return this.lines().some(l => l.postedInvoiceId === id); }

  /** Adds an invoice, pre-filling Applied with what is left of the amount received (capped at its balance). */
  addInvoice(i: OpenInvoiceDto) {
    if (this.hasLine(i.id)) return;
    if (this.otherCustomer(i)) {
      this.toast.add({ severity: 'warn', summary: 'Invoice', detail: `Invoice ${i.docNo} is for customer ${i.custKey} — one receipt covers one customer only (${this.lines()[0].custKey}). For a chain account paying several, tick Multiple customer payment.` });
      return;
    }
    if (i.balance <= 0) {
      this.toast.add({ severity: 'info', summary: 'Invoice', detail: `Invoice ${i.docNo} has no open balance.` });
      return;
    }
    const left = Math.max(0, this.unapplied());
    // RFCs already posted on it come in as "Return from customer" rows (user 2026-11-24): the open balance is already net
    // of them, so the line starts from the balance before them and deducts each RFC once, as a row.
    const rfcs = i.freeRfcs ?? [];
    const rfcDeds: Ded[] = rfcs.map(r => ({ reason: 'RETURN_CUSTOMER', type: 'RfcBoRtv' as DeductionType, amount: r.amount, ref: `RFC ${r.rfcNo}`,
      with2307: false, acctNo: null, desc: '', attachmentId: null, homsSentAt: null, docFile: null, isReturn: true, rfcNo: r.rfcNo }));
    this.lines.update(ls => [...ls, {
      postedInvoiceId: i.id, docNo: i.docNo, docDate: i.docDate, custKey: i.custKey, custName: i.custName,
      total: i.total, rfcTotal: i.rfcTotal, available: this.round(i.balance + rfcs.reduce((t, r) => t + r.amount, 0)),
      applied: this.round(Math.min(left, i.balance)) || null, deds: rfcDeds,
    }]);
    if (rfcs.length) this.toast.add({ severity: 'info', summary: 'RFC', detail: `Invoice ${i.docNo}: RFC ${rfcs.map(r => r.rfcNo).join(', ')} pre-encoded as return${rfcs.length > 1 ? 's' : ''} — no need to add ${rfcs.length > 1 ? 'them' : 'it'}.` });
    // The receipt's customer follows its invoices (the first one sets it; a chain payment keeps the first).
    if (this.lines().length === 1 || !this.multiCustomer()) { if (this.form.controls.custKey.value !== i.custKey) this.form.patchValue({ custKey: i.custKey }); }
    this.form.markAsDirty();
  }

  /** One receipt = one customer: true when the receipt already holds another customer's invoices. */
  otherCustomer(i: OpenInvoiceDto) { const first = this.lines()[0]; return !this.multiCustomer() && !!first && first.custKey !== i.custKey; }

  /** Customers on the receipt so far (distinct). */
  customersOnReceipt = computed(() => [...new Set(this.lines().map(l => l.custKey))]);

  setMultiCustomer(on: boolean) {
    if (!on && this.customersOnReceipt().length > 1) {
      this.toast.add({ severity: 'warn', summary: 'Customers', detail: 'This receipt already has invoices of several customers — remove them first.' });
      this.multiCustomer.set(true);
      return;
    }
    this.multiCustomer.set(on);
    this.form.markAsDirty();
  }

  addDed(l: Line) {
    l.deds = [...l.deds, { reason: null, type: null, amount: null, ref: '', with2307: false, acctNo: null, desc: '', attachmentId: null, homsSentAt: null, docFile: null }];
    this.lines.update(ls => [...ls]); this.touchLines();
  }

  /** A Service Invoice's scanned copy picked in the grid: uploaded and linked to its row right after Save. */
  pickSiDoc(d: Ded, input: HTMLInputElement) {
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name) || f.size > 10 * 1024 * 1024) {
      this.toast.add({ severity: 'warn', summary: 'Service Invoice', detail: `${f.name}: PDF, JPG or PNG up to 10 MB only.` });
      return;
    }
    d.docFile = f;
    this.touchLines();
  }
  removeDed(l: Line, d: Ded) {
    if (d.rfcNo) l.available = this.round(l.available - (d.amount ?? 0));   // the RFC still reduces the invoice
    l.deds = l.deds.filter(x => x !== d);
    this.recalcApplied(l);
    this.lines.update(ls => [...ls]); this.touchLines();
  }

  /** A deduction's amount or selection changed: the invoice's applied amount follows it. */
  onDedChange(l: Line) { this.recalcApplied(l); this.touchLines(); }

  /**
   * Applied follows the deductions (user 2026-11-24): applied = the invoice's available amount − every deduction on it,
   * but never more than what is left of the amount received (a partial payment). Typing Applied by hand still works;
   * it's recomputed only when a deduction changes.
   */
  private recalcApplied(l: Line) {
    const deds = l.deds.reduce((t, d) => t + (d.type ? d.amount ?? 0 : 0), 0);
    let applied = Math.max(0, this.round(l.available - deds));
    const received = this.form.controls.amount.value;
    if (received) {
      const others = this.lines().filter(x => x.postedInvoiceId !== l.postedInvoiceId).reduce((t, x) => t + (x.applied ?? 0), 0);
      applied = Math.min(applied, Math.max(0, this.round(received - others)));
    }
    l.applied = this.round(applied) || null;
  }

  /** Picking a selection sets its type. A new EWT starts with 2307 att. unticked, so ACCTNO 10508 (user 2026-11-12). */
  onDedReason(d: Ded, code: string | null) {
    d.reason = code;
    d.type = DEDUCTION_REASONS.find(r => r.value === code)?.type ?? null;
    if (d.type === 'Ewt2307' && d.acctNo == null) d.acctNo = ewtAccount(!!d.with2307);
    this.touchLines();
  }
  /** Ticking / unticking 2307 att. puts ACCTNO back to its default (10507 / 10508); it stays editable. */
  set2307(d: Ded, on: boolean) { d.with2307 = on; d.acctNo = ewtAccount(on); this.touchLines(); }
  setAll2307(on: boolean) { for (const d of this.ewtDeds()) { d.with2307 = on; d.acctNo = ewtAccount(on); } this.touchLines(); }

  removeLine(l: Line) {
    this.lines.update(ls => ls.filter(x => x !== l));
    // The customer follows the invoices: the first one left, or none.
    const key = this.form.controls.custKey.value;
    if (!this.lines().some(x => x.custKey === key)) this.form.patchValue({ custKey: this.lines()[0]?.custKey ?? '' });
    this.form.markAsDirty();
  }
  touchLines() { this.formTick.update(n => n + 1); this.form.markAsDirty(); }

  // ── save / workflow ─────────────────────────────────────────────────────

  save() {
    const v = this.form.getRawValue();
    if (!v.siteId || !v.receiptNo?.trim() || !v.dcrNo || !v.receiptDate || !v.amount) {
      this.toast.add({ severity: 'warn', summary: 'Validation', detail: 'Branch, receipt no., DCR no., date and amount are required.' });
      return;
    }
    const noAcct = this.lines().find(l => l.deds.some(d => d.type === 'Ewt2307' && d.amount && !d.acctNo));
    if (noAcct) {
      this.toast.add({ severity: 'warn', summary: 'Validation', detail: `Invoice ${noAcct.docNo}: enter the ACCTNO of its EWT (10507 with the 2307, 10508 without).` });
      return;
    }
    const badOther = this.lines().find(l => l.deds.some(d => d.reason === 'OTHERS' && d.amount && !d.desc?.trim()));
    if (badOther) {
      this.toast.add({ severity: 'warn', summary: 'Validation', detail: `Invoice ${badOther.docNo}: describe the "Others (unspecified)" deduction.` });
      return;
    }
    const noSi = this.lines().find(l => l.deds.some(d => d.type === 'ServiceInvoice' && d.amount && !d.ref?.trim()));
    if (noSi) {
      this.toast.add({ severity: 'warn', summary: 'Validation', detail: `Invoice ${noSi.docNo}: enter the Service Invoice no.` });
      return;
    }
    // A PDC always names its depository bank; its deposit (date, slip) only once it is deposited (user 2026-11-23).
    const isPdc = v.paymentMode === 'PostDatedCheck';
    const hasDeposit = isPdc ? !!(v.depDate || v.depSlip?.trim()) : !!(v.depAccountId || v.depSlip?.trim());
    const dto: SaveCollectionDto = {
      siteId: v.siteId, receiptType: v.receiptType!, receiptNo: v.receiptNo.trim(), receiptDate: this.iso(v.receiptDate)!,
      custKey: v.custKey?.trim() ?? '', dcrNo: v.dcrNo, paymentMode: v.paymentMode!, amount: v.amount,
      bank: this.isCheck() ? v.bank?.trim() || null : null,
      checkNo: this.isCheck() ? v.checkNo?.trim() || null : null,
      checkDate: this.isCheck() ? this.iso(v.checkDate) : null,
      // A PDC's deposit is optional here: filled in when the branch already deposited the matured check (NAGA
      // 2026-11-23); otherwise it's recorded later with Record PDC deposit / the PDC Monitor.
      deposit: hasDeposit ? { bankAccountId: v.depAccountId, slipRefNo: v.depSlip?.trim() ?? '', depositDate: this.iso(v.depDate) ?? '' } : null,
      depositoryAccountId: isPdc ? v.depAccountId : null,
      remarks: v.remarks?.trim() || null,
      invoices: this.lines().map(l => ({ postedInvoiceId: l.postedInvoiceId, amountApplied: l.applied ?? 0 })),
      deductions: this.lines().flatMap(l => l.deds.filter(d => d.type && d.amount)
        .map(d => ({ postedInvoiceId: l.postedInvoiceId, type: d.type!, amount: d.amount!, reference: d.ref?.trim() || null,
          with2307: d.type === 'Ewt2307' && !!d.with2307, acctNo: d.type === 'Ewt2307' ? d.acctNo : null,
          description: d.reason === 'OTHERS' ? d.desc?.trim() || null : null, reason: d.reason,
          attachmentId: d.type === 'ServiceInvoice' ? d.attachmentId : null, rfcNo: d.rfcNo ?? null }))),
      multiCustomer: this.multiCustomer(),
    };
    if (isPdc && !dto.depositoryAccountId) {
      this.toast.add({ severity: 'warn', summary: 'Validation', detail: 'Choose the depository bank: the company account this check will be deposited into.' });
      return;
    }
    if (dto.deposit && (!dto.deposit.bankAccountId || !dto.deposit.depositDate)) {
      this.toast.add({ severity: 'warn', summary: 'Validation', detail: 'Complete the deposit: bank account and date (the slip ref. no. is optional).' });
      return;
    }
    if (dto.deposit && isPdc && dto.checkDate && dto.deposit.depositDate < dto.checkDate) {
      this.toast.add({ severity: 'warn', summary: 'Validation', detail: "A post-dated check can't be deposited before its check date. Leave the deposit date blank until it is deposited." });
      return;
    }
    const c = this.col();
    // Service Invoice copies picked in the grid: linked to their saved rows after Save.
    const siDocs = this.lines().flatMap(l => l.deds.filter(d => d.type === 'ServiceInvoice' && d.amount && d.docFile && !d.attachmentId)
      .map(d => ({ postedInvoiceId: l.postedInvoiceId, ref: d.ref.trim(), amount: d.amount!, file: d.docFile! })));
    this.saving.set(true);
    this.apiError.set(null);
    (c ? this.api.update(c.id, dto) : this.api.create(dto)).subscribe({
      next: res => {
        this.saving.set(false);
        const pending = c ? [] : this.pendingFiles();
        this.toast.add({ severity: 'success', summary: 'Saved', detail: c ? 'Collection updated.'
          : pending.length ? `Draft saved — attaching ${pending.length} file${pending.length === 1 ? '' : 's'}; submit when ready.` : 'Draft saved — attach the receipt, then submit.' });
        if (!c) this.tabBar.updateTabState(NEW_KEY, undefined);
        const saved = res.data!;
        this.show(saved);
        const used = new Set<number>();
        const docs = siDocs.map(s => {
          const d = saved.deductions.find(x => x.type === 'ServiceInvoice' && !x.attachmentId && !used.has(x.id)
            && x.postedInvoiceId === s.postedInvoiceId && (x.reference ?? '') === s.ref && x.amount === s.amount);
          if (d) used.add(d.id);
          return d ? { id: d.id, file: s.file } : null;
        }).filter((x): x is { id: number; file: File } => !!x);
        if (pending.length) this.pendingFiles.set([]);
        if (pending.length || docs.length) this.uploadAll(saved.id, pending, docs);
      },
      error: err => this.fail(err, () => this.saving.set(false))
    });
  }

  submit() {
    const c = this.col();
    if (!c) return;
    if (this.form.dirty) {
      this.toast.add({ severity: 'warn', summary: 'Submit', detail: 'Save your changes first.' });
      return;
    }
    this.busy.set(true);
    this.api.submit(c.id).subscribe({
      next: res => { this.busy.set(false); this.toast.add({ severity: 'success', summary: 'Submitted', detail: 'Sent to finance for verification.' }); this.show(res.data!); },
      error: err => this.fail(err, () => this.busy.set(false))
    });
  }

  doVoid() {
    const c = this.col();
    if (!c) return;
    this.busy.set(true);
    this.api.void(c.id, this.voidReason.trim()).subscribe({
      next: res => { this.busy.set(false); this.voidVisible = false; this.voidReason = ''; this.show(res.data!); },
      error: err => this.fail(err, () => this.busy.set(false))
    });
  }

  doPullout() {
    const c = this.col();
    if (!c) return;
    this.busy.set(true);
    this.api.pulloutPdc(c.id, this.pulloutType, this.pulloutReason.trim()).subscribe({
      next: res => {
        this.busy.set(false); this.pulloutVisible = false; this.pulloutReason = '';
        const d = res.data!;
        this.toast.add({ severity: 'success', summary: d.pdcPullout ?? 'PDC',
          detail: d.verificationStatus === 'Voided' ? 'Voided — it was not in HOMS.' : 'Its RPDC is being cancelled in HOMS.' });
        this.show(d);
      },
      error: err => this.fail(err, () => this.busy.set(false))
    });
  }

  /** Matched / match found (awaiting the verifier) / not yet matched — for the deposit box. */
  protected bankNote = computed(() => {
    const c = this.col(), l = c?.bankLine;
    if (!c) return '';
    if (!l) return c.verificationStatus === 'Draft' || c.verificationStatus === 'Returned' ? 'Not matched — matched once submitted' : 'Not yet matched';
    const what = `${l.txnDate.slice(5, 7)}/${l.txnDate.slice(8, 10)} credit ${l.credit.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    return l.confirmed ? `Matched — ${what} (approved by ${l.confirmedBy})` : `Match found — ${what}, awaiting the verifier`;
  });

  protected homsSev(s: string) { return s === 'Done' ? 'success' : s === 'Held' ? 'warn' : s === 'Failed' ? 'error' : 'info'; }

  retryHoms() {
    const c = this.col();
    if (!c) return;
    this.busy.set(true);
    this.api.retryHoms(c.id).subscribe({
      next: res => { this.busy.set(false); this.toast.add({ severity: 'success', summary: 'HOMS', detail: 'Sent again.' }); this.show(res.data!); },
      error: err => this.fail(err, () => this.busy.set(false))
    });
  }

  matchAction(approve: boolean) {
    const c = this.col();
    if (!c) return;
    this.busy.set(true);
    (approve ? this.api.confirmMatch(c.id) : this.api.rejectMatch(c.id, null)).subscribe({
      next: res => {
        this.busy.set(false);
        this.toast.add({ severity: 'success', summary: 'Bank match', detail: approve
          ? 'Approved — the collection is Deposited' + (c.paymentMode === 'PostDatedCheck' ? '; its JV is queued for HOMS.' : '.')
          : 'Rejected — that bank line is kept out of automatic matching.' });
        this.show(res.data!);
      },
      error: err => this.fail(err, () => this.busy.set(false))
    });
  }

  doVerify() {
    const c = this.col();
    if (!c) return;
    this.busy.set(true);
    this.api.verify(c.id).subscribe({
      next: res => { this.busy.set(false); this.toast.add({ severity: 'success', summary: 'Verified', detail: `${c.receiptType} ${c.receiptNo} verified — queued for HOMS posting.` }); this.show(res.data!); },
      error: err => this.fail(err, () => this.busy.set(false))
    });
  }

  doReturn() {
    const c = this.col();
    if (!c) return;
    this.busy.set(true);
    this.api.returnToBranch(c.id, this.returnReason.trim()).subscribe({
      next: res => { this.busy.set(false); this.returnVisible = false; this.returnReason = ''; this.show(res.data!); },
      error: err => this.fail(err, () => this.busy.set(false))
    });
  }

  openDeposit() {
    this.dep = { accountId: this.col()?.depositoryAccountId ?? (this.depositAccounts().length === 1 ? this.depositAccounts()[0].id : null), slip: '', date: new Date() };
    this.depositVisible = true;
  }

  doDeposit() {
    const c = this.col();
    if (!c || !this.dep.date) return;
    this.busy.set(true);
    this.api.recordDeposit(c.id, { bankAccountId: this.dep.accountId, slipRefNo: this.dep.slip.trim(), depositDate: this.iso(this.dep.date)! }).subscribe({
      next: res => { this.busy.set(false); this.depositVisible = false; this.show(res.data!); },
      error: err => this.fail(err, () => this.busy.set(false))
    });
  }

  // ── attachments ─────────────────────────────────────────────────────────

  /** Picked files: uploaded now on a saved collection, else kept until the first Save uploads them. */
  upload(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = '';
    const ok = files.filter(f => {
      const good = /\.(pdf|jpe?g|png)$/i.test(f.name) && f.size <= 10 * 1024 * 1024;
      if (!good) this.toast.add({ severity: 'warn', summary: 'Attachment', detail: `${f.name}: PDF, JPG or PNG up to 10 MB only.` });
      return good;
    });
    if (!ok.length) return;
    const kind = this.uploadKind ?? 'Other';
    const c = this.col();
    if (c) this.uploadAll(c.id, ok.map(file => ({ file, kind, note: '' })));
    else this.pendingFiles.update(p => [...p, ...ok.map(file => ({ file, kind, note: '' }))]);
  }

  removePending(i: number) { this.pendingFiles.update(p => p.filter((_, x) => x !== i)); }

  /** Uploads one file after another, then the Service Invoice copies of their rows (each reply carries the refreshed collection). */
  private uploadAll(collectionId: number, files: PendingFile[], siDocs: { id: number; file: File }[] = []) {
    this.uploading.set(true);
    const calls = [
      ...files.map(f => () => this.api.addAttachment(collectionId, f.file, f.kind, f.note.trim() || null)),
      ...siDocs.map(s => () => this.api.addDeductionDocument(collectionId, s.id, s.file)),
    ];
    from(calls).pipe(concatMap(call => call())).subscribe({
      next: res => this.show(res.data!),
      complete: () => this.uploading.set(false),
      error: err => this.fail(err, () => this.uploading.set(false))
    });
  }

  /** Relabel a saved file (what it is / note). */
  relabel(attachmentId: number, kind: string | null, note: string | null) {
    const c = this.col();
    if (!c || !kind) return;
    this.api.labelAttachment(c.id, attachmentId, kind, note?.trim() || null).subscribe({ next: res => this.show(res.data!), error: err => this.fail(err) });
  }

  /** "Update supporting documents": one Service Invoice's scanned copy; it then goes to HOMS (ordeduc2). */
  uploadSiDoc(deductionId: number, input: HTMLInputElement) {
    const c = this.col(), f = input.files?.[0];
    input.value = '';
    if (!c || !f) return;
    if (c.canEdit && this.form.dirty) {
      this.toast.add({ severity: 'warn', summary: 'Service Invoice', detail: 'Save your changes first.' });
      return;
    }
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name) || f.size > 10 * 1024 * 1024) {
      this.toast.add({ severity: 'warn', summary: 'Service Invoice', detail: `${f.name}: PDF, JPG or PNG up to 10 MB only.` });
      return;
    }
    this.uploading.set(true);
    this.api.addDeductionDocument(c.id, deductionId, f).subscribe({
      next: res => {
        this.uploading.set(false);
        this.show(res.data!);
        this.toast.add({ severity: 'success', summary: 'Service Invoice', detail: 'Scanned copy uploaded.' });
        if (!res.data!.missingSiDocs) this.docsVisible = false;
      },
      error: err => this.fail(err, () => this.uploading.set(false))
    });
  }

  /** An RA Excel goes back as Excel; every other file is a PDF / JPG / PNG soft copy. */
  reuploadAccept(fileName: string) { return /\.xlsx?$/i.test(fileName) ? '.xls,.xlsx' : '.pdf,.jpg,.jpeg,.png'; }

  /** "Upload again": the file behind this attachment is gone; put a copy back (any status, Voided too). */
  reupload(attachmentId: number, input: HTMLInputElement) {
    const c = this.col(), f = input.files?.[0];
    input.value = '';
    if (!c || !f) return;
    if (f.size > 10 * 1024 * 1024) {
      this.toast.add({ severity: 'warn', summary: 'Attachment', detail: `${f.name}: 10 MB at most.` });
      return;
    }
    this.uploading.set(true);
    this.api.reuploadAttachment(c.id, attachmentId, f).subscribe({
      next: res => {
        this.uploading.set(false);
        this.show(res.data!);
        this.toast.add({ severity: 'success', summary: 'Attachment', detail: 'File uploaded again.' });
      },
      error: err => this.fail(err, () => this.uploading.set(false))
    });
  }

  removeAttachment(id: number) {
    const c = this.col();
    if (!c) return;
    this.api.deleteAttachment(c.id, id).subscribe({ next: res => this.show(res.data!), error: err => this.fail(err) });
  }

  view(id: number) {
    const c = this.col();
    if (!c) return;
    this.api.attachment(c.id, id).subscribe(blob => {
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });
  }

  // ── helpers ─────────────────────────────────────────────────────────────

  private fail(err: { error?: { message?: string }; status?: number }, done?: () => void) {
    done?.();
    const msg = err?.error?.message ?? `Error ${err?.status ?? ''}: please try again.`;
    this.apiError.set(msg);
    this.toast.add({ severity: 'error', summary: 'Error', detail: msg });
  }

  private round(n: number) { return Math.round(n * 100) / 100; }

  /** Local calendar date -> 'yyyy-MM-dd' (no UTC shift). */
  private iso(d: Date | null | undefined): string | null {
    if (!d) return null;
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  private toDate(s: string | null | undefined): Date | null {
    if (!s) return null;
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
}
