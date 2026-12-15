// Runs inside the block editor canvas, which may be a separate iframe.
import { rewriteRules, scopeRules } from './canvas-styles.js';

// The default Gutenberg block position outranks rules such as .banner > img.
// Give that one declaration zero specificity for Etch images only. Keep the
// rest of Gutenberg's styles (including selection and pointer events) intact.
const blockSelector = '.block-editor-block-list__layout .block-editor-block-list__block';
const images = 'img[data-type="etch/element"], img[data-type="etch/dynamic-image"]';

function adjustPosition(sheet) {
    if (!sheet) return;
    try {
        for (const [index, rule] of Array.from(sheet.cssRules).entries()) {
            if (rule.selectorText !== blockSelector || rule.style?.position !== 'relative' ||
                rule.style.getPropertyPriority('position')) continue;
            sheet.insertRule(
                blockSelector + ':not(:where(' + images + ')), :where(' + blockSelector + ') { position: relative; }',
                index + 1
            );
            rule.style.removeProperty('position');
            break;
        }
    } catch {
        // A cross-origin or read-only stylesheet must not stop the editor.
    }
}

function initPosition() {
    const styles = document.querySelectorAll('#wp-block-editor-content-css, #wp-block-editor-content-inline-css, #wp-block-editor-css');
    for (const style of styles) {
        if (style.sheet) adjustPosition(style.sheet);
        else style.addEventListener('load', () => adjustPosition(style.sheet), { once: true });
    }
}

// Site and plugin stylesheets only. WordPress core styles the editor itself.
const core = /\/wp-(?:includes|admin)\//;
const seen = new WeakMap();
const checked = new WeakSet();
const framework = /^\s*\/\*\s*File:\s*automatic-core-for-block-editor\b/;
let observer;

// Automatic.css passes its editor file to the editor as an inline style.
function layerFramework(sheet) {
    if (checked.has(sheet)) return;
    checked.add(sheet);
    const node = sheet.ownerNode;
    if (node?.localName !== 'style' || !framework.test(node.textContent.slice(0, 300))) return;
    observer?.observe(node, { childList: true, subtree: true, characterData: true });
    if (Array.from(sheet.cssRules).some((rule) => rule.cssText.startsWith('@layer'))) return;
    const inside = scopeRules(sheet.cssRules);
    if (inside.length) sheet.insertRule('@layer etch-canvas-framework {\n' + inside.join('\n') + '\n}', sheet.cssRules.length);
}

function rewriteSheets() {
    for (const sheet of Array.from(document.styleSheets)) {
        if (sheet.href && core.test(sheet.href)) continue;
        try {
            layerFramework(sheet);
            const count = sheet.cssRules.length;
            if (seen.get(sheet) === count) continue;
            rewriteRules(sheet.cssRules);
            seen.set(sheet, sheet.cssRules.length);
        } catch {
            // Cross-origin stylesheets cannot be read.
        }
    }
}

// Etch and the editor replace style elements while the page is open.
function watchSheets() {
    let queued = false;
    const schedule = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            rewriteSheets();
        });
    };
    // The editor adds its styles to the body, which it renders after this runs.
    let body = null;
    const watchBody = () => {
        if (!document.body || document.body === body) return;
        body = document.body;
        observer.observe(body, { childList: true });
    };
    observer = new MutationObserver((records) => {
        for (const record of records) {
            for (const node of record.addedNodes) {
                if (node.localName === 'link') node.addEventListener('load', schedule, { once: true });
            }
        }
        watchBody();
        schedule();
    });
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    observer.observe(document.documentElement, { childList: true });
    watchBody();
    rewriteSheets();
    window.addEventListener('load', schedule, { once: true });
}

function init() {
    initPosition();
    watchSheets();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();
