import { linkBindings } from './links.js';

const { useEffect, useState } = wp.element;
const definitions = new Map();

function loadDefinition(ref) {
    if (!definitions.has(ref)) {
        const request = wp.apiFetch({ path: '/etch-api/components/' + ref + '?_fields=id,name,properties,blocks' })
            .then((data) => {
                if (data?.id !== ref || !Array.isArray(data.properties)) throw new Error();
                return data;
            }).catch(() => {
                definitions.delete(ref);
                return { id: ref, error: true };
            });
        definitions.set(ref, request);
    }
    return definitions.get(ref);
}

export function useDefinition(ref) {
    const [item, setItem] = useState();
    useEffect(() => {
        if (!Number.isSafeInteger(ref) || ref < 1) return;
        let active = true;
        loadDefinition(ref).then((definition) => {
            if (active) setItem(definition);
        });
        return () => { active = false; };
    }, [ref]);
    return item?.id === ref ? item : undefined;
}

// Only trace forwarded button props when the user opens a component dialog.
export function useLinkBindings(definition) {
    const [bindings, setBindings] = useState();
    useEffect(() => {
        if (!definition || definition.error) return;
        let active = true;
        linkBindings(definition, loadDefinition).then((map) => {
            if (active) setBindings(map);
        });
        return () => { active = false; };
    }, [definition]);
    return bindings;
}

export const presets = () => window.etchGlobal?.loops || {};
export const openAction = 'etchCanvas.open';
export const openEditor = (clientId, row, key) => wp.hooks.doAction(openAction, { clientId, row, key });
export const canEdit = (store, id) => store.getBlockEditingMode(id) !== 'disabled' &&
    !store.getSettings().readOnly;
