import { Routes } from '@angular/router';

const ANY = ['collections-encode', 'collections-verify', 'collections-manage'];
// + the view-only CNC Viewer ("collections-view"): opens saved collections and their files, changes nothing.
const READ = [...ANY, 'collections-view'];

export const collectionRoutes: Routes = [
  {
    path: '',
    // Custodians encode here; finance opens saved collections here (read-only, plus Verify / Return).
    data: { permission: READ },
    loadComponent: () =>
      import('./collection-page/collection-page.component').then(m => m.CollectionPageComponent)
  },
  {
    path: 'list',
    // Custodians see their branches; finance (verify / manage) and the CNC Viewer see all.
    data: { permission: READ },
    loadComponent: () =>
      import('./collection-list-page/collection-list-page.component').then(m => m.CollectionListPageComponent)
  },
  {
    path: 'dashboard',
    // Opens the shared "Collections Overview" Data Analytics dashboard.
    data: { permission: 'data-analytics' },
    loadComponent: () =>
      import('./collection-dashboard-redirect.component').then(m => m.CollectionDashboardRedirectComponent)
  },
  {
    path: 'bank',
    // Finance Manager uploads and matches; verifiers read.
    data: { permission: ['collections-manage', 'collections-verify'] },
    loadComponent: () =>
      import('./bank-statement-page/bank-statement-page.component').then(m => m.BankStatementPageComponent)
  },
  {
    path: 'remittance',
    // Remittance Advice (NKA): the Custodian Verifier encodes; finance opens it to verify / return it as a whole.
    // + the CNC Manager (collections-ra-adjust), who signs the 1st stage of an "Escalate for adjustment".
    data: { permission: ['collections-ra-encode', 'collections-verify', 'collections-manage', 'collections-ra-adjust'] },
    loadComponent: () =>
      import('./remittance-page/remittance-page.component').then(m => m.RemittancePageComponent)
  },
  {
    path: 'ra-adjustments',
    // RA lines escalated for adjustment: CNC Manager approves, then the Finance Manager.
    data: { permission: ['collections-ra-adjust', 'collections-manage'] },
    loadComponent: () =>
      import('./ra-adjustments-page/ra-adjustments-page.component').then(m => m.RaAdjustmentsPageComponent)
  },
  {
    path: 'verify',
    data: { permission: 'collections-verify' },
    loadComponent: () =>
      import('./collection-verify-page/collection-verify-page.component').then(m => m.CollectionVerifyPageComponent)
  }
];
