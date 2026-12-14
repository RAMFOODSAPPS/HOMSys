# CLAUDE.md — HOMSYS-MAIN

Guidance for Claude Code when working in this subsystem.

## Overview

**HOMSys** (Head Office Management System) is a web replacement for parts of the
VFP6 BMS. Unlike the rest of `C:\CLAUDE`, this is not a VFP/PowerShell automation
workspace — it is a .NET + Angular application.

```
HOMSYS-MAIN\
  dotnet\     .NET 10 backend (clean architecture) + Angular 19 frontend
  legacy\     read-only snapshots of the BMS system being replaced
```

Root is reserved for further deployments; **Python** ones are planned (the
SQL → DBF bridge).

## dotnet\

| Path | Purpose |
|---|---|
| `backend\HOMSys.Domain` | POCO entities, no dependencies |
| `backend\HOMSys.Application` | DTOs, service classes, repository interfaces |
| `backend\HOMSys.Infrastructure` | EF Core `AppDbContext`, repositories, migrations, DBF import |
| `backend\HOMSys.API` | Controllers, JWT auth, `Program.cs` |
| `frontend\homsys-web` | Angular 19 standalone + PrimeNG — see its own `CLAUDE.md` |

Backend runs on `http://localhost:5200`, frontend on `http://localhost:4200` (`angular.json`; CORS also allows 4400).
Migrations auto-apply on API startup (`db.Database.Migrate()` in `Program.cs`).

### Conventions — follow these exactly

- Primary-constructor DI: `public class FooService(IFooRepository repo)`
- Services return `(dto, error)` tuples; controllers translate to
  `{ success, data }` / `{ success, message }` envelopes
- `CurrentUser` from `http.HttpContext?.User?.FindFirstValue(ClaimTypes.Name)`
- Register repos + services in `Infrastructure\DependencyInjection.cs`
- The `Site` slice is the cleanest reference implementation

Adding a feature page requires **seven** registrations (see the frontend
`CLAUDE.md`): `ROUTE_META` in `tab-bar.service.ts`, sidebar, modulebar, home
launcher card, a route in `app.routes.ts` with `data: { permission: '...' }`, a
seeded `Permission` + `RolePermission` in `AppDbContext.OnModelCreating` (+
migration), and an `AddPolicy` line in `Program.cs`.

## legacy\

Read-only reference material for the BMS system being replaced. **Nothing here is
live and nothing should ever be written back to its source.**

- `legacy\vfp\ANALYSIS.md` — **how the legacy SO encoding form works. Read this
  before touching the sales order module.**
- `legacy\vfp\` — `a11102.SCX` plus the 8 forms it calls, `prg\` (30 procedures),
  `extracted\` (decoded object trees and method bodies)
- `legacy\dbf\` — 17 DBF tables, byte-verified snapshots
- `legacy\README.md` — provenance: source UNC path and copy date per file

Sources: `\\itworks-pc\source\bms` (forms/PRGs) and
`\\Acastillano\setup\ADC\BMSRAM` (tables).

## Sales Order module

HOMSys's **first transactional document module** — everything else is an admin
CRUD master, so it does not fit the existing page pattern exactly.

Replicates the legacy `a11102.SCX` encode flow: customer → PO# → prodno → save.

Key facts that are easy to get wrong:

- **Customer master is `cust4win`, not `CUSTDIR`.** `CUSTDIR` is only the legacy
  lookup picker and is not imported.
- **`SoNo` stays NULL.** HOMSys assigns `SoId` (its own identity). The real BMS
  sales order number comes from `docnum("SO",0,"GETSAVE")` — a spin-locked
  counter in `docnum.dbf` — and is written back by the Python bridge. HOMSys
  never touches `docnum.dbf`.
- **A duplicate PO number warns, it does not block.** The legacy
  `txtPonum.Valid` shows an OK-only messagebox then a bare `RETURN` (which is
  `.T.` in VFP), so the value is kept. Never turn this into a blocking
  validation.
- **Quantity normalisation** is plain divmod, from `hconvert.prg`:
  `total = qtyPc + qtyCs*pieces`, then `qtyCs, qtyPc = divmod(total, pieces)`.
  Guard `pieces = 0` — the legacy code divides by zero there.
- `SalesOrder`/`SalesOrderLine` mirror `oowkhdr`/`oowkdet` and are split into
  **ENCODE-OWNED** and **BMS-OWNED** regions. Never write a BMS-owned column
  from HOMSys.

Deliberately **not** implemented: order limits (`chklimit`/`maxorder`), AR aging,
`blockinv`/TIN gates, blocked-SKU removal, GetMax (dead in the legacy form since
2024-05-18). `SalesOrderLine.Price/Amt/NetAmt` remain BMS-owned/NULL, written
only by the future Python bridge.

**LP w/ VAT display** (Parts 2–3 of
`C:\Users\RDEGUZMAN\.claude\plans\can-you-see-this-jaunty-puffin.md`, done):
`PriceCalculationService` (`HOMSys.Application\Services`) computes
`(BasePrice + zone.ADD_ON + zone2.ADD_ON) × 1.12` per the Pricing Adjustment
subsystem's own formula, exposed read-only at `GET /api/pricing/quote?
cProdNo=&custKey=` (`PricingController`). The pricing branch is resolved per
customer from their `CustomerZone` row's `Branch` (not `Customer.WhseNo` —
that BMSRAM field does **not** correspond to the `wh` numbering in
`config-*.json`; nearly every live customer's `WhseNo` falls outside it, so
resolving branch that way silently defaulted almost everyone to `hon`, caught
by live spot-check 2026-08-19). See "Pricing masters import" below for the
corrected two-lookup design. The encode grid
(`sales-order-page.component.ts`) calls this on product lookup and on
customer lookup, and shows the result in a "LP w/ VAT" column — purely
display-only, never written to `SalesOrderLine.Price/Amt/NetAmt` or sent in
the save payload.

### Invoice cancellation (a1174) and RFC returns (c1110k2 RSR → RFC)

Both screens are patched in `legacy\vfp\` to call
`run_bridge.bat <marker> <dir> <so#> <action> [invno]` (`%5` = invno). Every
event goes through the offline outbox.

| Screen | Action | What BMS does | HOMSys result |
|---|---|---|---|
| `a1174.SCX` Invoice Cancellation (`CmdCancel.Click`) | `CANCELINV` | logs `DOCCANCEL.DBF` (`canceld.prg`), then **deletes** `oowkhdr`/`oowkdet` (or `oocuhdr`/`oocudet`) | **Cancelled**, which is void and terminal |
| `a1110.SCX` Data Entry of S.O. (`cmddelete.Click`, uninvoiced only) | `DELETESO` (`%5` = `appusername`) | **deletes** `oowkhdr`/`oowkdet`/`temphdr`/`appfccos`, logs `CANCELD.DBF` `DOCTYPE "SO"` | **Cancelled (no invoice)** |
| `c1110k2.SCX` **toRFC** (`CmdToRfc.Click` → `updaterfc`): approved RSR (Request for Stock Returns) → RFC | `RFCPOST` (so# `0`, `"D"+DTOS(sysparam.transdate)`) | creates an **auto-posted** RFC per RSR (`POSTED = sysparam.transdate`, `REFNO1`=invoice, `REFTYPE3="CRSR"`/`REFNO3`=RSR#, `REMARKS2`=RSR remarks); the order record **stays** | **Full RFC** or **Invoiced with RFC** for every invoice with an RFC posted on/after that date |

**Cancel (a1174).** `POST bridge/invoice-cancel?branch=` →
`CancelInvoiceAsync` sets `CancelledInvNo`/`InvCancelDate`/`Remarks`/`CancelledBy`
and `WorkflowStatus = "Cancelled"`. The order is matched on SO#, else on
InvNo/CancelledInvNo. **The invoice details are kept**: `InvNo`/`InvDate`/`InvAmt`,
OOS lines and delivery fields, at the user's request (2026-09-28). Missing details
are filled in from `DOCCANCEL` `DOCDATE`/`AMOUNT`. Analytics excludes Cancelled
(`Live` const in `AnalyticsCatalog`). Delivery status shows `"C"` → "Cancelled".

**S.O. delete (a1110).** Outbox `so_delete {deleted_by, delete_date}` (`sysparam.transdate`
at event time) → `POST bridge/by-sono/{soNo}/so-delete?branch=` → `DeleteSoAsync`:
`WorkflowStatus = "Cancelled"` with `CancelledInvNo` **null**; `InvCancelDate`/`InvCancelledBy`
and `InvCancelRemarks = "S.O. deleted in BMS (no invoice)"` record the delete. It refuses an
order HOMSys holds as invoiced (BMS can't delete one). The bridge re-checks that the SO# is
really gone from `oowkhdr`/`oocuhdr` before posting. The reconcile heals missed deletes:
SO# gone from both tables **and** a `canceld.dbf` row with `DOCTYPE "SO"`. `CANCELD.DBF`
structure differs per branch, so nothing else is read from it. The UI keys the cancellation
display on `WorkflowStatus`, not `CancelledInvNo`.

**RFC.** Both RFC kinds stamp the **same header**: `REFTYPE1="INVOICE"`,
`REFNO1`=inv, `REFTYPE2="RSR"`. So full vs partial is decided **by quantities**,
never by header fields. (An earlier reconcile treated any RSR RFC as a cancel,
which would have cancelled 60 real invoices in the test data. Fixed.)
- **Bridge.** `read_rfcs` (`scan_fields` over `imtr_hdr` + `imtr_det`) collects
  **posted** RFCs only (`STATUS="2"`). It posts per-invoice snapshots as a batch to
  `POST bridge/invoice-rfcs?branch=`, which always returns 200 `{matched}`.
  Outbox events: `rfc {so_no, inv_no}` (RFCINV) and `rfc_scan {rfc_nos, since}`
  (RFCPOST). **Only RFCs not uploaded before are sent.** The bridge keeps
  `homsys_outbox\rfc_sent.json` (`{inv: [rfc#...]}`, in the shared folder, written
  under the drain lock). An invoice with nothing new isn't sent at all. RFCs are
  recorded only for invoices HOMSys reports as matched (`matchedInvNos`). If the
  list is missing, it's seeded from HOMSys's own `RfcNos`. The RFC gap check
  (every bridge run) and the reconcile compare against HOMSys's `RfcNos`, send
  only the missing RFCs, and record them, which heals drift such as a DB restore.
  If `imtr_hdr`/`imtr_det` is missing, the sync is skipped (no outbox block).
- **Server.** `SyncRfcsAsync` **merges**: it adds new RFCs, rewrites an existing
  one only if its content differs, and **never deletes** (a posted RFC can't be
  cancelled in BMS). It returns the invoices that matched. It then recomputes
  the status over all the order's RFCs:
  - **Full RFC** when returned pieces ≥ invoiced pieces for every invoiced SKU.
    Invoiced = the INV CS snapshot (`OosSyncLines`), falling back to the encoded
    quantities. Pieces come from `SalesOrderLine.Pieces`, since `imtr_det.PIECES`
    is often 0.
  - **Invoiced with RFC** otherwise.
  - No RFCs → reverts to Invoiced.
  - Precedence: Cancelled > Full RFC > Invoiced with RFC.
  - An invoice (re)sync never resets Cancelled / Full RFC / Invoiced with RFC
    (`ConfirmInvoiceAsync` only fills a missing InvNo/date/amount). Full RFC is
    excluded from reconcile candidates. A posted RFC can't be cancelled in BMS,
    so Full RFC never needs to revert. Delivery status shows `"R"` → "Returned".
  - `GetForRfcSyncAsync` accepts an SO# match only if that order's
    InvNo/CancelledInvNo agrees with the RFC's invoice (or InvNo is still
    null); otherwise it matches by InvNo.
- **Stored data.** Raw `imtr_det` fields: `SpAmt` (selling amount **ex-VAT**), `Tax`
  (12% VAT), `Amt` (**cost**). **"RFC Amount" = `SpAmt + Tax`** (VAT-inclusive like
  `InvAmt`; verified on RFC 87139572: 1,599.10 + 191.89), `DiscAmt1/2`, `RetCode`, `RsNo`, line `Remarks`. Header:
  `REMARKS`/`REMARKS2`, user, dates. RFC'd invoices stay **Live** in analytics
  (gross), with new `rfcAmt` / `netInvAmt` measures and a `hasRfc` flag.
- **UI.** Status tags; an **RFC Returns** section in the SO view (below Delivery /
  Invoice Cancellation); an **RFC Qty** column next to INV CS (cases + loose
  pieces). The Sales Orders list has **RFC** (count, clickable → dialog of that
  invoice's RFC numbers → clicking one opens View — SO#) and **RFC Amt** columns
  (`SalesOrderDto.RfcCount`/`RfcAmt`; `GetAllAsync` includes `Rfcs.Lines`).
- **Out of scope:** RGW auto-RFCs (`cmdautorfc`, invoice in `REFNO2`) and
  unposted RFCs.

### Offline resilience (bridge outbox)

A branch can lose internet while BMS keeps running on its LAN share. Rule:
**VFP never waits on HOMSys, and no BMS event is lost. HOMSys catches up late.**

- **Outbox.** Every single-SO action (`PROCESS`→lock+oos, `DEALLOCATE`,
  default→invoice+oos, `DELIVERED`, `CANCELINV`, `RFCINV`/`RFCPOST`) is first written as one
  JSON file to `<bms data folder>\homsys_outbox\` (`watcher\outbox.py`). It's a
  shared LAN folder, so any PC can deliver the event. The marker is touched
  **right after**, so VFP resumes in about 1 s even offline (the old flow could
  freeze 10–15 s). Delivery is oldest-first under `.drain.lock`. A 404 (not a
  HOMSys order) is dropped; any other 4xx is parked in `homsys_outbox\failed\`;
  a network error, timeout, 5xx or 401 keeps the file and stops the drain.
  Delivery is at-least-once, and every endpoint is idempotent.
  **Processed backlog is never re-sent**: `homsys_outbox\sent_events.json` keeps a
  fingerprint of the last content uploaded per key (`confirm:<so>`,
  `state:<so>` for lock/deallocate, `invoice:<so>`, `oos:<so>`, `delivery:<so>`,
  `cancel:<inv>`). An event whose content matches is skipped (`send_once`). A
  failure or a 404 is never recorded. Reconcile posts with `force=True` (it acts
  on HOMSys's own state) and records what it sends. RFCs use `rfc_sent.json`.
  **Strict FIFO**: file names start with a timestamp, strictly increasing
  within a process (`_next_stamp`), because Windows `time_ns` repeats within a
  tick. One drainer at a time. The folder is re-listed after every event, and
  the drain stops at the first network failure, so nothing jumps ahead. A new
  order's SoNo confirm is a `confirm` outbox event, queued the moment
  `APPENDED` is seen (it works offline), so it always precedes that order's
  later events. The reconcile runs only inside the drain lock, once the queue
  is empty. Only cross-PC clock skew can reorder events recorded on
  different PCs within the same few seconds. lock, deallocate,
  invoice, delivery and cancel re-read BMS when delivered. oos carries its
  oowkdet snapshot from event time, because BMS's deallocate later wipes it.
- **by-sono endpoints.** `bridge/by-sono/{soNo}/lock|deallocate|invoice|oos-status?branch=`
  replaced the old per-workstation ledger lookups (`%LOCALAPPDATA%`), which
  silently skipped events fired from a PC other than the one that downloaded the
  order. The ledger is now only used for the SO#-confirm step (only the
  claiming PC can confirm). The soId routes remain for bridges not yet upgraded.
- **Drain task.** `SalesOrderBridge.exe --drain [datadir]`, registered on one
  always-on PC per branch by `watcher\register-bridge-drain-task.ps1`, runs
  every 5 min: ledger confirm, outbox drain, heartbeat, reconcile.
  `bms-client.ps1` is **not** involved; it only delivers the `homsys_*` keys
  into `C:\fox\client\config.json`.
- **Reconciliation sweep** (at most every 30 min, `.last_reconcile`). It pulls
  `bridge/reconcile-candidates` (in-BMS, non-Cancelled orders from the last 60
  days) and compares them with BMS: `oocuhdr`+`oowkhdr` STATUS/INVNO, VSHDR,
  DOCCANCEL, and the RFC in `imtr_hdr`. It re-posts cancel, invoice,
  lock/deallocate (STATUS outside `{"", "1", "B"}` counts as processed) and
  delivery gaps. This catches events that were never captured.
  `dbf.reader.scan_fields` keeps it cheap: ~0.4 s for 45k vshdr rows.
- **Heartbeat and stale guard.** Every bridge run that reaches HOMSys writes
  `SyncLog` section `SoBridge:{branch}` (`bridge/heartbeat`; no new table).
  `SalesOrderService.UpdateAsync` refuses to edit an order already in BMS when
  that branch's heartbeat is older than `SalesOrderBridgeService.StaleAfter`
  (15 min). The reason: a Processed lock may be sitting undelivered in the
  outbox. If a branch has no heartbeat row at all (not upgraded yet), the edit
  is allowed. The Sales Orders page shows a warning banner for stale branches
  (`GET /api/salesorders/bridge-status`).

### One SO# per order (download claim)

On 2026-09-29, SoId 2043 was downloaded twice, as 88265761 and 88265762. Its first confirm sat undelivered in the outbox, and `/pending` still listed it. Two guards now prevent that:

1. **Server claim.** `process_order` calls `POST bridge/{soId}/claim?branch=` `{claimedBy: COMPUTERNAME}` *before* it takes a SO# from `docnum.dbf`.
   - It is one atomic `UPDATE … WHERE SoNo IS NULL AND (BridgeClaimedBy IS NULL OR = me)`, so only one PC ever wins. A **409** response means skip the order.
   - `/pending?claimant=` hides orders claimed by other PCs.
   - `UpdateAsync` refuses edits while an order is claimed and not yet confirmed.
   - The list shows such orders as "downloading…".
   - **A claim never expires.** If an order is stuck with a claimed PC that no longer exists, first check that branch's BMS for the order. Then clear it by hand: `UPDATE SalesOrders SET BridgeClaimedAt = NULL, BridgeClaimedBy = NULL WHERE SoId = …`.
2. **Bridge `_unclaimed`.** This covers old claims and lost state. It skips any order whose confirm is still queued in the shared outbox. If this PC's ledger says the order is already claimed and appended, it re-queues that confirm (forced) instead of taking a new SO#.

### Offshore Encoder (HON / LKA-HO → For Branch)

This automates the old UTIL18 TCODE 31 (`download7`) → emailed `B#######.ZIP` → UTIL19 `uploadoowk` flow.
- **Encode.** Permission 15 `offshore-encode` is seeded with the **Offshore Encoder** role (8, 13, 15). Holders must pick **For Branch**; the API rejects a blank one ("For Branch is required.", `SalesOrderService.ResolveForBranchAsync`). The options are Sites flagged `AcceptsOffshoreOrders` (the Sites page toggle), from `GET salesorders/offshore-branches`.
- **Fields.** `SalesOrder.OriginBranch` is the encoder's branch and never changes. `ForBranch` is the target. `Branch` is still "which bridge owns it": it flips to `ForBranch` on upload. Because of that flip, every `(SoNo, Branch)` by-sono, reconcile and heartbeat path follows the order unchanged. The list and GetById show an order to `Branch` **or** `OriginBranch`.
- **Sales credit (analytics).** The `branch` field credits the sale to the Site whose `Cuwhsenos` contains the customer's `Customers.WhseNo` (e.g. WhseNo 69 -> BUT-B), not the encoder or the processing warehouse. A shared whse (e.g. 45) prefers the processing branch (`COALESCE(ForBranch, Branch)`), and no matching Site falls back to it. `SalesScope` also shows an order to the credited branch's users. Example: HON encodes, CDC facilitates the delivery, Davao is credited.
- **Origin.** `write_order` stages For-Branch orders with **`OFFSHORE=.T.`**, the same as a11102 forces at bcode 28/88. That flag skips allocation, keeps the order **out of the origin's Print Picklist** (`optn_init5` requires `.not. offshore`) and routes it to Confirm Clean Orders.
  - `offshore_scan` runs on every bulk run: invoice form **Init/Refresh** via `drunbridge(0)`, and the 5-minute drain as catch-up. It uploads an `offshore-awaiting` SO# once live oowkhdr meets `ready_for_handoff`: status 4/E/F with offshore. That is the `optn_init4` Confirm Clean Orders list plus F, meaning Process, FCCOS and verify are done, with `optn_init5`'s exclusions (For Allocation / DUS PROCESSED / BEYOND HARD LIMIT).
  - Each upload is queued as outbox `offshore_upload`, carrying the full text-type oowkhdr/oowkdet/oowkdis rows with `ORIGQTY = QTY`. The scan also stages `homsys_offshore_sent\<so#>\`.
  - In the same Refresh click, `pMarkOffshoreSent` sets the origin copy to **E "To ADC-Picklist"**, as UTIL18 did. It stays visible in Confirm Clean Orders, as in legacy (user decision), so staff must not confirm it again.
- **Server.** `offshore-upload` stores `OffshoreTransfer` (JSON rows), sets `Branch = ForBranch`, and sets status **Transferring**. It returns **409** if the target already has that SO#; the outbox parks the event and `OffshoreError` shows on the order.
- **Target.**
  - `offshore_receive` stages `offshore-inbound` into `homsys_offshore_in\<so#>\`. The stage is built in `.tmp` and renamed into place.
  - `pAppendOffshore` (UTIL19 rules) appends it as **5 "PickListed", PICKNO 0, `OFFSHORE=.F.`**, keeping the origin SO#. That puts it in the target's Print Picklist. It also writes the offwk* mirrors and an appfccos row. Only an SO# already **live in oowkhdr** is flagged `DUP`. Old `appfccos` receipts are history and never block: the origin's SO# is authoritative and the order lands straight in the picklist (changed 2026-10-03; UTIL19 itself also blocked on appfccos). In test BMS copies the origin `docnum` counter can be stale and reissue numbers already received in prior months, so use fresh test numbers anyway.
  - The bridge queues `offshore_received` and the order becomes **Transferred**. It keeps a `REPORTED.txt` folder until HOMSys stops listing the order.
  - Reconcile skips offshore orders until they are received.
- **Not carried:** oowkhdr's four T (datetime) columns (encode-speed stamps) and tparprod.

### Reference data import — removed

The BMSRAM pull-sync (`ReferenceDataImporter`, `import-reference-data` CLI
verb, `ReferenceController`, and the Legacy Monitoring page's "Reference
Data" section) was removed 2026-09-05 — the architecture is push-only
(HOMSys → BMS via `SalesOrderBridge.exe`), not pull. `Customer`/`Product`
tables and their repositories are unchanged and still power the Sales Order
module; only the automated/manual sync-from-BMSRAM mechanism is gone, so
nothing currently populates new `Customer`/`Product` rows going forward —
`PricingDataImporter`'s product-pricing import is update-only (matched on
existing `ProdNo`, never inserts).

### Pricing masters import

Separate importer, separate source tree — reads **HO's own production drive
(`F:\`) directly**, across every branch found on disk, not one branch's
staged copy:

```powershell
dotnet run --project backend\HOMSys.API -- import-HoMaster-data [root]
```

Default root `F:\` (expects `\PMDM`, `\AUTOPROG\ADDON\{branch}`,
`\AUTOPROG\CUSTOMER\{branch}` under it — read-only, never written to, per
this repo's own golden rule). Updates existing `Product` rows (matched on
`ProdNo`) with `NewPrice`/`PriceFrom`/`OldPrice1`/`Srp` from
`PMDM\PROD4WIN.DBF`; diffs `PriceHistory` from `PMDM\PRCHST.DBF`
(no branch scope — national); diffs `ZoneAddOn`/`Zone2AddOn`
**per branch**, looping over every folder found under
`AUTOPROG\ADDON\{branch}\ZONE.DBF`/`ZONE2.DBF` — branches are **discovered
from disk, not hardcoded**, so a new branch folder is picked up on the next
run with no code change. Likewise `CustomerZone` (new table) is
truncated+reloaded per branch from `AUTOPROG\CUSTOMER\{branch}\CUST4WIN.DBF`
— the pricing-lookup source of truth for CZone, since `Customer.CZone` (from
the BMSRAM share via `ReferenceDataImporter`) is a single install's copy and
can lag branch-side updates. `ZONEMAST.DBF` is deliberately not imported —
it's only needed for the write-path (defaulting a brand-new zone row), not
the price-lookup read-path this feature needs.

**Branch resolution for a quote** (`PriceCalculationService`) starts from the
customer's own `CustomerZone` row (`CustKey` is branch-unique in practice),
which carries both the real branch tag and `CZone` in one place — ground
truth read straight from `F:\AUTOPROG\CUSTOMER\{branch}\CUST4WIN.DBF`. Only
if no `CustomerZone` row exists yet does it fall back to the BMSRAM-sourced
`Customer.CZone` and the `hon` default branch.

The `ADDON` folder name and the `CUSTOMER` folder name don't line up 1:1 —
six branches (Dagupan/`DAG`, Isabela/`ISA`, Legazpi/`LEG`, Lucena/`LUC`,
Mexico/`mxs`, Naga/`NAG`) keep their own `CUST4WIN.DBF` but have no `ADDON`
folder of their own, pricing instead off `hon`'s `ZONE`/`ZONE2`. A small
static `CustomerBranchToPricingFolder` dictionary in the service maps just
those six to `"hon"`; every other branch name is used as-is (`GetValueOrDefault`
falls back to the `CustomerZone` row's own `Branch` unchanged). Verified
2026-08-19 against a real `DAG` customer (`2100226`, `CZone=2105`) resolving
correctly through `hon`'s zone tables with its own distinct `CZone`.

**Change-detection** (CLI path only — `import-HoMaster-data` /
`PricingDataImporter`, the on-prem full-table importer described above; the
watcher's own path is separate, see "Keeping it running" below): two layers,
not one global gate.

1. *File-level gate* — `ImportAllAsync` stats the two national PMDM files plus
   every discovered branch's `ZONE`/`ZONE2`/`CUST4WIN` files individually and
   compares each one's `LastWriteTimeUtc` against a per-file marker stored in
   `%ProgramData%\HOMSys\.last-pricing-import.json` (not on `F:\` — that drive
   is read-only), written after the previous successful run. A file whose
   mtime hasn't moved is skipped entirely — its import method isn't even
   called. If nothing changed anywhere, it logs "No changes since last sync —
   skipping." and returns immediately without opening a DB connection. A
   branch's active-list membership changing (added/removed from
   `ActiveBranches`) also forces a re-check of that branch's files and
   triggers the stale-branch purge.

2. *Row-level diff* — for a file whose mtime *did* change, the corresponding
   `Import*Async` method no longer truncates+reloads the whole table. It loads
   existing DB rows for that branch/table into a dictionary keyed by a stable
   identity — `RecNo` (the DBF's physical record number, matching VFP's own
   `RECNO()`) for `ZoneAddOn`/`Zone2AddOn`/`CustomerBranchZone`/`PriceHistory`,
   since their natural keys can legitimately repeat (duplicate `EFF_DATE`
   rows — see the `Zone2 Active-Row Tiebreak` note elsewhere; confirmed for
   `PRCHST.DBF` too — e.g. `ProdNo=4805` has two rows both dated `9/1/2013`),
   or the true natural key (`CategoryCode`) for `ProductCategory` — then
   diffs against the freshly-read DBF rows: unmatched DBF rows insert,
   matched rows update only if a field actually differs, and DB rows left
   unmatched (no longer in the DBF) get deleted. Only genuinely changed
   rows are written to SQL — e.g. a single
   edited row in `hon`'s 105k-row `ZONE.DBF` now writes one row, not 105k.
   `ImportProductPricesAsync` (`Product` pricing columns) was already a proper
   diff via EF change-tracking and needed no rework.
   Existing rows from before `RecNo` existed all default to `RecNo=0` — the
   first diff for a branch after this shipped self-heals by purging those and
   letting every DBF row insert fresh with its real `RecNo` (a one-time full
   rewrite per branch/table, logged as "First diff since RecNo backfill").
   Every sync after that is truly incremental.

**Keeping it running**: `watcher\legacy_master_watcher.py` — a single-shot
Python script (no loop of its own) that reads and parses `F:\`'s pricing
DBFs **itself** and POSTs once to each configured sync endpoint before
exiting; Task Scheduler owns the recurrence, not the script. This exists
because Azure App Service can't reach `F:\` — the read has to happen on a
machine that can, which means the exe, not the API. It uses
`watcher\dbf_reader.py`, a byte-for-byte Python port of
`Infrastructure\Data\Dbf\DbfReader.cs` (same header/field-descriptor
offsets, same generic text-then-typed-parse behavior, same 1-based
physical-slot `RecNo` numbering that skips deleted records without
renumbering), so its `RecNo` values line up exactly with what's already in
SQL.

Each run parses the full current state of every pricing DBF (national files
under `PMDM\`, per-branch `ZONE`/`ZONE2`/`CUST4WIN` — branches are
discovered from disk, same folder-walk convention as `PricingDataImporter`,
no hardcoded branch list needed since the server enforces `ActiveBranches`
when applying the delta) and diffs it against its own last-synced snapshot
at `%LOCALAPPDATA%\HOMSys\pricing-snapshot.json`, keyed the same way as the
SQL tables (`ProdNo` / `CategoryCode` / `(CProdNo,Zone)` / `RecNo` /
`(Branch,RecNo)`). Only genuinely changed rows go in the POST body to
`/api/masters/sync`; a quiet run sends an empty body. The snapshot is only
overwritten after a successful POST. Customers/Products are no longer synced
from BMSRAM at all (see "Reference data import — removed" above).

Server-side, `PricingController.Sync` now binds a `PricingSyncDeltaRequest`
(`HOMSys.Application\DTOs\Pricing`) and hands it to `PricingDeltaImporter`
(`HOMSys.Infrastructure\Data`, sibling to `PricingDataImporter`, not a
replacement — the CLI path above still uses the older full-table importer).
`PricingDeltaImporter` queries only the keys present in the payload, not
the whole table, and enforces `PricingDataImporter.ActiveBranches` as the
per-branch allowlist. Auth is a static API key (`X-Api-Key` header, checked
against `HeadlessApiKey` in `appsettings.json`/env override) rather than
JWT — the watcher is a headless service, not a logged-in user, so `/sync`
is `[AllowAnonymous]` at the MVC level but gated by the key check inside
the action.

Packaged as `watcher\dist\LegacyMasterWatcher.exe` via PyInstaller
(`pyinstaller --onefile --name LegacyMasterWatcher --console
legacy_master_watcher.py`, run from `watcher\`) so it's directly runnable
from Task Scheduler with no Python install on the target VM.
`watcher\register-task.ps1` registers it (5-min repeating trigger + at-logon
trigger, matching this repo's own schtasks convention — see
`reference_schtasks_onlogon_no_repetition` memory: a logon-only trigger is
dormant until next logon, always paired with a clock trigger). Config is via
a plain `config.json` next to the exe (copy `config.example.json` and fill
it in — no env vars, no `setx`, no reboot needed): the API key, and per
entry a URL plus an optional `path` — the **local** root this exe reads
pricing DBFs from directly (defaults to `F:\`), never sent to the server.
Logs to `%LOCALAPPDATA%\HOMSys\legacy_master_watcher.log`.

`AppDbContext`'s `CommandTimeout` is 120s (`DependencyInjection.cs`) — the
default 30s was observed failing mid-batch on the ~105k-row `ZoneAddOn`
truncate+reload under load.

## Forgot password (login page)

"Forgot password?" asks for the username (Employee ID); `POST api/auth/forgot-password` (`AuthService.ForgotPasswordAsync`)
emails an active user with an email a temporary password (two words + 4 digits), valid 24 h, stored in
`User.TempPasswordHash` (migration `UserTempPassword`). The current password keeps working until the temporary one is
used; signing in with it makes it the password and forces a change. 5 wrong tries cancel it; one request per user per
5 minutes; the answer never reveals whether the username exists. With email off, nothing changes and the page says to
contact the administrator. Admin Reset Password and Change Password clear a pending one. Login / forgot save through
`IUserRepository.SavePasswordStateAsync` (the full `UpdateAsync` rewrites roles).

## Products / Customers pages (read-only master data)

`/products` (`ProductCatalogService`, permission `products` 19) and `/customers`
(`CustomerMasterService`, permission `customers` 20) only *view* the synced BMS
masters — never edit them (the next sync would overwrite). Customers holds every
branch folder's cust4win (~236k rows, ~10.6k active), so `/api/customers` is
server-side paged/searched/sorted (sort fields whitelisted; export capped at 20,000).
Product status: Delisted = category group "Delisted", else Phased Out = `PhOut`.

## File storage (Azure Blob) and company logos

`IFileStorage` → `Infrastructure\Storage\BlobFileStorage` on storage account **`sthomsyssea`** (rg-homsys-sea,
private containers, created 2026-10-14). Connection string = App Service setting `Storage__ConnectionString` (local:
`appsettings.Development.json`, never committed). `Storage:ContainerSuffix` (`-dev` locally) keeps a test API on a
live-DB copy from overwriting live files. **Company logo** (`Company.LogoBlob/ContentType/Size/UpdatedAt`, migration
`CompanyLogo`, container `company-logos`): PNG/JPG only (checked by magic bytes), shrunk in the browser first
(`core/utils/image-shrink.ts`, ≤600×240, usually a few KB; size shown in KB), server cap 300 KB.
`GET api/companies/{id}/logo` is anonymous (for `<img>`, `?v=LogoVersion`). Used on the TASAF print / PDF header:
the proponent's company, else the first active company (`CompanyService.LogoDataUriForUserAsync`).

## TASAF module (Trade Activity Spend Approval Form)

Web version of `TASA Form_MT version template 2026.xlsx` (trade marketing; source:
OneDrive `IT PROJECT DEV\NEW SYSTEM\HOMSYS`). SQL-only, no BMS involvement.

- **Masters** (`TasafLookups.cs`, mapping + seed from the workbook's DATA sheet in
  `Infrastructure\Data\TasafModel.cs`): 11 tables sharing `TasafLookup`, all served by
  one `TasafMasterService`/`TasafMastersController` (`api/tasaf-masters/{key}`) and one
  page `/tasaf-setup`. Adding a list = entity + DbSet + entry in
  `TasafMasterService.Masters` + `TasafLookupRepository.Sets`. Referenced rows can't be
  deleted (FK Restrict) — deactivate instead.
- **Form** (`Tasaf` + Branches/Products/Costs/Actions, `TasafService`, `/tasafs`). A saved TASAF opens read-only;
  the toolbar **Edit** unlocks it (proponent, Draft / Returned only) until the next Save or Cancel (`editing` signal).
  Branches = active Sites + "ALL BRANCHES/LUZON/VISAYAS/MINDANAO" (SiteId null).
  Area is MULTI-select (`TasafAreaLinks` child rows → `AreaIds`/`AreaNames`; migration `TasafMultipleAreas`).
  Channel likewise (`TasafChannelLinks` → `ChannelIds`/`ChannelNames`; migration `TasafMultipleChannels`).
  Customer / Chain likewise (`TasafChainLinks` → `ChainIds`, `ChainName` = names joined; migration `TasafMultipleChains`,
  the old single ChainId becomes the first link). Cust Key = the union of the picked chains' stores
  (`customer-options?chainIds=`).
  Each area lists its branches (`TasafArea.BranchCodes`, Site codes, Setup › Areas; defaults by migration
  `TasafAreaBranches`, corrected by `TasafAreaBranchesFromCustomers` from cust4win NREGION via WhseNo — NREGION is filled
  for only ~1% of customers, so it is not a filter itself; Nationwide blank = all).
  Since migration `TasafAreasByRegion` the active areas are the NREGION names: NCR, North Luzon, South Luzon
  (+ Bicol), Visayas, West Mindanao, Central Mindanao, MT/NKA (blank = all). The other 12 workbook areas are
  deactivated, not deleted, because saved TASAFs still link to them (South Luzon kept its row: names are unique).
  Each **sales group lists its areas** (`TasafSalesGroup.AreaNames`, comma-separated area names, Setup › Sales Groups;
  blank = all; migration `TasafSalesGroupAreas` seeds them from `RAM BRANCHES ACTIVECUSTOMER LIST 2.xlsx` SALESGROUP ×
  REGION — no group has NCR): the Area dropdown offers only those, switching group drops other areas, and the server
  refuses a new area outside them (an area already on the TASAF may stay). **Chains list their areas** the same way
  (`TasafChain.AreaNames`, Setup › Customers / Chains, migration `TasafChainAreas` from the Excel's CUSTOMER/CHAIN/GROUP
  column; GMA chains = NCR, so hidden): the chain dropdown = the group's chains selling in a picked area.
  **Chains and their stores = the Excel** (user decision 2026-10-30; migration `TasafChainsFromExcel`): chain names /
  order = the DATA sheet ("SVI - Main", "Robinson - Main", …; was SM Group / RRHI), + "RKA- Grand Union" (RKA, CUSTOMER
  FILE only). `TasafChainCustomers` = every CUSTOMER FILE row (ChainId, CustKey, CusName, AreaName = REGION, SalesGroup
  = SALESGROUP code, SiteCode = SERVICING BRANCH; 1,716 rows, unique per chain+store+group+region). Reloaded from the
  updated Excel by migration `TasafChainCustomersReload` (2026-11-12: Landmark → NKA, Waltermart 55 NKA stores, no NKA
  stores for Suysing / Metro Gaisano / Grand Union; the Excel's "LANDMARK MAIN" / "Grand Union" / "SUPER 8" = the
  existing chains). To update again: regenerate the VALUES list from the CUSTOMER FILE sheet in a new migration. Stores keep their own
  SALESGROUP, so a chain is offered under every group its stores have (Landmark - Main → RKA, Waltermart - Main → NKA and
  RKA); `customer-options` / `chain-store-counts` take `salesGroupId`. A chain with listed stores offers exactly those
  as Cust Keys (picked group + areas; name + address from cust4win when found), its store count comes from the list, and Branch(es) is filled from the picked stores' servicing branches (`siteCodes` in
  `customer-options`). Chains without a list keep the name-keyword search. No setup UI yet — re-seed to update. Both use
  `ITasafAreasLookup` (an Areas multi-select on the setup page). Pick order: Sales Group → Area → Customer / Chain →
  Cust Key → Branch(es) (for a chain with a store list, Branch(es) is read-only = the picked stores' servicing branches; otherwise picked by hand and it narrows the stores); clearing a step clears the later ones. With an area picked, the Branch dropdown
  lists only its Sites (no ALL … scopes) and changing the area drops branches outside it. The Cust Key dropdown (`GET tasafs/customer-options?chainId=&areaIds=&siteIds=`)
  = active customers matching the chain keywords AND belonging to the picked branches (Sites) — or, with no branch / an
  ALL … scope picked, the picked areas' branches. A customer belongs to
  a Site when its `WhseNo` is in the Site's `Cuwhsenos` (any folder); a Site with no Cuwhsenos (HON-B) owns its
  folder's unclaimed WhseNos (hon 22 = GMA). Shared hon WhseNos (21/26/23/45) land in several sites. Max 8000.
  Cust Key is MULTI-select (`TasafCustomers` child rows, names re-read from cust4win on save, max 2000).
  Picking a Customer / Chain loads its stores into a multi-select (`GET tasafs/chain-customers/{id}`)
  — active `Customers` whose CusName matches any of the chain's `CustomerMatch` keywords (comma-separated
  LIKE fragments, edited in Setup › Customers / Chains; defaults seeded by migration
  `TasafChainCustomerMatch`). cust4win has no chain column, so the name is the only link. No keywords
  or no match → the free customer search. Each chain has a Sales Group (`TasafChain.SalesGroupId`, seeded
  by migration `TasafChainSalesGroups` from `Book1.xlsx` MODERN TRADE: NKA = SVI/Puregold/Robinson/Waltermart/
  Landmark, the rest RKA; LKA Others → LKA, RDP Others → GT). The form lists only the picked group's chains — and, with areas picked,
  only chains with stores there (`GET tasafs/chain-store-counts`, count in the label; keyword-less chains always shown) —
  picking a chain fills an empty Sales Group, and switching group clears a chain from another group.
  **Sales group users** (`TasafSalesGroupUsers`, Setup › Sales Groups › Users, migration `TasafSalesGroupUsers`
  seeds the KAMs): a proponent in sales groups sees only those in the form's Sales Group (pre-filled when just
  one; the server refuses another — `TasafService.OwnSalesGroupIdsAsync`). Admins, View All, and users in no
  group see every group. Program duration = `StartDate`/`EndDate` (date pickers).
  **Account Support & Convention** program types (name starts "ACCOUNT SUPPORT" or is "Convention";
  `TasafService.IsSupportProgram` + the form's `isSupport()`): Participating Products hidden and not saved,
  no Pre-Promo / Incremental Sales, Promoted Value relabelled "Annual Projected Sales", section titled
  "Account Support & Convention Computation". Listing Fee is NOT included (same approval matrix, but not this rule).
  **Product scope** (Book2.xlsx, 2026-10-14; migration `TasafProductHierarchy`): **Product Category** = the
  `product-groups` list (`TasafProductGroup`, code 01–10 = product master GroupNo; CORP deactivated), edited on
  **Master Data › Product Categories** (`/product-categories`, the TASAF Setup editor with route data `masters`; no
  longer in TASAF Setup). **Sub-Category** and **Segment** have no HOMSys list: they are the product master's
  `ProductCategories` rows (the Products page) for the picked categories — code "2a", Sub-Category = SubCat ("Peas"),
  Segment = GroupDesc ("Green Peas"). Category + Sub-Category are multi-select (`TasafProductCategoryLinks`;
  `TasafSubCategoryLinks` holds Code + a Name / Segment snapshot taken on save). Since 2026-10-19 the form
  labels the Sub-Category picker **"Segment"** (options "2a — Green Peas"; layout key still `subCategory`) and
  the separate automatic Segment field is gone; print / PDF / email show one "Segment" row. None
  picked for a category = the whole category. SKU list: a Sub-Category = its code, a bare category = its GroupNo.
  **Excluded segments** (`TasafProductGroup.ExcludedSegments`, CSV of segment codes, migration
  `TasafProductGroupExcludedSegments`; picker on Product Categories, `GET tasaf-masters/segments`): not offered in the
  Segment picker and their SKUs left out of a whole-category / no-scope SKU list. A TASAF that already names one keeps it
  (and its SKUs).
  **Exclude from TASAF** (`TasafProductGroup.ExcludeFromTasaf`, migration `TasafProductGroupExcludeFromTasaf`; toggle on
  Product Categories, user decision 2026-11-12 for Mitra): the whole category is not offered on the TASAF form or the
  worksheet Category dropdown, and its SKUs are left out of a no-scope SKU list, while it stays **active** for every other
  module. `IsActive` is the general switch (future modules may read this list); this flag is TASAF-only. A TASAF / worksheet
  that already names the category keeps it (and its SKUs).
  **LSP / Case** = the picked Cust Keys' price **with VAT** as of StartDate (today if blank): base price + ZONE + ZONE2 add-ons,
  the Sales Order rule, bulk-priced by `TasafPriceService` (`POST tasafs/product-prices`, grouped by price; `IncludesVat`
  const). Blank until Cust Keys are picked. All picked stores must share ONE price per SKU — Submit is refused otherwise
  and the form offers "keep only the stores at X". LSP stays editable; `TasafProduct.LspComputed` (set on save) shows
  approvers the computed price when it was changed.
  Server recomputes TotalCost, product PromotedValue (vol × LSP), and promoted /
  incremental sales and PrePromoSales (Σ P3Mo Avg cs × LSP, SPLY when P3M is blank) from products when any
  are listed (a row counts once it has a SKU — blank rows are dropped).
- **Workflow** ("Simplified Approval Matrix", `Data Fields for IT.xlsx` › TASAF):
  Draft → For Approval → Approved, signed **sequentially** by a chain built at submit
  into `TasafApprovalStep`s. Two approval matrices = `TasafApprovalType` (1 Promo /
  Near Ex Moveout, 2 Listing Fees, Conventions, Other Account Support); each
  `TasafProgramType.ApprovalTypeId` picks one. `TasafApprovalRule` (type × role, setup ›
  Approval Rules) says when a role signs: `OverAmount` null = always, else only when
  the total is **more than** it (Promo: GKAM, TMM, NSM >20k, NSD >50k, COO >100k;
  Support: GKAM, TMM, NSM >20k, NSD + COO always). No rule = not required. Signing
  order = role `SortOrder`: GKAM, NSM, TMM, NSD, COO (NSM before TMM since migration
  `TasafNsmBeforeTmm`, user decision 2026-11-20). The person per role is per sales group in `TasafApprover`
  (setup › Approval Matrix); a vacant cell = step `Skipped`.
  Any approver can Return (→ Returned, editable; resubmit rebuilds the chain) or
  Reject; both need a comment. **Admin can sign the current step on the approver's behalf** (Approve / Return /
  Reject, `TasafDto.CanAdminDecide`, user decision 2026-11-20): logged as "Approved by Admin" with ByName
  "<admin> (Admin, for <approver>)", and the bypassed approver is notified. The chain then moves on as usual.
  **Admin can also Submit / Resubmit** a Draft / Returned TASAF for the proponent (`TasafDto.CanSubmit`; same submit
  checks, the saved form as is — Admin can't edit it), logged "Submitted by Admin", proponent notified. Mode of Payment = ONE payment type per TASAF (dropdown), carrying the whole
  TotalCost (saved into that type's `PayXxxAp` field; the Salesman fields are no longer used → 0). Submit
  requires exactly one payment type, payment total = TotalCost and
  CTS ≤ the program type's `MaxCtsPercent` (8% on PROMO- types) — or, when over it, a `CtsJustification`
  (textarea under Computation, shown to approvers; migration `TasafCtsJustification`).
  **TPARs** (Trade Promo Analysis Report, the workbook's "TPAR current" sheet; user decision 2026-11-24, migration
  `TasafTpars`, replacing the single header `Tasaf.TparNo`): **several TPARs per TASAF, made by different BAs**, entered
  on the **New TPAR** form (`/tpars`; each opened TPAR in its own tab `/tpars#id`) and the **TPAR List** (`/tpars/list`: Approved TASAFs with totals / balance + the TPARs) (permission `tpar` 30, `TparService` / `TparsController` `api/tpars`, `TasafTpars` table:
  TparNo + **Branch** + Amount + Remarks + Status + who / when; Branch = `SiteId` + `BranchName` snapshot, required on save, one of the TASAF's branches or any active Site when the TASAF covers an ALL … scope, defaulting to the user's own branch, migration `TasafTparBranch`). **Servicing branches** (Users page multi-select, `UserServicingBranches`, `api/users/{id}/servicing-branches`, migration `UserServicingBranches`; separate from Collection branches): a non-Admin with any picks only those of the TASAF's branches (TASAFs with none of them are not offered); none set = any of the TASAF's branches; an existing TPAR keeps an unchanged branch. Migration `SeedBranchBaUsers` (data only) seeds the 20 branch BAs from Sheet1 of `RAM BRANCHES ACTIVECUSTOMER LIST 2.xlsx` (username = Employee ID, BRANCH ADMINISTRATOR, own branch as Site / servicing branch, no usable password: an Admin clicks Reset Password on the live Users page for each BA, must change at first login; skips any username / email that already exists) and gives BRANCH ADMINISTRATOR `tpar`. **"New TASAF for TPAR"** (`TasafService.NotifyTparEncodersAsync`, at final approval): bell + email to active non-Admin `tpar` users whose servicing branches (else Site) match the TASAF's branches, all of them for an ALL … scope / no branch (`TasafRepository.GetTparRecipientIdsAsync`); opens TPAR List on that TASAF (state `tparTasafId`, email `/tpars/list?id=`); a failure never undoes the approval. Only against an **Approved** TASAF. Each TPAR: **Draft → Submitted →
  Approved**, or **Cancelled** (kept; frees its amount and its number); **Revert** (reason required) sends a Submitted / Approved TPAR back to Draft so it can be changed — **for now the encoder who entered it (or an
  Admin) does every step** (user decision 2026-11-24; no separate approver yet). Only a Draft can be changed. The page is
  a form (picked TPAR or a new one) whose The form uses the Form Designer (form key `tpar`, `tpars/tpar-layout.ts`) and shows Created By / Created Date / Updated By / Updated Date (every step stamps Updated). toolbar ALWAYS shows Save / Submit / Approve / Revert / Cancel, greyed out when they
  don't apply (`disabled` signals). **Every TPAR but a Cancelled one holds its amount** — their total can't exceed the
  approved `TotalCost` (checked under an UPDLOCK on the TASAF row, `TparRepository.InTasafLockAsync`); the TPAR No. is
  unique among non-cancelled TPARs (filtered unique index). Every step is a `TasafAction` ("TPAR added / changed /
  submitted / approved / cancelled"); the proponent is notified of each approval.
  The TASAF form shows them **read-only** (a TPAR section below Approval: list with status, held total, approved total,
  approved amount, balance; not in the header any more); `TasafDto.TparNo` / the list's TPAR No. column = the
  non-cancelled numbers joined. Also on email / print / PDF.
  **Completed** (was "Closed"; the migration renamed the status and history): set **automatically** when the **Approved**
  TPARs reach the approved amount, or by the proponent / an Admin with **Complete** (needs ≥ 1 Approved TPAR and none
  Draft / Submitted, reason required, logs the unused balance; `POST tasafs/{id}/complete`). An Admin can **Reopen**
  (Completed → Approved, reason, `POST {id}/reopen`) to fix TPARs. No delete / cancel / revert while Completed. The
  migration turned each old TPAR No. into an Approved TPAR with Amount 0 (remark "Entered before TPAR amounts were kept";
  a number already used gets " (#id)").
  RefNo `YEAR-SG-INITIALS-NN` (workbook GUIDE sheet, e.g. `2025-RKA-ER-03`) assigned on the FIRST
  SAVE that has a Sales Group (user decision 2026-10-14; was first submit) and kept for good
  (`TasafService.PrepareRefNoAsync` → `TasafRepository.SaveWithRefNoAsync`, retries on the
  unique index; a changed Sales Group only re-labels SG while editable). YEAR = Manila date at first save; SG = sales group Code; INITIALS = first letter
  of the proponent's FirstName + LastName (`Juan Dela Cruz Jr.` → `JD`); NN = ONE continuous
  series across all TASAFs (every year, sales group and proponent), never resets, no 99 cap
  (`2026-RKA-ER-01`, `2026-NKA-MV-02`, … `2027-RKA-ER-58`, … `100`). The form header previews `2026-RKA-ER-NN` before the first save. Deleted drafts leave gaps in the series.
  The number is stored in `Tasaf.RefSeq` (unique index → concurrent submits retry) and comes from
  **TASAF Setup › Numbering** (`TasafNumbering`, single row Id 1, `api/tasaf-masters/numbering`):
  next = max(NextNumber, highest RefSeq + 1), zero-padded to MinDigits (default 2). Admins can
  raise NextNumber (e.g. to continue the Excel series) but never to a number already used.
- **Worksheets** (`/tasafs/worksheets`, `TasafWorksheetService`, `api/tasaf-worksheets`, migration `TasafWorksheets`): the
  workbook's "LF Breakdown" and "Near Ex" sheets ("PLEASE FILL OUT AND ATTACH TO THE TASAF FOR APPROVAL"). The proponent
  fills one out and attaches / detaches it to their own TASAF **only before its first submit** (status Draft, no SubmittedAt — user decision 2026-11-09; `TasafWorksheetService.IsAttachOpen`; a Returned TASAF keeps its worksheets attached and can take no new ones) (`TasafWorksheet.TasafId`; optional, no
  approval of its own, never required to submit, never feeds Cost Details). Delete only when detached. Locked (no edit / detach / delete) while
  the TASAF is past Draft / Returned. Typed columns stay typed (user decision 2026-10-30); computed ones = the
  workbook formulas: LF TOTAL = LF/SKU × Doors ("AllSkus", package for all SKUs) or × SKUs ("AllDoors", package for
  all doors) — the sheet itself uses both, per row — CTS = TOTAL ÷ Projected Annual Sales; Near Ex is **pieces only**
  (user decision 2026-11-24: LSP per Case, Pcs/Cs and Invty in Cases removed; their columns stay, saved as null):
  Total in Pcs = Invty in Pieces, Total Value = Price per Pc (`LspPerPc`) × Pieces, Moveout Cost = Value × Discount.
  **Header / rows** (user decision 2026-11-09; migration `TasafWorksheetHeader`, backfilled from each sheet's first row):
  Sales Group, Channel (Listing Fee only), Account / Store and Category are entered ONCE per worksheet
  (`TasafWorksheet.SalesGroup/…`) above the grid, all REQUIRED to save (page + `TasafWorksheetService.Apply`); the rows
  are the products (Prod No. onward). The table is required too: at least one row, and per row LF = Prod No., SKU, LF / SKU,
  # of SKUs, # of Doors, Projected Annual Sales (Remarks optional); Near Ex = Prod No., SKU, Price per Pc,
  Expiry, Invty in Pieces, Moveout Scheme, Discount (`RowMissing`; untouched rows are dropped). Each line still gets a copy
  of the header in its own columns on save; the lines' own values are ignored on input. Sales Group / Channel / Category
  are dropdowns of the TASAF lists (stored as names); Account / Store = the Customer / Chain list, editable (a store name
  can be typed); Prod No. = active SKUs of the header's Category (`tasafs/product-options`), filling SKU (editable). Unattached = only its creator sees it (user decision 2026-10-30); attached = also the TASAF's proponent / approvers and View All. Attached ones are in `TasafDto.Worksheets`
  → the email / print renderer and the PDF; the form's "Attached Worksheets" block (layout key `worksheets`).
- **Access**: `tasaf` (17) create/see own + those you review/approve; `tasaf-view-all`
  (18) = only Admin, COO and TMM (migration `TasafViewAllTmmCooOnly`, user decision 2026-10-30 — GKAM / NSM / NSD see
  just the TASAFs they file or approve); `tasaf-masters` (16). GKAMs and approvers also need `tasaf` to open the page.
  **Delete is Admin-only** (`[Authorize(Roles = "Admin")]` + `TasafService.CanDelete`), and
  **Approved / Cancelled are never deleted** (kept for the record). Mistakes are fixed with:
  - **Revert** (`POST {id}/revert`, reason required) → Returned to the proponent; signed steps stay as history,
    resubmit rebuilds the chain. Admin: For Approval / Approved / Rejected. **The proponent** on their own
    TASAF: For Approval / Approved — changes needed after approval (user decision 2026-11-20; not Rejected). **Never
    while it has TPARs** (cancel them on the TPAR page first; a Completed one must be reopened first).
    History: "Reverted" (role Admin / Proponent, reason), and the step
    that was waiting becomes Skipped "Not reached — reverted by …". The waiting approver and everyone who signed are
    notified. Toolbar icons: Revert = `pi-replay`, Return = `pi-reply`.
  - **Cancel** (proponent or Admin, `POST {id}/cancel`, reason required): any status except
    Approved (revert first) → **Cancelled**, terminal; unsigned steps become Skipped.
  Both log a `TasafAction` and notify the proponent, the waiting approver and everyone who signed.
- **Email approval (no login)**: the "TASAF for your approval" email is the whole TASAF (`TasafEmailRenderer`, form  order) with ONE **Review & Decide** button → `/tasaf-decision?t=` (Approve / Return / Reject + comment there, nothing pre-selected; public route, `TasafEmailController`  `api/tasaf-email`, `[AllowAnonymous]`). The token is a one-time 256-bit secret per approval step; only its SHA-256  is stored (`TasafApprovalStep.EmailTokenHash`/`EmailTokenExpires`, 30 days, migration `TasafStepEmailToken`) and it  works only while that step is the current pending one. GET never decides (mail scanners open links); the POST  needs a comment. Logged as "Approved / Returned / Rejected via email". A comment is required for EVERY decision  (app and email, `DecideCoreAsync`); the approve comment is quoted in the proponent's progress / approved message.
  Attached worksheets are too wide for the email, so the email and decision page show each as a summary (header,
  line count, total) + **View worksheet ›** → `/tasaf-decision/worksheet?t=&w=` (no login, same token, `GET
  api/tasaf-email/{token}/worksheet/{id}`, works until the token expires; user decision 2026-11-20). Print / PDF keep the full table.
- **Notifications**: generic `Notification` table + `NotificationService.SendAsync` (also queues an email per active
  recipient with an Email — `IEmailQueue` → `HOMSys.API/Email/EmailSenderService` via Azure Communication Services;
  off until `Email:Enabled`/`ConnectionString`/`FromAddress` are set as App Service settings `Email__…`; the link is
  `{WebUrl}{Link}?id={EntityId}`, which the TASAF page opens, and login honours `returnUrl`)
  (any module), `api/notifications`, topbar bell polls every 60 s. A notification's
  `Link` is navigated with state `{ <EntityType>Id: EntityId }`.

## TASAF Post Evaluation (closes the TASAF)

`/tasafs/post-eval` (permission `tasaf`; `TasafPostEvalService` in Infrastructure\Data, `api/tasaf-post-evals/{tasafId}`,
migration `TasafPostEval`; workbook › PROMO Post Eval Template, user request 2026-11-24). One `TasafPostEval` per
**Completed** TASAF, filled by the proponent (or an Admin). **Created automatically** as a Draft (CreatedByName
"Automatic") the moment the TASAF becomes Completed — TPARs reach the amount (`TparService.ApproveAsync`) or Complete
(`TasafService.CompleteAsync`) — via `ITasafPostEvalStarter` (implemented by `TasafPostEvalService.StartAsync`), which
also notifies the proponent "Post evaluation to fill in"; an untouched automatic Draft gets the new TPAR total if the TASAF
is reopened and completed again. The migration backfills a Draft for every TASAF already Completed (no notification). Program type name starting "PROMO" → **Promo Post
Evaluation** (actual dates, planned / actual doors, per promoted SKU: pre-promo Mo Avg, planned / actual promo Cs, 1-month
post-promo Cs → pesos and incremental %, cost evaluation, CTS, conclusion); every other type → **Post Activity** (actual
execution dates, cost evaluation, remarks). SKU rows are a snapshot of the TASAF's products (only Actual / Post-promo Cs
are entered). Actual cost starts as the approved TPAR total; ≤ approved TotalCost = green "Within budget", more = red
flag. Submit builds the **same approval chain as the TASAF** (program type's approval type, rules on TotalCost, the sales
group's approvers; `TasafPostEvalStep`); approvers Approve / Return (comment required, no Reject), an Admin may sign for
the waiting approver. The last approval sets the TASAF **Closed** (`TasafStatus.Closed`, final: no TPAR changes, no
cancel / delete / reopen). Revert (reason): proponent / Admin while For Approval; Admin once Approved (TASAF → Completed).
All steps are logged in the TASAF history ("Post-eval …", "Closed"; Action max 20 chars). Bell + email (link opens the
page, state `postEvalId` = the TASAF id); no no-login email decision page for it. The TASAF form shows a Post Evaluation
block (status, actual cost, flag). **Attachments** panel (`TasafPostEvalAttachment`, migration `TasafPostEvalAttachments`, `api/tasaf-post-evals/{tasafId}/attachments`): PDF / JPG / PNG / xlsx / docx / pptx, 10 MB, max 20, checked by file signature; added / removed by the proponent or an Admin only while Draft / Returned (logged "Post-eval file added / del."), viewable by anyone who can open it; stored in blob container `tasaf-post-eval-files` (+ `Storage:ContainerSuffix`, `-dev` locally) through `IFileStorage` (`Storage__ConnectionString`, account sthomsyssea, already set on homsys-api), blob `{tasafId}/{guid}.ext`; no storage configured = upload refused with a message. NOT `IAttachmentStore`: live has no `Attachments__BlobConnectionString`, so that store writes to the App Service local disk. Optional, never required to submit. The list shows every status, For Approval first, then Draft / Returned, then Approved (waiting-for-me first within each). The dashboard's Closed column = Closed TASAFs, valued at their actual cost.

## TASAF Dashboard (budget dashboard)

`/tasaf-dashboard` (permission `tasaf-dashboard` 31: Admin, COO, TMM; `TasafDashboardService`, `api/tasaf-dashboard`,
migration `TasafDashboard`), from `TASAF Next Steps as of Nov 23.xlsx` › dashboard. Per year (a TASAF's StartDate year,
else its Manila created year): Approved Annual Budget, TASAF Created (all but Draft / Cancelled), Approved (Approved +
Completed), Completed (with TPAR: their approved TPAR amount), Closed (actual spend — 0 until the post-evaluation step
is built) and Balance = Budget − Approved amount; count + amount each. Two views: **By Sales Group** (one row per
group; a group flagged `TasafSalesGroup.DashboardByArea` — LKA, seeded; user decision 2026-11-24 — shows one row per
Area of the TASAF's own Area field: NCR, North Luzon, South Luzon, Visayas, West / Central Mindanao) and **By Account
Chain**. A TASAF with several chains / areas splits its amount evenly. Budgets (`TasafBudgets`: Year + SalesGroupId +
ChainId or AreaId, both null = the group's own; unique index without filter so NULLs count as equal) are typed on the page with Edit budgets (`tasaf-masters` / Admin); a group without
its own budget shows its chains' total. Export › Excel gives both views on one sheet, laid out like the page (two-row
maroon header, TOTAL rows, red negatives): built server-side by `TasafDashboardExcelBuilder` (ClosedXML; the client
`xlsx` library can't style), `GET api/tasaf-dashboard/export?year=`, same data and scope as the page.

## "My Approvals" desktop app (installable PWA)

`public/manifest.webmanifest` makes HOMSys installable (Edge ⋯ › Apps › Install, or Chrome's install icon); it opens on
`/tasafs/list?view=action` (the list's "Awaiting my action" view). The bell's 60 s poll keeps running while minimized
and raises a Windows pop-up + taskbar badge for unread "… for your approval" notifications (`NotificationService`).
No service worker / Web Push: nothing pops up while the app is closed. `tools/install-my-approvals.ps1 -Url` makes a
desktop shortcut (`--app=`) instead. The top bar's **Install app** button (`main.ts` keeps the browser's `beforeinstallprompt`) opens the install window, since Edge often hides its own address-bar icon. The refresh cookie rotates and is shared by every tab and the app, so
`AuthService.refresh()` retries once and a failed refresh signs out only that window (`endSession`, not `logout`).

## RDP sales + UBA dashboard (Distributor Partners)

RDPs (RAM Distributor Partners) send monthly sales files laid out like `RAM RDP Sales Raw Data Template.xlsx`
(TMG; OneDrive `IT PROJECT DEV\NEW SYSTEM\HOMSYS`). HOMSys only **imports** them and builds the UBA (unique buying
accounts) dashboard from the TMG × IT "UBA Tracker" deck. SQL-only, no BMS involvement.

- **Masters** (`RdpModel.cs`, migration `AddRdpSales`): `RdpDistributors` = the template's "RDP List" sheet (CUSTKEY,
  name, RDM, area, territory; `SiteId` = servicing branch, linked to Sites by code in the migration). `RdpChannelMaps` =
  label as sent (upper case, single spaces) → one of RAM's 12 standard channel types ("Reference" sheet). It's resolved
  at query time, so a new mapping relabels past uploads.
- **Upload** (`/rdp-upload`, `RdpSalesService`/`RdpSalesParser`, permission `rdp-upload` 29): preview, then import.
  Columns are matched by header text (the template's headers plus aliases); `.xlsx`/`.xlsb`/`.xls`/`.csv`, max 60 MB.
  The aliases (`RdpSalesParser.Aliases`, in PRIORITY order — first listed wins when a file has two candidates) also cover
  every RDP's own export in OneDrive `STT RDPs 2026 - For IT` (all 18 files imported locally 2026-11-09; the
  "DRDI STT SEPT … NO PER SKU" summary is not importable). In a workbook the sheet whose header names the most known
  columns is read (ties: a "raw" sheet), streamed and cut to the mapped columns (GT MIN = 650k rows). Per-row rules:
  MONTH without YEAR takes the invoice date's year; MONTH decides day/month order of ambiguous dates (files mix
  07-01-2026 / 29/08/2026; Excel stores some as swapped serials); an impossible date (9/31) is dropped when MONTH/YEAR
  exist; separate case + piece columns (SOLD CS/SOLD PC, CASE/PCS) combine via the pack size; QTY IN CASE / NET OF CM QTY
  give cases; a non-numeric AMOUNT falls back to QTY × PRICE; QuickBooks reports (Chip Accendo Nueva Ecija) take the SKU
  from the item group line and skip "Total …" rows; the SKU also comes from "9318 (…)"/"NRF9712.1 (…)" item text or a
  LOOKUP CODE/Stockcode ("R9748"); other principals' rows (PRINCIPAL ≠ RAM) and rows with no account are skipped.
  A line with no SKU is kept; `RdpSkuMatcher` then matches its description to `Products` (name prefix + pieces + size,
  unique only — 67k of GT Visayas' lines), else UNTAGGED. Skips/repairs are listed as preview **notes**.
  Files naming the RDP in a column (GT Visayas "RDP", GT MIN "Distributor Name") resolve by `RdpDistributor.FileNames`
  (";"-separated, RDP list dialog; migration `RdpDistributorFileNames` seeds MIN's / Visayas' names — BFV SIBUGAY,
  CERSUM North Cotabato and the two PRIMUS mappings are guesses for TMG to confirm), the full name, or a unique first
  word; unknown names are left out and listed (GT MIN has 7 distributors not in the RDP list). Amounts are as sent:
  most are VAT-inclusive, GT Visayas' AMOUNT is ex-VAT. The RDP comes from
  the RDP CUSTKEY column, or is picked when the file has none (a mismatching CUSTKEY is an error). **Any error blocks
  the whole file.** An import **replaces every (RDP, month) it contains**, as the template asks ("send the complete
  month again"). Lines are bulk-copied (`SqlBulkCopy`). Credit Memo / Return / Discount amounts are forced negative.
  `AccountKey` = account code, else `~NAME|CITY`. `Cases` = qty for case units, else qty ÷ `Products.Pieces`.
  Deleting an upload removes only its lines still current. The **Sales lines** tab (`GET api/rdp/lines`, server-paged,
  file order) shows the imported lines in the template's own 17 columns and header colours; opening an upload's lines
  (or finishing an import) filters it to that file.
- **UBA rules** (`RdpUbaService`, `/uba-dashboard`, permission `rdp-uba` 28): an account is (DistributorId, AccountKey).
  It is **buying** in a month when its net that month is > 0. **Free Goods and Adjustment lines are excluded from
  everything.** Within a split slice the rule applies to the slice's own net, so children can add up to more than
  their parent. Over a range, an account counts once. Channel = the account's most common label in the range (mapped
  label first). "vs prior" = the same number of months just before, **like-for-like** (only RDPs with data in both
  periods). Category = `ProductCategories.GroupNo` named from `TasafProductGroups`; sub-category = `Products.Category`.
  Unknown SKUs show as UNTAGGED. Dimension SQL is whitelisted; one `GROUPING SETS` query gives every level at once.
  **The numbers are computed in memory** by `RdpUbaEngine`: the lines rolled up to account × month × SKU (~0.9M rows for
  ~1M lines) plus each account's attributes, loaded once per **data version** (upload count/max id, channel maps, RDP
  `UpdatedAt`) in ~5 s and warmed in the background at API startup and after every upload / delete / RDP edit / channel
  mapping (`RdpUbaEngine.Warm`). Any filter or split is then ~0.1–0.6 s. Because of the roll-up, **channel, province,
  city and salesman are account attributes** (the account's most common value over all its lines), not per line.
  Product master changes (categories) are picked up at the next data change or restart. (SQL GROUPING SETS per request
  took ~10 s at this size; a columnstore index was slower on this Standard edition.) The Sales lines tab, RDP list and
  uploads list cache their counts / totals per upload version.
- Not branch-scoped: national TMG data, gated only by the permission.

## Form Designer (admin-arranged form layouts)

VB-style designer on a 12-column snap grid: move/resize fields, relabel, hide optional
ones, set tab order. **Admin only** (toolbar `design` action, set by the page only for `isAdmin()`;
`PUT/DELETE api/form-layouts/{formKey}` are `[Authorize(Roles = "Admin")]`, GET is any
signed-in user). One `FormLayouts` row per form (`LayoutJson`, shape owned by the
frontend); no row = the built-in default. Only the TASAF form uses it so far.

- Frontend: `core/models/form-layout.model.ts` (types, `mergeLayout`, push-down
  collision resolve), `shared/form-designer/` (the designer), `FormLayoutService`.
- Converting a form: declare its `FormFieldDef[]` with default positions (see
  `tasafs/tasaf-page/tasaf-layout.ts`; `required` = can't be hidden — keep it in sync
  with the server's submit checks), render `@for (it of shown()) <div class="fl-cell"
  [style]="cellStyle(it)">@switch (it.key) …`. Items render in tab order, so DOM/Tab
  order follows the layout; under 800px it falls back to one column. Renaming a field
  key orphans its saved placement (it reappears at the bottom with defaults).

## Working with DBF files

`Infrastructure\Data\Dbf\DbfReader.cs` handles reads. Two traps already paid for:

- Open with `FileShare.ReadWrite`. Production DBFs are frequently locked and a
  plain read throws "being used by another process".
- If parsing DBFs in **PowerShell**, `-shl` on a `[byte]` truncates to 8 bits in
  PS 5.1 — cast to `[int]` first, or every multi-byte length silently collapses
  to its low byte.

Verify a DBF copy structurally, not with `Get-FileHash` (which fails on locked
production files): byte length, then
`headerLen + recs*recLen + 1 == fileLength`.

## Data Analytics module

User-customizable reports + dashboards (replaced the fixed Sales Analytics page on 2026-09-24; `/sales-order-analytics` redirects to `/home`, which embeds the seeded **Sales Overview** system dashboard). SQL-only — it analyses whatever HOMSysDb holds.

- **Semantic layer:** `Infrastructure\Analytics\AnalyticsCatalog.cs` — a code-defined dataset registry (`Ds`/`Fld` records). 10 datasets: `sales_orders`, `sales_lines` (pre-aggregated per SoId+CProdNo, OOS/fill rate, est. value at the ORDER-DATE list price), `po_logs`, `customers`, `products`, `price_history`, `zone_addons`, `zone2_addons` (both "in force today"), `users`, `user_sessions`. **Adding a dataset for a new SQL table = one more `Ds` entry**; the UI is driven by `GET /api/analytics/meta`.
- **Traps neutralised in the catalog:** curated fields only (BMS-owned NULL columns hidden); LEFT JOIN only on unique keys, every soft join is `OUTER APPLY TOP 1` (Customers.CustKey is not unique — a plain join doubles ~36% of orders); conformed field keys (`branch`, `custKey`, `cProdNo`, `orderDate`…) so cross-filtering is key equality; dates before 2000 bucket to "(invalid date)".
- **Engine:** `AnalyticsSqlBuilder.cs` — whitelist + typed `SqlParameter`s only (no client text in SQL), `GROUP BY GROUPING SETS` for totals/subtotals, Asia/Manila buckets (`DATEADD(hour, 8, …)`; `AnalyticsService.TodayPh()` — never `DateTime.Today`), top-N + exact "(Others)", zero-fill, previous-period KPI compare. Runs on its own `SqlConnection` (`ConnectionStrings:Analytics` if set — recommended read-only login — else `DefaultConnection`), 30 s timeout, caps 5,000 rows UI / 100,000 Excel.
- **Branch RLS is injected server-side from the JWT `branch` claim on every query/values/export/drill** (sales = encoder's `SalesOrders.Branch`, same as the Sales Orders list; folder datasets = pricing folder + hon `Cuwhsenos`). A dataset must be `National` or declare a `Scope` (startup assert). Shared items always run with the VIEWER's scope.
- **Persistence:** one table `SavedReports` (Kind report|dashboard, DefinitionJson, OwnerUserId, IsSystem, SharedRoleIds CSV). Dashboards embed copies of widget specs. Specs are validated on save.
- **Permissions:** `data-analytics` (13; build/view/share own) and `data-analytics-admin` (14; publish system templates, edit any shared item). Migration `AddDataAnalytics` granted 13 to every role holding `sales-orders`; grant COO/ASM on the Authorization page.
- **RFC widgets (Sales Overview):** migration `AddRfcWidgetsToSalesOverview` **appends** 7 widgets (`rfc1`–`rfc7`) to the system dashboard's widget array: RFC Amount, Net Invoiced, Orders with RFC and Full RFC Orders KPIs; RFC Amount by Branch; Top Customers by RFC Amount; and an Orders with RFC Returns table. It's idempotent (skipped if `rfc1` exists) and never replaces the definition, so admin edits survive. `Down` removes only `rfc1`–`rfc7`.
- **Money:** only `SalesOrders.InvAmt` (invoiced), `OosSyncLines.NetAmt` (line, since 2026-09-01; reconciles to InvAmt) and `ReceivedAmt` are real; `estAmt` is an estimate and labelled so.
