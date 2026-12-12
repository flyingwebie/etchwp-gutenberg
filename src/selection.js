import { record } from './model.js';

// A choice belongs to the exact preset that was visible when it was made.
// Parameters of other loops must never become editable through this control.
export function choiceFor(attributes) {
    const params = attributes.loopParams;
    return record(params) && Object.keys(params).length === 1 && record(params.$ecSelection)
        ? params.$ecSelection : null;
}

export function selectionIds(attributes, source) {
    const choice = choiceFor(attributes);
    if (!source || attributes.target || !choice || choice.loop !== attributes.loopId ||
        choice.version !== source.version || !Array.isArray(choice.ids)) return null;
    const ids = choice.ids;
    if (!ids.length || ids.length > 100 || (source.limit > 0 && ids.length > source.limit) ||
        new Set(ids).size !== ids.length || !ids.every(n => Number.isSafeInteger(n) && n > 0)) return null;
    return ids;
}

export function selectionDraft(attributes, source, ids, outside = {}) {
    const original = choiceFor(attributes);
    if (!ids) return original ? { loopParams: undefined } : {};
    const previous = selectionIds(attributes, source);
    if (previous?.length === ids.length && previous.every((id, i) => ids[i] === id &&
        original.outside?.['p' + id] === outside['p' + id])) return {};
    const choice = { loop: attributes.loopId, version: source.version, ids };
    if (Object.keys(outside).length) choice.outside = outside;
    return { loopParams: { $ecSelection: choice } };
}

export function outsideIds(attributes, source) {
    const outside = choiceFor(attributes)?.outside;
    return outside ? (selectionIds(attributes, source) || []).filter(id => outside['p' + id]) : [];
}

export function choicePath(contextId, loopId, source, include = []) {
    const query = new URLSearchParams({ contextId, loopId, version: source.version, view: 'choices' });
    if (include.length) query.set('include', include.join(','));
    return '/etch-canvas/v1/loop-items?' + query;
}

export function eligibleItems(attributes, data) {
    const outside = choiceFor(attributes)?.outside;
    const verified = (data.extra || []).filter(item => item.token && outside?.['p' + item.id] === item.token);
    return new Map([...verified, ...data.items].map(item => [item.id, item]));
}
