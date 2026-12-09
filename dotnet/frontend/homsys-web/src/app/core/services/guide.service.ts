import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.model';
import { AuthService } from './auth.service';

/** One step of a page guide. `target` = the `data-guide` attribute of the element to point at; none = centred card. */
export interface GuideStep {
  target?: string;
  title: string;
  text: string;
  /** Skip this step when its element is not on the page (e.g. a section only some receipts show). */
  optional?: boolean;
}

export interface ActiveGuide { key: string; steps: GuideStep[]; }

/**
 * First-time guides (step-by-step page tours, user 2026-12-09). A page calls autoStart() when it opens: the guide runs
 * by itself only while the user has not finished / skipped it (kept per user on the server, api/guides, so it follows
 * them to any PC). The page's Guide button calls start() to replay it any time. Rendered by GuideTourComponent in the
 * layout shell.
 */
@Injectable({ providedIn: 'root' })
export class GuideService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private readonly base = `${environment.apiUrl}/guides`;
  private done: Set<string> | null = null;
  private doneFor = 0;

  readonly active = signal<ActiveGuide | null>(null);

  /** Starts the guide unless this user already finished or skipped it. */
  async autoStart(key: string, steps: GuideStep[], delayMs = 700) {
    const done = await this.loadDone();
    if (done.has(key) || this.active()) return;
    setTimeout(() => { if (!this.active()) this.active.set({ key, steps }); }, delayMs);
  }

  /** Replay (Guide button). */
  start(key: string, steps: GuideStep[]) { this.active.set({ key, steps }); }

  /** Finished or skipped: it no longer starts by itself. */
  finish() {
    const g = this.active();
    this.active.set(null);
    if (!g) return;
    this.done?.add(g.key);
    this.localMark(g.key, true);
    this.http.post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(g.key)}`, {}).subscribe({ error: () => {} });
  }

  /** Turn a guide (or every guide) on again: it starts by itself on the next visit. */
  reset(key?: string) {
    if (key) { this.done?.delete(key); this.localMark(key, false); } else { this.done?.clear(); this.localClear(); }
    this.http.delete<ApiResponse<unknown>>(key ? `${this.base}/${encodeURIComponent(key)}` : this.base).subscribe({ error: () => {} });
  }

  private async loadDone(): Promise<Set<string>> {
    const uid = this.auth.user()?.id ?? 0;
    if (this.done && this.doneFor === uid) return this.done;
    let keys: string[];
    try {
      keys = (await firstValueFrom(this.http.get<ApiResponse<string[]>>(this.base))).data ?? [];
    } catch {
      keys = this.localKeys(); // API not reachable: fall back to this browser's record
    }
    this.done = new Set([...keys, ...this.localKeys()]);
    this.doneFor = uid;
    return this.done;
  }

  // This browser's copy (only a fallback when the API cannot be reached).
  private get localKey() { return `homsys.guides.${this.auth.user()?.id ?? 0}`; }
  private localKeys(): string[] {
    try { return JSON.parse(localStorage.getItem(this.localKey) ?? '[]') as string[]; } catch { return []; }
  }
  private localMark(key: string, on: boolean) {
    const s = new Set(this.localKeys());
    if (on) s.add(key); else s.delete(key);
    try { localStorage.setItem(this.localKey, JSON.stringify([...s])); } catch { /* storage full / blocked */ }
  }
  private localClear() { try { localStorage.removeItem(this.localKey); } catch { /* ignore */ } }
}
