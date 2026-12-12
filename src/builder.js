import { blockMarkup, legacyPairs, previewContent } from './passthrough.js';
import { paragraphCanvas, editCSS } from './paragraph-canvas.js';
import { paragraphParts } from './paragraph.js';

const settings = window.etchCanvasPreview;
const selector = '.etch-passthrough-block[data-etch-id]';
// Etch adds a cache key to the URLs supplied by AutomaticCSS. Use the actual
// canvas links, in order, so the previews share the same resources and tokens.
const acssSelector = [
    'link[rel~="stylesheet"]:is(#automaticcss-tokens, #automaticcss-core, #automaticcss-custom, #acss-disable-effects-in-builder)',
    'style#automaticcss-core-inline-css',
].join(',');

function automaticStyles(doc) {
    const styles = [];
    for (const source of doc.head?.querySelectorAll(acssSelector) || []) {
        if (source.disabled) continue;
        const copy = doc.createElement(source.localName);
        if (source.localName === 'link') {
            if (!/^https?:\/\//i.test(source.href)) continue;
            copy.rel = 'stylesheet';
            copy.href = source.href;
        } else {
            copy.textContent = source.textContent;
        }
        if (source.media) copy.media = source.media;
        styles.push(copy);
    }
    return styles;
}

// Keep the original label in Etch's light DOM. Without a slot, the shadow
// content replaces it visually while the original element still handles
// clicks, selection, sizing and drag operations in the builder.
const css = `
    :host {
        background-image: none!important; border: 0!important; display: block!important;
        position: relative;
        height: auto!important; font: inherit!important; color: inherit!important;
        letter-spacing: inherit!important; text-transform: inherit!important; text-align: inherit!important;
    }
    body { display: contents; font: inherit; color: inherit; }
    .ec-document { pointer-events: none; overflow-wrap: anywhere; display: flow-root; }
    .ec-document img { max-width: 100%; height: auto; }
    .ec-document .has-text-align-center { text-align: center; }
    .ec-document .has-text-align-left { text-align: left; }
    .ec-document .has-text-align-right { text-align: right; }
    .ec-document :where(.wp-block-columns, .wp-block-buttons) { display: flex; flex-wrap: wrap; }
    .ec-document :where(.wp-block-column) { flex: 1 1 0; min-width: 0; }
    .ec-document .wp-block-gallery.has-nested-images.is-layout-flex {
        display: flex; flex-wrap: wrap; gap: var(--wp--style--unstable-gallery-gap, 16px);
    }
    .ec-document .wp-block-gallery > figcaption { flex-basis: 100%; }
` + settings.themeCSS.replace(/:root\b|\bbody(?=\s*[{,>.#:\s])/g, '.ec-document') + `
    .ec-document { background-color: transparent; }
    :where(.ec-document > p) {
        font-size: var(--default-font-size, var(--text-m, inherit));
        line-height: var(--text-line-height, inherit);
    }
    .ec-document > :first-child { margin-block-start: 0; }
    .ec-document > :last-child { margin-block-end: 0; }
    :host(:first-child) .ec-root { padding-block-start: min(4vw, 2rem); }
    .ec-root:not(:has(> :where(.alignfull, .alignleft, .alignright))) {
        max-width: var(--wp--style--global--content-size, var(--ec-content-width, 100%));
        width: calc(100% - min(8vw, 4rem));
        box-sizing: border-box;
        margin-inline: auto;
    }
    .ec-root:has(> .alignwide) { max-width: var(--wp--style--global--wide-size, 100%); }
    :where(.ec-root > :not(.alignfull, .alignleft, .alignright)) { margin-inline: auto; box-sizing: border-box; }
    .ec-after > :first-child { margin-block-start: var(--flow-spacing, var(--wp--style--block-gap, 1em)); }
    .ec-after > p:first-child { margin-block-start: var(--paragraph-spacing, var(--flow-spacing, var(--wp--style--block-gap, 1em))); }
` + editCSS;

function canvas(doc) {
    const view = doc.defaultView;
    const rendered = new WeakMap();
    const editor = paragraphCanvas(doc, schedule, settings);
    let sheet, automatic;
    if (view.CSSStyleSheet?.prototype.replaceSync && 'adoptedStyleSheets' in view.ShadowRoot.prototype) {
        sheet = new view.CSSStyleSheet();
        sheet.replaceSync(css);
    }
    function layout(node, content) {
        content.classList.toggle('ec-root', node.parentElement === doc.body);
        content.classList.toggle('ec-after', !!node.previousElementSibling?.matches(selector));
    }
    function display(node, block, editable) {
        if (editor.editing(node)) return;
        const previous = rendered.get(node);
        const markup = blockMarkup(block);
        if (previous?.markup === markup && previous.editable === editable && (!previous.content || previous.automatic === automatic)) {
            if (previous.content) layout(node, previous.content);
            return;
        }
        const content = previous?.markup === markup && previous.content
            ? previous.content : previewContent(doc, markup, editable);
        if (!content) {
            if (previous) {
                if (sheet) previous.root.adoptedStyleSheets = [];
                previous.root.replaceChildren(doc.createElement('slot'));
                editor.attach(node, null);
                rendered.set(node, { root: previous.root, markup, editable });
            }
            return;
        }
        if (node.shadowRoot && !previous) return;
        const root = previous?.root || node.attachShadow({ mode: 'open' });
        layout(node, content);
        if (typeof settings.contentWidth === 'string') content.style.setProperty('--ec-content-width', settings.contentWidth);
        const link = doc.createElement('link');
        link.rel = 'stylesheet';
        link.href = settings.blockCSS;
        const children = [link, ...automatic.map(style => style.cloneNode(true))];
        if (sheet) {
            root.adoptedStyleSheets = [sheet];
        } else {
            const style = doc.createElement('style');
            style.textContent = css;
            children.push(style);
        }
        // A boxless body lets ACSS's body-scoped link and spacing rules
        // match inside the shadow tree without creating a second page layout.
        if (automatic.length) {
            const body = doc.createElement('body');
            body.append(content);
            children.push(body);
        } else {
            children.push(content);
        }
        root.replaceChildren(...children);
        const state = { root, content, markup, automatic, editable };
        rendered.set(node, state);
        editor.attach(node, state, block);
    }

    let legacy, frame;
    function schedule() {
        if (!frame) frame = requestAnimationFrame(refresh);
    }
    function legacyPost() {
        const query = new URLSearchParams(location.search);
        const id = query.get('post_id');
        if (!/^\d+$/.test(id) || query.has('template_id') || !window.etchGlobal?.baseUrl) return;
        if (legacy?.id !== id) {
            const state = legacy = { id };
            const url = new URL(etchGlobal.baseUrl);
            if (url.origin !== location.origin) return;
            const route = 'etch-api/post/' + id;
            if (url.searchParams.has('rest_route')) url.searchParams.set('rest_route', '/' + route);
            else url.pathname = url.pathname.replace(/\/?$/, '/') + route;
            url.searchParams.set('_fields', 'blocks');
            fetch(url, { headers: { 'X-WP-Nonce': etchGlobal.nonce } })
                .then((r) => r.ok ? r.json() : null)
                .then((data) => {
                    if (state === legacy && Array.isArray(data?.blocks)) {
                        state.blocks = data.blocks;
                        schedule();
                    }
                }).catch(() => { /* Preserve Etch's placeholders on failed reads. */ });
        }
        return legacy;
    }
    function refresh() {
        frame = null;
        editor.prune();
        const nodes = [...doc.querySelectorAll(selector)];
        if (!nodes.length) return;
        automatic ??= automaticStyles(doc);
        const api = window.etch?.blocks;
        const canEdit = editor.available();
        const post = typeof api?.getJson === 'function' ? null : legacyPost();
        if (post?.blocks && !post.pairs?.size) post.pairs = legacyPairs(post.blocks, nodes);
        for (const node of nodes) {
            const id = node.dataset.etchId;
            let block, editable = false;
            if (typeof api?.getJson === 'function') {
                try {
                    const item = api.getJson(id);
                    if (item.type === 'etch/passthrough') {
                        block = item.gutenbergBlock;
                        editable = canEdit && !item.children?.length && !item.script?.code && !!paragraphParts(block);
                    }
                } catch { /* This instance may have been unmounted while switching posts. */ }
            } else block = post?.pairs?.get(id);
            display(node, block, editable);
        }
    }

    const touches = (node) => node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector));
    const changes = new MutationObserver((records) => {
        if (records.some(({ target, addedNodes, removedNodes }) => doc.head?.contains(target) && (
            target.matches?.(acssSelector) || target.parentElement?.matches(acssSelector) ||
            [...addedNodes, ...removedNodes].some(node => node.matches?.(acssSelector))))) {
            automatic = undefined;
            schedule();
        }
        if (records.some(({ target, addedNodes, removedNodes }) => target.parentElement?.matches(selector) ||
            target.matches?.(selector) || [...addedNodes, ...removedNodes].some(touches))) schedule();
    });
    changes.observe(doc, {
        subtree: true, childList: true, characterData: true,
        attributeFilter: ['data-etch-id', 'href', 'media', 'disabled'],
    });
    window.addEventListener('popstate', schedule);
    schedule();
    // Etch can finish registering the active document after the iframe loads.
    const retry = setTimeout(schedule, 700);
    return () => {
        legacy = undefined;
        clearTimeout(retry);
        cancelAnimationFrame(frame);
        changes.disconnect();
        editor.destroy();
        window.removeEventListener('popstate', schedule);
    };
}

let iframe, documentInUse, cleanup;
function connect() {
    const next = document.getElementById('etch-iframe');
    if (iframe !== next) {
        iframe?.removeEventListener('load', connect);
        iframe = next;
        iframe?.addEventListener('load', connect);
    }
    const doc = iframe?.contentDocument;
    if (doc === documentInUse) return;
    cleanup?.();
    documentInUse = doc;
    cleanup = doc?.defaultView ? canvas(doc) : null;
}

const mount = document.getElementById('etch-builder');
if (mount) {
    const editor = settings.classicEditor || settings.selectionEditor;
    if (editor && settings.editPost &&
        new URLSearchParams(location.search).get('post_id') === String(settings.editPost)) {
        const notice = document.createElement('div');
        notice.setAttribute('role', settings.classicEditor ? 'alert' : 'status');
        notice.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:100000;' +
            'width:min(560px,90vw);box-sizing:border-box;padding:12px 16px;background:#fff5da;color:#372307;' +
            'border:1px solid #bc8121;border-radius:6px;font:14px/1.5 system-ui,sans-serif';
        const link = document.createElement('a');
        link.href = editor;
        link.style.cssText = 'color:inherit;text-decoration:underline';
        link.textContent = 'Open Gutenberg';
        const dismiss = document.createElement('button');
        dismiss.type = 'button';
        dismiss.textContent = '×';
        dismiss.setAttribute('aria-label', settings.classicEditor ? 'Dismiss Classic content warning' : 'Dismiss list preview notice');
        dismiss.style.cssText = 'float:right;background:none;border:0;color:inherit;font:22px/1 system-ui;cursor:pointer;padding:0 4px';
        dismiss.addEventListener('click', () => notice.remove());
        notice.append(dismiss);
        if (settings.selectionEditor) {
            notice.append('Etch previews the automatic list. Review your custom selection in Gutenberg or on the page preview. ');
        }
        if (settings.classicEditor) {
            notice.append('Saving in Etch can remove Classic content on this page. ', link,
                ', choose Convert to blocks for each Classic block, save and reopen Etch.');
        } else {
            notice.append(link);
        }
        document.body.append(notice);
    }
    new MutationObserver(() => {
        if (!iframe?.isConnected) connect();
    }).observe(mount, { childList: true, subtree: true });
    connect();
}
