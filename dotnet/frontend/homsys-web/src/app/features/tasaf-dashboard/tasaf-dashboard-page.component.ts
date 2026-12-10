import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { InputNumberModule } from 'primeng/inputnumber';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import { MultiSelectModule } from 'primeng/multiselect';
import { MessageService } from 'primeng/api';
import { GlobalToolbarService } from '../../core/services/global-toolbar.service';
import { ExportService } from '../../core/services/export.service';
import {
  TasafBudgetAccess, TasafBudgetAccount, TasafBudgetChange, TasafBudgetViewer, TasafDashboard, TasafDashboardRow, TasafDashboardService
} from '../../core/services/tasaf-dashboard.service';

type Totals = Omit<TasafDashboardRow, 'salesGroupId' | 'salesGroup' | 'chainId' | 'chain' | 'areaId' | 'area' | 'budgetEntered'>;

/**
 * TASAF Dashboard (/tasaf-dashboard, permission `tasaf-dashboard`; "TASAF Next Steps as of Nov 23.xlsx" › dashboard):
 * per year, the approved annual budget vs TASAFs created / approved / completed (with TPAR) / closed and the balance —
 * "By Sales Group" (LKA split by Area) and "By Account Chain". The budget is confidential (Ms. Reg 2026-12-10): Admin / COO /
 * TMM see everything; NSM every group's total, GKAM their group, KAM their assigned accounts (the server cuts the rows).
 * Admin / TMM enter changes with Edit budgets → reason → the change waits for the COO's approval before it takes effect.
 */
@Component({
  selector: 'app-tasaf-dashboard-page',
  standalone: true,
  imports: [DecimalPipe, DatePipe, FormsModule, SelectModule, InputNumberModule, DialogModule, ButtonModule, TextareaModule, MultiSelectModule],
  template: `
    <div class="page">
      <section class="card head">
        <h2>Budget Dashboard</h2>
        <label class="yr" data-guide="tsf-dash-year">Year
          <p-select [options]="years()" [ngModel]="year()" (ngModelChange)="pickYear($event)" styleClass="yr-sel" />
        </label>
        @if (editing()) { <span class="edit-note"><i class="pi pi-pencil"></i> Editing budgets for {{ year() }} — Save on the toolbar sends them for approval.</span> }
        <span class="head-btns">
          @if (seesChanges()) { <p-button label="Budget changes" icon="pi pi-history" size="small" [text]="true" data-guide="tsf-dash-history" (onClick)="openHistory()" /> }
          @if (data()?.canEditBudget) { <p-button label="KAM accounts" icon="pi pi-users" size="small" [text]="true" data-guide="tsf-dash-access" (onClick)="openAccess()" /> }
        </span>
        @if (data(); as d) {
          @if (d.scope !== 'full') { <span class="scope" data-guide="tsf-dash-scope"><i class="pi pi-lock"></i> {{ d.scopeNote }}</span> }
        }
        <span class="muted note" data-guide="tsf-dash-note">Created = all but Draft / Cancelled · Approved = Approved + Completed · Completed = their approved TPARs ·
          Balance = Budget − Approved. LKA is shown by Area. A TASAF with several chains or areas splits its amount evenly.</span>
      </section>

      @if (data()?.pendingChange; as c) {
        <section class="card pend" data-guide="tsf-dash-pending">
          <h3><i class="pi pi-clock"></i> Budget change waiting for approval</h3>
          <div class="muted">Entered by {{ c.requestedByName }}, {{ c.requestedAt | date:'MMM d, y h:mm a' }} · Reason: {{ c.reason }}</div>
          <table class="dash chg">
            <thead><tr><th>Budget line</th><th class="num">Now</th><th class="num">New</th><th class="num">Change</th></tr></thead>
            <tbody>
              @for (l of c.lines; track $index) {
                <tr><td>{{ l.label }}</td><td class="num">{{ l.oldAmount === null ? '—' : (l.oldAmount | number:'1.2-2') }}</td>
                  <td class="num">{{ l.newAmount === null ? '—' : (l.newAmount | number:'1.2-2') }}</td>
                  <td class="num" [class.neg]="(l.newAmount ?? 0) < (l.oldAmount ?? 0)">{{ (l.newAmount ?? 0) - (l.oldAmount ?? 0) | number:'1.2-2' }}</td></tr>
              }
            </tbody>
          </table>
          @if (c.canApprove || c.canCancel) {
            <div class="acts">
              @if (c.canApprove) {
                <textarea pTextarea [(ngModel)]="comment" rows="1" placeholder="Comment (required to reject)" class="cmt"></textarea>
                <p-button label="Approve" icon="pi pi-check" size="small" [loading]="busy()" (onClick)="approve(c)" />
                <p-button label="Reject" icon="pi pi-times" size="small" severity="danger" [outlined]="true" [disabled]="busy() || !comment.trim()" (onClick)="reject(c)" />
              }
              @if (c.canCancel) { <p-button label="Cancel this change" icon="pi pi-undo" size="small" severity="secondary" [text]="true" [disabled]="busy()" (onClick)="cancelChange(c)" /> }
            </div>
          }
        </section>
      }

      @for (v of views; track v.key) {
        @if (data()?.scope === 'full' || rows(v.key).length) {
        <section class="card" [attr.data-guide]="'tsf-dash-' + v.key">
          <h3>{{ v.title }}</h3>
          <div class="tbl-wrap">
          <table class="dash">
            <thead>
              <tr>
                <th rowspan="2">Sales Group</th>
                @if (v.key === 'chain') { <th rowspan="2">Account Chain</th> }
                <th rowspan="2" class="num">Approved Annual Budget</th>
                <th colspan="2">TASAF Created</th>
                <th colspan="2">TASAF Approved</th>
                <th colspan="2">TASAF Completed (with TPAR)</th>
                <th colspan="2" title="Fills in once the post-evaluation step is added">TASAF Closed (Actual Spend)</th>
                <th rowspan="2" class="num">Balance Budget</th>
              </tr>
              <tr>
                <th class="num sub">No.</th><th class="num sub">Amount</th>
                <th class="num sub">No.</th><th class="num sub">Amount</th>
                <th class="num sub">No.</th><th class="num sub">Amount</th>
                <th class="num sub">No.</th><th class="num sub">Amount</th>
              </tr>
            </thead>
            <tbody>
              @for (r of rows(v.key); track $index; let first = $first) {
                <tr>
                  @if (v.key === 'chain') {
                    <td class="grp">{{ showGroup(v.key, $index) ? r.salesGroup : '' }}</td>
                    <td>{{ r.chain }}</td>
                  } @else {
                    <td class="grp">{{ r.area ? r.salesGroup + ' – ' + r.area : r.salesGroup }}</td>
                  }
                  <td class="num">
                    @if (editing() && r.salesGroupId > 0 && (r.chainId || r.areaId || (!r.chain && !r.area))) {
                      <p-inputNumber [ngModel]="budgetOf(r)" (ngModelChange)="setBudget(r, $event)" [min]="0" [minFractionDigits]="2"
                        [maxFractionDigits]="2" placeholder="—" inputStyleClass="bud-in" />
                    } @else {
                      <span [class.derived]="r.budgetEntered === null && r.budget !== 0" [class.neg]="r.budget < 0"
                        [title]="r.budgetEntered === null && r.budget !== 0
                          ? (r.chain && !r.chainId ? 'Sales group budget not given to any of its chains' : 'Total of its chains\\' budgets') : ''">{{ r.budget | number:'1.2-2' }}</span>
                    }
                  </td>
                  <td class="num">{{ r.createdCount }}</td><td class="num">{{ r.createdAmount | number:'1.2-2' }}</td>
                  <td class="num">{{ r.approvedCount }}</td><td class="num">{{ r.approvedAmount | number:'1.2-2' }}</td>
                  <td class="num">{{ r.completedCount }}</td><td class="num">{{ r.completedAmount | number:'1.2-2' }}</td>
                  <td class="num muted">{{ r.closedCount }}</td><td class="num muted">{{ r.closedAmount | number:'1.2-2' }}</td>
                  <td class="num" [class.neg]="r.balance < 0">{{ r.balance | number:'1.2-2' }}</td>
                </tr>
              } @empty {
                <tr><td [attr.colspan]="v.key === 'chain' ? 12 : 11" class="muted">Nothing for {{ year() }} yet.</td></tr>
              }
            </tbody>
            @if (total(v.key); as t) {
              <tfoot>
                <tr>
                  <td [attr.colspan]="v.key === 'chain' ? 2 : 1"><strong>TOTAL</strong></td>
                  <td class="num">{{ t.budget | number:'1.2-2' }}</td>
                  <td class="num">{{ t.createdCount }}</td><td class="num">{{ t.createdAmount | number:'1.2-2' }}</td>
                  <td class="num">{{ t.approvedCount }}</td><td class="num">{{ t.approvedAmount | number:'1.2-2' }}</td>
                  <td class="num">{{ t.completedCount }}</td><td class="num">{{ t.completedAmount | number:'1.2-2' }}</td>
                  <td class="num">{{ t.closedCount }}</td><td class="num">{{ t.closedAmount | number:'1.2-2' }}</td>
                  <td class="num" [class.neg]="t.balance < 0">{{ t.balance | number:'1.2-2' }}</td>
                </tr>
              </tfoot>
            }
          </table>
          </div>
        </section>
        }
      }
    </div>

    <p-dialog header="Send the budget change for approval" [(visible)]="askReason" [modal]="true" [style]="{ width: '30rem' }">
      <p class="muted">{{ draft.size }} budget line(s) changed. They take effect only when the approver approves them.</p>
      <label class="lbl">Reason <span class="req">*</span></label>
      <textarea pTextarea [(ngModel)]="reason" rows="3" class="full" maxlength="500"></textarea>
      <ng-template #footer>
        <p-button label="Back" severity="secondary" [text]="true" (onClick)="askReason = false" />
        <p-button label="Send for approval" icon="pi pi-send" [loading]="saving()" [disabled]="!reason.trim()" (onClick)="send()" />
      </ng-template>
    </p-dialog>

    <p-dialog header="Budget changes {{ year() }}" [(visible)]="showHistory" [modal]="true" [style]="{ width: '50rem' }">
      @for (c of history(); track c.id) {
        <div class="hist">
          <div><strong>#{{ c.id }}</strong> <span class="st" [attr.data-st]="c.status">{{ c.status }}</span>
            {{ c.requestedByName }}, {{ c.requestedAt | date:'MMM d, y h:mm a' }} — {{ c.reason }}</div>
          @if (c.decidedAt) { <div class="muted">{{ c.status }} by {{ c.decidedByName }}, {{ c.decidedAt | date:'MMM d, y h:mm a' }}{{ c.decisionComment ? ' — ' + c.decisionComment : '' }}</div> }
          @for (l of c.lines; track $index) {
            <div class="hl">{{ l.label }}: {{ l.oldAmount === null ? '—' : (l.oldAmount | number:'1.2-2') }} → {{ l.newAmount === null ? '—' : (l.newAmount | number:'1.2-2') }}</div>
          }
        </div>
      } @empty { <p class="muted">No budget changes for {{ year() }}.</p> }
    </p-dialog>

    <p-dialog header="KAM accounts — whose budget each KAM sees" [(visible)]="showAccess" [modal]="true" [style]="{ width: '56rem' }">
      <p class="muted">Sales group users (Setup › Sales Groups › Users). A KAM sees only the accounts picked here; NSM and GKAM come from the Approval Matrix.</p>
      @if (access(); as a) {
        <table class="dash">
          <thead><tr><th>KAM</th><th>Sales group</th><th>Accounts</th><th></th></tr></thead>
          <tbody>
            @for (u of a.users; track u.userId) {
              <tr>
                <td>{{ u.name }}</td><td>{{ u.salesGroups }}</td>
                <td><p-multiSelect [options]="a.options" optionLabel="label" [ngModel]="picked(u)" (ngModelChange)="pick(u, $event)"
                  [filter]="true" display="chip" appendTo="body" placeholder="None" styleClass="acc-sel" [maxSelectedLabels]="6" /></td>
                <td><p-button icon="pi pi-save" size="small" [text]="true" [disabled]="!dirty.has(u.userId)" (onClick)="saveAccess(u)" /></td>
              </tr>
            } @empty { <tr><td colspan="4" class="muted">No sales group users yet.</td></tr> }
          </tbody>
        </table>
      }
    </p-dialog>
  `,
  styles: [`
    .page { padding: 0.25rem; }
    .card { background: var(--p-surface-card); border-radius: 8px; padding: 1rem 1.25rem; margin-bottom: 0.85rem; }
    .head { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }
    .head h2 { margin: 0; font-size: 1.1rem; color: #800000; letter-spacing: .03em; }
    .card h3 { margin: 0 0 .6rem; font-size: .95rem; color: #800000; text-transform: uppercase; letter-spacing: .04em; }
    .yr { display: flex; align-items: center; gap: .5rem; font-weight: 500; }
    .note { flex-basis: 100%; font-size: .8rem; }
    .edit-note { color: #b45309; font-weight: 600; font-size: .85rem; }
    .tbl-wrap { overflow-x: auto; }
    table.dash { width: 100%; border-collapse: collapse; font-size: .85rem; }
    .dash th { background: #800000; color: #fff; padding: .45rem .5rem; font-weight: 600; border: 1px solid #a33; text-align: center; }
    .dash th.sub { background: #9b2a2a; font-size: .75rem; }
    .dash td { padding: .35rem .5rem; border-bottom: 1px solid var(--p-surface-border); white-space: nowrap; }
    .dash tbody tr:hover td { background: var(--p-surface-hover, #f6f6f6); }
    .dash tfoot td { border-top: 2px solid #800000; font-weight: 700; background: #faf3f3; }
    .grp { font-weight: 600; }
    .num { text-align: right; }
    .neg { color: #c62828; font-weight: 600; }
    .muted { color: var(--p-text-muted-color); }
    .derived { font-style: italic; color: var(--p-text-muted-color); }
    :host ::ng-deep .bud-in { width: 9rem; text-align: right; padding: .2rem .4rem; }
    :host ::ng-deep .acc-sel { width: 30rem; max-width: 100%; }
    .head-btns { margin-left: auto; display: flex; gap: .25rem; }
    .scope { flex-basis: 100%; font-size: .85rem; color: #800000; font-weight: 600; }
    .pend { border-left: 4px solid #b45309; }
    .chg { width: auto; min-width: 36rem; margin-top: .5rem; }
    .acts { display: flex; gap: .5rem; align-items: center; margin-top: .6rem; flex-wrap: wrap; }
    .cmt { width: 22rem; } .full { width: 100%; } .lbl { font-weight: 600; } .req { color: #c62828; }
    .hist { border-bottom: 1px solid var(--p-surface-border); padding: .5rem 0; font-size: .85rem; }
    .hl { padding-left: 1rem; }
    .st { font-weight: 700; margin: 0 .35rem; }
    .st[data-st=Pending] { color: #b45309; } .st[data-st=Approved] { color: #2e7d32; } .st[data-st=Rejected] { color: #c62828; }
  `]
})
export class TasafDashboardPageComponent implements OnInit, OnDestroy {
  private api     = inject(TasafDashboardService);
  private toolbar = inject(GlobalToolbarService);
  private msg     = inject(MessageService);
  private exporter = inject(ExportService);

  protected readonly views = [
    { key: 'group' as const, title: 'By Sales Group' },
    { key: 'chain' as const, title: 'By Account Chain' },
  ];
  protected data    = signal<TasafDashboard | null>(null);
  protected year    = signal<number | null>(null);
  protected years   = computed(() => this.data()?.years ?? []);
  protected loading = signal(false);
  protected saving  = signal(false);
  protected editing = signal(false);
  /** Budgets being edited: "salesGroupId:chainId" → amount (null = none). */
  protected draft = new Map<string, number | null>();

  protected busy     = signal(false);
  protected history  = signal<TasafBudgetChange[]>([]);
  protected access   = signal<TasafBudgetAccess | null>(null);
  protected askReason = false; protected showHistory = false; protected showAccess = false;
  protected reason = ''; protected comment = '';
  /** KAM accounts being changed: userId → picked accounts. */
  protected dirty = new Map<number, TasafBudgetAccount[]>();
  protected seesChanges = computed(() => { const d = this.data(); return !!d && (d.scope === 'full' || d.canEditBudget || d.canApproveBudget); });

  /** No editing while a change is waiting for approval. */
  private notEditable = computed(() => !this.data()?.canEditBudget || !!this.data()?.pendingChange || this.loading());
  private saveOff     = computed(() => !this.editing() || this.saving());

  ngOnInit() { this.setToolbar(); this.load(); }
  ngOnDestroy() { this.toolbar.clear(); }

  private setToolbar() {
    this.toolbar.set({
      title: 'TASAF Dashboard',
      edit:    { onClick: () => this.startEdit(), disabled: this.notEditable, label: 'Edit budgets' },
      save:    { onClick: () => this.save(), loading: this.saving, disabled: this.saveOff },
      cancel:  { onClick: () => this.cancelEdit(), disabled: computed(() => !this.editing()) },
      refresh: { onClick: () => this.load(), loading: this.loading },
      export:  { excel: () => this.exportExcel() },
    });
  }

  rows(view: 'group' | 'chain') { return (view === 'group' ? this.data()?.bySalesGroup : this.data()?.byChain) ?? []; }
  /** Chain view: the sales group shows on its first row only. */
  showGroup(view: 'group' | 'chain', i: number) {
    const r = this.rows(view); return i === 0 || r[i - 1].salesGroupId !== r[i].salesGroupId;
  }

  total(view: 'group' | 'chain'): Totals | null {
    const r = this.rows(view); if (!r.length) return null;
    const sum = (f: (x: TasafDashboardRow) => number) => r.reduce((a, x) => a + f(x), 0);
    return {
      budget: sum(x => x.budget), createdCount: sum(x => x.createdCount), createdAmount: sum(x => x.createdAmount),
      approvedCount: sum(x => x.approvedCount), approvedAmount: sum(x => x.approvedAmount),
      completedCount: sum(x => x.completedCount), completedAmount: sum(x => x.completedAmount),
      closedCount: sum(x => x.closedCount), closedAmount: sum(x => x.closedAmount), balance: sum(x => x.balance),
    };
  }

  pickYear(y: number) {
    if (this.editing() && !confirm('Discard the budget changes?')) return;
    this.editing.set(false); this.year.set(y); this.load();
  }

  load() {
    this.loading.set(true);
    this.api.get(this.year()).subscribe({
      next: res => { this.loading.set(false); this.data.set(res.data ?? null); this.year.set(res.data?.year ?? null); },
      error: err => { this.loading.set(false); this.fail(err, 'Failed to load the dashboard.'); }
    });
  }

  // ── Budgets ──
  private key(r: TasafDashboardRow) { return `${r.salesGroupId}:${r.chainId ?? ''}:${r.areaId ?? ''}`; }
  budgetOf(r: TasafDashboardRow) { return this.draft.has(this.key(r)) ? this.draft.get(this.key(r)) : r.budgetEntered; }
  setBudget(r: TasafDashboardRow, v: number | null) { this.draft.set(this.key(r), v); }

  startEdit() { this.draft.clear(); this.editing.set(true); }
  cancelEdit() { this.draft.clear(); this.editing.set(false); }

  /** Save = send the changed lines for approval (with a reason). */
  save() {
    if (!this.year() || this.saveOff()) return;
    if (!this.draft.size) { this.editing.set(false); return; }
    this.reason = ''; this.askReason = true;
  }

  send() {
    const y = this.year(); if (!y || !this.reason.trim()) return;
    const items = [...this.draft.entries()].map(([k, amount]) => {
      const [g, c, a] = k.split(':'); return { salesGroupId: +g, chainId: c ? +c : null, areaId: a ? +a : null, amount };
    });
    this.saving.set(true);
    this.api.saveBudgets(y, this.reason.trim(), items).subscribe({
      next: () => {
        this.saving.set(false); this.editing.set(false); this.draft.clear(); this.askReason = false;
        this.msg.add({ severity: 'success', summary: 'Budget Dashboard', detail: `Budget change for ${y} sent for approval.` });
        this.load();
      },
      error: err => { this.saving.set(false); this.fail(err, 'Failed to send the budget change.'); }
    });
  }

  approve(c: TasafBudgetChange) { this.decide(this.api.approve(c.id, this.comment.trim() || null), 'Budget change approved; the new amounts apply.'); }
  reject(c: TasafBudgetChange)  { if (this.comment.trim()) this.decide(this.api.reject(c.id, this.comment.trim()), 'Budget change rejected.'); }
  cancelChange(c: TasafBudgetChange) {
    if (confirm('Cancel this budget change? The budgets stay as they are.')) this.decide(this.api.cancel(c.id), 'Budget change cancelled.');
  }
  private decide(call: ReturnType<TasafDashboardService['cancel']>, done: string) {
    this.busy.set(true);
    call.subscribe({
      next: () => { this.busy.set(false); this.comment = ''; this.msg.add({ severity: 'success', summary: 'Budget Dashboard', detail: done }); this.load(); },
      error: err => { this.busy.set(false); this.fail(err, 'Failed.'); }
    });
  }

  openHistory() {
    const y = this.year(); if (!y) return;
    this.api.changes(y).subscribe({
      next: res => { this.history.set(res.data ?? []); this.showHistory = true; },
      error: err => this.fail(err, 'Failed to load the budget changes.')
    });
  }

  // ── KAM accounts ──
  openAccess() {
    this.dirty.clear();
    this.api.access().subscribe({
      next: res => { this.access.set(res.data ?? null); this.showAccess = true; },
      error: err => this.fail(err, 'Failed to load the KAM accounts.')
    });
  }
  /** The picked accounts as option objects (the multiselect compares by reference). */
  picked(u: TasafBudgetViewer) {
    const opts = this.access()?.options ?? [];
    const list = this.dirty.get(u.userId) ?? u.accounts;
    return opts.filter(o => list.some(a => a.salesGroupId === o.salesGroupId && a.chainId === o.chainId && a.areaId === o.areaId));
  }
  pick(u: TasafBudgetViewer, v: TasafBudgetAccount[]) { this.dirty.set(u.userId, v ?? []); }
  saveAccess(u: TasafBudgetViewer) {
    const accounts = this.dirty.get(u.userId); if (!accounts) return;
    this.api.saveAccess(u.userId, accounts).subscribe({
      next: () => { u.accounts = accounts; this.dirty.delete(u.userId);
        this.msg.add({ severity: 'success', summary: 'KAM accounts', detail: `${u.name}: ${accounts.length} account(s).` }); },
      error: err => this.fail(err, 'Failed to save the accounts.')
    });
  }

  exportExcel() {
    const headers = ['View', 'Sales Group', 'Account Chain / Area', 'Approved Annual Budget', 'TASAF Created (No.)', 'TASAF Created (Amount)',
      'TASAF Approved (No.)', 'TASAF Approved (Amount)', 'TASAF Completed (No.)', 'TASAF Completed (with TPAR)',
      'TASAF Closed (No.)', 'TASAF Closed (Actual Spend)', 'Balance Budget'];
    const line = (view: string, r: TasafDashboardRow): (string | number | null)[] => [view, r.salesGroup, r.chain ?? r.area ?? '', r.budget,
      r.createdCount, r.createdAmount, r.approvedCount, r.approvedAmount, r.completedCount, r.completedAmount, r.closedCount, r.closedAmount, r.balance];
    const rows = [...this.rows('group').map(r => line('By Sales Group', r)), ...this.rows('chain').map(r => line('By Account Chain', r))];
    this.exporter.exportExcelRows(`TASAF Budget Dashboard ${this.year()}`, `${this.year()}`, headers, rows, [3, 5, 7, 9, 11, 12]);
  }

  private fail(err: any, fallback: string) {
    this.msg.add({ severity: 'error', summary: 'Budget Dashboard', detail: err?.error?.message ?? fallback, life: 8000 });
  }
}
