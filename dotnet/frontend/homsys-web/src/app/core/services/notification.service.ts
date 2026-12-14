import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/auth.model';

export interface AppNotification {
  id: number;
  title: string;
  message: string;
  link: string;
  entityType: string;
  entityId: number | null;
  createdAt: string;
  isRead: boolean;
}

interface NotificationFeed { unreadCount: number; items: AppNotification[]; }

const POLL_MS = 60_000;

/** Topbar bell feed. Polls while a user is signed in; refresh() after any action that may notify. */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private readonly base = `${environment.apiUrl}/notifications`;
  private timer?: ReturnType<typeof setInterval>;

  readonly items  = signal<AppNotification[]>([]);
  readonly unread = signal(0);

  start() {
    if (this.timer) return;
    this.seen = undefined;
    // Browsers only allow the permission prompt after a user gesture: ask on the first click.
    if ('Notification' in window && Notification.permission === 'default')
      document.addEventListener('click', () => Notification.requestPermission(), { once: true });
    this.refresh();
    // Keeps polling while minimized, so the "My Approvals" app can pop up new approvals.
    this.timer = setInterval(() => this.refresh(), POLL_MS);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  refresh() {
    this.http.get<ApiResponse<NotificationFeed>>(this.base).subscribe({
      next: res => {
        this.items.set(res.data?.items ?? []);
        this.unread.set(res.data?.unreadCount ?? 0);
        this.popUpNewApprovals(res.data?.items ?? []);
      },
      error: () => { /* offline / logged out — try again next tick */ }
    });
  }

  /** Ids already shown; undefined until the first load, which only seeds it (no pop-ups for old items). */
  private seen?: Set<number>;

  /** Windows pop-up + taskbar badge for unread "… for your approval" notifications (TASAF and post evaluation). */
  private popUpNewApprovals(items: AppNotification[]) {
    const pending = items.filter(n => !n.isRead && n.title.endsWith('for your approval'));
    (navigator as any).setAppBadge?.(pending.length).catch?.(() => {});
    const first = !this.seen;
    this.seen ??= new Set();
    for (const n of pending) {
      if (this.seen.has(n.id)) continue;
      this.seen.add(n.id);
      if (first || !('Notification' in window) || Notification.permission !== 'granted') continue;
      const pop = new Notification(n.title, { body: n.message, icon: '/favicon.svg', tag: `notif-${n.id}` });
      pop.onclick = () => {
        window.focus();
        this.markRead(n);
        const state = n.entityId ? { [`${n.entityType}Id`]: n.entityId } : undefined;
        this.router.navigate([n.link], state ? { state } : {});
        pop.close();
      };
    }
  }

  markRead(n: AppNotification) {
    if (n.isRead) return;
    this.items.update(list => list.map(x => x.id === n.id ? { ...x, isRead: true } : x));
    this.unread.update(c => Math.max(0, c - 1));
    this.http.post(`${this.base}/${n.id}/read`, {}).subscribe();
  }

  markAllRead() {
    this.items.update(list => list.map(x => ({ ...x, isRead: true })));
    this.unread.set(0);
    this.http.post(`${this.base}/read-all`, {}).subscribe();
  }
}
