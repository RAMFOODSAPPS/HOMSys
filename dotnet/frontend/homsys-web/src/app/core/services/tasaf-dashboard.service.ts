import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.model';

/** One row of the TASAF budget dashboard (chainId and areaId null = a whole sales group). */
export interface TasafDashboardRow {
  salesGroupId: number;
  salesGroup: string;
  chainId: number | null;
  /** Area rows of a group shown by area (LKA) in the sales-group view. */
  areaId: number | null;
  area: string | null;
  chain: string | null;
  /** Budget entered for this row (null = none). */
  budgetEntered: number | null;
  /** Budget used: entered, else (sales group row) its chains' budgets added up. */
  budget: number;
  createdCount: number;
  createdAmount: number;
  approvedCount: number;
  approvedAmount: number;
  completedCount: number;
  completedAmount: number;
  closedCount: number;
  closedAmount: number;
  balance: number;
}

export interface TasafDashboard {
  year: number;
  years: number[];
  /** Admin / TMM: enter budget changes (they go for approval) and assign KAMs' accounts. */
  canEditBudget: boolean;
  /** Admin / COO: approve or reject budget changes. */
  canApproveBudget: boolean;
  /** full (Admin / COO / TMM), limited (NSM totals, GKAM groups, KAM accounts), none. */
  scope: 'full' | 'limited' | 'none';
  scopeNote: string;
  /** Branch encoder (BA): only their own TASAFs, Budget / Balance not shown. */
  hideBudget?: boolean;
  pendingChange: TasafBudgetChange | null;
  bySalesGroup: TasafDashboardRow[];
  byChain: TasafDashboardRow[];
}

export interface TasafBudgetItem { salesGroupId: number; chainId: number | null; areaId: number | null; amount: number | null; }

export interface TasafBudgetChange {
  id: number; year: number; status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled'; reason: string;
  requestedByName: string; requestedAt: string; decidedByName: string; decidedAt: string | null; decisionComment: string;
  canApprove: boolean; canCancel: boolean;
  lines: { label: string; oldAmount: number | null; newAmount: number | null }[];
}

export interface TasafBudgetAccount { salesGroupId: number; chainId: number | null; areaId: number | null; label: string; }
export interface TasafBudgetViewer { userId: number; name: string; salesGroups: string; accounts: TasafBudgetAccount[]; }
export interface TasafBudgetAccess { users: TasafBudgetViewer[]; options: TasafBudgetAccount[]; }

/** TASAF Dashboard: approved annual budget vs TASAFs per sales group / account chain (permission `tasaf-dashboard`). */
@Injectable({ providedIn: 'root' })
export class TasafDashboardService {
  private base = `${environment.apiUrl}/tasaf-dashboard`;
  constructor(private http: HttpClient) {}

  get(year?: number | null) {
    return this.http.get<ApiResponse<TasafDashboard>>(this.base, { params: year ? { year } : {} });
  }
  /** Excel laid out like the page (built by the API). */
  export(year: number) {
    return this.http.get(`${this.base}/export`, { params: { year }, observe: 'response', responseType: 'blob' });
  }
  /** Enters a budget change; it takes effect when approved. */
  saveBudgets(year: number, reason: string, items: TasafBudgetItem[]) {
    return this.http.put<ApiResponse<unknown>>(`${this.base}/budgets`, { year, reason, items });
  }
  changes(year: number) {
    return this.http.get<ApiResponse<TasafBudgetChange[]>>(`${this.base}/changes`, { params: { year } });
  }
  approve(id: number, comment: string | null) { return this.http.post<ApiResponse<unknown>>(`${this.base}/changes/${id}/approve`, { comment }); }
  reject(id: number, comment: string)        { return this.http.post<ApiResponse<unknown>>(`${this.base}/changes/${id}/reject`, { comment }); }
  cancel(id: number)                         { return this.http.post<ApiResponse<unknown>>(`${this.base}/changes/${id}/cancel`, {}); }
  access() { return this.http.get<ApiResponse<TasafBudgetAccess>>(`${this.base}/access`); }
  saveAccess(userId: number, accounts: TasafBudgetAccount[]) {
    return this.http.put<ApiResponse<unknown>>(`${this.base}/access/${userId}`, { accounts });
  }
}
