# Try Partfold on three devices

Use fictional inventory. The sync trial has its own sample, browser database, private address, computer files and Git history. Starting it leaves personal inventories and the regular example folder alone.

## Open on a phone

1. On a Mac with Node.js 22 or later, Git and [Tailscale](https://tailscale.com/download), open Terminal in the Partfold folder and run the command below. Keep that window open.
2. Connect the phone to Tailscale under the same user account as the Mac. Open the private HTTPS link printed by the launcher or select **Sync trial → Open on phone** and scan the QR code. No Partfold account is needed.
3. You can add the page to the Home Screen. Open it from the icon while online and tap **Trial**. Wait for **Ready to reopen offline** and a successful sync before disconnecting. Keep using that same link and browser or installed copy.

```sh
./Start\ Partfold.command --sync-demo
```

The trial uses [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) on port 14444. Serve uses private HTTPS and needs HTTPS enabled for the tailnet. The launcher checks the signed-in user and preserves other routes. Use user-owned devices because [tagged devices lack the required user identity](https://tailscale.com/docs/features/tailscale-serve#identity-headers). Leave public Funnel off. The regular Partfold app still uses port 14443.

**Check the label.** A trial page says **Sync trial**, **Trial**, **Review** or **Paused**. A regular **Shared folder** or **Example folder** still has one computer writer. Each browser profile and each origin has its own storage. Opening a different computer's link on the phone starts a different local copy.

## Link the laptop and desktop

A second browser using the first link can already edit offline. To sync while the first computer sleeps, give the second computer its own running copy too.

1. Put a fresh copy of the same application version on each computer. Copy only application files. Each installation generates its own identity and local Git repository. Keep `App/.local`, private keys and live folders out of the copy.
2. Start the trial on each computer once. Take note of the two private links ending in `:14444/sync`.
3. Stop only the trial launchers with Control-C. Start each again with the **other** computer’s link. Replace the sample names below. Include the peer option each time you launch the paired trial.
4. While the first computer is reachable, reopen the phone’s original link. Check that **Computers on Tailscale** lists both computers. Once both show **Connected**, the phone can reach either directly. The computers also exchange changes with each other while their launchers run.

On the laptop, use the desktop link.

```sh
./Start\ Partfold.command --sync-demo --peer https://desktop.example.ts.net:14444/sync
```

On the desktop, use the laptop link.

```sh
./Start\ Partfold.command --sync-demo --peer https://laptop.example.ts.net:14444/sync
```

The configured links belong to that running session. To remove a link, relaunch both computers without it and reopen the original phone link while online. Previously synced data stays on those devices.

## Prove that it works

| Try this with the sample | What to check |
| --- | --- |
| Disconnect the phone, add an item called “Optical alignment gauge” with a photo, close the app and reopen it offline. | The item and photo are present. **Trial** shows the last sync and changes awaiting confirmation. |
| Put the laptop to sleep. With the phone still offline, edit an item’s notes there. On the desktop move the same item to another box. Reconnect the phone. | The note and move both survive. Wake the laptop and confirm both edits arrive there too. |
| Start with a single available unit on every device. Pause sync on two devices, lend it to different people, then resume both. | The disputed unit becomes unavailable. **Trial → Review changes** shows both claims. Choose one and verify that every copy agrees. |
| Enter a purchase price offline on one device. On another, change the inventory currency before reconnecting. | Review shows the price in its original currency. Keeping the price leaves the original currency in place. Keeping the currency change declines that price. Partfold does no currency conversion. |
| Run a laptop lookup and send a proposal for the phone-created item. | The current count stays unchanged until the owner accepts the proposal. |
| Sync a pending Codex buying suggestion to two devices. Pause both. Approve two units on one and manually request three of the same item on the other. Resume sync. | Compare both quantities in **Review changes**. Keeping the manual request leaves three units on the buy list. The old suggestion is stale. Ask Codex for a fresh suggestion if needed. |

Editing works with all computers asleep. The browser syncs while visible, on opening or reconnecting, and after a save. Background delivery while a phone is locked is not guaranteed. **Pause sync** affects the whole browser profile at that origin. **Sync now** requests an immediate check. Finish or close an editor to see waiting remote changes.

An unsent change exists only in that browser’s storage. Clearing site data, removing an installed copy or losing the device can lose it. Keep another copy synced. A regular ZIP contains the accepted inventory and activity. Resolve conflicts first because the ZIP format cannot represent stock holds.

## Codex and owner review

Run these commands from the computer that Codex can use. The launcher must be running. A remote edit becomes visible to the CLI once that computer has received it.

```sh
bin/partfold --sync-demo status
bin/partfold --sync-demo --agent lookup "Optical alignment gauge"
bin/partfold --sync-demo --agent projects
```

For a suggestion, replace the revision and item ID with values from the latest lookup. The example uses a sample board. The command returns a preview and queues the change for **Agent review**.

```sh
bin/partfold --sync-demo --agent lookup part-0
bin/partfold --sync-demo --agent propose '{"revision":0,"source":"Codex","kind":"count","item":"part-0","qty":3,"reason":"Sample recount"}'
```

The scoped CLI can look up stock and projects and propose changes. It cannot approve them. A disputed item has `heldForReview: true` and zero available. The owner can review on any synced copy, even offline, and the decision travels with the next sync. A stale proposal requires a fresh lookup. This workflow needs no Ollama model. There is no remote agent session, wake command or MCP server in this trial.

## Files and ordinary Git

Each computer maintains `App/.local/sync-trial/history/`. Use the files to inspect inventory. Make changes through the app or CLI so that Partfold can validate stock, retain identities and reconcile other copies.

```sh
git -C App/.local/sync-trial/history log --oneline -12
git -C App/.local/sync-trial/history show HEAD:Inventory.json
bin/partfold --sync-demo history
bin/partfold --sync-demo backup trial-backup.zip
```

- **Inventory.json** contains the current projection, device progress and review groups. During review, use Partfold’s available quantity because the last agreed quantity can include held stock.
- **Changes/** retains each original edit and review decision. **Media/** stores original files by content hash. Earlier commits can retain declined or removed information. Keep the repository private.
- A computer commits each local write or received batch using ordinary Git. The same edits can arrive in different batches, so commit IDs can differ. The devices compare operation IDs and per-device history before transferring missing changes. Stock decisions use Partfold’s validation rules.
- To reverse an eligible applied change, inspect `history` and use `bin/partfold --sync-demo undo EVENT_ID`. A reversal creates another change. Avoid checking out an old commit or editing the generated files in place. If a Git save is interrupted, restart the trial to read the last durable commit. The writer preserves an unmatched working snapshot separately for inspection.

## Repeat the engineering checks

Run these from the source checkout. The end-to-end checks use throwaway folders and loopback ports. They leave the installed trial alone.

```sh
node --test --test-reporter=dot App/*.test.mjs
node App/check-sync.mjs
node App/check-live.mjs
```

The prototype trusts the owner’s devices. Its working history grows over time. Real inventory migration, automatic startup at login, multi-user access, native phone storage and MCP integration remain separate work.
