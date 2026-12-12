import { parseFragment } from 'parse5';
import { dynamic, safeURL } from './model.js';

const containers = new Set(['div', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'ul', 'ol', 'li']);
const inline = new Set(['strong', 'b', 'em', 'i', 'a', 's', 'del', 'code', 'sub', 'sup', 'br']);
const common = ['class', 'lang', 'dir', 'title', 'id'];
const anchor = ['href', 'target', 'rel', 'title', 'class'];

function check(node, depth = 0) {
    if (depth > 32) return false;
    if (node.nodeName === '#text') return !dynamic(node.value);
    const { tagName, sourceCodeLocation: position } = node;
    if (!containers.has(tagName) && !inline.has(tagName)) return false;
    if (!position?.startTag || (tagName !== 'br' && !position.endTag)) return false;
    for (const { name, value } of node.attrs) {
        if (dynamic(value)) return false;
        if (tagName === 'a') {
            if (!anchor.includes(name)) return false;
            if (name === 'href' && !safeURL(value)) return false;
        } else if (!containers.has(tagName) || !common.includes(name)) return false;
    }
    return node.childNodes.every((child) =>
        !(inline.has(tagName) && containers.has(child.tagName)) && check(child, depth + 1));
}

// Parse without inserting HTML into a live DOM. The original source offsets
// let an edit change one RichText value without serializing its siblings.
export function htmlTree(source) {
    if (typeof source !== 'string' || dynamic(source) || source.length > 100000) return null;
    let invalid = false;
    const root = parseFragment(source, {
        sourceCodeLocationInfo: true,
        onParseError: () => { invalid = true; },
    });
    if (invalid || !root.childNodes.every((node) => check(node))) return null;

    function build(node) {
        const { tagName, childNodes, sourceCodeLocation: location } = node;
        const attrs = Object.fromEntries((node.attrs || []).map(({ name, value }) =>
            [name === 'class' ? 'className' : name, value]));
        if (childNodes.some((child) => containers.has(child.tagName))) {
            const children = childNodes.filter((child) => child.nodeName !== '#text' || child.value.trim());
            if (!children.every((child) => containers.has(child.tagName))) return null;
            const parts = children.map(build);
            return parts.every(Boolean) ? { tagName, attrs, parts } : null;
        }
        if (tagName === 'ol' || tagName === 'ul') return null;
        const start = location?.startTag.endOffset ?? 0;
        const end = location?.endTag.startOffset ?? source.length;
        return { tagName, attrs, start, end, value: source.slice(start, end) };
    }
    return build(root);
}

export function replaceLeaf(source, leaf, html) {
    const next = source.slice(0, leaf.start) + html + source.slice(leaf.end);
    return htmlTree(next) ? next : null;
}
