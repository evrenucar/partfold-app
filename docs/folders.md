# Your inventory on disk

![How a standalone folder works with optional linked Markdown](standalone.svg)

Partfold runs without Obsidian. Choose a **standalone folder** for the smallest working copy. Choose **linked Markdown** when you also want to browse or edit notes. Any text editor can edit supported fields. Obsidian adds tables, galleries and backlinks.

| What you want | How to start |
| --- | --- |
| Local files and CLI only | `bin/partfold --folder ../Workshop init` |
| Local files plus item notes | `bin/partfold --folder ../Workshop init --notes` |
| Web interface over either existing folder | `node App/server.mjs --folder ../Workshop` and select **Shared folder** |
| Linked notes inside this project | Use the standard launcher. Its **Shared folder** is `Partfold/`. |
| Private practice in a single browser | Choose **My inventory** or a browser sample. |

Choose a new or empty directory for initialization. Partfold remembers the mode. To switch modes, use the [CLI transfer example](cli.md#work-without-a-server) with a new destination. Keep the original until you verify the copy. A standalone folder has no note watcher. A linked folder checks edits when opened and watches for changes while the service runs.

Both folder modes keep **Partfold.json**, **Activity.jsonl**, **Photos/** and **References/**. Keep them together. Use the app or CLI to change the inventory. Editing the two data files directly can block saves. When the service holds the folder, phones and local commands share that writer.

## Try a round trip with linked notes

1. Start Partfold. Open the private address printed by the launcher with `/index.html#example` appended. Check that the switcher says **Example folder**.
2. Open the **project root** as its own Obsidian vault. Choose **Partfold Example → Start here**. The gallery and photo links are scoped to this root. Your real shared inventory has a separate **Partfold** folder.
3. Open item `000509` in the example. Under **Notes**, write a line of your own. Change `value_eur` to `12.25` in Properties, keeping it numeric.
4. Save the note. With four boards, the estimated total goes up by €4 from an initial €11.25 per board. Select **Overview → Estimated value** to check the contribution. Close any active edit dialog first. Partfold waits while you are working on an input.
5. In Partfold, change the unit amount back to €11.25. Verify the same note in Obsidian. The line you wrote should still be there. Inspect the item timeline to see both edits.

The stock count and price may differ if you have already used the example. Each source stays separate. A ZIP restored in a browser does not attach itself to the live folder.

## Read links in notes

Write `[Supplier guide](https://example.org/guide)` or `<https://example.org/guide>` in an item note. The inspector and offline catalogue show a clickable link and its destination. Partfold preserves the original text. Inline code stays literal. For a photo or datasheet you can carry offline, attach it under **Notes → Files & links**.

## What you can edit

| In a live note | How Partfold reads it |
| --- | --- |
| `item_name`, `model`, `category`, `subcategory`, `type`, `condition` | Item identity and classification. Use a valid combination from the editor. |
| `quantity` | A whole count that includes loans, missing units and finds awaiting put-away. You cannot reduce it below that combined total. Individually tracked items have their own records. |
| `parent` | The destination location’s six-digit label, for example `"000504"`. An empty value means unplaced. Cycles are rejected. |
| `address` and `grid_size` | A short location cue and the optional display footprint. The permanent identity is the record ID. |
| `refill`, `urgent`, `minimum`, `unit` | Set a refill flag to add an existing item to the buy list. A low count alone raises a warning. |
| `purchase_eur`, `replacement_eur`, `value_eur`, `resale_eur` | Numbers **per unit** with up to two decimals. The suffix follows the inventory currency, such as `purchase_usd`. Zero is distinct from an absent value. |
| `purchase_link`, `acquired`, `resale_status`, `listing_link` | Source, date, sale stage and listing. Set the stage to `To list`, `Listed` or `Reserved`. Record a completed sale in the app. |
| `borrowed_from`, `borrowed_on`, `return_due` | Incoming loans. Keep a lender’s stock on a separate record. Record outgoing loans and returns in Partfold. |
| `title`, `status` on a project | Project name and `Active` or `Complete`. |
| Text below **Notes** | Your own text. The summary above the heading is generated. |
| `partfold_icon` | Optional symbol chosen when creating or editing a container. Auto infers the icon from the container's own name and type. Its own photo takes priority in preview cards. |
| `partfold_related`, `partfold_hidden` | Lists of saved or hidden related search phrases. They travel with the item and remain outside the agent lookup corpus. |
| `aliases`, `tags` and other extra properties | Retained with the record. Tags and aliases are searchable in the app. Plain extra fields are also carried in the ZIP. |

For a field that should appear in the app, choose **Fields & value → Add a field**, or use a typed property. Add the following lines within the existing frontmatter, keeping each property name unique.

```yaml
custom_text_Brand: Acme
custom_number_Voltage: 3.3
custom_measure_mm_Length: 150
custom_checkbox_Tested: true
custom_date_Calibrated: 2026-12-01
custom_money_Service: 14.50
custom_url_Datasheet: https://example.org/datasheet
```

The app supports up to 64 typed fields per record. Keep property values simple. Use ISO dates and ordinary YAML properties. Use Partfold for new records, label assignment, photos, attachments, order changes and check-ins. Editing an order summary by hand cannot add stock.

## Missing items

The item note keeps the usual container and displays the quantity **available** separately from loans, missing units and found units waiting for put-away. The personal last-seen clue stays in that note and your backup. Use Partfold or the CLI to mark missing, mark found and confirm put-away. You can edit other note properties during a search. Moving the usual home from a file is blocked until recovery is complete. A count here updates just the available stock. Activity preserves previous locations and the recovery steps.

## Return labels and finder pages

The shared folder and inventory backup contain your private item-to-label links. A backup can include earlier contact details in its history. **Only the separate finder ZIP is meant to leave this inventory.** Anyone with the address can read its page. A random path helps prevent guessing but cannot restrict access.

1. In **QR label → Make a return label**, enter a short, stable HTTPS base address on a separate site you control. Choose a public name and a contact route. Consider an alias. Include a short message if useful. Read the preview before confirming.
2. Save the private configuration. The QR stores only the full address, including a random folder name. The six-character reference printed next to it helps you recognize the sticker. Inside Partfold, scan the same QR or paste its full address into Search to open the record.
3. Use **Download finder ZIP** for that label. It holds a single folder containing `index.html`. The page uses the approved text, contact route and reference. No script, inventory API, private record ID, location, photo or tracking code is included. To make it live, place the extracted folder beneath your chosen base on a separate static site. Keep directory listings off. Never serve your inventory directory.
4. Test the exact printed address on an ordinary phone away from the inventory. Check the public information and contact route. Saving or editing a page in Partfold has no effect on a site until you replace the hosted copy.
5. To stop using a label, open **Data & backups → Return labels** and choose **Retire link**. Removing or selling the last unit also retires the link. Remove its folder from your site or replace the page with **Download retired page ZIP**. Check any host caches. A retired address can still identify a surviving record on the owner's device. Replacing a sticker with a new link generates a fresh address.

### Test a physical label

Start with **Save A4 test sheet**. Print at actual size, disable scaling and check the 50 mm line. Try the 54 × 26 mm label first, then the 42 × 21 mm option if offered. The [example sheet](../App/public/return-sample.html) uses a fictional destination. Use it only to check the address preview.

The SVG leaves a [four-module border](https://www.qrcode.com/en/howto/code.html), uses [level Q](https://www.qrcode.com/en/about/error_correction.html) and targets at least [four printer dots per module](https://www.qrcode.com/en/howto/cell.html) at 300 dpi. Preserve the white area and square cells. A successful digital scan checks the artwork. Test a print on a similar spare surface before attaching anything to an item. Check at an angle and after handling. Matte white vinyl is one candidate to sample. Compare [material finishes and durability](https://www.avery.com/custom-printing/resources/materials/compare-materials/) for the actual surface and conditions.

## Currency and units

**Workspace → Currency** sets the code used by the whole inventory. Existing inventories start in EUR. This is for choosing a currency up front or correcting the unit in which prices were entered. If there are amounts, review an example and confirm that the original numbers are already in the new currency. A purchase of 12.34 EUR will read 12.34 USD after that confirmation. No exchange rate is used. Totals, orders, sales, project spend, CSV headers and Markdown fields use the selected currency. Historical activity keeps the currency at the time of the event. Changing only the number format has no effect on files.

An extra property that already uses a required name blocks the change. Rename the extra property first. Partfold updates its own unmodified Bases. If you have customized a Base, keep the layout and switch its displayed columns to the new suffix yourself.

**Workspace → Units** controls how this browser shows length, mass, volume, area and temperature. Under **Advanced units**, choose overrides that stay active across presets. UK and US liquid volumes are distinct. Clear the overrides to return to defaults. Unit definitions follow the [NIST measurement tables](https://www.nist.gov/system/files/documents/2025/12/23/2026_NIST_HB133_AppendixE-20251222.pdf#page=8) and [temperature guide](https://www.nist.gov/pml/owm/si-units-temperature).

Enter a **Measurement** field in Partfold, or use `custom_measure_mm_Length: 150` in a note. Unit IDs are case sensitive. Use `mm cm m in ft yd` for length, `mg g kg oz lb` for mass, `mL L impfloz impgal usfloz usgal` for volume, `mm2 cm2 m2 in2 ft2` for area or `C F K` for temperature. The inspector also recognizes earlier numeric fields such as “Range mm”. The ≈ symbol indicates a rounded conversion. Counts, minimums, prices per unit, movement quantities and exports stay in the original units.

## Categories

Open **All items → Categories** to browse the groups in this inventory. You can rename a group, search the built-in icons, pick a color and add subcategories. The plus next to the category or subcategory in the item editor lets you create one without losing your draft. Both fields are optional. **Type** can be as specific as you like.

Use **Categories.md** to browse the same groups in Obsidian. Follow a link to an item and edit its `category`, `subcategory` and `type` properties together. Match the names shown in the index. To clear a classification, leave all three fields empty. The app regenerates the index when the inventory changes.

Manage the groups themselves in Partfold. Renaming a group updates linked records. Before deleting one in use, choose a new home for those records or explicitly clear their classification. Review the change in **Activity** if you need to reverse it.

## What lives in a linked folder

| Path inside the live folder | Purpose |
| --- | --- |
| `Start here.md`, `Guide.md` | Linked overview, gallery, open tasks and editing guide |
| `Categories.md` | Linked directory by category and subcategory, including unclassified records |
| `Inventory.base`, `Planning.base`, `Value.base` | Obsidian views. You can customize the views in place. |
| `Items/`, `Locations/`, `Projects/` | Linked record notes with supported editable properties |
| `Buying/`, `Orders/`, `Shipments/`, `Sales/` | Readable summaries of the transactions in Partfold |
| `Photos/`, `References/` | Local images, cutouts, original reference files and datasheets |
| `Partfold.json`, `Activity.jsonl` | Current state, IDs, file hashes and append-only change history. Keep these files together. |

Names and labels in filenames help you recognize a record. Partfold keeps a live filename stable when the display name changes. Leave generated names, labels and folders intact. A collection of Markdown notes alone cannot rebuild all transactions.

## Conflicts and recovery

- The service watches known files, checks again at startup and reconciles before committing. A saved change can appear after a brief delay. If the interface says **Update waiting**, finish reviewing or close the open editor.
- Open **Data & backups → Folder & sync status** to see a problem file. The last valid record stays available. Correct the invalid value, restore the original name or use the missing-note recovery action. Keep a separate copy of the handwritten text first.
- A stale write is refused. Reopen the current record and apply the intended change to that version. Use **Activity** to reverse a compatible change. History remains visible.
- One local service owns a live folder. A hidden `.partfold-writer` directory prevents a second service opening the same inventory for writing. The next launch can reclaim an abandoned marker and finish an interrupted transaction. Leave writer and pending files intact. Use the private web address for shared work. Replicated folders on different hosts have no merge protocol.
- For a full filesystem backup, stop the service and copy the whole live folder, including hidden files. Keep keys under `App/.local/` private. They are separate from the inventory. Restore a filesystem copy into the same folder structure with the service stopped and retain the prior copy until verified.

## Take a portable copy

In the extracted ZIP, open **Start here.md → Browse all locations and items in one outline**. You can also open **Outline.md** directly. Follow a container or item name to its note. The tree includes unplaced items and shows available quantities separately from units on loan. It always includes the full collection, even when you download from a filtered view.

For a shorter list, open **Atlas → Outline** in Partfold, search or fold branches, then choose **Copy Markdown**. Paste it into any editor. This copies the visible rows with their parents, quantities, units and status. Prices, item notes, borrower names and file links stay out of the clipboard. Folding, selection and searching leave the stock history unchanged.

**Download ZIP** creates a point-in-time archive. Extract the archive and open `index.html` in a browser to search it offline. You can also browse **Start here.md** in a text editor, open **the extracted folder itself** as an Obsidian vault or use the CSVs for comparison. The archive includes linked files, details, projects, open deliveries, history and the restore manifest.

Choose **Restore as a new inventory** with the original ZIP to create a separate browser library. A subsequent edit to an extracted note has no effect on the original ZIP or the active app. To move a restored copy into a new shared folder, use **Copy to empty shared folder**. Existing data blocks that operation.

### Keep your Atlas arrangement

**Outline** can be the starting view in a backup. The current location travels with it. Outline folds and the selected row are per-device preferences. They stay separate from the folded trays in Grid.

Download a ZIP from the browser whose arrangement you want to keep. It includes the saved desktop and phone tray positions, folded trays, Canvas order, label settings, card size and starting view in Atlas. A transfer through **Copy to empty shared folder** also includes that arrangement. Only saved positions travel. Panning and zooming stay local.

The CLI preserves the imported arrangement when you restore and export again. A new browser starts with those settings. A device with its own preferences keeps them. Later visual changes stay on the device until you export again. Moving stock still updates the shared inventory, and restored layouts ignore old positions for deleted containers or items that moved elsewhere.

Keep archives private. An undoable change can retain older text and images. A ZIP includes Partfold records and generated views. Keep a separate filesystem copy of your own Base layouts, ancillary notes and any unaccepted edits.
