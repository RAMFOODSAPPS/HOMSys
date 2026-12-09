import { Component, HostListener, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { GuideService, GuideStep } from '../../core/services/guide.service';
import { ALL_GUIDES } from '../../core/guides';

interface Box { top: number; left: number; width: number; height: number; }

/**
 * Renders the active page guide (GuideService): dims the page, outlines the step's element (`data-guide="…"`) and shows
 * the step card next to it with Back / Next / Skip. Esc = skip, ← / → = back / next. Mounted once in the layout shell.
 */
@Component({
  selector: 'app-guide-tour',
  standalone: true,
  template: `
    @if (guide.active() && step(); as s) {
      <div class="gt-catch" (click)="$event.stopPropagation()"></div>
      @if (box(); as b) {
        <div class="gt-spot" [style.top.px]="b.top - 6" [style.left.px]="b.left - 6" [style.width.px]="b.width + 12" [style.height.px]="b.height + 12"></div>
      } @else {
        <div class="gt-dim"></div>
      }
      <div class="gt-card" role="dialog" aria-modal="true" [attr.aria-label]="s.title" [style.top.px]="cardPos().top" [style.left.px]="cardPos().left">
        <div class="gt-head">
          <span class="gt-count">Step {{ index() + 1 }} of {{ steps().length }}</span>
          <button type="button" class="gt-x" (click)="skip()" aria-label="Close guide" title="Close guide">✕</button>
        </div>
        <div class="gt-title">{{ s.title }}</div>
        <div class="gt-text">{{ s.text }}</div>
        <div class="gt-dots">@for (x of steps(); track $index) { <span [class.on]="$index === index()"></span> }</div>
        <div class="gt-foot">
          <button type="button" class="gt-link" (click)="skip()">{{ last() ? '' : 'Skip guide' }}</button>
          <span class="gt-btns">
            @if (index() > 0) { <button type="button" class="gt-btn" (click)="back()">Back</button> }
            <button type="button" class="gt-btn gt-primary" (click)="next()">{{ last() ? 'Done' : 'Next' }}</button>
          </span>
        </div>
      </div>
    }
  `,
  styles: [`
    .gt-catch { position: fixed; inset: 0; z-index: 2000; }
    .gt-dim { position: fixed; inset: 0; z-index: 2001; background: rgba(15, 23, 42, .45); pointer-events: none; }
    .gt-spot { position: fixed; z-index: 2001; border-radius: 8px; pointer-events: none;
      box-shadow: 0 0 0 3px #800000, 0 0 0 9999px rgba(15, 23, 42, .45); transition: all .25s ease; }
    .gt-card { position: fixed; z-index: 2002; width: 340px; max-width: calc(100vw - 24px); background: var(--p-surface-0, #fff);
      color: var(--p-text-color, #1f2937); border-radius: 10px; box-shadow: 0 12px 32px rgba(0,0,0,.25); padding: .85rem 1rem .75rem;
      font-size: .86rem; transition: top .25s ease, left .25s ease; }
    .gt-head { display: flex; justify-content: space-between; align-items: center; }
    .gt-count { font-size: .72rem; color: var(--p-text-muted-color, #6b7280); text-transform: uppercase; letter-spacing: .04em; }
    .gt-x { border: 0; background: none; cursor: pointer; color: var(--p-text-muted-color, #6b7280); font-size: .9rem; padding: .1rem .25rem; }
    .gt-title { font-weight: 700; color: #800000; margin: .3rem 0 .35rem; font-size: .95rem; }
    .gt-text { line-height: 1.45; white-space: pre-line; }
    .gt-dots { display: flex; gap: 4px; margin: .7rem 0 .55rem; flex-wrap: wrap; }
    .gt-dots span { width: 6px; height: 6px; border-radius: 50%; background: var(--p-surface-300, #d1d5db); }
    .gt-dots span.on { background: #800000; }
    .gt-foot { display: flex; justify-content: space-between; align-items: center; }
    .gt-btns { display: flex; gap: .4rem; }
    .gt-link { border: 0; background: none; cursor: pointer; color: var(--p-text-muted-color, #6b7280); font-size: .8rem; padding: 0; }
    .gt-btn { border: 1px solid var(--p-surface-300, #d1d5db); background: var(--p-surface-0, #fff); border-radius: 6px; padding: .3rem .8rem;
      cursor: pointer; font-size: .82rem; color: inherit; }
    .gt-primary { background: #800000; border-color: #800000; color: #fff; }
  `],
})
export class GuideTourComponent implements OnDestroy {
  protected guide = inject(GuideService);
  protected index = signal(0);
  protected box = signal<Box | null>(null);
  private el: Element | null = null;
  private raf = 0;
  private timer?: ReturnType<typeof setTimeout>;

  protected steps = computed(() => this.guide.active()?.steps ?? []);
  protected step = computed<GuideStep | null>(() => this.steps()[this.index()] ?? null);
  protected last = computed(() => this.index() >= this.steps().length - 1);

  /** Card below the element (else above, else beside / centred), kept inside the window. */
  protected cardPos = computed(() => {
    const b = this.box(), W = window.innerWidth, H = window.innerHeight, cw = Math.min(340, W - 24), ch = 210, gap = 14;
    if (!b) return { top: Math.max(12, H / 2 - ch / 2), left: Math.max(12, W / 2 - cw / 2) };
    let top = b.top + b.height + gap;
    if (top + ch > H - 12) top = b.top - ch - gap;
    if (top < 12) top = Math.min(Math.max(12, b.top), H - ch - 12);
    let left = b.left;
    if (top >= b.top - gap && top <= b.top + b.height) left = b.left + b.width + gap > W - cw - 12 ? b.left - cw - gap : b.left + b.width + gap;
    return { top, left: Math.min(Math.max(12, left), W - cw - 12) };
  });

  constructor() {
    // New guide → first step; every step change → find its element.
    effect(() => { if (this.guide.active()) { this.index.set(0); } });
    effect(() => { const s = this.step(); if (s) this.show(s); });
    // Pages scroll inside their own container, and scroll events don't bubble: listen in the capture phase.
    document.addEventListener('scroll', this.onAnyScroll, true);
    this.guide.register(ALL_GUIDES);
  }

  private onAnyScroll = () => { if (this.guide.active()) this.measure(); };

  ngOnDestroy() { cancelAnimationFrame(this.raf); clearTimeout(this.timer); document.removeEventListener('scroll', this.onAnyScroll, true); }

  protected next() { if (this.last()) this.guide.finish(); else this.go(this.index() + 1, 1); }
  protected back() { if (this.index() > 0) this.go(this.index() - 1, -1); }
  protected skip() { this.guide.finish(); }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent) {
    if (!this.guide.active()) return;
    if (e.key === 'Escape') { e.preventDefault(); this.skip(); }
    else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); this.next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); this.back(); }
  }

  @HostListener('window:resize')
  onResize() { this.measure(); }


  private go(i: number, dir: 1 | -1) {
    // An optional step whose element is not on the page is passed over in the direction of travel.
    const steps = this.steps();
    while (i >= 0 && i < steps.length && steps[i].optional && !this.find(steps[i])) i += dir;
    if (i >= steps.length) { this.guide.finish(); return; }
    if (i < 0) return;
    this.index.set(i);
  }

  private show(s: GuideStep) {
    this.el = this.find(s);
    this.box.set(null);
    if (!this.el) { if (s.optional && !this.last()) { this.go(this.index() + 1, 1); } return; }
    this.el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    clearTimeout(this.timer);
    this.measure();
    this.timer = setTimeout(() => this.measure(), 380); // after the smooth scroll
  }

  private measure() {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => {
      if (!this.el || !this.el.isConnected) { this.box.set(null); return; }
      const r = this.el.getBoundingClientRect();
      this.box.set(r.width || r.height ? { top: r.top, left: r.left, width: r.width, height: r.height } : null);
    });
  }

  private find(s?: GuideStep): Element | null {
    const q = s?.target ? `[data-guide="${s.target}"]` : s?.selector;
    if (!q) return null;
    let all: Element[];
    try { all = Array.from(document.querySelectorAll(q)); } catch { return null; } // bad selector
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) return el;
    }
    return null;
  }
}
