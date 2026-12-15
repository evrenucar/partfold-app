# Partfold handbook

[Browser app](https://evrenucar.github.io/partfold-app/app/) · [Project overview](../README.md) · [Storage](folders.md) · [CLI](cli.md)

## Try the workshop

**To try offline editing across devices**, see the [private sync trial](sync.md). It uses separate sample data, ordinary Git history on each computer and owner review for competing edits and agent suggestions.

**Without installing anything**, download the [40-item example ZIP](../App/Checkpoints/Partfold-sample.zip). Extract it and open `index.html` for a searchable catalogue. The photos, CSV tables and Markdown notes work on their own. If you use Obsidian, open the folder as a vault and select **Start here**. The [smaller photo kit](../App/public/Printer-kit.zip) has six objects and four item records.

**To edit stock**, use Node.js 22 or newer. The client runs without a build step.

```sh
git clone https://github.com/evrenucar/partfold-app.git
cd partfold-app
node App/server.mjs
```

Open the address printed by the server. Append `/index.html#example` for an independent live workshop. On macOS, you can instead double-click **Start Partfold.command** to request a private Tailscale address for the Mac and phone. Keep its window open. The launcher checks its own port and leaves existing Serve routes alone.

| Try this in the example | What to look for |
| --- | --- |
| Search for `multimter`, `509` or `Printer controller` | Fuzzy text matching, exact six-digit labels and aliases |
| Open **All items → Categories** | [Choose an icon, add a subcategory](folders.md#categories) or reclassify several items together |
| Open **Atlas → Canvas** and focus the printer project box | Turn on **Labels** and **Cutouts** to compare pieces. [See the same box at two screen sizes](folders.md#keep-your-atlas-arrangement). |
| Open **Atlas → Graph**, then **Grid** | Enter a box, use the path to go up, or open several trays side by side |
| Open **[Atlas → Outline](#browse-by-location)** and search for `sensor` | See which sensors are in the drawer and which are one level deeper in the printer box. |
| Drag two of four ESP32 boards to the backpack | Check the quantity and destination. The item timeline keeps the original path. |
| Open **Buying → Board** | One breadboard has arrived. Check in the remaining one and watch the project update. |
| Select **Overview → Estimated value → Missing** | Enter a price per unit. A blank is unknown and zero is a known value. |
| Open an item and select **Minimum** beside its counts | Set **Minimum stock** and **Save fields**. A warning appears below that quantity on this record, including loans. Zero or blank disables it. Request a refill separately. |
| Open **Activity** | Inspect the stock change or reverse it after checking the preview. |

The workshop uses fictional stock, prices, people and orders. An existing sample keeps its own changes.

## Start with one drawer

Check the inventory name before recording real objects. Choose **Quick add → Whole box**, take a photo from above, name the drawer and pick its parent location. **Save only** keeps the photo for later. If the drawer already has a photo, open it and choose **Tag items**.

Choose **Save & tag items → Tag several** for a new drawer. Tap each group once, then review the pins. Type a name or model to see available stock. **Use match** plans a pin for an item already here or a move from its current location. For new stock, keep **New record**. Uncheck uncertain pins. **Review changes** shows each add, move and pin before **Confirm & save**. Undo the whole batch from **Activity → History**.

Open **Workspace → Help** or press **?** outside an editor. Ask “where do I set the minimum?” or try **Infographics**. Drag the sliders to see how a low-stock warning, partial move or delivery works. The examples cannot change your inventory. Use **First drawer → Open Whole box** to go straight to intake.

The guides run locally, even without an agent. The same [guide search](cli.md#search-the-local-guides) works from the CLI. In a live folder you can also [connect a trusted local listener](cli.md#connect-an-agent-to-help). **Ask agent** lets you review the exact question before sending. In **Places to check**, you can draft a question using the item and three suggested places, edit it and copy it without connecting anything.

## Find a part by what it does

Press **S**, type `imu`, then use **↓** and **Enter**. In the example, Partfold points to the ADXL326 in the printer project box and explains the connection. The accelerometers stay out of the IMU count. Try `sensor` for direct matches and `climate` for local word similarity.

**Save** and **Hide** remember a connection in the item's Markdown note. You can edit those phrases or reverse the change. **Workspace → Search** controls suggestions and the optional English [word vectors](search.md). Search runs on the device.

## Browse by location

Open **Atlas → Outline**. Search for `sensor`, then press **↓** and **Enter** to inspect the first match. In the example, the ADXL326 is inside box **B4**. The BME280 sits one level up, in drawer **A1**. On a wide screen, leave details open and press **↓** to compare them. The inspector keeps your current tab, including Notes or Timeline.

| Key | Action in the outline |
| --- | --- |
| ↑ / ↓ | Move through visible rows. Home and End go to the first and last. |
| ← / → | Fold or go to the parent. Expand or go to the first child. |
| ⌘ or Ctrl + ↑ / ↓ | Fold or expand the current branch in place. |
| Space / Enter | Toggle a branch or inspect the selected record. |
| Esc | Close details, then return to search. |

Tap a branch to fold it, or use its right-hand arrow for details. Follow the path above the rows to jump back up. Clearing a search restores your previous folds. **Copy Markdown** copies the visible hierarchy, including rows below the screen. A [ZIP export](folders.md#take-a-portable-copy) includes the complete linked outline.

## From request to shelf

An urgent refill goes straight to the buy list. A wish stays separate until you promote it. Compare sources, order part of a request, split an order across parcels and receive each into a specific location. **Only a check-in changes stock.**

![Eight boards split across two parcels. Five received and three outstanding.](receiving.svg)

**Projects** brings together linked stock, loans, needs, open orders and costs. **Borrowing** separates things you lent out from things you borrowed. **Resale** keeps asking estimates and actual sales separate. The dashboard counts owned stock, including loans to others. It excludes items borrowed from someone else.

## Track things that belong to someone else

Choose **Borrowing → Add borrowed item** to record something you have on loan. For something already in the inventory, choose **Mark as borrowed**. The start date stays blank until you enter one. Choose **Lend item** when someone takes your own stock. Each active loan shows how long it has been out or in your hands. Select the duration to correct dates. Partial returns keep the original start.

Use **Edit item → Purchase or acquisition date** for the day you bought, made or received something. The record's creation time and loan dates stay separate. Leave dates blank when you do not know them.

## Find a missing item

Open the item and choose **Mark missing**. For a group, enter the missing quantity. Add a short last-seen note if helpful. The item keeps its usual home, sticker and history. **Lost and found → Places to check** suggests locations based on previous moves, matching stock and projects. Each suggestion includes a reason.

Choose **Mark found** for the quantity you recovered. Confirm the saved home, choose another container or tap **Later**. Only a confirmed put-away returns those units to available stock. Missing and found units never inflate loan counts. Use **Workspace → Tools** to show the shortcut, or filter **All items** by either state.

## Make a return label

Ordinary QR labels identify records inside Partfold. For a valuable item, **QR label → Make a return label** prepares a sticker that a finder can also scan with a phone camera. Choose a public name, a short message and an email alias or contact page. Review the preview before saving. The QR contains a random HTTPS address. Partfold recognizes that address locally, even when offline.

**Save SVG** gives you the sticker. **Download finder ZIP** creates one stand-alone page to host on a separate site you control. Partfold never publishes it. Keep the full inventory ZIP private. Use [the fictional A4 sheet](../App/public/return-sample.html) to check print size and [the label guide](folders.md#return-labels-and-finder-pages) to test and retire a page.

## Set up your own inventory

| Choose in the inventory switcher | Where changes go |
| --- | --- |
| **Shared folder** | The Mac writes linked notes, history and media under `Partfold/`. Your phone and CLI can work with the same live records. |
| **My inventory** or a restored copy | This browser profile and address only. Use a ZIP to transfer it, or copy into an empty shared folder. |
| **Sample inventory** or **Photo layout demo** | Separate practice collections in this browser. |
| **Example folder** | A separate practice collection under `Partfold Example/` for testing two-way note edits and the CLI. |
| **Practice inventory** | A local scratchpad available from the example. It stays separate from **My inventory**. |

Keep the Mac running for live folders. After the first successful load, the installed web app can reopen from its cache. A disconnected live folder waits for the Mac and reconnects automatically. Existing browser inventories remain separate. Only the initial read retries automatically. A failed edit requires checking the current record before trying again.

New personal inventories start with a short sidebar. In **Workspace**, choose which views to show, try **Show all** or return to **Essentials**. Hiding a shortcut keeps the data. **Display** controls appearance, accent and spacing. **Currency** sets one denomination for the inventory. EUR is the default. Review existing amounts before changing it. Partfold keeps the numbers and never uses an exchange rate. Each browser can choose its own decimal separator and symbol position.

**Units** switches between metric and imperial. Choose **Advanced units** to mix systems. Use **Fields & value → Add a field → Measurement** to enter a value and its unit. The inspector shows the preferred unit alongside the original. Markdown and backups keep exactly what you entered. [Read about units and currency](folders.md#currency-and-units).

## Keep your data readable

Partfold works without Obsidian. A standalone folder holds `Partfold.json`, `Activity.jsonl`, photos and reference files. Partfold manages the two data files. For direct editing in any text editor, use a folder with linked Markdown. The standard launcher includes these notes by default.

Open **Partfold → Start here.md** to browse the notes. In Obsidian, opening the project root also gives you tables and galleries. Edit a supported property or type below **Notes**. Partfold checks the file and records accepted changes in history. A malformed note is left in place for review. The [folder guide](folders.md) explains what is editable and how to recover from a warning.

**Data & backups → Download ZIP** includes linked Markdown, Bases, a searchable offline page, CSVs, photos, attachments, [Atlas settings](folders.md#keep-your-atlas-arrangement) and restore data with history. Use **Restore as a new inventory** to test a backup without replacing your original. Keep backups private and outside the checkout.

## No window required

Create a separate inventory with the CLI alone. From the repository root, choose a new or empty directory. Each command opens the folder, checks the change and releases the folder on exit.

```sh
bin/partfold --folder ../Workshop init
bin/partfold --folder ../Workshop box Backpack
bin/partfold --folder ../Workshop add "LiPo pack" 8
bin/partfold --folder ../Workshop move 2 1 4
bin/partfold --folder ../Workshop lookup LiPo
```

This leaves four packs in the backpack and four unplaced. Choose `init --notes` when creating a folder if you want linked Markdown too. Run `node App/server.mjs --folder ../Workshop` to open that same inventory in the web interface. While the service holds the folder, omit `--folder` in the CLI so requests reach the active writer.

With the standard launcher running, try these read-only commands in the example.

```sh
bin/partfold --example --pretty lookup 509
bin/partfold --example --pretty project "Pocket label printer"
bin/partfold --example --pretty values estimate
bin/partfold --agent contract
```

The [operator CLI](cli.md) uses the same inventory rules as the web app. The scoped agent interface offers lookup and a queue of proposed changes. A person reviews suggestions before they change inventory. The [runtime plan](runtime.md) describes the path to a Rust core and a possible Tauri desktop client.

## Current limits

- Live access requires the Mac and Partfold service to be running. Browser inventories can work offline after their assets are cached. There is no automatic merging between independent copies.
- Tracking numbers, links and shipment states are entered manually. Nothing places orders, contacts carriers, posts listings or sends messages.
- Counts use whole units. A unit such as grams or millimeters describes the number. Prices are per unit in the inventory’s selected currency. Grid footprints indicate relative size and cannot establish physical fit.
- Manual intake, QR scanning and photo marking work without a language model. Optional local image assistance can send a selected photo to the Partfold Mac. Review suggestions before saving.

## Development

```sh
node --test App/*.test.mjs
node App/check-live.mjs
node App/benchmark.mjs --compare 40 400 1000
node App/build-sample.mjs
```

Tests and benchmarks use disposable libraries. The live check starts a separate loopback service and exercises the CLI, note edits, split receipts, agent review, backup and restart. The last command rewrites the two bundled demo archives. Personal inventories, workspace notes, service keys and caches are excluded from Git.

| Area | Start here |
| --- | --- |
| Operator interface and transactions | [Commands](../App/core/runtime.mjs) · [Validation and reversal](../App/core/transactions.mjs) |
| Stock and purchasing | [Stock](../App/core/stock.mjs) · [Supply](../App/core/supply.mjs) · [Reports](../App/core/insights.mjs) |
| Live notes and storage | [Folder writer](../App/folder.mjs) · [Optional notes](../App/vault.mjs) · [Markdown edits](../App/vault-notes.mjs) · [Backups](../App/portable/bundle.mjs) |
| Interface | [Atlas](../App/public/atlas.mjs) · [Buying](../App/public/planning-ui.mjs) · [Dashboard](../App/public/views.mjs) |
| Local services | [Server](../App/server.mjs) · [Private preview](../App/tailnet.mjs) · [Licenses](../App/public/LICENSES.txt) |
