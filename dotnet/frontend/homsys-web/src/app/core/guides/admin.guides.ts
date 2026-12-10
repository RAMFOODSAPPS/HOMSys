import { GuideEntry, GuideStep } from '../services/guide.service';

/**
 * First-time guides of the Admin module (user 2026-12-09): Users, Roles, Authorization, Companies, Departments,
 * Sites and Site Types (form page + list page each). Targets = the pages' `adm-…` data-guide attributes and the
 * page toolbar's `toolbar-<action>`.
 */

const LAST: GuideStep = { target: 'page-guide', title: 'Need it again?',
  text: 'Click Guide (right end of the toolbar above the page) any time to replay this walkthrough.' };

/** Shared toolbar steps of the master-data list pages (all have Search, Add, Export; most have Import). */
function listSteps(o: { what: string; one: string; table: string; tableText: string; importText?: string }): GuideStep[] {
  const steps: GuideStep[] = [
    { target: 'toolbar-search', optional: true, title: 'Search',
      text: `Type to filter the list as you type. It looks through ${o.what}.` },
    { target: o.table, title: `All ${o.one}s`,
      text: o.tableText },
    { target: 'toolbar-edit', optional: true, title: 'Edit or Delete',
      text: `Click a row to select it, then use Edit to open it or Delete to remove it (you are asked to confirm).` },
    { target: 'toolbar-export', optional: true, title: 'Export and Print',
      text: 'Export downloads the list shown (after your search) as PDF, Excel or CSV. Print prints it.' },
  ];
  if (o.importText)
    steps.push({ target: 'toolbar-import', optional: true, title: 'Import',
      text: o.importText });
  steps.push({ target: 'toolbar-add', optional: true, title: `Add a ${o.one}`,
    text: `Add opens a blank ${o.one} form.` });
  return steps;
}

const IMPORT_HOW = 'Import adds many at once from Excel or CSV: click Download Template, fill it in, then choose the file. You see a preview before anything is saved.';

// ─── Users ──────────────────────────────────────────────────────────────────

const USERS_STEPS: GuideStep[] = [
  { title: 'Welcome to Users',
    text: 'Here administrators create and maintain HOMSys sign-in accounts: who the person is, where they work and which roles they have.\n\nUse Next / Back (or the arrow keys).' },
  { target: 'adm-user-username', title: 'Username',
    text: 'The sign-in name, usually the Employee ID. It can\'t be changed once the user is created. First Name, Last Name and Email are required too.\nTo open an existing user, type the username followed by * (e.g. jdelacruz*) and press Enter.' },
  { target: 'adm-user-company', title: 'Company, Department, Site',
    text: 'Where the user works. After you pick the company, Department and Site list only that company\'s; changing the company clears them.' },
  { target: 'adm-user-branch', title: 'Branch Code',
    text: 'The branch the user belongs to (e.g. luc). Leave it blank for Head Office users: they see every branch.' },
  { target: 'adm-user-roles', title: 'Roles',
    text: 'Pick at least one role. The roles decide which pages and actions the user can use; what each role may do is set on the Authorization page.' },
  { target: 'adm-user-servicing', title: 'Servicing branches',
    text: 'The branches this user covers. A TPAR encoder can pick only these. Leave it empty to allow any of the TASAF\'s branches.' },
  { target: 'adm-user-collection', optional: true, title: 'Collection branches',
    text: 'For Invoice Custodians: the branches they may encode collections for.' },
  { target: 'adm-user-autopass', optional: true, title: 'Password is automatic',
    text: 'You don\'t type a password for a new user. When you create the user, a temporary password is shown once: copy it and give it to the user. They must change it at first sign-in.' },
  { target: 'adm-user-password', optional: true, title: 'Change the password',
    text: 'Type a new password only to change it; leave it blank to keep the current one.\nOr click Reset Password (bottom) to make a new temporary password that the user must change at next sign-in.' },
  { target: 'adm-user-active', optional: true, title: 'Active',
    text: 'Switch it off for someone who should no longer sign in. An inactive user can\'t sign in, but the account and its history are kept.' },
  { target: 'toolbar-save', optional: true, title: 'Save',
    text: 'Save creates the user (or saves your changes). The Create User / Save Changes button at the bottom does the same.' },
  { target: 'toolbar-list', optional: true, title: 'All users',
    text: 'List opens the list of every user. Edit (when a user is open) shows all users on the right side so you can jump to another one.' },
  LAST,
];

const USERS_LIST_STEPS: GuideStep[] = [
  { title: 'Users list',
    text: 'Every HOMSys user with their company, site, branch, roles, status and last sign-in.' },
  ...listSteps({
    what: 'username, name, email, company, department, site and branch',
    one: 'user', table: 'adm-users-table',
    tableText: 'Double-click a user to open it. Click a column header to sort.',
    importText: IMPORT_HOW + ' Each new user gets a temporary password, shown once at the end: copy the list and give each user theirs.',
  }),
  { target: 'adm-users-reset', optional: true, title: 'Reset Password',
    text: 'The key icon on a row makes a new temporary password for that user. It is shown once; the user must change it at next sign-in.' },
  LAST,
];

// ─── Roles ──────────────────────────────────────────────────────────────────

const ROLES_STEPS: GuideStep[] = [
  { title: 'Welcome to Roles',
    text: 'A role is a group of permissions, e.g. "CNC Manager" or "Offshore Encoder". You give users roles on the Users page, and choose what each role may open on the Authorization page.' },
  { target: 'adm-role-name', title: 'Role Name',
    text: 'A short, clear name. It can\'t be changed once the role is created.\nTo open an existing role, type its name followed by * (e.g. Manager*) and press Enter.' },
  { target: 'adm-role-desc', title: 'Description',
    text: 'Optional: who the role is for or what it does.' },
  { target: 'toolbar-save', optional: true, title: 'Save',
    text: 'Save creates the role (or saves your changes). A new role has no permissions yet: tick them on the Authorization page.' },
  { target: 'toolbar-list', optional: true, title: 'All roles',
    text: 'List opens the list of every role.' },
  LAST,
];

const ROLES_LIST_STEPS: GuideStep[] = [
  { title: 'Roles list',
    text: 'Every role in HOMSys. What each role may open is set on the Authorization page.' },
  ...listSteps({
    what: 'role names and descriptions',
    one: 'role', table: 'adm-roles-table',
    tableText: 'Double-click a role to open it. Click a column header to sort.',
    importText: IMPORT_HOW,
  }),
  LAST,
];

// ─── Authorization ──────────────────────────────────────────────────────────

const AUTHORIZATION_STEPS: GuideStep[] = [
  { title: 'Welcome to Authorization',
    text: 'Here you choose what each role may open and do in HOMSys. Users get the permissions of all their roles.' },
  { target: 'adm-az-tabs', title: 'By Role / By User',
    text: '• By Role: change a role\'s permissions.\n• By User: check what one user can access and which role gives it (read only).' },
  { target: 'adm-az-list', title: 'Pick a role',
    text: 'Click a role to see its permissions. "Unsaved" shows next to a role you changed but did not save yet.' },
  { target: 'adm-az-modules', title: 'Pages',
    text: 'Show the permissions of one module only, or All Permissions.' },
  { target: 'adm-az-perms', title: 'Tick the permissions',
    text: 'Tick Access for each page the role may open. Each module has Select all / Clear all. Changed rows are highlighted until you save.' },
  { target: 'adm-az-actions', title: 'Actions',
    text: 'Extra switches inside a page, e.g. TASAF "view all" or offshore encoding. Tick them the same way.' },
  { target: 'adm-az-save', optional: true, title: 'Save or Discard',
    text: 'Save keeps the changes for the role; Discard undoes them. Users get the new permissions at their next sign-in.' },
  LAST,
];

// ─── Companies ──────────────────────────────────────────────────────────────

const COMPANIES_STEPS: GuideStep[] = [
  { title: 'Welcome to Companies',
    text: 'The companies of the group. Every department and site belongs to a company, and users can be linked to one.' },
  { target: 'adm-co-name', title: 'Name and Code',
    text: 'The company name (required; it can\'t be changed once created) and an optional short code.\nTo open an existing company, type its name followed by * and press Enter.' },
  { target: 'adm-co-contact', title: 'Contact details',
    text: 'Contact person, email, phone and address. All optional.' },
  { target: 'adm-co-logo', optional: true, title: 'Logo',
    text: 'Upload a PNG or JPG logo. It is printed on the TASAF print / PDF. You can replace or remove it any time.' },
  { target: 'adm-co-active', optional: true, title: 'Active',
    text: 'Switch it off to stop using the company. Inactive companies are no longer offered when you set up a department or site.' },
  { target: 'toolbar-save', optional: true, title: 'Save',
    text: 'Save creates the company (or saves your changes). The logo can be added once the company is saved.' },
  { target: 'toolbar-list', optional: true, title: 'All companies',
    text: 'List opens the list of every company. Edit (when one is open) shows all companies on the right side so you can jump to another.' },
  LAST,
];

const COMPANIES_LIST_STEPS: GuideStep[] = [
  { title: 'Companies list',
    text: 'Every company with its contact details and status.' },
  ...listSteps({
    what: 'the company details',
    one: 'company', table: 'adm-companies-table',
    tableText: 'Double-click a company to open it. Click a column header to sort.',
    importText: IMPORT_HOW,
  }),
  LAST,
];

// ─── Departments ────────────────────────────────────────────────────────────

const DEPARTMENTS_STEPS: GuideStep[] = [
  { title: 'Welcome to Departments',
    text: 'The departments of each company, e.g. Finance. A user can be assigned to one.' },
  { target: 'adm-dept-name', title: 'Name and Code',
    text: 'The department name (required; it can\'t be changed once created) and an optional short code.\nTo open an existing department, type its name followed by * and press Enter.' },
  { target: 'adm-dept-company', title: 'Company',
    text: 'The company the department belongs to (required).' },
  { target: 'adm-dept-desc', title: 'Description',
    text: 'Optional: a short note on what the department does.' },
  { target: 'adm-dept-active', optional: true, title: 'Active',
    text: 'Switch it off to stop using the department.' },
  { target: 'toolbar-save', optional: true, title: 'Save',
    text: 'Save creates the department (or saves your changes).' },
  { target: 'toolbar-list', optional: true, title: 'All departments',
    text: 'List opens the list of every department. Edit (when one is open) shows all departments on the right side so you can jump to another.' },
  LAST,
];

const DEPARTMENTS_LIST_STEPS: GuideStep[] = [
  { title: 'Departments list',
    text: 'Every department with its company and status.' },
  ...listSteps({
    what: 'the department details',
    one: 'department', table: 'adm-departments-table',
    tableText: 'Double-click a department to open it. Click a column header to sort.',
    importText: IMPORT_HOW + ' Name and Company are required on each row.',
  }),
  LAST,
];

// ─── Sites ──────────────────────────────────────────────────────────────────

const SITES_STEPS: GuideStep[] = [
  { title: 'Welcome to Sites',
    text: 'Sites are the branches, warehouses and offices. Users, TASAFs, TPARs and collections refer to them.' },
  { target: 'adm-site-name', title: 'Name and Code',
    text: 'The site name (it can\'t be changed once created) and its code, both required. Other modules show the site by its code.\nTo open an existing site, type its name followed by * and press Enter.' },
  { target: 'adm-site-company', title: 'Company and Site Type',
    text: 'The company the site belongs to and what kind of site it is (from Site Types). Both required.' },
  { target: 'adm-site-contact', title: 'Contact details',
    text: 'Contact person, phone, address and a description. All optional.' },
  { target: 'adm-site-cuwhsenos', title: 'Cuwhsenos',
    text: 'The BMS customer warehouse numbers (WhseNo) of this site, separated by commas, e.g. 21,26,45,86. HOMSys uses them to tell which site a customer belongs to.' },
  { target: 'adm-site-offshore', title: 'Accepts offshore orders',
    text: 'Switch it on if Head Office offshore encoders may encode sales orders for this branch. Only these sites are offered as "For Branch".' },
  { target: 'adm-site-active', optional: true, title: 'Active',
    text: 'Switch it off for a site that is no longer in use.' },
  { target: 'toolbar-save', optional: true, title: 'Save',
    text: 'Save creates the site (or saves your changes).' },
  { target: 'toolbar-list', optional: true, title: 'All sites',
    text: 'List opens the list of every site. Edit (when one is open) shows all sites on the right side so you can jump to another.' },
  LAST,
];

const SITES_LIST_STEPS: GuideStep[] = [
  { title: 'Sites list',
    text: 'Every site with its code, company, Cuwhsenos and status.' },
  ...listSteps({
    what: 'the site details',
    one: 'site', table: 'adm-sites-table',
    tableText: 'Double-click a site to open it. Click a column header to sort.',
    importText: IMPORT_HOW + ' Name, Code and Company are required on each row.',
  }),
  LAST,
];

// ─── Site Types ─────────────────────────────────────────────────────────────

const SITE_TYPES_STEPS: GuideStep[] = [
  { title: 'Welcome to Site Types',
    text: 'The kinds of sites, e.g. Branch or Warehouse. Every site has one.' },
  { target: 'adm-stype-name', title: 'Name and Code',
    text: 'The site type name (required; it can\'t be changed once created) and an optional short code.\nTo open an existing one, type its name followed by * and press Enter.' },
  { target: 'adm-stype-desc', title: 'Description',
    text: 'Optional: a short note on this kind of site.' },
  { target: 'adm-stype-active', optional: true, title: 'Active',
    text: 'Switch it off to stop using it. Inactive site types are no longer offered on the Sites page.' },
  { target: 'toolbar-save', optional: true, title: 'Save',
    text: 'Save creates the site type (or saves your changes).' },
  { target: 'toolbar-list', optional: true, title: 'All site types',
    text: 'List opens the list of every site type. Edit (when one is open) shows all site types on the right side so you can jump to another.' },
  LAST,
];

const SITE_TYPES_LIST_STEPS: GuideStep[] = [
  { title: 'Site Types list',
    text: 'Every site type with its code and status.' },
  ...listSteps({
    what: 'the site type details',
    one: 'site type', table: 'adm-sitetypes-table',
    tableText: 'Double-click a site type to open it. Click a column header to sort.',
  }),
  LAST,
];

/** Form pages start by themselves only on a new record (not when opened from a list or a link). */
export const ADMIN_GUIDES: GuideEntry[] = [
  { route: '/users',            key: 'admin-users',            steps: USERS_STEPS,            when: c => !c.state['userId'] },
  { route: '/users/list',       key: 'admin-users-list',       steps: USERS_LIST_STEPS },
  { route: '/roles',            key: 'admin-roles',            steps: ROLES_STEPS,            when: c => !c.state['roleId'] },
  { route: '/roles/list',       key: 'admin-roles-list',       steps: ROLES_LIST_STEPS },
  { route: '/authorization',    key: 'admin-authorization',    steps: AUTHORIZATION_STEPS },
  { route: '/companies',        key: 'admin-companies',        steps: COMPANIES_STEPS,        when: c => !c.state['companyId'] },
  { route: '/companies/list',   key: 'admin-companies-list',   steps: COMPANIES_LIST_STEPS },
  { route: '/departments',      key: 'admin-departments',      steps: DEPARTMENTS_STEPS,      when: c => !c.state['departmentId'] },
  { route: '/departments/list', key: 'admin-departments-list', steps: DEPARTMENTS_LIST_STEPS },
  { route: '/sites',            key: 'admin-sites',            steps: SITES_STEPS,            when: c => !c.state['siteId'] },
  { route: '/sites/list',       key: 'admin-sites-list',       steps: SITES_LIST_STEPS },
  { route: '/site-types',       key: 'admin-site-types',       steps: SITE_TYPES_STEPS,       when: c => !c.state['siteTypeId'] },
  { route: '/site-types/list',  key: 'admin-site-types-list',  steps: SITE_TYPES_LIST_STEPS },
];
