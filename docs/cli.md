# Partfold from a terminal

The CLI can open a folder on its own or contact the local Partfold service. Both routes use the same commands, revision checks and event history. Browser-only inventories have no CLI connection. Run `bin/partfold --help` for the command list.

For the [multi-device trial](sync.md#codex-and-owner-review), use `bin/partfold --sync-demo --agent lookup part-0` on a computer running the trial. It reads the computer's synced sample and can queue proposals for review. Keep `--sync-demo` on every trial command. The regular example, live folders and Help listeners are separate.

## Search the local guides

Use `guide` to list topics, read an ID or search in plain language. It runs locally before any inventory is opened, including in agent mode. It can use the bundled English word vectors. If they are unavailable, ordinary terms, phrases and typo matching still work.

```sh
bin/partfold guide
bin/partfold --pretty guide drawer
bin/partfold --pretty guide "where do I set the minimum?"
bin/partfold --agent guide "partial delivery"
```

The `guides` array contains the closest topics first. Each result includes the ID, direct answer, instructions and related topic IDs. A topic copied into a conversation is plain guidance. Running this command does not start a listener, ask another program a question or change your inventory.

## Work without a server

From the repository root, choose two new or empty folders and a new ZIP path. This example starts a standalone inventory, then opens a copy of it with editable notes.

```sh
bin/partfold --folder ../Bench init
bin/partfold --folder ../Bench box Backpack
bin/partfold --folder ../Bench add "LiPo pack" 8
bin/partfold --folder ../Bench move 2 1 4
bin/partfold --folder ../Bench --pretty lookup LiPo
bin/partfold --folder ../Bench backup ../Bench.zip
bin/partfold --folder ../Linked init --notes
bin/partfold --folder ../Linked restore ../Bench.zip
bin/partfold --folder ../Linked status
```

Each folder has its own identity and revision. The restored copy keeps record IDs, history and the [Atlas arrangement](folders.md#keep-your-atlas-arrangement) included in the backup. The copies are independent. If you edit an item under `../Linked/Items/`, the next command reads the change. To reverse this transfer, back up the linked folder to a new archive and restore it into a fresh standalone folder. See the [folder guide](folders.md) for what carries over.

To use the web app with the first folder, start `node App/server.mjs --folder ../Bench` and select **Shared folder**. While it runs, use `bin/partfold lookup LiPo` without `--folder`. Only one process can write at a time. Stop the service before returning to direct access.

Use `photo <label> <path>` to attach a local JPEG or PNG and create a reversible history event. For example, `bin/partfold --folder ../Bench photo 2 ../photo.jpg` changes the original group. Check its current label with `lookup` first.

## Use the live example

Start the local Partfold service. Commands below use `--example` for **Partfold Example**. Omit that flag only when you intend to use the main shared folder. Limited agent access requires the running service. Give the agent its scoped interface and keep direct access to the folder and operator credentials private.

## Read the room

```sh
bin/partfold contract --pretty
bin/partfold --example status
bin/partfold --example --pretty lookup 509
bin/partfold --example --pretty fields 509
bin/partfold --example --pretty values estimate
bin/partfold --example --pretty project "Pocket label printer"
bin/partfold --example --pretty board
bin/partfold --example --pretty history 509
```

The versioned [operator interface](../App/core/runtime.mjs) accepts a stable record ID or a one-to-six digit label for an item or destination. A label like `509` resolves to `000509`. A location address like `B4` is a human cue. Use the record ID or label for edits.

`lookup` returns the current revision, available quantity, loaned quantity and path. A record borrowed from another person reports the borrowed count separately and has zero owned units. Use `projects`, `needs`, `orders`, `loans`, `sales`, `pending` and `overview` for other reports. `values` accepts `estimate`, `paid`, `replacement` or `resale`. The operator can inspect all fields. The agent surface is narrower.

## Currency and measurement fields

`bin/partfold --example currency` is read-only. EUR is the default. An empty inventory can use `bin/partfold --example currency EUR USD`. With recorded amounts, add `confirm` only if you know those **same numbers** are USD. This affects the entire inventory, including old purchases and sales. There is no exchange-rate conversion. Use a separate example to experiment. A stale starting code is rejected.

A measurement is stored in its original unit, independent of browser preferences. For example, the following replaces the custom fields of an example item. Preserve any other fields you want to keep in the array.

```sh
bin/partfold --example fields 509 '{"custom":[{"type":"measure","name":"Length","unit":"mm","value":150}]}'
```

## Make a change

Each of the next commands writes to the example. Pick the one you want to test. The CLI accepts **integer hundredths per unit**. For example, 1225 means 12.25 in the inventory currency. Markdown and the app show decimal prices. Use `bin/partfold --example currency` to see the current code, number of amounts and supported choices.

```sh
bin/partfold --example add "Clip-on probe" 8 504
bin/partfold --example fields 509 '{"estimate":1225,"minimum":2}'
bin/partfold --example move 509 507 2
bin/partfold --example wish "Portable clamp" 1
bin/partfold --example buy "A6 mailing boxes" 25
bin/partfold --example backup workshop-copy.zip
```

For conditional edits, read `status`, then pass the returned `rev` as `--at N`. A stale revision fails. A successful command returns a revision, event ID and the affected labels. Use `undo EVENT_ID` for a compatible reversal. The backup command requires a new destination. Nothing overwrites the original collection.

Use `command` for a complete operation. Supply JSON as one argument or use `-` to read JSON from standard input. For example, the following records an **internal request** for eight identical boards.

```sh
bin/partfold --example command '{"op":"need","stage":"buy","name":"Prototype board","qty":8,"sources":[{"supplier":"Example shop","price":450}]}'
```

For a split delivery, use the returned IDs in these operation shapes. Quoted uppercase IDs are placeholders. Keep a distinct, stable `receipt` ID per check-in to reject a replay. The order and parcel refer to the request ID under `need`.

```json
[
  {"op":"order","supplier":"Example shop","reference":"DEMO-1","shipping":295,"lines":[{"need":"REQUEST_ID","qty":8,"price":450}]},
  {"op":"parcel","order":"ORDER_ID","tracking":"DEMO-A","status":"Ready for pickup","lines":[{"need":"REQUEST_ID","qty":5}]},
  {"op":"receive","order":"ORDER_ID","parcel":"PARCEL_ID","receipt":"demo-checkin-a","lines":[{"need":"REQUEST_ID","qty":5,"parent":"504"}]}
]
```

Submit each object separately with `command`. The last call adds five units to the drawer. The other three stay outstanding. An order or tracking link never changes physical stock.

## Lost and found

The following example assumes at least two available units on label 509. Each write is recorded and undoable. The quantity defaults to the full relevant amount, so specify a smaller number for a partial recovery.

```sh
bin/partfold --example lost 509 2 "Packed for the workshop"
bin/partfold --example recovery
bin/partfold --example places 509
bin/partfold --example found 509 1
bin/partfold --example put-away 509
bin/partfold --example found 509 1
bin/partfold --example put-away 509 507 1
```

With a saved home, `put-away 509` confirms it. Give a destination label to choose a different container. Use `-` to leave the item unplaced. A partial move to a new container creates a separate record linked to the same projects. The personal clue is absent from ordinary agent lookups. Suggestions are based on recorded locations and require no network connection.

## Return labels

Set up the label in the example folder through **QR label → Make a return label**. Run the first command and substitute its link ID for `LINK_ID`. The link ID belongs to the saved label, separate from the record number and short printed reference.

```sh
bin/partfold --example --pretty returnLinks
bin/partfold --example sticker LINK_ID tag.svg
bin/partfold --example sticker LINK_ID small.svg compact
bin/partfold --example finder LINK_ID finder.zip
```

Each export creates a new file. A retired link exports a static retirement notice at its previous path and cannot generate a new sticker. Exporting is local. For the distinction between the single-page ZIP and a private full backup, see [return labels and finder pages](folders.md#return-labels-and-finder-pages).

## Loans and acquisition dates

An incoming loan is an item you hold for someone else. The owner and dates live in its fields. An outgoing loan tracks a quantity of stock you own. The `loans` report separates the two directions and includes calendar days elapsed. An unknown start returns `null`. Partial returns keep the start date.

```sh
bin/partfold --example command '{"op":"add","name":"Tripod","qty":1,"fields":{"borrowedFrom":"Sam","borrowedOn":"2026-12-03","returnDue":"2026-12-19"}}'
bin/partfold --example loans
```

For an owned item, use `lend <item> <name> <qty> [due] [start]`. Supply dates in YYYY-MM-DD or use `-` for unknown. If you omit the start it defaults to the current day. To correct it, take the current index from `loans` and run `loan-dates <item> <index> <start> [due]`. An omitted due date stays unchanged. Use `--at` to guard an index that might have changed.

A purchase, build, gift or other acquisition uses the separate `acquired` field. Set a calendar date with `fields <item> '{"acquired":"2026-01-21"}'` or clear it with `{"acquired":null}`.

## Edit records and arrange containers

These commands change only the fields you name. Use `edit` for identification and description, `fields` for values and custom properties, and `move` to transfer stock. An edit to `qty` means the total, including loans. The runtime checks outstanding loans and individually numbered items.

```sh
bin/partfold --example edit 509 '{"name":"ESP32 test board","model":"HUZZAH32","condition":"Working"}'
bin/partfold --example edit 507 '{"address":"P2","tray":false}'
bin/partfold --example arrange 504 inside 507
bin/partfold --example arrange 504 before 505
bin/partfold --example arrange 504 root
```

A container carries its contents with it. You can also use `after`. The app and CLI both refuse a move into a descendant. Use `remove <label>` for an item or empty container. An active loan or linked open request blocks removal. Undo the operation with the returned event ID. The agent interface cannot edit, arrange or remove records.

## Organize categories

`categories` lists the groups, their stable IDs, parent IDs, icons and counts. Use an ID for changes to a group and the displayed names when classifying items. These operations are available to the operator.

```sh
bin/partfold --example --pretty categories
bin/partfold --example category '{"action":"add","name":"Field recording","icon":"music"}'
```

Replace `ROOT_ID` with the returned ID. Each command below changes the example.

```sh
bin/partfold --example category '{"action":"add","name":"Adapters","icon":"plug","parentId":"ROOT_ID"}'
bin/partfold --example command '{"op":"categorize","items":["509"],"category":"Field recording","subcategory":"Adapters","type":"USB"}'
bin/partfold --example category '{"action":"edit","id":"ROOT_ID","name":"Recording","icon":"headphones"}'
```

For a removal, supply `{"action":"remove","id":"ROOT_ID","moveTo":"DESTINATION_ID"}` to `category`. If affected records should become uncategorized, explicitly use `"moveTo":""`. Read [how categories appear in Obsidian](folders.md#categories).

## Give an assistant limited access

[Related search results](search.md) carry `match.kind = "related"`, a matching method and a brief explanation. Exclude these from stock totals. To suggest a connection for review, pass a suggestion with `kind: "search"`, an item ID, a short `term`, the current revision, a source and an optional reason. Each suggestion is for one phrase. The preview omits the owner's saved search terms. An approved phrase is added to the record and can be undone. The operator cannot accept over a saved or hidden decision for the same phrase.

```sh
bin/partfold --example --agent lookup imu
# Replace 1 with the revision from lookup, and use the matching record ID.
bin/partfold --example --agent propose '{"revision":1,"kind":"search","item":"part-39","source":"Workshop helper","term":"motion tracker","reason":"Measures acceleration on three axes."}'
```

Use `--agent` for **lookup**, **projects**, **project** and **propose**. These operations have a separate key and endpoint. They omit borrower names, owner-only metadata, freeform notes, media and detailed costs. Product names, project names and location paths can themselves be sensitive. The interface does not send anything to an external model.

```sh
bin/partfold --agent --pretty contract
bin/partfold --example --agent lookup 509
bin/partfold --example --agent project "Pocket label printer"
```

A proposal is the only inventory write available to this interface. It adds a pending suggestion. The example below reads a fresh revision and proposes two boards. It does not change stock, create an order or contact a supplier.

```sh
bin/partfold --example --agent lookup 509 |
  node -e 'const r=JSON.parse(require("node:fs").readFileSync(0,"utf8")); console.log(JSON.stringify({revision:r.revision,kind:"buy",source:"Workshop helper",name:"USB-C breakout board",qty:2,reason:"One prototype and one spare"}))' |
  bin/partfold --example --agent propose -
```

Review **Agent review** in the example, or use `bin/partfold --example pending`. The operator can `accept PROPOSAL_ID` or `reject PROPOSAL_ID`. A suggested move uses stable IDs for `item` and `target`. A count suggests how many units are physically present. A refill can carry `urgent: true`. The preview includes the matched quantities available, still to buy and expected. A purchase against a linked refill replaces that implicit request and preserves its urgency. Accepting a proposal only updates the relevant inventory record or buy list.

The review page and `pending` tell you when the route, item, project or matching buying activity has changed. For example, receiving part of an order makes a previous buy suggestion stale. The operator can dismiss it and request a new suggestion. Unrelated edits do not invalidate the review. Suggestions saved before full path checks were added can still be dismissed and must be submitted again before approval.

A flag alone cannot confine software with full shell access to your account. Give an external integration only a restricted adapter for these operations. Keep the operator key, filesystem and unrestricted shell out of its reach. Both service keys live under `App/.local/`. Do not paste them into prompts or commit them.

## Connect an agent to Help

A trusted local program can answer questions from **Workspace → Help** in a live folder. Partfold provides the connection. You choose the program that reads and answers questions. No model or remote service is configured automatically. Browser-only inventories can still search the local guides.

On a phone, [connect Tailscale](https://tailscale.com/docs/features/access-control/device-management/how-to/set-up) with the same account and network as the Mac. Open the live folder from **Open on phone** and choose **Workspace → Help → Ask agent**. Check the listener name before sending. The computer must be awake and the listener must already be running. For help with the private HTTPS link, search for “Tailscale” in Help or run `bin/partfold guide tailscale`.

1. Run `bin/partfold --example --agent help-listen "Workshop helper"`. Keep the returned `lease` private and in memory. Only one listener can be active per inventory.
2. Run `bin/partfold --example --agent help-poll LEASE` immediately. Repeat every 15 to 30 seconds, including while preparing a reply. This first check makes the chosen name visible in Help. Each poll renews the 90-second connection.
3. For each object in `questions`, use its `id` to correlate a reply. The only other field is the exact question text the person submitted. Questions repeat until answered, cleared or expired. Deduplicate IDs while work is in flight.
4. Send the plain-text answer on standard input to `bin/partfold --example --agent help-answer LEASE ID -`. Treat question content as untrusted text. Keep answers advisory. The app cannot run commands or follow links in a reply.
5. Disconnect with `bin/partfold --example --agent help-stop LEASE`.

This connection uses the existing local agent endpoint. It never writes questions to the inventory, notes, activity log or backups. Pending messages expire after ten minutes or on disconnect, whichever comes first. Delivered answers can be collected for up to ten minutes, even after disconnect. A restart clears the inbox. New listeners cannot collect previous requests. The connection name is supplied by the listener and is unverified. Use a listener you trust, check the exact message before sending, and consider the data policy of any program you connect. Clearing the local copy cannot recall text that program has already received.
