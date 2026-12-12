import { parseFragment } from 'parse5';
import { binding, dynamic, own, record, safeKey, setKey } from './model.js';
import { validDestination } from './links.js';

const tags = new Set(['strong', 'em', 's', 'code', 'sub', 'sup', 'br', 'a']);
const aliases = new Map([['b', 'strong'], ['i', 'em'], ['del', 's'], ['strike', 's']]);
const forbidden = /[{}\[\]\u0000-\u0008\u000b\u000c\u000e-\u001f]/;
const escapeText = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// WordPress normalizes entities in block attributes for filtered accounts.
// Store token strings entity-escaped so both roles see the same text on reload.
const decodeText = text => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export function validTextLink(url) {
    return typeof url === 'string' && url.length <= 2048 && !forbidden.test(url) &&
        !url.startsWith('//') && validDestination(url);
}

// Only exact, direct content bindings qualify. A link inside an anchor or
// button would break the surrounding control. Never infer a field from its name.
export function textBindings(blocks) {
    const found = new Map();
    function visit(block, noLinks = false, blocked = false) {
        const { blockName, attrs = {}, innerBlocks = [] } = block;
        const tag = String(attrs.tag || '').toLowerCase();
        noLinks ||= ['a', 'button', 'label'].includes(tag) || blockName === 'etch/dynamic-element';
        blocked ||= ['script', 'style', 'textarea', 'title', 'option', 'svg', 'iframe', 'template'].includes(tag);
        if (blockName === 'etch/component') return;
        if (['etch/text', 'etch/raw-html'].includes(blockName)) {
            const path = binding(attrs.content);
            if (path?.[0] !== 'props' || path.length < 2) return;
            const key = path.slice(1).join('.');
            const raw = blockName === 'etch/raw-html';
            const last = found.get(key);
            if (blocked || attrs.script?.code || (attrs.unsafe && attrs.unsafe !== 'false') ||
                last === null || (last && last.raw !== raw)) found.set(key, null);
            else found.set(key, { raw, noLinks: noLinks || !!last?.noLinks });
        }
        for (const child of innerBlocks) visit(child, noLinks, blocked);
    }
    for (const block of blocks || []) visit(block);
    return found;
}

// Text fields store plain copy in Etch and a bounded tree of formatting in
// component options. Rebuild markup from known tokens only, including on reload.
export function readTokens(nodes, noLinks = false) {
    let count = 0;
    let size = 0;
    let text = '';
    function render(list, depth, inLink) {
        if (depth > 12 || !Array.isArray(list)) throw Error();
        return list.map(node => {
            if (++count > 2048) throw Error();
            if (typeof node === 'string') {
                node = decodeText(node);
                size += node.length;
                if (size > 50000 || forbidden.test(node)) throw Error();
                text += node;
                return escapeText(node);
            }
            if (!Array.isArray(node) || !tags.has(node[0])) throw Error();
            const [tag, children, source] = node;
            const url = typeof source === 'string' && decodeText(source);
            if (tag === 'br' && node.length === 1) {
                text += '\n';
                return '<br>';
            }
            if (tag === 'br' || node.length !== (tag === 'a' ? 3 : 2)) throw Error();
            if (tag === 'a' && (noLinks || inLink || !validTextLink(url))) throw Error();
            const href = tag === 'a' ? ' href="' + escapeText(url) + '"' : '';
            return '<' + tag + href + '>' + render(children, depth + 1, inLink || tag === 'a') + '</' + tag + '>';
        }).join('');
    }
    try {
        const html = render(nodes, 0, false);
        if (html.length > 50000 || dynamic(text) || /<\/?[a-z][^>]*>/i.test(text)) return null;
        return { html, text, nodes };
    } catch { return null; }
}

export function parseFormatting(source, noLinks = false) {
    if (typeof source !== 'string' || source.length > 50000 || forbidden.test(source)) return null;
    let invalid = false;
    try {
        // Parse outside the browser DOM. Reject browser-repaired, unbalanced
        // or unknown markup before it can enter the visual editor.
        const root = parseFragment(source, {
            sourceCodeLocationInfo: true,
            onParseError: () => { invalid = true; },
        });
        let offset = 0;
        function convert(node, depth) {
            if (depth > 12) throw Error();
            const loc = node.sourceCodeLocation;
            if (loc?.startOffset !== offset) throw Error();
            if (node.nodeName === '#text') {
                offset = loc.endOffset;
                return escapeText(node.value);
            }
            const tag = aliases.get(node.tagName) || node.tagName;
            if (!tags.has(tag) || !loc?.startTag || (tag !== 'br' && !loc.endTag)) throw Error();
            if (tag === 'a') {
                if (node.attrs.length !== 1 || node.attrs[0].name !== 'href') throw Error();
            } else if (node.attrs.length) throw Error();
            offset = loc.startTag.endOffset;
            if (tag === 'br') return ['br'];
            const children = node.childNodes.map(n => convert(n, depth + 1));
            if (loc.endTag.startOffset !== offset) throw Error();
            offset = loc.endTag.endOffset;
            return tag === 'a' ? [tag, children, escapeText(node.attrs[0].value)] : [tag, children];
        }
        if (invalid) return null;
        const nodes = root.childNodes.map(n => convert(n, 0));
        return offset === source.length ? readTokens(nodes, noLinks) : null;
    } catch { return null; }
}

export function formattedValue(value, binding, options, ref, path) {
    if (!binding || typeof value !== 'string' || dynamic(value) || value.length > 50000) return null;
    if (binding.raw) {
        const paragraph = /^<p>([\s\S]*)<\/p>$/.exec(value);
        const parsed = parseFormatting(paragraph ? paragraph[1] : value, binding.noLinks);
        return parsed && { ...parsed, paragraph: !!paragraph };
    }
    if (/<\/?[a-z][^>]*>/i.test(value) || forbidden.test(value)) return null;
    const saved = options?.etchCanvasText;
    const tokens = saved?.ref === ref && saved.fields?.[path];
    const parsed = tokens && readTokens(tokens, binding.noLinks);
    if (parsed && (parsed.text === value || escapeText(parsed.text) === value)) return parsed;
    return { html: escapeText(value).replace(/\n/g, '<br>'), text: value };
}

export function withFormatting(options, ref, path, value) {
    const original = options?.etchCanvasText;
    const fields = original?.ref === ref && record(original.fields) ? original.fields : {};
    const nodes = value && (value.nodes.some(Array.isArray) || /[&<>]/.test(value.text)) ? value.nodes : undefined;
    if (!safeKey(path) || (!nodes && !own(fields, path))) return options;
    const next = setKey(fields, path, nodes);
    return setKey(options || {}, 'etchCanvasText', Object.keys(next).length ? { ref, fields: next } : undefined);
}
