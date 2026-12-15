import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { AnalyticsDashboardComponent } from '../analytics/analytics-dashboard.component';

interface DashboardCard {
  label: string;
  icon: string;
  route: string;
  permission?: string | string[];
}

interface DashboardGroup {
  title: string;
  cards: DashboardCard[];
}

const GROUPS: DashboardGroup[] = [
  {
    title: 'Master Data',
    cards: [
      { label: 'Customers',         icon: 'pi-id-card',            route: '/customers',         permission: 'customers' },
      { label: 'Products',          icon: 'pi-box',                route: '/products',          permission: 'products' },
      { label: 'Product Categories', icon: 'pi-tags',              route: '/product-categories', permission: 'tasaf-masters' },
      { label: 'Companies',        icon: 'pi-building',           route: '/companies/list',    permission: 'companies' },
      { label: 'Departments',       icon: 'pi-sitemap',            route: '/departments/list',  permission: 'departments' },
      { label: 'Sites',             icon: 'pi-map-marker',         route: '/sites/list',        permission: 'sites' },
      { label: 'Site Types',        icon: 'pi-tag',                route: '/site-types/list',   permission: 'site-types' },
      { label: 'Legacy Monitoring', icon: 'pi-sync',               route: '/legacy-monitoring', permission: 'legacy-monitoring' }
    ]
  },
  {
    title: 'Analytics',
    cards: [
      { label: 'Data Analytics',    icon: 'pi-chart-bar',              route: '/analytics',           permission: 'data-analytics' },
      { label: 'New Report',        icon: 'pi-plus',                   route: '/analytics/report',    permission: 'data-analytics' },
      { label: 'New Dashboard',     icon: 'pi-th-large',               route: '/analytics/dashboard', permission: 'data-analytics' }
    ]
  },
  {
    title: 'Distributor Partners',
    cards: [
      { label: 'UBA Dashboard',     icon: 'pi-chart-line',             route: '/uba-dashboard',       permission: 'rdp-uba' },
      { label: 'RDP Sales Upload',  icon: 'pi-upload',                 route: '/rdp-upload',          permission: 'rdp-upload' }
    ]
  },
  {
    title: 'Sales',
    cards: [
      { label: 'Sales Orders',      icon: 'pi-file-edit',              route: '/sales-orders/list', permission: 'sales-orders' },
      { label: 'OOS Report',        icon: 'pi-exclamation-triangle',   route: '/oos-report',        permission: 'oos-report' },
      { label: 'Pricelist Export',  icon: 'pi-file-excel',             route: '/pricelist-export',  permission: 'pricelist-export' }
    ]
  },
  {
    title: 'Trade Marketing',
    cards: [
      { label: 'TASAF',         icon: 'pi-file-edit', route: '/tasafs/list', permission: 'tasaf' },
      { label: 'TASAF Worksheets', icon: 'pi-table', route: '/tasafs/worksheets', permission: 'tasaf' },
      { label: 'TASAF Post Evaluation', icon: 'pi-check-square', route: '/tasafs/post-eval', permission: 'tasaf' },
      { label: 'TPAR',          icon: 'pi-receipt', route: '/tpars',        permission: 'tpar' },
      { label: 'TASAF Dashboard', icon: 'pi-chart-bar', route: '/tasaf-dashboard', permission: ['tasaf-dashboard', 'tasaf-budget-view', 'tasaf-budget-edit', 'tasaf-budget-approve', 'tasaf-own-only'] },
      { label: 'TASAF Setup',   icon: 'pi-cog',    route: '/tasaf-setup',  permission: 'tasaf-masters' }
    ]
  },
  {
    title: 'Collections',
    cards: [
      { label: 'Collections', icon: 'pi-wallet', route: '/collections/list', permission: ['collections-encode', 'collections-verify', 'collections-manage', 'collections-view'] },
      { label: 'Remittance Advice', icon: 'pi-file-import', route: '/collections/remittance', permission: ['collections-ra-encode', 'collections-verify', 'collections-manage', 'collections-ra-adjust'] },
      { label: 'For adjustment', icon: 'pi-sliders-h', route: '/collections/ra-adjustments', permission: ['collections-ra-adjust', 'collections-manage'] },
      { label: 'Verification Queue', icon: 'pi-check-square', route: '/collections/verify', permission: 'collections-verify' },
      { label: 'Bank Statements', icon: 'pi-building-columns', route: '/collections/bank', permission: ['collections-manage', 'collections-verify'] },
      { label: 'Collections Dashboard', icon: 'pi-chart-bar', route: '/collections/dashboard', permission: 'collections-manage' },
      { label: 'PDC Monitor', icon: 'pi-calendar-clock', route: '/pdc', permission: ['pdc-view', 'pdc-tag'] },
      { label: 'Returns awaiting RFC', icon: 'pi-replay', route: '/pdc/rfc-follow-up', permission: ['pdc-confirm', 'collections-manage'] }
    ]
  },
  {
    title: 'User Management',
    cards: [
      { label: 'Users',         icon: 'pi-users',  route: '/users/list',   permission: 'users' },
      { label: 'Roles',         icon: 'pi-shield', route: '/roles/list',   permission: 'roles' },
      { label: 'Authorization', icon: 'pi-lock',   route: '/authorization', permission: 'authorization' }
    ]
  }
];

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [RouterLink, AnalyticsDashboardComponent],
  template: `
    <div class="dashboard">
      <div class="welcome" data-guide="sal-home-welcome">
        <h1>Welcome, {{ auth.user()?.firstName }}</h1>
        <p>Pick up where you left off, or jump into a module below.</p>
      </div>

      @if (canAnalytics()) {
        <app-analytics-dashboard [homeMode]="true" data-guide="sal-home-analytics" />
      }

      @for (group of visibleGroups(); track group.title) {
        <div class="group" [attr.data-guide]="$first ? 'sal-home-launcher' : null">
          <div class="group-title">{{ group.title }}</div>
          <div class="card-grid">
            @for (card of group.cards; track card.route) {
              <a class="card" [routerLink]="card.route">
                <i class="pi" [class]="card.icon"></i>
                <span>{{ card.label }}</span>
              </a>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .dashboard {
      padding: 1.5rem 2rem;
      max-width: 1100px;
    }

    .welcome h1 {
      margin: 0 0 0.25rem;
      font-size: 1.4rem;
      color: #333;
    }

    .welcome p {
      margin: 0 0 1.75rem;
      color: #777;
      font-size: 0.9rem;
    }

    .group { margin-bottom: 1.75rem; }

    .group-title {
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #999;
      margin-bottom: 0.6rem;
    }

    .card-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: 0.75rem;
    }

    .card {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.6rem;
      padding: 1rem;
      background: #fff;
      border: 1px solid #eee;
      border-radius: 6px;
      text-decoration: none;
      color: #333;
      transition: border-color 0.15s, box-shadow 0.15s;
    }

    .card:hover {
      border-color: #800000;
      box-shadow: 0 2px 8px rgba(128,0,0,0.1);
    }

    .card i {
      font-size: 1.3rem;
      color: #800000;
    }

    .card span {
      font-size: 0.85rem;
      font-weight: 600;
    }
  `]
})
export class DashboardPageComponent {
  protected auth = inject(AuthService);
  protected canAnalytics = computed(() => this.auth.isAdmin() || this.auth.hasPermission('data-analytics'));

  protected visibleGroups = computed<DashboardGroup[]>(() => {
    const isAdmin = this.auth.isAdmin();
    return GROUPS
      .map(group => ({
        title: group.title,
        cards: group.cards.filter(c => isAdmin || (c.permission && ([] as string[]).concat(c.permission).some(p => this.auth.hasPermission(p))))
      }))
      .filter(group => group.cards.length > 0);
  });
}
