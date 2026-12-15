# Find parts by name, function and association

Try these searches in the 40-item workshop.

| Query | What to expect |
| --- | --- |
| `548`, `ADXL326` or `accelerometer` | Direct matches, including the board in the printer project box |
| `sensor` | Direct matches for the board and other sensors |
| `imu` or `inertial measurement unit` | The board appears under Related parts. Only complete matching inventory records contribute to the IMU stock total. |
| `climate` | Word similarity suggests temperature and humidity sensors. |
| `multimter` | Typo matching still finds multimeters. |

Use **S** from an idle view, **/** or **⌘/Ctrl K** to focus search. Press **↓** to select a result, **↑** to move back and **Enter** to inspect it. Filters apply to both groups. The separate resale and borrowing pickers find eligible records by name, model, item ID and sticker number.

In card view, **↓** from the search field focuses the first result. Move left and right within a row, or up and down between rows. At a short last row the nearest card is selected. Press **↑** from the first row or **Esc** on a card to get back to the search field. Left and right move the text cursor there.

## Why this result?

Direct search indexes names, sticker numbers, paths, models and categories. In the app, notes, labels, tags, aliases and other item details are also searchable. A small [function list](../App/core/part-terms.mjs) connects some part numbers to verified functions. The [ADXL326](https://www.analog.com/en/products/adxl326.html) is a three-axis accelerometer. It measures one component of motion captured by a [complete IMU](https://www.analog.com/en/product-category/inertial-measurement-units.html). This distinction matters when checking what is available.

**Related parts** can include explicit links, saved connections and similar words. **Save** records the connection for this item. **Hide** suppresses it for this search phrase. Both edits have history and undo. Use **Edit item → Related searches** to review them later. A direct name or sticker match always remains visible. Searching alone never writes an inventory event.

**Workspace → Search** lets each browser turn off word similarity or the entire related group. A first pass uses names and known functions immediately. With word similarity enabled, the browser loads a local data file after the first render. It can reuse the file offline. The optional model compares English words in names, models, types and saved phrases when ordinary search comes up empty. It can miss relevant parts or suggest unrelated ones. These are associations, never a compatibility guarantee. There is no model API call, automatic price estimation or background training.

## Files and agents

The item note stores `partfold_related` and `partfold_hidden` as ordinary YAML lists. Both survive a ZIP round trip. The standalone HTML reader includes the explicit associations, aliases, tags and known functions. It omits the model to keep each export small. Open the ZIP in Partfold to run the full search again.

[CLI lookup](cli.md) uses the same public functions and optional word model. Related rows carry `match.kind = "related"`. Keep them out of totals. The restricted corpus excludes notes, personal search decisions, extra properties and borrower names. A `search` proposal can add a phrase only after operator review.

## Rebuilding the optional model

A checkout includes [the packed data](../App/core/potion.bin). No build step or external service is needed to search. The source is MinishLab's MIT-licensed [Potion Base 2M](https://huggingface.co/minishlab/potion-base-2M/tree/389b9f64be5aa4ae7a6bc6fe95ef20ce485ae5da), distilled from BGE Base English v1.5. See the [license and credit](../App/public/LICENSES.txt).

To reproduce the file, put `model.safetensors` and `tokenizer.json` from that revision in one directory and run these commands from the repository root.

```sh
node App/build-search.mjs /path/to/pinned-potion-files
node --test App/search.test.mjs
```

The builder verifies both SHA-256 digests, retains 26,503 English WordPiece tokens and quantizes each 64-dimensional row to four bits per component with one floating point scale. The resulting 1,159,829-byte file contains data only. On the pinned weights, mean cosine similarity against the uncompressed rows is 0.99406. That figure measures compression fidelity. Retrieval quality is evaluated separately. Change a rule or threshold together with positive and negative examples in the search tests.
