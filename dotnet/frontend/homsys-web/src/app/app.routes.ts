import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { routeRoleGuard } from './core/guards/role.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'change-password',
    loadComponent: () =>
      import('./features/auth/change-password/change-password.component').then(m => m.ChangePasswordComponent)
  },
  {
    // Approval email's "View worksheet" link — no login (same token as Review & Decide).
    path: 'tasaf-decision/worksheet',
    loadComponent: () =>
      import('./features/tasafs/tasaf-decision/tasaf-decision-worksheet-page.component').then(m => m.TasafDecisionWorksheetPageComponent)
  },
  {
    // Approval email's Approve / Reject button — no login (the link's token is the approver's key).
    path: 'tasaf-decision',
    loadComponent: () =>
      import('./features/tasafs/tasaf-decision/tasaf-decision-page.component').then(m => m.TasafDecisionPageComponent)
  },
  {
    path: '',
    canActivate: [authGuard],
    // routeRoleGuard auto-applies to every child route.
    // New routes: add data: { roles: ['Admin'] } for role-restricted pages,
    // or omit data.roles for auth-only (any logged-in user).
    canActivateChild: [routeRoleGuard],
    loadComponent: () =>
      import('./layout/app-layout/app-layout.component').then(m => m.AppLayoutComponent),
    children: [
      { path: '', redirectTo: 'home', pathMatch: 'full' },
      {
        path: 'home',
        loadComponent: () =>
          import('./features/dashboard/dashboard-page.component').then(m => m.DashboardPageComponent)
      },
      {
        path: 'unauthorized',
        loadComponent: () =>
          import('./features/auth/unauthorized/unauthorized.component').then(m => m.UnauthorizedComponent)
      },
      {
        path: 'users',
        data: { permission: 'users' },
        loadChildren: () =>
          import('./features/users/user.routes').then(m => m.userRoutes)
      },
      {
        path: 'roles',
        data: { permission: 'roles' },
        loadChildren: () =>
          import('./features/roles/role.routes').then(m => m.roleRoutes)
      },
      {
        path: 'authorization',
        data: { permission: 'authorization' },
        loadComponent: () =>
          import('./features/authorization/authorization.component').then(m => m.AuthorizationComponent)
      },
      {
        path: 'companies',
        data: { permission: 'companies' },
        loadChildren: () =>
          import('./features/companies/company.routes').then(m => m.companyRoutes)
      },
      {
        path: 'departments',
        data: { permission: 'departments' },
        loadChildren: () =>
          import('./features/departments/department.routes').then(m => m.departmentRoutes)
      },
      {
        path: 'sites',
        data: { permission: 'sites' },
        loadChildren: () =>
          import('./features/sites/site.routes').then(m => m.siteRoutes)
      },
      {
        path: 'site-types',
        data: { permission: 'site-types' },
        loadChildren: () =>
          import('./features/site-types/site-type.routes').then(m => m.siteTypeRoutes)
      },
      {
        path: 'sales-orders',
        data: { permission: 'sales-orders' },
        loadChildren: () =>
          import('./features/sales-orders/sales-order.routes').then(m => m.salesOrderRoutes)
      },
      {
        // Per-page permissions live in collection.routes (the list is shared with finance).
        path: 'collections',
        loadChildren: () =>
          import('./features/collections/collection.routes').then(m => m.collectionRoutes)
      },
      {
        path: 'pdc',
        data: { permission: ['pdc-view', 'pdc-tag'] },
        loadComponent: () =>
          import('./features/pdc/pdc-page.component').then(m => m.PdcPageComponent)
      },
      {
        path: 'pdc/rfc-follow-up',
        data: { permission: ['pdc-confirm', 'collections-manage'] },
        loadComponent: () =>
          import('./features/pdc/rfc-follow-up-page.component').then(m => m.RfcFollowUpPageComponent)
      },
      // Replaced by the Data Analytics module ("Sales Overview" system dashboard on /home).
      { path: 'sales-order-analytics', redirectTo: 'home', pathMatch: 'full' },
      {
        path: 'analytics',
        data: { permission: 'data-analytics' },
        loadComponent: () =>
          import('./features/analytics/analytics-library-page.component').then(m => m.AnalyticsLibraryPageComponent)
      },
      {
        path: 'analytics/report',
        data: { permission: 'data-analytics' },
        loadComponent: () =>
          import('./features/analytics/analytics-report-page.component').then(m => m.AnalyticsReportPageComponent)
      },
      {
        path: 'analytics/dashboard',
        data: { permission: 'data-analytics' },
        loadComponent: () =>
          import('./features/analytics/analytics-dashboard.component').then(m => m.AnalyticsDashboardComponent)
      },
      {
        path: 'oos-report',
        data: { permission: 'oos-report' },
        loadComponent: () =>
          import('./features/oos-report/oos-report-page.component').then(m => m.OosReportPageComponent)
      },
      {
        path: 'pricelist-export',
        data: { permission: 'pricelist-export' },
        loadComponent: () =>
          import('./features/pricelist-export/pricelist-export-page.component').then(m => m.PricelistExportPageComponent)
      },
      {
        path: 'legacy-monitoring',
        data: { permission: 'legacy-monitoring' },
        loadComponent: () =>
          import('./features/legacy-monitoring/legacy-monitoring-page.component').then(m => m.LegacyMonitoringPageComponent)
      },
      {
        path: 'products',
        data: { permission: 'products' },
        loadComponent: () =>
          import('./features/products/products-page.component').then(m => m.ProductsPageComponent)
      },
      {
        path: 'customers',
        data: { permission: 'customers' },
        loadComponent: () =>
          import('./features/customers/customers-page.component').then(m => m.CustomersPageComponent)
      },
      {
        path: 'uba-dashboard',
        data: { permission: 'rdp-uba' },
        loadComponent: () =>
          import('./features/rdp/uba-dashboard-page.component').then(m => m.UbaDashboardPageComponent)
      },
      {
        path: 'rdp-upload',
        data: { permission: 'rdp-upload' },
        loadComponent: () =>
          import('./features/rdp/rdp-upload-page.component').then(m => m.RdpUploadPageComponent)
      },
      {
        path: 'tasafs',
        data: { permission: 'tasaf' },
        loadChildren: () =>
          import('./features/tasafs/tasaf.routes').then(m => m.tasafRoutes)
      },
      {
        // Master Data › Product Categories: the TASAF Setup editor limited to that list.
        path: 'product-categories',
        data: { permission: 'tasaf-masters', masters: ['product-groups'], title: 'Product Categories' },
        loadComponent: () =>
          import('./features/tasaf-setup/tasaf-setup-page.component').then(m => m.TasafSetupPageComponent)
      },
      {
        path: 'tasaf-setup',
        data: { permission: 'tasaf-masters' },
        loadComponent: () =>
          import('./features/tasaf-setup/tasaf-setup-page.component').then(m => m.TasafSetupPageComponent)
      },
      {
        path: 'tpars',
        data: { permission: 'tpar' },
        children: [
          { path: '',     loadComponent: () => import('./features/tpars/tpar-page.component').then(m => m.TparPageComponent) },
          { path: 'list', loadComponent: () => import('./features/tpars/tpar-list-page.component').then(m => m.TparListPageComponent) }
        ]
      },
      {
        path: 'tasaf-dashboard',
        data: { permission: ['tasaf-dashboard', 'tasaf-budget-view', 'tasaf-budget-edit', 'tasaf-budget-approve', 'tasaf-own-only'] },
        loadComponent: () =>
          import('./features/tasaf-dashboard/tasaf-dashboard-page.component').then(m => m.TasafDashboardPageComponent)
      }
    ]
  },
  { path: '**', redirectTo: '' }
];
