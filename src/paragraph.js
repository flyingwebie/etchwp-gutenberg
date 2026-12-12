import { safeURL } from './model.js';

// Keep the exact saved <p> tag, including Gutenberg's anchor, preset classes,
// inline styles and surrounding whitespace. Never serialize the preview wrapper.
export function paragraphParts(block) {
    if (block?.blockName !== 'core/paragraph' || block.innerBlocks?.length ||
        block.attrs?.metadata?.bindings || block.attrs?.lock?.remove ||
        typeof block.innerHTML !== 'string' || block.innerContent?.length !== 1 ||
        block.innerContent[0] !== block.innerHTML) return null;
    const match = /^(\s*<p\b(?:[^>"']|"[^"]*"|'[^']*')*>)([\s\S]*)(<\/p>\s*)$/i.exec(block.innerHTML);
    if (!match || /<\/?p\b|<!--/i.test(match[2])) return null;
    return { start: match[1], end: match[3] };
}

// Public reads include identity and computed styles. Etch accepts only authoring
// fields on replace(). Both WordPress representations must describe the same HTML.
export function paragraphReplacement(item, expected, html) {
    if (item?.type !== 'etch/passthrough' || item.children?.length || item.script?.code) return null;
    const block = item.gutenbergBlock;
    const parts = paragraphParts(block);
    if (!parts || block.innerHTML !== expected) return null;
    const innerHTML = parts.start + html + parts.end;
    const { id, parentId, styles, ...author } = item;
    return { ...author, gutenbergBlock: { ...block, innerHTML, innerContent: [innerHTML] } };
}

const formats = new Set('strong em b i s del code kbd sup sub u a mark span small br'.split(' '));
const common = new Set('class lang dir title id'.split(' '));
const links = new Set('href rel target aria-label data-id data-type'.split(' '));

// Pair the safe preview nodes with their saved formatting. In particular,
// preview links are absolute and omit target/rel. Keep the originals for saves.
export function paragraphEditor(content, block) {
    if (!paragraphParts(block)) return null;
    const template = content.ownerDocument.createElement('template');
    template.innerHTML = block.innerHTML;
    const source = template.content.firstElementChild;
    const p = content.firstElementChild;
    if (source?.localName !== 'p' || p?.localName !== 'p' || template.content.childElementCount !== 1 ||
        source.textContent !== p.textContent) return null;
    const originals = new WeakMap();
    const nodes = p.querySelectorAll('*');
    const saved = source.querySelectorAll('*');
    if (nodes.length !== saved.length) return null;
    for (const [index, tag] of saved.entries()) {
        const name = tag.localName;
        if (nodes[index].localName !== name || !formats.has(name)) return null;
        for (const attr of tag.attributes) {
            if (common.has(attr.name) || (attr.name === 'style' && ['span', 'mark'].includes(name))) continue;
            if (name !== 'a' || !links.has(attr.name) || (attr.name === 'href' && !safeURL(attr.value))) return null;
        }
        originals.set(nodes[index], tag);
    }

    // Only text and known formatting may come from contenteditable. No live
    // element, editor attribute, pasted URL or executable markup enters Etch.
    function write(node, parent) {
        if (node.nodeType === 3) {
            parent.append(node.data);
            return;
        }
        const original = originals.get(node);
        let tag = node.localName;
        if (!original) {
            if (tag === 'b') tag = 'strong';
            if (tag === 'i') tag = 'em';
            if (tag === 'strike') tag = 's';
            if (!['br', 'strong', 'em', 's', 'u', 'sub', 'sup'].includes(tag)) throw new Error('Unsupported formatting');
        }
        const copy = original ? original.cloneNode(false) : template.ownerDocument.createElement(tag);
        for (const child of node.childNodes) write(child, copy);
        parent.append(copy);
    }
    function read() {
        const wrapper = source.cloneNode(false);
        for (const child of p.childNodes) write(child, wrapper);
        // An empty editable paragraph contains a browser caret placeholder.
        return wrapper.innerHTML === '<br>' ? '' : wrapper.innerHTML;
    }
    return { p, read };
}
