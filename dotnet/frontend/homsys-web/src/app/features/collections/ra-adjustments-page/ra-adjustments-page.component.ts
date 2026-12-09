import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DialogModule } from 'primeng/dialog';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { GlobalToolbarService } from '../../../core/services/global-toolbar.service';
import { RemittanceService } from '../../../core/services/remittance.service';
import { ADJUST_STATUS_LABELS, FLAG_LABELS, RemittanceAdjustmentDto, RemittanceAdjustmentStatus } from '../../../core/models/collection.model';

type StageFilter = 'open' | 'ForCnc' | 'ForFinance' | 'Approved' | 'Rejected' | 'all';

/**
 * Collections › For adjustment (user 2026-12-03): Remittance Advice lines the Custodian Verifier escalated ("proceed with
 * payment" despite their check). The CNC Manager approves first, then the Finance Manager; the final approval accepts the
 * lines on their CR. Either can reject (reason required) — the lines go back to Needs review.
 */
@Component({
  selector: 'app-ra-adjustments-page',
  standalone: true,
  imports: [DatePipe, DecimalPipe, FormsModule, DialogModule, TextareaModule, ToastModule],
  providers: [MessageService],
  template: `
<p-toast />
<div class="pdcm raj">
  <div class="pdcm-head">
    <div class="pdcm-head-text">
      <div class="pdcm-eyebrow">Collections · Remittance Advice</div>
      <h1>For adjustment</h1>
      <div class="pdcm-sub">RA lines escalated to be paid despite their check. CNC Manager approves first, then the Finance Manager;
        the final approval accepts them (each applies at most its Expected amt.; the rest stays unapplied on the CR).</div>
    </div>
    <div class="pdcm-head-acts" data-guide="cl-raj-stages">
      @for (f of filters; track f.v) {
        <button type="button" class="pdcm-btn" [class.primary]="stage() === f.v" (click)="stage.set(f.v); load()">{{ f.label }}</button>
      }
    </div>
  </div>

  <div class="pdcm-panel" data-guide="cl-raj-table">
    <div class="tw">
      <table class="t">
        <thead><tr>
          <th>#</th><th>RA / CR</th><th>Lines</th><th class="r">Net</th><th class="r">Expected</th><th>Stage</th><th>Requested</th><th>Approvals</th><th></th>
        </tr></thead>
        <tbody>
          @for (a of rows(); track a.id) {
            <tr>
              <td class="pdcm-mono">{{ a.id }}</td>
              <td><a class="lnk" (click)="open(a)">RA #{{ a.remittanceId }} · {{ a.chainName }}</a><div class="pdcm-sub pdcm-mono">CR {{ a.receiptNo }}</div></td>
              <td>
                @for (l of a.lines; track $index) {
                  <div class="ln"><span class="pdcm-mono">{{ l.docNo || '—' }}</span> {{ l.custName ?? l.custKey }} ·
                    <span class="pdcm-mono">{{ l.net | number:'1.2-2' }}</span> · <b>{{ l.remarkLabel }}</b>
                    <span class="pdcm-sub"> — {{ flagsText(l.flags) }}</span></div>
                }
                @if (a.note) { <div class="pdcm-sub"><i>{{ a.note }}</i></div> }
              </td>
              <td class="r pdcm-mono">{{ a.net | number:'1.2-2' }}</td>
              <td class="r pdcm-mono">{{ a.expected | number:'1.2-2' }}</td>
              <td><span [class]="'st s-' + a.status">{{ label(a.status) }}</span></td>
              <td>{{ a.requestedBy }}<div class="pdcm-sub">{{ a.requestedAt | date:'MM/dd/yyyy hh:mm a' }}</div></td>
              <td>
                @if (a.cncBy) { <div>CNC: {{ a.cncBy }} <span class="pdcm-sub">{{ a.cncAt | date:'MM/dd/yyyy' }}{{ a.cncComment ? ' — ' + a.cncComment : '' }}</span></div> }
                @if (a.financeBy) { <div>Finance: {{ a.financeBy }} <span class="pdcm-sub">{{ a.financeAt | date:'MM/dd/yyyy' }}{{ a.financeComment ? ' — ' + a.financeComment : '' }}</span></div> }
                @if (a.closedBy) { <div>{{ label(a.status) }} by {{ a.closedBy }} <span class="pdcm-sub">{{ a.closeReason }}</span></div> }
              </td>
              <td class="r nw">
                @if (a.canApproveCnc || a.canApproveFinance) { <button type="button" class="pdcm-btn primary" (click)="decide('approve', a)">Approve</button> }
                @if (a.canReject) { <button type="button" class="pdcm-btn" (click)="decide('reject', a)">Reject</button> }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="9" class="empty">{{ loading() ? 'Loading…' : 'Nothing here.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  </div>
</div>

<p-dialog [header]="kind === 'approve' ? 'Approve adjustment' : 'Reject adjustment'" [visible]="!!deciding()" (visibleChange)="!$event && deciding.set(null)"
  [modal]="true" [style]="{ width: '440px' }">
  @if (deciding(); as a) {
    <div class="dlg">
      <div>Adjustment #{{ a.id }} · RA #{{ a.remittanceId }} · CR <span class="pdcm-mono">{{ a.receiptNo }}</span> — {{ a.lines.length }} line(s),
        net <b class="pdcm-mono">{{ a.net | number:'1.2-2' }}</b></div>
      @if (kind === 'approve') {
        <div class="pdcm-sub">{{ a.canApproveFinance ? 'Final approval: the lines are accepted and the CR is re-applied.' : 'Goes to the Finance Manager next.' }}</div>
      }
      <textarea pTextarea [(ngModel)]="comment" rows="3" maxlength="500" class="w-full"
        [placeholder]="kind === 'reject' ? 'Reason (required)' : 'Comment (optional)'"></textarea>
    </div>
  }
  <ng-template #footer>
    <button type="button" class="pdcm-btn" (click)="deciding.set(null)">Back</button>
    <button type="button" class="pdcm-btn primary" [disabled]="busy() || (kind === 'reject' && !comment.trim())" (click)="submit()">
      {{ kind === 'approve' ? 'Approve' : 'Reject' }}</button>
  </ng-template>
</p-dialog>
`,
  styles: [`
.raj .tw { overflow-x: auto; }
.raj .t { width: 100%; border-collapse: collapse; font-size: 11.5px; }
.raj .t th { text-align: left; font-size: 10px; font-weight: 600; color: var(--pdcm-muted); text-transform: uppercase; letter-spacing: .03em;
  padding: 8px 10px; border-bottom: 1px solid var(--pdcm-line); white-space: nowrap; }
.raj .t td { padding: 8px 10px; border-bottom: 1px solid var(--pdcm-line2); vertical-align: top; }
.raj .r { text-align: right; }
.raj .nw { white-space: nowrap; }
.raj .nw .pdcm-btn + .pdcm-btn { margin-left: 6px; }
.raj .pdcm-head-acts { display: flex; gap: 6px; flex-wrap: wrap; }
.raj .lnk { color: var(--pdcm-brand); cursor: pointer; font-weight: 600; }
.raj .ln { white-space: nowrap; }
.raj .st { font-size: 10.5px; padding: 2px 8px; border-radius: 999px; background: #F1EFEC; white-space: nowrap; }
.raj .st.s-ForCnc, .raj .st.s-ForFinance { background: #FEF3C7; color: #92400E; }
.raj .st.s-Approved { background: #DCFCE7; color: #1F6B3E; }
.raj .st.s-Rejected { background: #FEE2E2; color: #991B1B; }
.raj .empty { text-align: center; color: var(--pdcm-muted); padding: 24px; }
.dlg { display: flex; flex-direction: column; gap: 10px; font-size: 12px; }
`],
})
export class RaAdjustmentsPageComponent implements OnInit, OnDestroy {
  private api = inject(RemittanceService);
  private router = inject(Router);
  private toolbar = inject(GlobalToolbarService);
  private toast = inject(MessageService);

  readonly filters: { v: StageFilter; label: string }[] = [
    { v: 'open', label: 'Waiting' }, { v: 'ForCnc', label: 'For CNC Manager' }, { v: 'ForFinance', label: 'For Finance Manager' },
    { v: 'Approved', label: 'Approved' }, { v: 'Rejected', label: 'Rejected' }, { v: 'all', label: 'All' },
  ];
  stage = signal<StageFilter>('open');
  rows = signal<RemittanceAdjustmentDto[]>([]);
  loading = signal(false);
  busy = signal(false);
  deciding = signal<RemittanceAdjustmentDto | null>(null);
  kind: 'approve' | 'reject' = 'approve';
  comment = '';
  waiting = computed(() => this.rows().filter(a => a.canApproveCnc || a.canApproveFinance).length);

  ngOnInit() {
    this.load();
    this.toolbar.set({ title: 'For adjustment', refresh: { onClick: () => this.load(), loading: this.loading } });
  }
  ngOnDestroy() { this.toolbar.clear(); }

  load() {
    this.loading.set(true);
    this.api.adjustments(this.stage()).subscribe({
      next: res => { this.rows.set(res.data ?? []); this.loading.set(false); },
      error: () => this.loading.set(false),
    });
  }

  label(s: RemittanceAdjustmentStatus) { return ADJUST_STATUS_LABELS[s] ?? s; }
  flagsText(flags: string[]) { return flags.map(f => FLAG_LABELS[f as keyof typeof FLAG_LABELS] ?? f).join(' · '); }

  decide(kind: 'approve' | 'reject', a: RemittanceAdjustmentDto) { this.kind = kind; this.comment = ''; this.deciding.set(a); }

  submit() {
    const a = this.deciding();
    if (!a) return;
    const note = this.comment.trim();
    this.busy.set(true);
    (this.kind === 'approve' ? this.api.approveAdjustment(a.id, note || null) : this.api.rejectAdjustment(a.id, note)).subscribe({
      next: () => {
        this.busy.set(false);
        this.deciding.set(null);
        this.toast.add({ severity: 'success', summary: `Adjustment #${a.id}`,
          detail: this.kind === 'reject' ? 'Rejected — the lines are back in Needs review.'
            : a.canApproveFinance ? 'Approved — the lines are accepted.' : 'Approved — sent to the Finance Manager.' });
        this.load();
      },
      error: e => { this.busy.set(false); this.toast.add({ severity: 'error', summary: 'Not saved', detail: e?.error?.message ?? 'Failed.', life: 8000 }); },
    });
  }

  /** Opens the RA on its page (the page reads remittanceId from the navigation state). */
  open(a: RemittanceAdjustmentDto) { this.router.navigate(['/collections/remittance'], { state: { remittanceId: a.remittanceId, crId: a.collectionId } }); }
}
