# Canvas Tools for Etch

[![Version](https://img.shields.io/badge/version-0.15.1-blue.svg)](#installation)
[![WordPress](https://img.shields.io/badge/WordPress-6.6%2B-21759b.svg)](https://wordpress.org/)
[![PHP](https://img.shields.io/badge/PHP-8.1%2B-777bb4.svg)](https://www.php.net/)
[![License](https://img.shields.io/badge/license-GPL--3.0--or--later-green.svg)](LICENSE)

**Client-friendly visual editing for [Etch](https://etchwp.com/) inside the WordPress block editor — and Gutenberg paragraph editing inside Etch.**

Canvas Tools bridges the gap between developers building in Etch and clients editing content in Gutenberg. Editors can update component text, swap images, format copy safely, and curate loop entries right on the Gutenberg canvas—while developers' layouts, queries, CSS, and Etch's front-end rendering stay protected.

---

## Why Canvas Tools?

Etch's Gutenberg passthrough blocks are great for keeping front-end markup clean, but clients often hit friction when editing real sites:

- **Components** are hard to edit inline or locate on the canvas.
- **Loops** expose raw query parameters or require hunting through WordPress admin lists.
- **Images & banners** lack a one-click Media Library picker and can suffer from Gutenberg positioning overrides.
- **Formatted text** in component fields either strips formatting or risks unsafe HTML.
- **Gutenberg blocks** inside Etch lack rich previews and inline paragraph editing.

Canvas Tools solves these workflows natively using WordPress's own editor APIs, permissions, and security primitives—adding **no database tables**, **no front-end scripts**, and **no front-end stylesheets**.

---

## Key Features

### 1. Context-Aware Section & Component Editing
- **Edit section toolbar** — Select any section, container, or repeated card in Gutenberg to reveal a contextual **Edit section** button showing only the components and loops inside that selection.
- **Etch content sidebar** — Browse all editable components, loops, and post fields on the page; selecting an item scrolls its first visible block into view.
- **Inline & modal editing** — Click directly bound text on the canvas or open **Edit content** for groups, numbers, toggles, dropdowns, URLs, and media.
- **Smart dropdown detection** — Etch option lists render as selects, and two-choice labels (e.g., `Layout (vertical or horizontal)`, `Theme (light or dark)`) automatically upgrade to dropdowns while preserving the original saved values.
- **Button link picker** — Search published pages, posts, and custom post types (even those without REST exposure), enter custom paths/anchors, or paste external URLs with a **New tab** toggle (`noopener` applied automatically).

### 2. One-Click Image Replacement & Banner Layout Fidelity
- **Change image button** — Select a standalone Etch image or component background and click **Change image** in the block toolbar (or inside **Edit content**) to open the WordPress Media Library.
- **Smart alt text** — Copies Media Library alternative text into dedicated plain alt fields while preserving intentionally empty, shared, or connected descriptions.
- **Protected dynamic images** — Profile portraits, loop images, ACF/Meta Box images, and custom `<picture>` sources stay connected to their source fields.
- **Accurate banner positioning** — Gives theme image positioning precedence over Gutenberg's default `position: relative` block rule so background banners render at their true height with text and buttons layered cleanly on top.
- **No placeholders in empty elements** — Empty Etch elements such as dots, rules, dividers and overlays no longer show WordPress 7.2's **Type / to choose a block** placeholder, which stretched pills and lines. Slots stay open for new content.
- **Text colours match the page** — Site rules for `span` elements, such as a highlighted word in a heading, no longer reach the wrappers Gutenberg puts around Etch text.
- **AutomaticCSS order matches the front end** — Inside Etch blocks, the AutomaticCSS editor styles sit in a cascade layer, as they do on the front end. Etch styles such as `.card__btn--primary` now win over AutomaticCSS rules such as `[class*="btn--"]`. Core blocks keep their usual AutomaticCSS editor styling.
- **Selection keeps the layout still** — The block appender stays out of the layout when site CSS positions every child of an element. Selected and hovered table rows draw their outline without adding a column.

### 3. Visual & Safe HTML Editor for Component Text
- **Two editing modes** — Switch between **Visual** (WordPress native `RichText` with bold, italic, strikethrough, inline code, superscript, subscript, line breaks, and links) and **HTML** (direct inline markup editing).
- **Security-first design**:
  - Strictly limited allowlist: `strong`, `em`, `s`, `code`, `sub`, `sup`, `br`, and validated `a[href]` (HTTP/HTTPS, mailto, tel, paths, fragments, queries).
  - Scripts, iframes, inline styles, event handlers, embeds, shortcodes, and Etch expressions are rejected.
  - Visual paste strips external formatting to plain text.
  - Invalid HTML disables **Apply changes** until fixed or discarded.
  - Server-side rendering validates component context and filters output through WordPress `wp_kses()`.
  - Works with restricted WordPress Editor accounts without requiring `unfiltered_html`.

### 4. Protected Loops & Curated Item Selection
- **Two loop modes**:
  - **Automatic (default)** — Follows the developer's original query, taxonomy filter, ordering, and display limit.
  - **Choose entries / Choose people** — Lets editors reorder, remove, or add eligible entries for a single loop instance without altering the underlying query, group membership, or template.
- **Per-entry profile editing** — View the actual items (with portraits) inside the loop dialog and jump directly to **Edit profile** in a new tab.
- **Editor guidance ("Where to edit each field")** — Card dialogs explain in plain WordPress terms where each bound field lives (e.g., *Person's title*, *Person Details → Short Biography*, *Featured image*, *Media Library → Alternative Text*) by inspecting registered ACF and Meta Box labels, with technical `{item.*}` expressions tucked under **Show field references**.
- **Loop details** shows the post type, group filter, automatic order and display limit. The count above the list distinguishes the number shown, the number in the group and the total published for the post type.

#### Why are only three people showing?

If **People → Earlier Board** shows **3 in Earlier Board** and **13 published in People**, the other ten profiles belong outside the automatic group. Increasing the display limit would still show three.

- To include one of them **in this section only**, click **Browse all People**, search by name, check the group below the name and click **Add**. Review the order, click **Apply changes**, then save the page. Other sections keep their original lists. A custom list requires adding future entries manually. Choose **Restore automatic list** to follow the developer's query again.
- To make someone **a member of the group everywhere**, open **Edit profile** and update **People Groups** in WordPress. This can affect other lists. Refresh the page editor after saving any pending edits.
- If the group has more members than the display limit, remove an entry from the custom list to make space. Removing it from the list leaves the profile intact.

Custom selection supports saved single-group queries with a supported sort order, up to 100 published group members and access to edit the whole group. The directory is available to editors who can publish and edit other authors' entries of the same post type. It lists editable published entries without passwords, ten at a time. The published total can include entries you cannot choose. Custom lists respect the developer's limit and allow at most 100 entries.

The plugin checks each selection again when applying changes. Each addition from outside the group carries a server signature tied to the page, preset and record. Copying a selection to a different page, changing the preset or rotating WordPress authentication salts may require reselecting those additions. View the custom order in Gutenberg or on the public page. The Etch builder can preview the automatic order.

### 5. Gutenberg ↔ Etch Two-Way Workflow
- **Edit Gutenberg paragraphs in Etch** — Double-click or hover → **Edit** on static `core/paragraph` passthrough blocks inside Etch with `Shift+Enter` line breaks, `Cmd/Ctrl+S` save, and Etch Undo/Redo—preserving block attributes, links, and inline formatting.
- **Shadow-DOM block previews in Etch** — Reconstructs and previews headings, lists, quotes, images, galleries, tables, buttons, columns, and groups inside an isolated shadow root using the site's theme typography and AutomaticCSS variables.
- **Classic block data-loss warning** — Alerts editors when a page contains legacy Classic blocks (which Etch can drop on save) and directs them to convert to blocks in Gutenberg first.

### 6. ACF, Meta Box AIO & AutomaticCSS Integration
- **ACF & Meta Box AIO** — Connects directly bound canvas fields to the native Gutenberg metabox forms (preserving validation, conditional logic, and save hooks without exposing custom fields over REST). Supports text, textareas, nested groups, repeaters, Flexible Content, cloneable groups, and ACF / MB Relationships.
- **AutomaticCSS** — Optional and seamless. Preserves existing ACSS classes during edits and syncs ACSS token, core, custom, and live code-box stylesheets into Etch block previews.

---

## Requirements & Compatibility

| Requirement | Minimum | Tested With |
|---|---|---|
| **WordPress** | 6.6 | 7.1.4 / 7.2 |
| **PHP** | 8.1 | 8.5.3 |
| **Etch** | Required separately | Etch 1.9.2, Etch Theme 0.0.7 |
| **Optional** | — | AutomaticCSS 4.0.4, Meta Box AIO 3.16.0, ACF 6.8.13 |

- With Etch inactive, Canvas Tools loads no editor UI.
- See [tests/compatibility.md](tests/compatibility.md) and [tests/block-matrix.csv](tests/block-matrix.csv) for full test results across all 299 registered WordPress/plugin block types.

---

## Installation

### Option 1: Upload Release ZIP (Recommended)
1. Ensure **Etch** is installed and active.
2. Download the latest `etchwp-gutenberg-x.y.z.zip` from [Releases](../../releases) (or build it locally with `npm run package`).
3. In WordPress admin, go to **Plugins → Add New Plugin → Upload Plugin**, upload the ZIP, and click **Activate**.
4. Open any Etch-built page in the WordPress block editor.

### Option 2: Build from Source
```sh
git clone https://github.com/flyingwebie/etchwp-gutenberg.git
cd etchwp-gutenberg
npm ci
npm run package
```
The versioned plugin ZIP is written to `dist/etchwp-gutenberg-<version>.zip`.

---

## Architecture & Security

- **Zero front-end footprint** — No front-end JavaScript, no front-end CSS, and no custom database tables.
- **Non-destructive storage** — Component text, URLs, and loop presets remain in Etch's native block structure. Optional enhancements (such as per-instance formatting or custom loop picks) degrade gracefully if the plugin is deactivated.
- **Strict capability checks** — All REST endpoints (`/wp-json/etch-canvas/v1/links`, loop item lookups) and Media Library actions enforce standard WordPress post-editing and upload capabilities.
- **Server-side sanitization** — Formatted component text is validated and filtered server-side with `wp_kses()` using a narrow tag and protocol allowlist.

---

## Development & Testing

### Build & Unit Tests
```sh
npm ci            # Install dependencies
npm run build     # Bundle assets/editor.js and assets/builder.js via esbuild
npm test          # Run Node unit tests + PHP syntax checks
npm run package   # Build, test, and create dist/etchwp-gutenberg-<version>.zip
```

### Integration Tests (Playwright + WP-CLI)
The `tests/` directory includes end-to-end Playwright suites against a disposable local WordPress installation (`TEST_URL`, `TEST_POST`, `TEST_USER`, `TEST_PASSWORD`, and optional `CHROME_PATH`):

| Script | Coverage |
|---|---|
| `npm run test:e2e` | Core inline editing, repeaters, local copies, query count, undo/redo, save/reload |
| `npm run test:images` | Standalone & banner image replacement, alt text, positioning, permissions |
| `npm run test:formatting` | Visual/HTML RichText editor, KSES security, restricted Editor role |
| `npm run test:sections` | Section toolbar, field references, dropdowns, Meta Box/ACF labels |
| `npm run test:selection` | Protected loop item selection, reordering, permissions, Etch round-trip |
| `npm run test:directory` | Group and post type counts, directory search, picking across groups, two instances, mobile reset |
| `npm run test:links` | Internal/external button link picker, CPTs, pagination, permalink updates |
| `npm run test:fields` | ACF & Meta Box AIO inline editing, repeaters, and bidirectional relationships |
| `npm run test:builder` | Etch builder shadow-DOM previews and AutomaticCSS stylesheet sync |
| `npm run test:paragraphs` | Direct Gutenberg paragraph editing and saving inside Etch |

For the directory suite, copy `tests/directory-type.php` into `wp-content/mu-plugins/` on a disposable local site. Run `wp eval-file /absolute/path/to/tests/directory-fixture.php --user=1` and use the returned page ID for `TEST_POST`. Run as an administrator for the Etch save check or set `TEST_EDITOR=1` with an Editor account. Use a fresh page for each run. Remove the test mu-plugin when finished.

### Design Source
The OpenPencil design file is located at `design/Canvas-Tools.fig` and can be rebuilt from `design/source.html` and `design/screens.js`:
```sh
openpencil eval design/source.html --stdin -o design/Canvas-Tools.fig < design/screens.js
openpencil lint design/Canvas-Tools.fig
```

---

## License

[GPL-3.0-or-later](LICENSE). Independent open-source project; Etch is required separately.
