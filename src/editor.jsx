import { componentImages, imageBindings } from './images.js';
import { textBindings, withFormatting } from './formatted-text.js';
import { enhance, withoutPlaceholders } from './canvas.jsx';
import { contentBlocks } from './sections.js';
import { Entry, useParentLoops } from './section-tool.jsx';
import { Fields, Items } from './fields.jsx';
import { binding, label, loopSource, setKey, validCount } from './model.js';
import { fixedSource, LoopItems } from './loop-items.jsx';
import { choicePath, eligibleItems, outsideIds, selectionDraft, selectionIds } from './selection.js';
import { canEdit, openAction, presets, useDefinition, useLinkBindings } from './etch.js';
import { loopField } from './sources.js';
import { FieldList, openSource, SourceLink, SourceNavigation, SourceTools } from './provider-ui.jsx';
import { linkMetadata } from './links.js';

const { useSelect, select, dispatch } = wp.data;
const { useState, useEffect } = wp.element;
const { __ } = wp.i18n;
const { PluginSidebar, PluginSidebarMoreMenuItem } = wp.editor;
const { Button, Modal, Notice, Spinner, TextControl } = wp.components;

function Navigator() {
    const blocks = useSelect((get) => contentBlocks(get('core/block-editor').getBlocks()), []);
    return <div className="ec-nav">
        <p>{__('Click text to edit it. Select a photo and choose Change image. For section settings, use the pencil in the toolbar or choose an item below.', 'etchwp-gutenberg')}</p>
        {blocks.length ? blocks.map((block) => <Entry key={block.clientId} block={block} />) :
            <p className="ec-note">{__('This page has no Etch components or loops.', 'etchwp-gutenberg')}</p>}
        <FieldList />
    </div>;
}

function suggestedFields(block) {
    const keys = new Set();
    function visit(child) {
        const path = binding(child.attributes.content);
        if (path?.length === 2 && path[0] === (block.attributes.itemId || 'item')) keys.add(path[1]);
        if (child.name !== 'etch/loop') child.innerBlocks.forEach(visit);
    }
    block.innerBlocks.forEach(visit);
    return [...keys].map((key) => ({ key, name: label(key), type: { primitive: 'string' } }));
}

function LoopForm({ block, loop: original, draft, change, row, invalidCount }) {
    const attributes = { ...block.attributes, ...draft };
    const loop = draft.target !== undefined ? loopSource(attributes, presets()) : original;
    const post = select('core/editor').getCurrentPostId();
    const source = loopField(attributes, presets(), post);
    const link = source && <SourceLink source={source} name={loop.name || __('Loop items', 'etchwp-gutenberg')} />;
    switch (loop.kind) {
        case 'local':
            return <Items rows={loop.rows} initial={row} suggested={suggestedFields(block)}
                onChange={(items) => change({ ...draft, target: JSON.stringify(items) })} />;
        case 'shared':
            return <>
                <p>{__('This list is shared across the site. Make a copy to edit it on this page. Future changes to the original list will no longer appear here.', 'etchwp-gutenberg')}</p>
                <Button variant="secondary" onClick={() => change({
                    target: JSON.stringify(loop.rows), loopId: undefined, loopParams: undefined,
                })}>{__('Use a local copy', 'etchwp-gutenberg')}</Button>
            </>;
        case 'query': {
            const list = fixedSource(block.attributes, loop);
            if (list) return <LoopItems attributes={attributes} source={list}
                onChoose={(ids, outside) => change(selectionDraft(block.attributes, list, ids, outside))} />;
            if (!loop.count) break;
            const { key, fallback } = loop.count;
            const values = attributes.loopParams || {};
            const update = value => change({ loopParams: setKey(values, key, value) });
            return <div className="ec-fields">
                {link}
                <p className="ec-note">{__('Show 1 to 100 entries here. The source, filters and order are protected.', 'etchwp-gutenberg')}</p>
                <div className="ec-field">
                    <TextControl __next40pxDefaultSize __nextHasNoMarginBottom type="number" label={__('Count', 'etchwp-gutenberg')}
                        min={1} max={100} step={1} value={values[key] ?? fallback ?? ''} aria-invalid={invalidCount}
                        onChange={value => update(value === '' ? '' : Number(value))} />
                    {invalidCount && <span role="alert">{__('Enter a whole number from 1 to 100 or use the preset.', 'etchwp-gutenberg')}</span>}
                    {values[key] !== undefined && <Button variant="link" onClick={() => update(undefined)}>
                        {__('Use preset', 'etchwp-gutenberg')}
                    </Button>}
                </div>
            </div>;
        }
    }
    if (link) return link;
    return <div className="ec-items-intro">
        <strong>{__('Protected loop', 'etchwp-gutenberg')}</strong>
        <p>{__('This list updates automatically. We couldn’t verify individual entries here. Ask your site manager which records supply this section before changing them.', 'etchwp-gutenberg')}</p>
    </div>;
}

function Dialog({ request, close }) {
    const { clientId } = request;
    const [block] = useState(() => select('core/block-editor').getBlock(clientId));
    const [draft, change] = useState({});
    const component = block?.name === 'etch/component';
    const loops = useParentLoops(clientId);
    const definition = useDefinition(component ? block.attributes.ref : null);
    const loop = component || !block ? null : loopSource(block.attributes, presets());
    const editable = useSelect((get) => {
        const store = get('core/block-editor');
        return store.getBlockName(clientId) && canEdit(store, clientId) &&
            !store.getBlockParentsByBlockName(clientId, 'etch/component').length;
    }, [clientId]);
    const [conflict, warn] = useState(false);
    const list = loop && fixedSource(block.attributes, loop);
    const [checking, setChecking] = useState(false);
    const [unavailable, setUnavailable] = useState(false);
    const mounted = wp.element.useRef(true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    const viewOnly = loop && !['local', 'shared'].includes(loop.kind) && !loop.count &&
        !(list && Object.keys(draft).length);
    const count = loop?.count && draft.loopParams?.[loop.count.key];
    const invalidCount = !!loop?.count && count !== undefined && !validCount(count);
    const [invalid, setInvalid] = useState({});
    const onInvalid = wp.element.useCallback((path, value) => {
        setInvalid((prev) => !!prev[path] === value ? prev : setKey(prev, path, value || undefined));
    }, []);
    const bindings = useLinkBindings(definition);
    const imageSlots = wp.element.useMemo(() => imageBindings(definition?.blocks), [definition]);
    const text = wp.element.useMemo(() => textBindings(definition?.blocks), [definition]);
    if (!editable || !block) return null;
    const metadata = draft.metadata ?? block.attributes.metadata;
    const saved = metadata?.etchCanvasLinks;
    const options = draft.options ?? block.attributes.options;
    const images = loops.length ? null : componentImages(definition, draft.attributes ?? block.attributes.attributes, imageSlots);
    const settings = {
        images, replaceImage: (target, image) => updateFields(target.replace(image)),
        bindings, onInvalid, loops, options, text, ref: block.attributes.ref, hasDraft: !!Object.keys(draft).length,
        links: saved && saved.ref === block.attributes.ref ? saved.links : {} };
    function updateFields(attributes, link, format) {
        const next = { ...draft, attributes };
        if (format) {
            const updated = withFormatting(options, block.attributes.ref, format.path, format.value);
            if (updated !== options) next.options = updated;
        }
        if (link) next.metadata = linkMetadata(metadata, block.attributes.ref, link.path, link.value);
        change(next);
    }
    const focused = definition?.properties?.find((field) => field.key === request.key && field.type?.specialized === 'repeater');
    const title = focused?.name || block.attributes.metadata?.name || definition?.name || loop?.name || (component ?
        __('Edit content', 'etchwp-gutenberg') : __('Edit loop', 'etchwp-gutenberg'));
    async function apply() {
        if (viewOnly || invalidCount || checking || Object.keys(invalid).length) return;
        if (list && draft.loopParams) {
            const next = { ...block.attributes, ...draft };
            const ids = selectionIds(next, list);
            const path = choicePath(select('core/editor').getCurrentPostId(), block.attributes.loopId, list, outsideIds(next, list));
            setChecking(true);
            try {
                const current = await wp.apiFetch({ path });
                const eligible = current.available && eligibleItems(next, current);
                if (!eligible || !ids?.every(id => eligible.has(id))) {
                    throw new Error();
                }
            } catch {
                if (mounted.current) setUnavailable(true);
                return;
            } finally {
                if (mounted.current) setChecking(false);
            }
            if (!mounted.current) return;
        }
        const store = select('core/block-editor');
        const latest = store.getBlockAttributes(clientId);
        if (!latest || !canEdit(store, clientId) ||
            ['ref', 'attributes', 'target', 'loopId', 'loopParams', 'metadata', 'options'].some((key) => latest[key] !== block.attributes[key])) {
            warn(true);
            return;
        }
        dispatch('core/block-editor').updateBlockAttributes(clientId, draft);
        close();
    }
    const navigate = Object.keys(draft).length ? null : (field) => {
        close();
        openSource(field);
    };
    return <Modal title={title} className="ec-modal" onRequestClose={close} shouldCloseOnClickOutside={false}>
        <SourceNavigation.Provider value={navigate}>
        {conflict && <Notice isDismissible={false} status="warning">
            {__('This block changed while you were editing. Reopen it to load the latest version.', 'etchwp-gutenberg')}
        </Notice>}
        {unavailable && <Notice isDismissible={false} status="warning">
            {__('Could not verify the current selection. Reopen this list to check its entries and your access.', 'etchwp-gutenberg')}
        </Notice>}
        {component ? !definition || (!definition.error && !bindings) ? <Spinner /> : definition.error ?
            <p>{__('Could not read the component. Use the Etch inspector or reload the editor.', 'etchwp-gutenberg')}</p> :
            <Fields fields={focused ? [focused] : definition.properties} values={draft.attributes || block.attributes.attributes || {}}
                focus={request} onChange={updateFields} settings={settings} /> :
            <div inert={checking ? true : undefined}>
                <LoopForm block={block} loop={loop} draft={draft} change={change} row={request.row} invalidCount={invalidCount} />
            </div>}
        </SourceNavigation.Provider>
        <div className="ec-footer">
            <Button variant={viewOnly ? 'secondary' : 'tertiary'} onClick={close}>
                {viewOnly ? __('Close', 'etchwp-gutenberg') : __('Cancel', 'etchwp-gutenberg')}
            </Button>
            {!viewOnly && <Button variant="primary" isBusy={checking} disabled={checking || !Object.keys(draft).length || conflict || invalidCount || !!Object.keys(invalid).length} onClick={apply}>
                {__('Apply changes', 'etchwp-gutenberg')}
            </Button>}
        </div>
    </Modal>;
}

function ContentTools() {
    const [request, setRequest] = useState(null);
    useEffect(() => {
        wp.hooks.addAction(openAction, 'etch-canvas/dialog', setRequest);
        return () => wp.hooks.removeAction(openAction, 'etch-canvas/dialog');
    }, []);
    return <>
        <SourceTools />
        <PluginSidebarMoreMenuItem target="content" icon="edit-page">
            {__('Etch content', 'etchwp-gutenberg')}
        </PluginSidebarMoreMenuItem>
        <PluginSidebar name="content" icon="edit-page" title={__('Etch content', 'etchwp-gutenberg')}>
            <Navigator />
        </PluginSidebar>
        {request && <Dialog key={request.clientId} request={request} close={() => setRequest(null)} />}
    </>;
}

wp.hooks.addFilter('editor.BlockEdit', 'etch-canvas/inline', enhance, 20);
wp.hooks.addFilter('editor.BlockListBlock', 'etch-canvas/placeholders', withoutPlaceholders);
wp.plugins.registerPlugin('etch-canvas', { render: ContentTools });
