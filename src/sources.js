import { binding, fieldAt, own, record, safeKey } from './model.js';

// Ancestors are ordered nearest first. Two nested loops may both use "item".
// Never attribute post-level ACF/Meta Box expressions to a repeated record.
export function referenceLoop(value, loops) {
    const path = binding(value);
    if (!path || ['this', 'props'].includes(path[0])) return null;
    return loops.find(({ attributes }) => path[0] === (attributes.itemId || 'item') ||
        (path.length === 1 && path[0] === attributes.indexId)) || null;
}

// Only a WordPress post loop gives "title" or "image" these meanings.
// In JSON, repeaters and custom loops they can be arbitrary row keys.
export function referenceLocation(value, attributes, posts, fields = {}) {
    const [alias, key, ...rest] = binding(value) || [];
    if (alias !== (attributes.itemId || 'item')) return { kind: 'index' };
    if (!key) return { kind: 'item' };
    if (!posts) return { kind: 'row', keys: [key, ...rest] };
    if (['metabox', 'acf'].includes(key) && rest.length) {
        const path = key + '.' + rest[0];
        const labels = own(fields, path) && fields[path];
        return { kind: key, labels: labels || [], keys: rest.slice(labels ? 1 : 0) };
    }
    if (key === 'image' && rest[0] === 'alt') return { kind: 'alt' };
    if (['image', 'featuredImage', 'thumbnail'].includes(key)) return { kind: 'image' };
    if (['title', 'post_title'].includes(key)) return { kind: 'title' };
    if (['content', 'post_content'].includes(key)) return { kind: 'content' };
    if (['excerpt', 'post_excerpt'].includes(key)) return { kind: 'excerpt' };
    if (['slug', 'post_name'].includes(key)) return { kind: 'slug' };
    return { kind: 'item' };
}

// A source is an address on this post, never a post ID supplied by the template.
// Only follow direct bindings. Loop aliases point back to their owning list.
export function fieldSource(path, scope = {}) {
    if (!path) return null;
    const [root, key, ...rest] = path;
    if (root === 'this' && ['acf', 'metabox'].includes(key) && rest.length && rest.every(safeKey)) {
        return { provider: key, keys: rest };
    }
    if (root === scope.loop?.alias && scope.loop.source) return scope.loop.source;
    const component = scope.component;
    if (root !== 'props' || !component || !key) return null;
    for (let size = path.length; size > 1; size--) {
        const lens = fieldAt(component.definition?.properties, component.values, path.slice(1, size));
        const forward = binding(lens?.value);
        if (forward) return fieldSource([...forward, ...path.slice(size)], component.parent);
    }
    return null;
}

function param(value, params) {
    if (typeof value !== 'string') return value;
    const match = value.match(/^(\$\w+)(?:\s*\?\?\s*(.+))?$/);
    if (match) value = own(params, match[1]) ? params[match[1]] : match[2];
    return typeof value === 'string' ? value.replace(/^(['"])([\w-]+)\1$/, '$2') : value;
}

export function relationshipRoute(attributes, presets, postId) {
    const { loopId, loopParams } = attributes;
    const preset = loopId && own(presets, loopId) ? presets[loopId] :
        Object.values(presets).find((item) => item?.key && item.key === (loopId || attributes.target));
    const rel = preset?.config?.args?.relationship;
    if (!record(rel)) return null;
    const protectedKeys = new Set(JSON.stringify(rel).match(/\$\w+/g) || []);
    const params = record(loopParams) ? loopParams : {};
    const id = param(rel.id, params);
    const from = own(rel, 'from');
    const ref = from ? rel.from : rel.to;
    const endpoint = param(ref, params);
    // Meta Box names the metabox after the opposite end of the relationship.
    if (from === own(rel, 'to') || !safeKey(id) || !/^[\w-]+$/.test(id) ||
        !['number', 'string'].includes(typeof endpoint) ||
        !(endpoint === 'this.id' || (Number(postId) > 0 && String(postId) === String(endpoint)))) {
        return { protectedKeys };
    }
    const side = from ? 'to' : 'from';
    // At first mount Etch can send the unresolved placeholder to MB before
    // "this" loads. Supply the actual ID for this render only.
    const preview = { ...params };
    const key = typeof ref === 'string' && ref.match(/^\$\w+/)?.[0];
    if (key && params[key] === 'this.id' && Number.isSafeInteger(postId) && postId > 0) preview[key] = postId;
    const idKey = typeof rel.id === 'string' && rel.id.match(/^\$\w+/)?.[0];
    if (idKey && params[idKey] === id) preview[idKey] = "'" + id + "'";
    return { protectedKeys, preview, source: { provider: 'metabox', keys: [id + '_' + side],
        boxId: id + '_relationships_' + side } };
}

export function loopField(attributes, presets, postId, parent = {}) {
    const route = relationshipRoute(attributes, presets, postId);
    if (route) return route.source || null;
    if (attributes.loopId || typeof attributes.target !== 'string') return null;
    return fieldSource(binding('{' + attributes.target + '}'), parent);
}
