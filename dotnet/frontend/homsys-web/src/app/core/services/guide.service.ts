import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.model';
import { AuthService } from './auth.service';

/** One step of a page guide. `target` = the `data-guide` attribute of the element to point at (or `selector`, a CSS
 *  selector, for elements without one); neither = centred card. */
export interface GuideStep {
  target?: string;
  selector?: string;
  title: string;
  text: string;
  /** Skip this step when its element is not on the page (e.g. a section only some receipts show). */
  optional?: boolean;
}

export interface ActiveGuide { key: string; steps: GuideStep[]; }

/** What a guide's `when` can look at to decide whether it starts by itself. */
export interface GuideContext { isAdmin: boolean; has: (permission: string) => boolean; state: Record<string, unknown>; }

/** A page's guide (registry core/guides): the page is the router path without query / fragment, e.g. "/collections/list".
 *  `when` false = it does not start by itself (the topbar Guide button still replays it). */
export interface GuideEntry { route: string; key: string; steps: GuideStep[]; when?: (ctx: GuideContext) => boolean; }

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
  private router = inject(Router);
  private registry: GuideEntry[] = [];
  private readonly base = `${environment.apiUrl}/guides`;
  private done: Set<string> | null = null;
  private doneFor = 0;

  readonly active = signal<ActiveGuide | null>(null);
  /** The current page's guide (topbar Guide button); null = this page has none. */
  readonly pageGuide = signal<GuideEntry | null>(null);

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => this.onPage((e as NavigationEnd).urlAfterRedirects));
  }

  /** Called once by the layout shell with every page's guide (core/guides). */
  register(entries: GuideEntry[]) {
    this.registry = entries;
    this.onPage(this.router.url);
  }

  /** Replay the current page's guide (topbar Guide button). */
  startPage() { const g = this.pageGuide(); if (g) this.start(g.key, g.steps); }

  private onPage(url: string) {
    const path = url.split(/[?#;]/)[0].replace(/\/+$/, '') || '/';
    const g = this.registry.find(x => x.route === path) ?? null;
    // Leaving the page closes its running guide (not marked done: it starts again next time).
    if (this.active() && this.active()!.key !== g?.key) this.active.set(null);
    this.pageGuide.set(g);
    if (!g || !this.auth.user()) return;
    const ctx: GuideContext = {
      isAdmin: this.auth.isAdmin(), has: p => this.auth.hasPermission(p),
      state: (history.state ?? {}) as Record<string, unknown>,
    };
    if (!g.when || g.when(ctx)) void this.autoStart(g.key, g.steps, 1200);
  }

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
