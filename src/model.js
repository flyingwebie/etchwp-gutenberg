// Etch stores instance props in attributes.attributes. Groups can be native
// objects, serialized JSON or Etch expressions wrapping JSON in another {}.
export const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export const safeKey = (key) => typeof key === 'string' && key.length > 0 &&
    !['__proto__', 'prototype', 'constructor'].includes(key);
export const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
export const dynamic = (value) => typeof value === 'string' &&
    /[{}]|\[\/?[a-z][\w-]*(?:\s[^\]]*)?\]/i.test(value);
export const safeURL = (url) => {
    const compact = String(url).replace(/[\x00-\x20]/g, '');
    return !/^[^/?#]*:/.test(compact) || /^(?:https?|mailto|tel):/i.test(compact);
};

export function binding(text) {
    const match = typeof text === 'string' &&
        text.match(/^\{([\w-]+(?:\.[\w-]+)*)\}$/);
    if (!match) return null;
    const path = match[1].split('.');
    return path.every(safeKey) ? path : null;
}

export function unpack(raw, list = false) {
    const empty = list ? [] : {};
    const valid = list ? Array.isArray : record;
    if (valid(raw)) return { value: raw, pack: (value) => value };
    if (raw == null || raw === '') {
        return { value: empty, pack: (value) => '{' + JSON.stringify(value) + '}' };
    }
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    const wrapped = text.startsWith(list ? '{[' : '{{') && text.endsWith(list ? ']}' : '}}');
    try {
        const value = JSON.parse(wrapped ? text.slice(1, -1) : text, (_, item) => {
            if (typeof item === 'number' && (!Number.isFinite(item) ||
                (Number.isInteger(item) && !Number.isSafeInteger(item)))) throw new RangeError();
            return item;
        });
        if (!valid(value)) return null;
        return { value, pack: (next) => wrapped ? '{' + JSON.stringify(next) + '}' : JSON.stringify(next) };
    } catch {
        return null;
    }
}

export function setKey(object, key, value) {
    const next = { ...object };
    if (value === undefined) delete next[key];
    else if (safeKey(key)) next[key] = value;
    return next;
}

// Return a lens for one declared prop. Don't invent properties or walk through
// conditionals, object data, repeaters, or externally supplied expressions.
export function fieldAt(properties, values, path) {
    const [key, ...rest] = path;
    if (!safeKey(key) || !Array.isArray(properties) || !record(values)) return null;
    const field = properties.find((item) => item?.key === key);
    if (!field?.type) return null;
    const raw = own(values, key) ? values[key] : undefined;
    if (!rest.length) {
        return { field, raw, value: raw ?? field.default, write: (value) => setKey(values, key, value) };
    }
    if (field.type.specialized !== 'group') return null;
    const group = unpack(raw);
    if (!group) return null;
    const child = fieldAt(field.properties, group.value, rest);
    if (!child) return null;
    return { ...child, write: (value) => setKey(values, key, group.pack(child.write(value))) };
}

export function inlineValue(lens) {
    if (!lens || dynamic(lens.value)) return false;
    const { primitive, specialized } = lens.field.type;
    return primitive === 'string' && !specialized &&
        (lens.value == null || typeof lens.value === 'string') && !fieldChoices(lens.field, lens.value);
}

export function loopSource(attributes, presets = {}) {
    const { loopId, target = '' } = attributes;
    if (!loopId && typeof target === 'string' && target.trim().startsWith('[')) {
        const local = unpack(target, true);
        if (local) return { kind: 'local', rows: local.value };
    }
    const preset = loopId && own(presets, loopId) ? presets[loopId] :
        Object.values(presets).find((item) => item?.key && item.key === (loopId || target));
    if (!preset?.config) return { kind: 'dynamic' };
    if (preset.config.type === 'json' && Array.isArray(preset.config.data) &&
        (!loopId || !target) && !Object.keys(attributes.loopParams || {}).length) {
        return { kind: 'shared', rows: preset.config.data, name: preset.name };
    }
    if (loopId && preset.config.args && preset.config.type !== 'json') {
        const { type, args } = preset.config;
        const params = queryParams(args, attributes.loopParams);
        return { kind: 'query', name: preset.name, params, count: type === 'wp-query' && countParameter(args, params, attributes.loopParams) };
    }
    return { kind: 'dynamic', name: preset.name };
}

// A developer may reuse $count in a filter or a relationship. Only allow
// a literal, independent page-size override. Keep all other values intact.
function countParameter({ posts_per_page, ...rest }, params, overrides = {}) {
    if (typeof posts_per_page !== 'string') return null;
    const key = posts_per_page.trim().match(/^(\$\w+)(?:\s*\?\?\s*-?\d+)?$/)?.[1];
    if (!key || queryParams(rest).some(item => item.key === key)) return null;
    if (overrides != null && !record(overrides)) return null;
    const current = overrides?.[key];
    if (current != null && (!['number', 'string'].includes(typeof current) || !/^-?\d+$/.test(String(current)))) return null;
    return params.find(item => item.key === key);
}

export const validCount = (value) => Number.isInteger(value) && value >= 1 && value <= 100;

// Etch query placeholders use $count or $count ?? 3. Preserve the dollar
// sign and any existing keys, and leave the preset and its arguments alone.
export function queryParams(args, overrides = {}) {
    const params = new Map();
    function visit(value) {
        if (typeof value === 'string') {
            for (const [, key, fallback] of value.matchAll(/(\$\w+)(?:\s*\?\?\s*(-?\d+(?:\.\d+)?|true|false|'[^']*'))?/g)) {
                if (params.get(key) !== undefined) continue;
                let parsed;
                if (fallback !== undefined) {
                    parsed = fallback.startsWith("'") ? fallback.slice(1, -1) :
                        ['true', 'false'].includes(fallback) ? fallback === 'true' : Number(fallback);
                }
                params.set(key, parsed);
            }
        } else if (value && typeof value === 'object') {
            Object.values(value).forEach(visit);
        }
    }
    visit(args);
    for (const key of Object.keys(overrides || {})) {
        if (safeKey(key) && !params.has(key)) params.set(key, undefined);
    }
    return Array.from(params, ([key, fallback]) => ({ key, fallback }));
}

export function move(rows, from, to) {
    if (from < 0 || from >= rows.length || to < 0 || to >= rows.length) return rows;
    const next = rows.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
}

export function label(key) {
    return key.replace(/^\$/, '').replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^./, (c) => c.toUpperCase());
}

export function options(field) {
    const text = field.selectOptionsString;
    const entries = typeof text === 'string' && text.trim() ? text.split('\n') : field.options;
    if (!Array.isArray(entries)) return [];
    return entries.map((entry) => {
        if (record(entry)) return { label: String(entry.label ?? entry.value ?? ''), value: String(entry.value ?? '') };
        const [name, value = name] = String(entry).split(' : ');
        return { label: name.trim(), value: value.trim() };
    }).filter((option) => option.value);
}

// Some components describe two literal choices in a plain string's label.
// Only infer a select when the default or current value confirms that format.
// An explicit Etch option list always takes precedence.
export function fieldChoices(field, current) {
    const { primitive, specialized } = field.type || {};
    if (primitive !== 'string' || (specialized && specialized !== 'select') || dynamic(current)) return null;
    const choices = options(field);
    if (choices.length) return { choices };
    if (specialized || typeof field.name !== 'string') return null;
    const pair = field.name.match(/^(.+?)\s+\(([a-z][\w-]*)\s+or\s+([a-z][\w-]*)\)$/i);
    if (!pair || pair[2] === pair[3]) return null;
    const values = pair.slice(2);
    if (![current, field.default].some(value => values.includes(value))) return null;
    return { name: pair[1], choices: values.map(value => ({ value, label: label(value) })) };
}

export function guessFields(rows) {
    const fields = new Map();
    for (const row of rows) {
        if (!record(row)) continue;
        for (const [key, value] of Object.entries(row)) {
            if (safeKey(key) && !fields.has(key) && ['string', 'number', 'boolean'].includes(typeof value)) {
                fields.set(key, { key, name: label(key), type: { primitive: typeof value } });
            }
        }
    }
    return [...fields.values()];
}

export function itemTitle(value) {
    const list = record(value) ? [value.title, value.name, value.label, ...Object.values(value)] : [value];
    return list.find((v) => typeof v === 'string' && v.trim() && !dynamic(v) &&
        !v.includes('<') && !/^https?:/.test(v) && !/^\d+$/.test(v))?.trim().slice(0, 64);
}
