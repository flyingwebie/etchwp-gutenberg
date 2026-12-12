import { binding, dynamic, own, record, safeKey, safeURL, setKey } from './model.js';

export function linkMode(url, home) {
    if (!url || /^[#?]|^\/(?!\/)/.test(url)) return 'internal';
    try {
        return new URL(url, home).origin === new URL(home).origin ? 'internal' : 'external';
    } catch {
        return 'external';
    }
}

export function validDestination(value) {
    if (typeof value !== 'string' || !value || dynamic(value) || !safeURL(value) ||
        /[\s\u0000-\u001f<>"\\]/.test(value)) return false;
    if (/^[#?]|^\/(?!\/)/.test(value)) return true;
    if (/^(mailto|tel):.+/i.test(value)) return true;
    if (!/^(https?:)?\/\/[^/]/i.test(value)) return false;
    try {
        const url = new URL(value, 'https://example.invalid');
        return !!url.hostname && !url.username && !url.password;
    } catch {
        return false;
    }
}

function prop(value) {
    const path = binding(value);
    return path?.[0] === 'props' && path.length > 1 ? path.slice(1).join('.') : null;
}

// Identify links by their href binding. A plain string property can be a
// button URL too. Never guess which button to edit from its current value.
export async function linkBindings(definition, load, parents = []) {
    const links = new Map();
    const stack = [...parents, definition.id];
    async function visit(block) {
        const attrs = block?.attrs?.attributes || {};
        if (block?.blockName === 'etch/component') {
            const ref = block.attrs?.ref;
            if (!Number.isSafeInteger(ref) || ref < 1 || stack.includes(ref) || !Object.values(attrs).some(prop)) return;
            const child = await load(ref);
            if (!child || child.error) return;
            for (const [name, anchor] of await linkBindings(child, load, stack)) {
                const key = prop(attrs[name]);
                if (!key) continue;
                const target = anchor.targetKey ? attrs[anchor.targetKey] ??
                    child.properties.find((f) => f?.key === anchor.targetKey)?.default : anchor.target;
                links.set(key, { target, targetKey: prop(target) });
            }
            return;
        }
        if (['etch/element', 'etch/dynamic-element'].includes(block?.blockName) &&
            (block.attrs?.tag === 'a' || block.blockName === 'etch/dynamic-element')) {
            const key = prop(attrs.href);
            if (key) links.set(key, { target: attrs.target, targetKey: prop(attrs.target) });
        }
        if (Array.isArray(block?.innerBlocks)) await Promise.all(block.innerBlocks.map(visit));
    }
    if (Array.isArray(definition.blocks)) await Promise.all(definition.blocks.map(visit));
    return links;
}

export function linkMetadata(metadata, ref, path, value) {
    const saved = metadata?.etchCanvasLinks;
    const links = setKey(saved && saved.ref === ref && record(saved.links) ? saved.links : {}, path, value);
    return setKey(metadata || {}, 'etchCanvasLinks', Object.keys(links).length ? { ref, links } : undefined);
}

export function linkOptions(fields, values, path, settings) {
    const result = new Map();
    if (!settings) return result;
    for (const field of fields) {
        if (!safeKey(field?.key) || field.type?.primitive !== 'string' || (field.type.specialized && field.type.specialized !== 'url')) continue;
        const fullKey = [...path, field.key].join('.');
        const anchor = settings.bindings.get(fullKey);
        if (!anchor && field.type.specialized !== 'url') continue;
        const raw = values[field.key] ?? field.default ?? '';
        if (typeof raw !== 'string' || dynamic(raw)) continue;
        const saved = settings.links?.[fullKey];
        const link = saved && saved.url === raw ? saved : { url: raw };
        const targetField = fields.find((f) => safeKey(f?.key) && [...path, f.key].join('.') === anchor?.targetKey);
        const target = targetField ? (values[targetField.key] ?? targetField.default ?? '') : anchor?.target;
        const pair = targetField && targetField.key !== field.key && targetField.type?.primitive === 'string' &&
            ['', '_self', '_blank'].includes(target) && ![...settings.bindings].some(([key, other]) =>
                key !== fullKey && other.targetKey === anchor.targetKey);
        result.set(field.key, {
            path: fullKey, link, canTarget: !!anchor, pair: pair ? targetField.key : null,
            blank: (pair ? target : (link.target ?? target)) === '_blank',
            hasOverride: !!saved && saved.url === raw,
        });
    }
    return result;
}

export function updateLink(values, key, options, link, targetChanged = false) {
    let next = targetChanged && !own(values, key) ? values : setKey(values, key, link?.url);
    if (options.pair && (targetChanged || !link?.url)) next = setKey(next, options.pair, link?.target);
    const store = link?.url && (link.id || link.target || link.mode) ?
        { ...link, ...(options.pair ? { paired: true } : {}) } : undefined;
    return [next, { path: options.path, value: store }];
}
