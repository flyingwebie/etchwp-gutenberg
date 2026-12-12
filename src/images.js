import { binding, dynamic, fieldAt, fieldChoices, inlineValue, record } from './model.js';
import { validDestination } from './links.js';

export function imageURL(value) {
    return typeof value === 'string' && /^(https?:\/\/|\/(?!\/))/i.test(value) && validDestination(value);
}

export function libraryImage(media) {
    if (!media || !Number.isSafeInteger(media.id) || media.id < 1 || !imageURL(media.url) ||
        (media.type !== 'image' && !/^image\//.test(media.mime))) return null;
    const alt = typeof media.alt === 'string' && !dynamic(media.alt) && !/[<>]/.test(media.alt) ? media.alt : '';
    return { id: String(media.id), url: media.url, alt };
}

function imageSource(name, attrs) {
    if (name === 'etch/dynamic-image') return attrs.attributes?.mediaId ? 'mediaId' : 'src';
    if (name === 'etch/element' && attrs.tag === 'img') return 'src';
    return null;
}

function plain(value) {
    return value == null || (typeof value === 'string' && !dynamic(value));
}

function mediaId(value) {
    return value == null || value === '' || (typeof value === 'string' && /^\d+$/.test(value)) ||
        (Number.isSafeInteger(value) && value > 0);
}

function decorative(values) {
    return values['aria-hidden'] === 'true' || ['none', 'presentation'].includes(values.role);
}

function selectable(attrs) {
    const values = attrs.attributes || {};
    return !attrs.script?.code && !values.srcset && !values.srcSet;
}

// A standalone image is written through its saved block. Never disconnect a
// provider expression, shortcode, picture source or developer-controlled set.
export function standaloneImage(name, attrs) {
    const source = imageSource(name, attrs);
    const values = attrs?.attributes || {};
    if (!source || !record(values) || !selectable(attrs) || !plain(values.src) || !mediaId(values.mediaId)) return null;
    const byId = source === 'mediaId';
    return {
        value: values[source], byId,
        replace(image) {
            const id = typeof values.mediaId === 'number' ? Number(image.id) : image.id;
            const next = { ...values, [source]: byId ? id : image.url };
            if (byId && values.src) next.src = image.url;
            // Keep intentionally decorative images and separately bound alt text.
            if (!decorative(values) && values.alt !== '' && plain(values.alt) && (!byId || values.alt != null)) {
                next.alt = image.alt;
            }
            return next;
        },
    };
}

function prop(value) {
    const path = binding(value);
    return path?.[0] === 'props' && path.length > 1 ? path.slice(1).join('.') : null;
}

// Match the src and alt of the same image. Never infer a pair from a label,
// a filename or the URL, which may be reused across several components.
export function imageBindings(blocks) {
    const result = new Map();
    const altOwners = new Map();
    function visit({ blockName, attrs = {}, innerBlocks = [] }) {
        const source = imageSource(blockName, attrs);
        const values = attrs.attributes || {};
        const path = source && prop(values[source]);
        // A shared heading or caption must survive a change of photo.
        if (attrs.content) altOwners.set(prop(attrs.content), null);
        for (const [key, value] of Object.entries(values)) {
            const field = prop(value);
            if (!field) continue;
            const owner = key === 'alt' ? path : null;
            if (!altOwners.has(field)) altOwners.set(field, owner);
            else if (altOwners.get(field) !== owner) altOwners.set(field, null);
        }
        if (blockName === 'etch/component' || blockName === 'etch/loop' || attrs.tag === 'picture') return;
        if (path) {
            const previous = result.get(path);
            const alt = decorative(values) ? null : prop(values.alt);
            const byId = source === 'mediaId';
            if (!selectable(attrs) || previous === null || (previous && previous.byId !== byId)) {
                result.set(path, null);
            } else {
                result.set(path, { byId, alt: previous && previous.alt !== alt ? null : alt });
            }
        }
        for (const child of innerBlocks) visit(child);
    }
    for (const block of blocks || []) visit(block);
    for (const [path, slot] of result) {
        if (slot && altOwners.get(slot.alt) !== path) slot.alt = null;
    }
    return result;
}

export function componentImages(definition, values = {}, bindings = imageBindings(definition?.blocks)) {
    const result = new Map();
    const fields = definition?.properties;
    for (const [path, slot] of bindings) {
        if (!slot) continue;
        const lens = fieldAt(fields, values, path.split('.'));
        if (!lens || fieldChoices(lens.field, lens.value)) continue;
        const { specialized, primitive } = lens.field.type;
        if (slot.byId) {
            if (!mediaId(lens.value) || !['number', 'string'].includes(primitive) ||
                (specialized && specialized !== 'wpMediaId')) continue;
        } else if (primitive !== 'string' || !plain(lens.value) ||
            (specialized && !['url', 'image'].includes(specialized))) continue;
        const alt = slot.alt?.split('.');
        result.set(path, {
            byId: slot.byId, value: lens.value, name: lens.field.name || path,
            replace(image) {
                const id = primitive === 'number' ? Number(image.id) : image.id;
                const next = lens.write(slot.byId ? id : image.url);
                const description = alt && fieldAt(fields, next, alt);
                return description && inlineValue(description) && description.value !== '' ?
                    description.write(image.alt) : next;
            },
        });
    }
    return result;
}
