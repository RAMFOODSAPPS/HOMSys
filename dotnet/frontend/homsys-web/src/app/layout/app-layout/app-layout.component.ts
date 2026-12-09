import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent } from '../topbar/topbar.component';
import { ModulebarComponent } from '../modulebar/modulebar.component';
import { PageToolbarComponent } from '../page-toolbar/page-toolbar.component';
import { AppTabBarComponent } from '../app-tab-bar/app-tab-bar.component';
import { FooterComponent } from '../footer/footer.component';
import { GuideTourComponent } from '../../shared/guide-tour/guide-tour.component';
import { LayoutService } from '../../core/services/layout.service';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent, TopbarComponent, ModulebarComponent, PageToolbarComponent, AppTabBarComponent, FooterComponent, GuideTourComponent],
  template: `
    <div class="layout-wrapper" [class.sb-open]="layout.sidebarVisible()">
      <app-topbar />
      <div class="layout-body">
        <div class="sidebar-backdrop" (click)="layout.toggleSidebar()"></div>
        <app-sidebar />
        <div class="main-area">
          <app-modulebar />
          <div class="bar-separator"></div>
          <app-tab-bar />
          <app-page-toolbar />
          <div class="layout-content">
            <router-outlet />
          </div>
        </div>
      </div>
      <app-footer />
    </div>
    <app-guide-tour />
  `,
  styles: [`
    .layout-wrapper {
      display: flex;
      flex-direction: column;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      position: fixed;
      top: 0;
      left: 0;
    }

    .layout-body {
      flex: 1;
      display: flex;
      overflow: hidden;
      position: relative;
    }

    .main-area {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .bar-separator {
      height: 1px;
      background: #d1d5db;
      flex-shrink: 0;
    }


    .layout-content {
      flex: 1;
      min-width: 0;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 1.25rem;
      background: var(--p-surface-ground);
    }

    /* Pricelist Export manages its own internal spacing (sidebar + results
       pane each pad themselves) — the shared shell padding just wastes
       screen space around its full-bleed table. */
    .layout-content:has(app-pricelist-export-page) {
      padding: 0;
    }

    /* The collection page is edge-to-edge (Receipt Verification design) and its header is sticky:
       shell padding would leave a gap above the stuck header. */
    .layout-content:has(app-collection-page),
    .layout-content:has(app-bank-statement-page),
    .layout-content:has(app-collection-verify-page),
    .layout-content:has(app-remittance-page) {
      padding: 0 !important;
    }

    .sidebar-backdrop { display: none; }

    /* ── Sidebar hidden by default, slides in as overlay over main-area only ──
       Above the topbar/modulebar/toolbar (all z-index: 200) so an open
       overlay sidebar fully covers them instead of being covered itself. */
    ::ng-deep app-sidebar .sidebar {
      position: absolute !important;
      top: 0;
      left: -220px;
      height: 100% !important;
      z-index: 300;
      transition: left 0.22s ease;
      box-shadow: none;
    }

    .layout-wrapper.sb-open ::ng-deep app-sidebar .sidebar {
      left: 0;
      box-shadow: 4px 0 16px rgba(0,0,0,0.25);
    }

    .sidebar-backdrop {
      display: block;
      position: absolute;
      inset: 0;
      z-index: 299;
      background: transparent;
      pointer-events: none;
      transition: background 0.22s;
    }

    .layout-wrapper.sb-open .sidebar-backdrop {
      background: rgba(0,0,0,0.35);
      pointer-events: auto;
    }

    /* ── Desktop — sidebar pushes main-area ── */
    @media (min-width: 961px) {
      ::ng-deep app-sidebar .sidebar {
        position: relative !important;
        left: 0 !important;
        height: 100% !important;
        width: 0 !important;
        min-width: 0 !important;
        box-shadow: none !important;
        transition: width 0.22s ease !important;
        overflow: hidden !important;
      }

      .layout-wrapper.sb-open ::ng-deep app-sidebar .sidebar {
        width: 220px !important;
        box-shadow: none !important;
      }

      .sidebar-backdrop { display: none !important; }
    }

    /* ── Mobile / Tablet ── */
    @media (max-width: 960px) {
      .layout-content { padding: 0.875rem; }
    }

    @media (max-width: 600px) {
      .layout-content { padding: 0.625rem; }
    }

    /* A sticky paginator (styles.scss) sticks inside the scroll container's padding, so bottom padding
       left a gap under it that rows showed through. Keep the end-of-page space as a spacer instead. */
    .layout-content { padding-bottom: 0 !important; }
    .layout-content::after { content: ''; display: block; height: 1.25rem; }
    .layout-content:has(app-pricelist-export-page)::after,
    .layout-content:has(app-collection-page)::after,
    .layout-content:has(app-bank-statement-page)::after,
    .layout-content:has(app-collection-verify-page)::after,
    .layout-content:has(app-remittance-page)::after { display: none; }
  `]
})
export class AppLayoutComponent {
  protected layout = inject(LayoutService);
}
