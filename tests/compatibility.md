# Canvas Tools for Etch compatibility results

## 0.15.1 • Canvas styles while editing

Tested 15 December 2026 on a local copy of a live Etch site with WordPress 7.2, PHP 8.5.3, Etch 1.9.2, Etch Theme 0.0.7 and AutomaticCSS 4.0.3. Eleven draft copies of its pages and one post made of core blocks were compared with their front-end previews element by element: size, position, colour, background, font and line height.

- Before the fix, the home page showed 25 **Type / to choose a block** placeholders in empty Etch elements. The hero pill grew from 38 px to 521 px and its dot to 504 px. Rules, rails, dividers, the footer status dot and the hero overlay grew the same way. All placeholders are gone and the pill measures 38 px, as on the front end.
- A heading rule `& span { color: var(--primary) }` coloured whole headings green because Gutenberg wraps Etch text in spans. Only the highlighted word is green now, as on the front end. [Unit tests](canvas-styles.test.js) cover the selector rewrite.
- The AutomaticCSS rule `[class*="btn--"]` cleared the colours of `.ezm-hf-faq-section__btn--primary` and `--ghost` in the editor: black text, no background, weight 700. They now match the front end. The other ten pages and the core block post measured the same with and without the change.
- Selecting each of the 1,603 Etch blocks with children on seven pages caused no layout change. Before the fix, selecting a section with a `:has(> [data-ezm-ambient]) > :not(…)` rule added 69 px, and selecting a comparison table row halved its first column.
- Clicking into text, typing, Backspace, hovering cards and clicking inline fields caused no unexpected layout changes and no JavaScript errors. At 805 px the comparison showed the same kinds of differences as at 1585 px.
- The remaining differences come from outside the plugin. The front end offsets the first section by the header height. Shortcodes such as WS Form render only on the front end. Etch's front end drops `etch/svg` classes. Etch's editor turns a string property with the value `0` into an empty string. The AutomaticCSS editor file uses `p` and `body p` where the front end uses `:where(p)`. The front end has no layout styles for core Group blocks, and a `p` element containing paragraph blocks is split by the browser.

## 0.15.0 • Loop details and selection across groups

Tested 12 December 2026. Release ZIP SHA-256 `4b6ac407c8c385c1fb7c8e235a2aa06a67ded6c20ecb88c7d57272893089f222`.

The read-only EFFC check found 13 published People profiles. The Earlier Board loop matched three, with no display limit and ascending menu order. All changes and save tests used a disposable local site with WordPress 7.1.4, PHP 8.5.3, SQLite, Etch 1.9.2, Etch Theme 0.0.7, AutomaticCSS 4.0.4 and Meta Box AIO 3.16.0.

- The installed ZIP passed [the directory suite](directory.mjs) as both Administrator and Editor. The [fixture](directory-fixture.php) uses 13 profiles, a post type with WordPress REST support disabled and two instances of one preset. Search, pagination, cancel, adding a fourth person, ordering, Undo, Redo, Gutenberg save, reload, signed-out rendering and restoring Automatic at 380 px passed. The second instance kept its three original profiles.
- The administrator saved the selection through Etch's block API. The custom list survived on the public page and in Gutenberg. The licensed Etch design canvas was outside this local test.
- [Server checks](loop-items.php) covered permission changes, drafts, password protection, invalid signatures, another page, guest access, changed membership and changed presets. All 48 unit tests and PHP syntax checks passed. The installed ZIP also passed the [limited selection](selection.mjs) and [section toolbar](sections.mjs) suites on a fresh fixture.
- On EFFC staging, WordPress confirmed the upgrade from 0.14.0 to 0.15.0 and the active plugin version. Gutenberg showed the three matching profiles, the 13 published profiles and the saved query rules. The two directory pages contained ten and three entries. Searching from page two and adding a profile from another group showed four entries in the dialog. Cancel restored Automatic with three entries. The editor content and saved page modification time stayed unchanged. A signed-out check confirmed the original three profiles on the public page.

## 0.14.0 • Banner positioning and image replacement

Tested 12 December 2026. Release ZIP SHA-256 `e1d1d5501af62c71f888134157f566bd0f5c08ac3c1d01bada2e7b3a614b7d0b`.

The read-only EFFC check found that Gutenberg's relative block position overrode the absolute position on `.cta-band > img`. The People banner measured 654 px high in Gutenberg and 420 px on the public page. EFFC remained on 0.12.0. No update, content save or template edit was performed there.

The installed ZIP was tested locally with WordPress 7.1.4, PHP 8.5.3, SQLite, Etch 1.9.2, Etch Theme 0.0.7, AutomaticCSS 4.0.4, Meta Box AIO 3.16.0 and ACF 6.8.13. ACF Pro and the licensed Etch design canvas were outside this test.

- The [image suite](images.mjs) passed as an Editor without unfiltered HTML and as an Administrator. A separate local run used EFFC's CtaBand block definition, People and Falconry copy, the banner rules and substitute images. At a 1540 px browser width both Gutenberg banners were 420 px tall, matching the signed-out page. At 390 px and desktop widths the backgrounds filled the banners and every heading, paragraph and button fit inside. The standalone photo stayed in normal flow.
- WordPress Media Library selection, cancellation, concurrent edits, Undo, Redo, the component dialog, URL and media ID sources, paired descriptions, a second instance and a connected image were checked before and after saving. The administrator also saved through Etch's native API, then verified the public page and reopened Gutenberg. Separate checks passed for the sidebar picker, editing alternative text and hiding pickers without upload permission.
- All 47 unit tests and PHP syntax checks passed. The installed ZIP also passed Gutenberg editing, component formatting, PHP rendering and section toolbar tests. Additional checks during development passed for the protected list, button links, native data providers, AutomaticCSS previews and paragraph editing in both directions.

## 0.13.0 • Visual and HTML editing for component text

Tested 12 December 2026 on a disposable WordPress site. Release ZIP SHA-256 `d049f243336ae75d7938452a750496b78c5b1ce7c7d706efd51b5cd2bd3b2363`.

WordPress 7.1.4 with SQLite, PHP 8.5.3, Etch 1.9.2, Etch Theme 0.0.7, AutomaticCSS 4.0.4, Meta Box AIO 3.16.0 and ACF 6.8.13. Both the Administrator and an Editor with `unfiltered_html` removed tested a [local PageHead component](format-fixture.php) modeled on the People fields. The real EFFC component definition and licensed Etch canvas were outside this test. EFFC remained on 0.12.0. ACF Pro was unavailable.

- The installed ZIP passed [the formatting suite](formatting.mjs) in both roles. It covered Visual and HTML modes, bold and italic on the same selection, paste as plain text, Enter, keyboard shortcuts, removing a format, safe links and unlinking, line breaks, ampersands, subscript, superscript, strikethrough, code, the original paragraph wrapper, reset, cancel, mobile width, direct Gutenberg edits, Undo, Redo, save, reload and signed-out rendering. A separate local check passed 15 consecutive rapid typing cases with Enter and Shift+Enter.
- The administrator also saved through Etch’s native block API. Formatting survived the save and reopened in Gutenberg. Etch’s design canvas may show the underlying words without the formatting from component options.
- [PHP rendering checks](formatted-text.php) verified escaped output, filtered entities, different references, changed text, button labels and malformed settings. [Parser checks](formatted-text.test.js) covered malformed HTML, unknown tags and attributes, nested links, unsupported destinations, shortcodes, expressions, size and depth limits. Invalid HTML kept Apply and Visual disabled in the dialog.
- All 39 unit tests and PHP syntax checks passed. Gutenberg editing, protected selection, section toolbar, button links, native data providers, paragraph editing and AutomaticCSS preview suites passed during this release. The final change restored the caret synchronously after a line break. The formatting, PHP rendering and Gutenberg editing tests ran again against the final ZIP.

## 0.12.0 • Choosing people in a protected loop

Tested 12 December 2026 with the release ZIP. SHA-256 `1d868e9a85e367a2cb2f0d8e10d84d68abc6de5a723f1737e2e30a577c399852`.

### EFFC staging

WordPress confirmed the update from 0.11.1. The [People editor](https://effc.flyingweb.design/wp-admin/post.php?post=288&action=edit) loaded the 0.12.0 bundle. Board (4), Panel of Experts (1), Founding Chairman (1), Council of Patrons (4) and Earlier Board (3) all opened in Automatic mode with **Choose people** available. In Board Loop the draft changed order, removed and re-added a profile, and restored the automatic order. A second draft was cancelled. No selection was applied to the published page. Gutenberg marked the page dirty before the first dialog opened and displayed a newer autosave. The editor content after Cancel matched its starting state. The published raw content, status and modification time also matched before and after the checks.

### Disposable WordPress site

WordPress 7.1.4 with SQLite, PHP 8.5.3, Etch 1.9.2, Etch Theme 0.0.7, AutomaticCSS 4.0.4, Meta Box AIO 3.16.0 and ACF 6.8.13. All 34 unit tests, PHP syntax checks and the loop, section, provider, link, Gutenberg editing, paragraph and AutomaticCSS browser suites passed. ACF Pro was unavailable.

- [Selection tests](selection.mjs) ran as Administrator and Editor (set `TEST_EDITOR=1` to skip the administrator-only Etch builder test). A group of four supplied three cards by default. The checks covered selecting a record outside the initial three, limits, cancellation, changed permissions, reordering, undo and redo of a reorder, saving, reloading, signed-out rendering, mobile reset, unchanged neighboring loop, template and preset. Separate one-place checks verified **Replace** in both roles.
- [PHP checks](loop-items.php) cover unpublished and unrelated posts, group changes, invalid IDs, per-record permissions, guest rendering, preset changes and the read-only list API. Changing the developer’s display limit also restored the automatic list in Gutenberg.
- Etch’s block API preserved the selection across a save. Its own design canvas can show the automatic query. A dismissible notice on pages with selections points to Gutenberg and the front-end preview. The local test used the builder API without an activated visual canvas.
- Undo restored a removed card. Redo became unavailable after Etch mounted the restored card. Use **Choose people** to remove it again. The dialog’s **Cancel** and **Restore automatic list** controls work independently of Gutenberg history.

## 0.11.1 • Gutenberg block and media round trip

Tested 12 December 2026. EFFC staging runs WordPress 7.2. The separate local install ran WordPress 7.1.4, PHP 8.5.3, SQLite, Etch 1.9.2, Etch Theme 0.0.7, AutomaticCSS 4.0.4, Meta Box AIO 3.16.0 and ACF 6.8.13. The [299-row matrix](block-matrix.csv) separates parser results, Etch saves, canvas previews and coverage on the licensed site.

### Licensed site

**Field Notes — Gutenberg and Etch block tests** is an unpublished draft. Open it in [Gutenberg](https://effc.flyingweb.design/wp-admin/post.php?post=464&action=edit) or [Etch](https://effc.flyingweb.design/?etch=magic&post_id=464). Save and close one editor before opening the other. Only the test page was edited. The photos and video came from the existing Media Library. No attachment was edited.

All **89 block instances across 56 core types** reopened as valid in Gutenberg. There were no recovery prompts. The Etch structure contained 42 top-level blocks with 30 content previews and 12 labels. Nested items stay with their parent. Etch displayed the content at a narrower width than Gutenberg.

| Test | Result |
| --- | --- |
| Gutenberg formatting | Applied bold and italic with the toolbar and strikethrough, inline code, subscript and superscript with the format menu. Reopened in Etch and checked the tags. |
| Etch formatting | Used the paragraph editor and browser editing commands to change text and apply bold, italic, underline, strikethrough, subscript and superscript. Clicked Done, saved through Etch and reopened Gutenberg. All changes persisted. No dedicated formatting toolbar was added. |
| Existing rich text | Nested bold and italic, highlight, a line break, keyboard markup, language, an anchor, a link opening a new tab, entities, alignment and colour survived. Five standalone paragraphs were editable. The paragraph containing an image was preview-only. |
| Image and gallery | Used Gutenberg's block editor actions to replace the linked image, change alt text and caption, set a 640 px width and swap two gallery entries. All six image instances loaded in both editors. Link target, relationship, captions, size and image order survived. The two gallery images appeared on one row in both editors after the WordPress 7.2 fix. |
| Media | Inline image, cover, Media & Text and file link survived. The 14-second video began playback muted in Gutenberg. Etch displayed a static poster and caption. The site had no audio file, so the draft contains an empty Audio block. A one-second local WAV played in Gutenberg and the Audio and Playlist blocks survived the Etch save. |
| Structure | Lists, quote, pullquote, table, columns, group, code, verse, preformatted text, buttons, HTML, details, accordion and tabs showed static content. Details were expanded. Interactive behaviours were outside the preview. |
| Dynamic content | Gutenberg displayed posts. Etch kept the Query label and stopped displaying the fallback message as a real result. The remaining labels were Audio, Math, Icon, Social Icons, Search, Latest Posts, Categories, Archives, Calendar, Tag Cloud and Latest Comments. |

The last Etch save changed only the three edited paragraph lines. Earlier saves also changed whitespace between blocks. The final WordPress API read matched the saved draft byte for byte. No front-end publication was performed.

### Registry and isolated Etch test

The [sample generator](block-matrix.js) used each registered example when available, otherwise defaults. The missing-block and Classic samples used actual fallback markup. Gutenberg on EFFC parsed all 115 core samples successfully. Across all 299 types, 290 serialized identically, eight normalized within two passes and one failed validation before Etch.

The samples were saved by namespace on disposable WordPress drafts using Etch's block API. For each type, the test compared the original and saved top-level blocks after WordPress parsing and serialization. EFFC's Gutenberg parser then validated the returned samples in memory. An isolated iframe supplied the canvas hosts locally. The CSV's local canvas column describes these individual test samples. A label can also mean the sample was empty. These checks cover storage and rendering of available markup, not functional testing of checkout, submissions, external services or every template context.

| Group | Stored unchanged | Stored with changed markup | Omitted | Valid in Gutenberg after Etch |
| --- | ---: | ---: | ---: | ---: |
| Core | 113 | 1 | 1 | 114 / 115 |
| WooCommerce | 155 | 0 | 0 | 154 / 155 |
| Etch | 2 | 13 | 1 | 15 / 16 |
| Meta Box, Rank Math, HappyFiles and WS Form | 13 | 0 | 0 | 13 / 13 |
| **Total** | **283** | **14** | **2** | **296 / 299** |

- **Classic content can be lost.** Etch 1.9.2 drops unmarked HTML when reading a page. The new warning links back to Gutenberg. It does not prevent saving. Converting the sample to native blocks preserved its text and bold formatting through a second round trip. An immediate automated reset while the Classic editor was mounting caused one transient browser error. Repeating after initialization succeeded.
- An empty Etch component without a reference was omitted. A second test with a real component retained its reference and title override. Etch added default attributes to Post Content and normalized multiple native Etch examples.
- The legacy WooCommerce All Products default sample failed validation in Gutenberg before Etch. Etch retained it unchanged. Creating the sample with populated attributes passed the Gutenberg check. Cart stabilized after two Gutenberg normalization passes.

All 32 unit tests, PHP syntax checks, ZIP integrity checks and the local loop, section, Gutenberg, link, paragraph, builder, AutomaticCSS and provider suites passed. ACF Pro remains untested.

SHA-256 of `etchwp-gutenberg-0.11.1.zip` is `427d290847aa9b9b4ea241ac782e92f4493d777415ab2e4715967e231315f7bd`.

## 0.10.0 • Protected loop lists

Tested on 12 December 2026 using the installed ZIP, WordPress 7.1.4, PHP 8.5.3, SQLite, Etch 1.9.2, Etch Theme 0.0.7, AutomaticCSS 4.0.4, Meta Box AIO 3.16.0 and ACF 6.8.13. All 31 unit tests, PHP syntax checks and ZIP integrity checks passed.

- The local read-only endpoint test checked published membership, order, a preset limit across two pages, another page without the loop, individual edit permissions, signed-out access, a changed preset and rejection of POST requests.
- On the local site, an entry opened the correct WordPress editor in a new tab. The protected list had no query form or Apply action. The component kept its unsaved layout when toggling the list. Count validation rejected empty, zero, fractional and excessive values. Reset, cancellation, applying a valid count and saving then reopening the page passed. The list fit a 380 px viewport.
- The Gutenberg editing, link, paragraph, builder preview and provider suites passed. ACF Pro remains untested.
- EFFC staging loaded the installed 0.10.0 script on People. All 13 names, portraits and positions matched the canvas across Board (4), Experts (1), Founder (1), Patrons (4) and Earlier Board (3). Opening Earlier Board from the sidebar with Patrons in view brought Earlier Board into view. The Founder profile link matched the original WordPress editor URL. Expanding the Patrons list inside PersonCard left Apply changes disabled. The editor content and stored page data matched their starting values. No EFFC post, profile or template was saved.

SHA-256 of `etchwp-gutenberg-0.10.0.zip` is `fa8be2f75d4e00555a13399bb74e0fd12b95c662adce4c8e6cf56c0cf2ff936e`.

## 0.9.0 • Editing directions

Tested on 12 December 2026 using the installed ZIP, WordPress 7.1.4, PHP 8.5.3, SQLite, Etch 1.9.2, Etch Theme 0.0.7, AutomaticCSS 4.0.4, Meta Box AIO 3.16.0 and ACF 6.8.13. All 30 unit tests, PHP syntax checks and ZIP integrity checks passed.

- Chromium showed the field locations in the dialog at desktop and 380 px widths. Toggling the technical references revealed the five saved expressions and kept Apply changes disabled. The original loop, layout, save and reload checks passed.
- The label lookup returned the two referenced Meta Box fields and an ACF relationship label. It excluded the unreferenced field and a different post type’s field. The signed-out check returned no loop management links.
- The provider suite covered nested groups, native field editing and bidirectional relationships with Meta Box AIO and free ACF active together. ACF Pro remains untested. The Gutenberg editing, link selection, Etch paragraph round trip and both AutomaticCSS preview paths passed.
- EFFC staging loaded 0.9.0. The profile editor confirmed **Person Details → Role or Office** and **Person Details → Short Biography**. The Founder, Experts and Board dialogs matched their group names and management URLs. Each linked to the Media Library for alternative text. The Founder dialog revealed all five technical references on request. The editor content and stored People page data, including the modification time, matched their starting values. No EFFC post, profile, image or template was saved.

SHA-256 of `etchwp-gutenberg-0.9.0.zip` is `51c0a3fbb03e1ade46b0d4e592497dc196a7c799c19d9af0bf0faf24a7349c86`.

## 0.8.0 • Loop references and dropdowns

Tested on 12 December 2026 using the installed ZIP, WordPress 7.1.4, PHP 8.5.3, SQLite, Etch 1.9.2, Etch Theme 0.0.7, AutomaticCSS 4.0.4 and Chromium. All 28 unit tests, PHP syntax checks and ZIP integrity checks passed.

- The local PersonCard fixture used the five direct bindings and plain string Layout property from the People page. The dialog displayed each reference and the matching loop. The Layout and Theme dropdowns, reset, cancellation and switching to the query editor passed. Saving and reopening preserved all five bindings and the other card's layout. The reference panel fit a 380 px viewport without horizontal scrolling.
- Gutenberg editing, link selection, the Etch paragraph round trip and both builder preview paths passed with AutomaticCSS enabled. Provider coverage remains as recorded under 0.5.0. ACF Pro remains untested.
- EFFC staging loaded the installed 0.8.0 script on People. Board Loop showed Vertical and Experts Loop showed Horizontal. Both listed the five source references. Manage People pointed to the Board and Panel of Experts filters respectively. Switching the Board dropdown to Horizontal enabled Apply changes. Cancelling preserved the editor content. The stored page content, status, template and modification time matched the pre-update values. No EFFC post or template was saved.

SHA-256 of `etchwp-gutenberg-0.8.0.zip` is `d8ddd5ce1914cbad66d5045fc67068b87cf17b47b31fa1441616117ca3f3c7f1`.

## 0.7.0 • Section toolbar

Tested on 12 December 2026 using the installed ZIP, WordPress 7.1.4, PHP 8.5.3, SQLite, Etch 1.9.2, Etch Theme 0.0.7, AutomaticCSS 4.0.4 and Chromium. All 25 unit tests, PHP syntax checks and ZIP integrity checks passed.

- A local test page contained two sections with the same card definition, a filtered post list and a parameterized query. Selecting the gap between cards or an individual card opened the same two choices. The source link opened the correct filtered list in another tab. Editing one card layout and changing the other loop's count persisted independently after reload. Cancellation, Escape, opening a single heading directly and hiding the action for unrelated text also passed.
- The Gutenberg editing, link picker, Etch paragraph round trip and builder preview suites passed. Provider results below remain from 0.5.0.
- EFFC staging loaded the installed 0.7.0 editor script on the People page. Selecting the Board grid displayed Board Loop and PersonCard. Selecting the enclosing section added SectionHead. The Board source link matched the WordPress list that returned the four displayed people. The Experts container linked separately to the Panel of Experts group. The PersonCard dialog named its loop, and the SectionHead dialog showed the heading controls. Both were cancelled. No page or template was saved. The editor content stayed unchanged throughout these checks, and the stored raw page content, status, template and modification time matched the values before deployment.

SHA-256 of `etchwp-gutenberg-0.7.0.zip` is `7cc8477d74bcf5c013387ea001482198cb3bf8c4d8147e47795bc6020613b0d6`.

## 0.6.1 • Native paragraph editing

Tested on 12 December 2026 using the installed ZIP, WordPress 7.1.4, PHP 8.5.3, SQLite, Etch 1.9.2, Etch Theme 0.0.7 and Chromium. The unit suite passed all 22 tests. PHP syntax and ZIP integrity checks passed.

- On a disposable site, five ordinary Gutenberg paragraphs were edited through the installed Etch integration. A test iframe supplied the absent canvas markup. The real Etch block, history and save APIs handled replacement, undo, redo and persistence. The test covered double-click, the Edit button, no-op and cancelled edits, a switched document, plain-text paste, line breaks, a Save click during an edit and the keyboard shortcut. It mirrored Etch's busy button state to check that the draft stays open until a retry. The saved change appeared on the signed-out page.
- Gutenberg loaded all eight fixture blocks as valid. The five paragraphs retained their block type, inline formatting, relative link and target, alignment, colors and classes. The other three blocks were unchanged in Etch. After Gutenberg saved a new first paragraph, reopening Etch showed the new text. The round trip and preview tests passed with AutomaticCSS 4.0.4 enabled and disabled.
- The Gutenberg component and loop editing suite and the button link suite passed with AutomaticCSS enabled. Separate provider results below are from 0.5.0. ACF Pro remains untested.
- On licensed EFFC staging, WordPress confirmed the update and the builder on post 179 loaded version 0.6.1. All five paragraphs accepted typing. Both double-click and the hover button opened the editor. Escape and Cancel restored the text. The on-screen paragraphs and Etch block data matched their starting state after each cancellation. The saved raw content, template, status and modification time matched the values before deployment. No EFFC post or template was saved. The save tests ran only on disposable posts.

SHA-256 of `etchwp-gutenberg-0.6.1.zip` is `0c1bb3fd8db5a0b89230f9613194eede4bee131d33bffbdbf878bb51666a8b1a`.

## 0.5.0 • Gutenberg editing and Etch previews

Tested on 12 December 2026 using the installed release ZIP, WordPress 7.1.4, PHP 8.5.3, SQLite, Etch Theme 0.0.7 and Chromium. The Gutenberg checks used an Editor account. The Etch builder checks used an administrator account.

| Etch | AutomaticCSS | Gutenberg edits | Button links | ACF and Meta Box | Preview comparison |
| --- | --- | --- | --- | --- | --- |
| 1.9.2 | 4.0.4 | Passed | Passed | Passed | Passed |
| 1.9.2 | Inactive | Passed | Passed | Passed | Standalone preview passed |
| 1.7.1 | 4.0.4 | Passed | Passed | Passed | Passed |
| 1.4.16 | 4.0.4 | Passed | Passed | Passed | Passed via the legacy post endpoint |

- Gutenberg edits included cancelling a change, formatting text, changing component and loop values, undo and redo, saving, reloading and checking the signed-out page. The button tests covered internal links across post types, external URLs, target changes, permalink changes and preservation of `btn--primary`.
- ACF 6.8.13 and Meta Box AIO 3.16.0 ran together. The tests covered groups, cloned fields, relationships and inverse updates. A separate run with Secure Custom Fields 6.9.11, Meta Box AIO and Etch 1.9.2 with AutomaticCSS passed nested repeater and Flexible Content checks. ACF Pro remains untested.
- The preview comparison used the real Gutenberg editor and Etch's block data and stylesheet list. A separate iframe reproduced Etch's placeholder structure because the disposable site had no Etch activation. At 1155px, the measured font size, line height, foreground and background colors, padding, width and top margin matched for the fixture's plain paragraph, link, styled paragraph and heading. The preview also passed the 360px overflow check and simulated live CSS updates.
- Switching Etch versions during a running PHP process caused one login error involving the Etch `enable_ai_acss_metadata` flag. Login, preview and editing passed after starting a fresh process with 1.4.16. The run did not test downgrading an existing client site.

The test fixtures and commands are in the [project README](../README.md).

### Licensed EFFC staging check for 0.5.0

On 12 December 2026, WordPress confirmed installation and activation of the release ZIP on EFFC with Etch 1.9.2 and AutomaticCSS 4.0.4. The licensed builder loaded the installed preview script on post 179 in two separate tabs. All five paragraphs appeared on the canvas without striped placeholders. The structure panel retained Etch's native `core/paragraph` labels.

At an effective canvas width of 1063px, all five paragraphs matched Gutenberg in text, font family, font size, line height, color, top margin and 745px content width. The post title remains a separate WordPress field. This check covered the saved paragraphs only. No post or template was saved. The post's raw content, template assignment and modification timestamp matched the pre-installation values. The signed-out article retained its original paragraph text and loaded no Canvas Tools editor assets.

SHA-256 of `etchwp-gutenberg-0.5.0.zip` is `3baa0627909e0a9bdb849e0ff663e7ad512daf185408f33f5bab4e2ce6a0732a`.
