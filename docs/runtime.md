# Runtime first

![Current live folder runtime and proposed native migration](runtime.svg)

## Direction

The inventory runtime owns stock, identifiers, history, pricing, projects and approvals. The UI owns gestures, layout, camera access and unfinished input. The [core directory](../App/core) has no dependency on a browser, a service, a disk or a particular editor. [A test](../App/core-boundary.test.mjs) copies just those modules, runs an eight-pack move and reverses it.

The [CLI](cli.md) can open a folder directly with no service running. The web client and scoped agents talk to the service. When the service is running, the CLI can use that same writer. Independent browser inventories keep their own copies in IndexedDB.

![Folder contents and verified round trip](standalone.svg)

| Layer | Today | Planned boundary |
| --- | --- | --- |
| Rules | Headless model, stock, supply and transaction modules | A portable Rust library that validates commands and returns changes, queries and events |
| Local data | A revisioned folder with media, history and optional linked notes | A single writer with an optional rebuildable search index |
| Clients | Web UI, local CLI, read-only agent lookup and review queue | The existing CLI, a Tauri desktop shell and the phone client |
| Interaction | Browser gestures, camera, inspector, keyboard and canvas | Independent adapters, with no business rules in rendering callbacks |

## Version 1 today

`bin/partfold contract` prints the operator surface. `bin/partfold --agent contract` prints the smaller agent surface. Both run without starting a browser or a server. Use `--folder` for direct access to a closed inventory. The UI and CLI share commands for intake, QR assignment, moving, multi-select categorization, stock, loans, resale, projects, ordering, receipt and proposal review. The CLI asks for a projection rather than transferring the entire inventory to read one property.

A write uses an inventory ID and revision. `bin/partfold --at 28 move 509 504 2` also ties the request to the revision an operator already checked. The service returns a small receipt with the event ID, revision and changed record IDs and labels. Edits, photo attachment, box arrangement and removal also pass through shared commands. Some canvas and multi-record changes still arrive as validated patches.

The [live check](../App/check-live.mjs) starts the service from a clean temporary folder and calls the CLI with the browser closed. It checks writer exclusion, proposal review, a folder edit, split stock, intake, a repeated check-in, ZIP restore and a restart. [Writer tests](../App/vault.test.mjs) also simulate an incomplete history append and a replay after the transaction had already succeeded.

The same check sends pairs of simultaneous requests at one revision. Two clients move one drawer to different parents, then two clients try to lend out the last adapter. In each pair, the first save succeeds and the other receives HTTP 409. Both clients can then read the same result. Only one event is added. A restart preserves the outcome, and undo restores the adapter. A repeated refill with higher urgency keeps the same buy-list entry and stock count.

That protection applies to a single live inventory. If a save reports a conflict, refresh the affected item and confirm its location or available count before trying again. Separate browser copies and exported ZIPs have independent histories.

[Standalone checks](../App/standalone.test.mjs) copy only the core, CLI, writer lock and folder adapter into a clean directory. Another test moves the 40-item workshop through linked Markdown and back, verifies an external edit, and compares all 39 photos byte for byte. The [portable formats](../App/portable) have no imports from the web app. The ZIP tests run without the client directory. They also transfer a rearranged photo kit through both folder types. The folder carries the imported layout as optional backup metadata. Only initial reads and snapshots receive it. Changes to a device’s view do not create inventory events. The notes adapter runs only for linked folders. A portable ZIP includes readable documents even when the source has none.

### Live updates and performance

An open client supplies the opaque token from its last snapshot. On an edit the writer can send just the changed records, the receipt and, when needed, the revised planning tables. A second client can catch up across several edits in order. The writer keeps at most 32 offsets into its existing history. It sends a complete view after a restart, restore, large change or expired token. The client can recover from an incompatible response with one fresh read. It never automatically repeats a write. [See the update checks](../App/updates.test.mjs).

![Local benchmark comparing standalone and linked saves and full and compact replies](benchmark.svg)

The chart records a sample run on a Mac on 14 December 2026. Reply sizes are the uncompressed JSON values for standalone writes. An edit that changes a long note, category, purchasing plan or many records can return more bytes. This run used one quantity change. The first import includes writing all the optional Markdown files in linked mode.

Use `node App/benchmark.mjs --compare 40 400 1000` for the same synthetic collection with and without linked files. Times use milliseconds. Initial creation and reopening are single measurements. Queries and updates use medians. These numbers measure the local runtime and filesystem. Rendering, phone network latency and process startup are separate.

### Compatibility

[Workshop v1](fixtures/workshop-v1.json) describes three language-independent scenarios. [The test runner](../App/compatibility.test.mjs) executes each in both storage modes. Run `node --test App/compatibility.test.mjs` to check a split and later labels, a reviewed move and a two-part delivery with duplicate protection.

- Each scenario starts at revision zero in a new folder. Resolve `$alias.field` references from earlier responses captured with `as`. Numeric path segments index arrays.
- Send the suite version with each request. Supply the current inventory ID and revision for an execute request and the current revision for a proposal. Explicit request fields take precedence. Agent requests have scoped access.
- Match only named keys in expected objects and compare arrays in order and at full length. Expect the revision to stay unchanged unless the response declares another revision.
- An error specifies the expected status. A rejection must preserve stock, plans, attachments and history. On `reopen`, close the writer and verify the same inventory and snapshot after starting a new process or instance.

[Runtime checks](../App/runtime.test.mjs) cover eight packs with stickers now or later, partial moves across projects, returns via undo, duplicate stickers and stale writes. [Procurement checks](../App/supply.test.mjs) cover split parcels and reviewed suggestions. These outcomes define the first compatibility tests for a second implementation.

## Help, recovery and return labels

The [guide index](../App/core/help-search.mjs) accepts plain language and optional local vectors. Both the CLI and the web panel read the [same instructions](../App/core/guides.mjs) without opening an inventory. The UI owns the demonstration sliders. Tests compare their counts to the minimum rule and verify that split and receipt totals balance.

The [temporary Help inbox](../App/help-desk.mjs) lives in the service, one instance per live folder. It only receives explicitly submitted text. Browser tickets and listener leases are separate. A reply is text for the user to read and has no path to a runtime command. Clearing or sending a message does not create an inventory event. The existing proposal and review interface remains the route for proposed changes.

Missing, found and awaiting put-away quantities are validated by [stock rules](../App/core/missing.mjs). An optional question draft uses a small selection of [location leads](../App/core/recovery.mjs). Public return labels have a separate, opt-in [configuration](../App/core/return-pages.mjs). The [finder exporter](../App/portable/finder.mjs) receives only the fields intended for a finder. Publishing is outside the runtime.

## Order of work

1. **Stabilize commands.** Move remaining UI-built edits into explicit operations. Version the contract for commands, results, errors and revision checks. Include transactions for split stock, loans, linked purchases, rejected suggestions and reversals. Keep one writer for the folder.
2. **Prove portability.** Keep small fixture inventories with photos, Unicode notes, custom fields and pending parcels. Test a complete checkout, edit, restore and recovery without a browser. Replaying a receipt must never double stock. Restore must preserve unknown human content.
3. **Port the runtime first.** Run the same fixtures through Rust and JavaScript against disposable copies. Compare quantities, histories, links and exported files. Benchmark cold open, fuzzy search and one-note edits against realistic collections. Keep the existing data format and a rollback path until parity is proven.
4. **Try Tauri.** Let the shell talk to the same runtime over a narrow interface. Keep a phone-accessible web view when the user enables sharing. Route local CLI commands to the active writer. Access to an agent should stay limited to lookup and staged proposals.
5. **Decide on egui separately.** First measure dense Atlas navigation, drag latency, accessibility, text editing and camera support. Consider a targeted native view if measurements justify maintaining a second interface.

No Rust or Tauri installation is required for the current prototype.

## Isolated sync trial

The [trial](sync.md) reuses the inventory transaction and agent rules. Its [replica](../App/core/replica.mjs) records generated IDs and observed device revisions. The [reconciler](../App/core/reconcile.mjs) combines independent changes, holds incompatible ones for review and keeps dependent edits until a decision arrives. A [shared peer](../App/core/peer.mjs) publishes an update only after the storage adapter saves it.

Browsers use IndexedDB. Each computer uses [regular Git](../App/sync-git.mjs) in its own local repository. The transport exchanges missing changes and media over paired Tailscale Serve origins. The existing live folder keeps its single-writer contract. The trial has no migration path for personal inventory yet.
