import { Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { TooltipModule } from 'primeng/tooltip';
import { DividerModule } from 'primeng/divider';
import { MenuModule } from 'primeng/menu';
import { MenuItem } from 'primeng/api';
import { GlobalToolbarService } from '../../core/services/global-toolbar.service';
import { GuideService } from '../../core/services/guide.service';

@Component({
  selector: 'app-page-toolbar',
  standalone: true,
  imports: [FormsModule, ButtonModule, InputTextModule, IconFieldModule, InputIconModule, TooltipModule, DividerModule, MenuModule],
  template: `
    @if (hasAnyAction() || guide.pageGuide()) {
      <div class="page-toolbar">

        <!-- CRUD actions -->
        <div class="action-group">
          @if (cfg().save) {
            <p-button icon="pi pi-save" pTooltip="Save" tooltipPosition="bottom" data-guide="toolbar-save"
              [text]="true"
              [loading]="cfg().save!.loading ? cfg().save!.loading!() : false"
              [disabled]="cfg().save!.disabled ? cfg().save!.disabled!() : false"
              (onClick)="cfg().save!.onClick()" />
          }
          @if (cfg().submit) {
            <p-button icon="pi pi-send" [pTooltip]="cfg().submit!.label" tooltipPosition="bottom" data-guide="toolbar-submit"
              [text]="true"
              [loading]="cfg().submit!.loading ? cfg().submit!.loading!() : false"
              [disabled]="cfg().submit!.disabled ? cfg().submit!.disabled!() : false"
              (onClick)="cfg().submit!.onClick()" />
          }
          @if (cfg().cancel) {
            <p-button data-guide="toolbar-cancel" icon="pi pi-times" pTooltip="Cancel" tooltipPosition="bottom"
              [text]="true"
              [loading]="cfg().cancel!.loading ? cfg().cancel!.loading!() : false"
              [disabled]="cfg().cancel!.disabled ? cfg().cancel!.disabled!() : false"
              (onClick)="cfg().cancel!.onClick()" />
          }
          @if (cfg().clearForm) {
            <p-button data-guide="toolbar-clearform" icon="pi pi-eraser" pTooltip="Clear" tooltipPosition="bottom"
              [text]="true"
              [disabled]="cfg().clearForm!.disabled ? cfg().clearForm!.disabled!() : false"
              (onClick)="cfg().clearForm!.onClick()" />
          }
          @if (cfg().add) {
            <p-button data-guide="toolbar-add" icon="pi pi-plus" pTooltip="Add" tooltipPosition="bottom"
              [text]="true"
              [loading]="cfg().add!.loading ? cfg().add!.loading!() : false"
              [disabled]="cfg().add!.disabled ? cfg().add!.disabled!() : false"
              (onClick)="cfg().add!.onClick()" />
          }
          @if (cfg().edit) {
            <p-button data-guide="toolbar-edit" icon="pi pi-pencil" pTooltip="Edit" tooltipPosition="bottom"
              [text]="true"
              [loading]="cfg().edit!.loading ? cfg().edit!.loading!() : false"
              [disabled]="cfg().edit!.disabled ? cfg().edit!.disabled!() : false"
              (onClick)="cfg().edit!.onClick()" />
          }
          @if (cfg().delete) {
            <p-button data-guide="toolbar-delete" icon="pi pi-trash" pTooltip="Delete" tooltipPosition="bottom"
              [text]="true" severity="danger"
              [loading]="cfg().delete!.loading ? cfg().delete!.loading!() : false"
              [disabled]="cfg().delete!.disabled ? cfg().delete!.disabled!() : false"
              (onClick)="cfg().delete!.onClick()" />
          }
          @if (cfg().refresh) {
            <p-button data-guide="toolbar-refresh" icon="pi pi-refresh" pTooltip="Refresh" tooltipPosition="bottom"
              [text]="true"
              [loading]="cfg().refresh!.loading ? cfg().refresh!.loading!() : false"
              [disabled]="cfg().refresh!.disabled ? cfg().refresh!.disabled!() : false"
              (onClick)="cfg().refresh!.onClick()" />
          }
          @if (cfg().history) {
            <p-button data-guide="toolbar-history" icon="pi pi-history" pTooltip="History" tooltipPosition="bottom"
              [text]="true"
              [disabled]="cfg().history!.disabled ? cfg().history!.disabled!() : false"
              (onClick)="cfg().history!.onClick()" />
          }
          @if (cfg().list) {
            <p-button data-guide="toolbar-list" icon="pi pi-list" pTooltip="List" tooltipPosition="bottom"
              [text]="true"
              [disabled]="cfg().list!.disabled ? cfg().list!.disabled!() : false"
              (onClick)="cfg().list!.onClick()" />
          }
          @if (cfg().find) {
            <p-button data-guide="toolbar-find" icon="pi pi-search" pTooltip="Find" tooltipPosition="bottom"
              [text]="true"
              [loading]="cfg().find!.loading ? cfg().find!.loading!() : false"
              [disabled]="cfg().find!.disabled ? cfg().find!.disabled!() : false"
              (onClick)="cfg().find!.onClick()" />
          }
        </div>

        <!-- Workflow decisions (current approver only) -->
        @if (cfg().approve || cfg().return || cfg().reject || cfg().revert || cfg().cancelDoc) {
          <p-divider layout="vertical" />
          <div class="action-group">
            @if (cfg().approve) {
              <p-button data-guide="toolbar-approve" icon="pi pi-check" [pTooltip]="cfg().approve!.label" tooltipPosition="bottom"
                [text]="true" severity="success"
                [disabled]="cfg().approve!.disabled ? cfg().approve!.disabled!() : false"
                (onClick)="cfg().approve!.onClick()" />
            }
            @if (cfg().return) {
              <p-button data-guide="toolbar-return" icon="pi pi-reply" pTooltip="Return to proponent" tooltipPosition="bottom"
                [text]="true" severity="secondary"
                [disabled]="cfg().return!.disabled ? cfg().return!.disabled!() : false"
                (onClick)="cfg().return!.onClick()" />
            }
            @if (cfg().reject) {
              <p-button data-guide="toolbar-reject" icon="pi pi-ban" pTooltip="Reject" tooltipPosition="bottom"
                [text]="true" severity="danger"
                [disabled]="cfg().reject!.disabled ? cfg().reject!.disabled!() : false"
                (onClick)="cfg().reject!.onClick()" />
            }
            @if (cfg().revert) {
              <p-button data-guide="toolbar-revert" icon="pi pi-replay" [pTooltip]="cfg().revert!.label ?? 'Revert (Admin) — back to the proponent'" tooltipPosition="bottom"
                [text]="true" severity="warn"
                [disabled]="cfg().revert!.disabled ? cfg().revert!.disabled!() : false"
                (onClick)="cfg().revert!.onClick()" />
            }
            @if (cfg().cancelDoc) {
              <p-button data-guide="toolbar-cancel-doc" icon="pi pi-times-circle" [pTooltip]="cfg().cancelDoc!.label" tooltipPosition="bottom"
                [text]="true" severity="danger"
                [disabled]="cfg().cancelDoc!.disabled ? cfg().cancelDoc!.disabled!() : false"
                (onClick)="cfg().cancelDoc!.onClick()" />
            }
          </div>
        }

        <!-- Search box (live filter — list pages only) + Find panel (filters) -->
        @if (cfg().search || cfg().filters) {
          <p-divider layout="vertical" />
        }
        @if (cfg().search) {
          <div data-guide="toolbar-search" class="search-group">
            <p-iconfield>
              <p-inputicon class="pi pi-search" />
              <input pInputText type="text" [(ngModel)]="searchTerm"
                (ngModelChange)="onSearch($event)"
                placeholder="Find..." class="search-input" />
            </p-iconfield>
            @if (searchTerm) {
              <p-button icon="pi pi-times" [text]="true" severity="secondary"
                pTooltip="Clear" tooltipPosition="bottom"
                (onClick)="clearSearch()" />
            }
          </div>
        }
        @if (cfg().filters; as f) {
          <span class="filter-btn">
            <p-button icon="pi pi-filter" pTooltip="Find — filters" tooltipPosition="bottom"
              [text]="true" [styleClass]="(f.active?.() ?? 0) > 0 ? 'view-on' : ''"
              [disabled]="f.disabled ? f.disabled() : false" (onClick)="f.onClick()" />
            @if ((f.active?.() ?? 0) > 0) { <span class="badge">{{ f.active!() }}</span> }
          </span>
        }

        <!-- IO actions -->
        @if (cfg().print || cfg().export || cfg().import || cfg().importByName) {
          <p-divider layout="vertical" />
          <div class="action-group">
            @if (cfg().print) {
              <span data-guide="toolbar-print" class="tooltip-wrap" pTooltip="Print" tooltipPosition="bottom">
                <p-button icon="pi pi-print"
                  [text]="true"
                  [disabled]="cfg().print!.disabled ? cfg().print!.disabled!() : false"
                  (onClick)="cfg().print!.onClick()" />
              </span>
            }
            @if (cfg().export) {
              <p-menu data-guide="toolbar-export" #exportMenu [model]="exportMenuItems()" [popup]="true" appendTo="body" />
              <span class="tooltip-wrap" [pTooltip]="cfg().export!.label ? '' : 'Export'" tooltipPosition="bottom">
                <p-button [icon]="cfg().export!.label ? '' : 'pi pi-file-export'" [label]="cfg().export!.label"
                  [text]="!cfg().export!.label" [outlined]="!!cfg().export!.label" [size]="cfg().export!.label ? 'small' : undefined"
                  [disabled]="cfg().export!.disabled ? cfg().export!.disabled!() : false"
                  (onClick)="exportMenu.toggle($event)" />
              </span>
            }
            @if (cfg().import) {
              <span data-guide="toolbar-import" class="tooltip-wrap" [class.word-first]="!!cfg().import!.label" [pTooltip]="cfg().import!.label ? '' : 'Import by Custkey'" tooltipPosition="bottom">
                <p-button [icon]="cfg().import!.label ? '' : 'pi pi-file-import'" [label]="cfg().import!.label"
                  [text]="!cfg().import!.label" [outlined]="!!cfg().import!.label" [size]="cfg().import!.label ? 'small' : undefined"
                  [disabled]="cfg().import!.disabled ? cfg().import!.disabled!() : false"
                  (onClick)="cfg().import!.onClick()" />
              </span>
            }
            @if (cfg().importByName) {
              <span data-guide="toolbar-importbyname" class="tooltip-wrap" pTooltip="Import by Customer Name" tooltipPosition="bottom">
                <p-button icon="pi pi-user-plus"
                  [text]="true"
                  [disabled]="cfg().importByName!.disabled ? cfg().importByName!.disabled!() : false"
                  (onClick)="cfg().importByName!.onClick()" />
              </span>
            }
          </div>
        }

        <!-- Form Designer (Admin) -->
        @if (cfg().design) {
          <p-divider layout="vertical" />
          <div data-guide="toolbar-design" class="action-group">
            <span class="tooltip-wrap" pTooltip="Design Layout" tooltipPosition="bottom">
              <p-button icon="pi pi-objects-column"
                [text]="true"
                [disabled]="cfg().design!.disabled ? cfg().design!.disabled!() : false"
                (onClick)="cfg().design!.onClick()" />
            </span>
          </div>
        }

        <!-- View switch (right end) -->
        @if (cfg().views; as v) {
          <div class="action-group view-switch" role="group" aria-label="View">
            @for (o of v.options; track o.value) {
              <p-button [icon]="o.icon" [text]="true" [pTooltip]="o.label" tooltipPosition="bottom" [ariaLabel]="o.label"
                [styleClass]="v.value() === o.value ? 'view-on' : ''" (onClick)="v.onChange(o.value)" />
            }
          </div>
        }

        <!-- Step-by-step guide of this page (core/guides), right end -->
        @if (guide.pageGuide()) {
          <button type="button" class="page-guide-btn" data-guide="page-guide" (click)="guide.startPage()"
            pTooltip="Step-by-step guide to this page" tooltipPosition="bottom" aria-label="Guide to this page">
            <i class="pi pi-question-circle"></i><span>Guide</span>
          </button>
        }

      </div>
    }
  `,
  styles: [`
    .page-toolbar {
      display: flex;
      align-items: center;
      padding: 0 0.75rem;
      background: #faf3f3;
      /* 1px rule + soft shadow onto the page; lives here so it disappears with the toolbar (e.g. Home) */
      border-bottom: 1px solid #ecdcdc;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12);
      position: relative;
      z-index: 1;
      flex-shrink: 0;
      min-height: 36px;
      gap: 0.15rem;
      position: relative;
      z-index: 200;
    }

    .action-group {
      display: flex;
      align-items: center;
      gap: 0;
    }

    /* Word buttons (e.g. Bank Statements' Export / Import statement) need breathing room; icon buttons stay tight. */
    .action-group:has(.p-button-label) { gap: 0.5rem; }
    /* A worded Import (the page's main action) goes before Export. */
    .word-first { order: -1; }

    .view-switch { margin-left: auto; }
    .page-guide-btn { margin-left: auto; display: inline-flex; align-items: center; gap: 5px; padding: 4px 12px;
      border: 1px solid #800000; border-radius: 999px; background: #fff; color: #800000; font-size: 12.5px;
      font-weight: 600; cursor: pointer; white-space: nowrap; }
    .page-guide-btn:hover { background: #800000; color: #fff; }
    .view-switch + .page-guide-btn { margin-left: 0.5rem; }

    .search-group {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }

    .filter-btn { position: relative; display: inline-flex; }
    .filter-btn .badge {
      position: absolute; top: 1px; right: 0; min-width: 14px; height: 14px; padding: 0 3px;
      border-radius: 7px; background: #800000; color: #fff; font-size: 0.6rem; line-height: 14px;
      text-align: center; pointer-events: none;
    }

    .search-input {
      height: 26px;
      font-size: 0.78rem;
      width: 180px;
      padding: 0 0.5rem 0 2rem;
    }

    ::ng-deep .page-toolbar .p-button.p-button-text {
      width: 32px;
      height: 32px;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 1;
    }

    ::ng-deep .page-toolbar .p-button.p-button-text:not(:disabled):hover {
      background: var(--p-primary-100);
    }

    /* Disabled = grey whatever the button's colour. PrimeNG 19 marks it with the native disabled attribute (no p-disabled class). */
    ::ng-deep .page-toolbar .p-button.p-button-text:disabled {
      opacity: 1;
      color: #b8bcc4 !important;
      filter: grayscale(1);
    }

    ::ng-deep .page-toolbar .p-button .p-button-icon {
      font-size: 1rem;
    }

    /* The active view: maroon tint, like a pressed toggle. */
    ::ng-deep .page-toolbar .p-button.p-button-text.view-on,
    ::ng-deep .page-toolbar .p-button.p-button-text.view-on:not(.p-disabled):hover {
      background: rgba(128, 0, 0, 0.1);
      color: #800000;
    }

    ::ng-deep .page-toolbar .p-divider.p-divider-vertical {
      margin: 0 0.25rem;
      height: 18px;
      align-self: center;
    }
  `]
})
export class PageToolbarComponent {
  protected toolbar = inject(GlobalToolbarService);
  protected guide = inject(GuideService);

  protected searchTerm = '';

  constructor() {
    effect(() => {
      const c = this.toolbar.config();
      this.searchTerm = (c.searchValue ? c.searchValue() : c.initialSearch) ?? '';
    });
  }

  protected cfg() { return this.toolbar.config(); }

  protected hasAnyAction() {
    const c = this.cfg();
    return c.save || c.submit || c.approve || c.return || c.reject || c.revert || c.cancelDoc || c.cancel || c.clearForm || c.add || c.edit || c.history || c.delete || c.refresh || c.find || c.search || c.filters || c.print || c.export || c.import || c.importByName || c.design || c.views;
  }

  protected exportMenuItems(): MenuItem[] {
    const exp = this.cfg().export;
    if (!exp) return [];
    const disabled = exp.disabled ? exp.disabled() : false;
    const items: MenuItem[] = [];
    if (exp.pdf)   items.push({ label: 'PDF',   icon: 'pi pi-file-pdf',   disabled, command: () => exp.pdf!() });
    if (exp.excel) items.push({ label: 'Excel', icon: 'pi pi-file-excel', disabled, command: () => exp.excel!() });
    if (exp.csv)   items.push({ label: 'CSV',   icon: 'pi pi-file',       disabled, command: () => exp.csv!() });
    for (const item of exp.items ?? []) {
      items.push({ label: item.label, icon: item.icon ?? 'pi pi-file-excel', disabled, command: item.command });
    }
    return items;
  }

  protected clearSearch() {
    this.searchTerm = '';
    this.cfg().search?.('');
  }

  protected onSearch(term: string) {
    this.cfg().search?.(term);
  }
}
