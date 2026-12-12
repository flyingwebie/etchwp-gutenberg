import { sectionBlocks } from './sections.js';
import { canEdit, openEditor, presets, useDefinition } from './etch.js';
import { itemTitle, label, loopSource } from './model.js';
import { loopField, referenceLocation } from './sources.js';
import { locate, useFields } from './providers.js';
import { fixedSource, LoopItems } from './loop-items.jsx';

const { useSelect, select } = wp.data;
const { Button, Dropdown, ToolbarButton } = wp.components;
const { BlockControls } = wp.blockEditor;
const { __, sprintf } = wp.i18n;

// Etch renders a loop as fragments. Its first visible child is the most
// precise scroll target, even when the sidebar was opened several sections away.
function revealSection(block) {
    const doc = document.querySelector('iframe[name="editor-canvas"]')?.contentDocument || document;
    const find = id => doc.getElementById('block-' + id);
    const element = find(block.clientId) || block.innerBlocks.map(child => find(child.clientId)).find(Boolean) ||
        [...select('core/block-editor').getBlockParents(block.clientId)].reverse().map(find).find(Boolean);
    element?.scrollIntoView({ block: 'center', behavior: 'instant' });
}

export function loopTitle(attrs) {
    return attrs.metadata?.name || loopSource(attrs, presets()).name || __('Loop items', 'etchwp-gutenberg');
}

function useLoopName(clientId) {
    return useSelect((get) => {
        const store = get('core/block-editor');
        const id = store.getBlockParentsByBlockName(clientId, 'etch/loop').at(-1);
        const attrs = id && store.getBlockAttributes(id);
        if (!attrs) return null;
        return loopTitle(attrs);
    }, [clientId]);
}

export function useParentLoops(clientId) {
    return useSelect((get) => {
        const store = get('core/block-editor');
        return store.getBlockParentsByBlockName(clientId, 'etch/loop')
            .map(id => store.getBlock(id)).filter(Boolean).reverse();
    }, [clientId]);
}

function sourceInstructions(list, loop, field, posts) {
    if (list) {
        const { type, group } = list;
        if (type === 'person') return sprintf(
            __('Choose View People to edit one profile in “%s”. Saving the profile updates that person wherever they appear.', 'etchwp-gutenberg'), group);
        return sprintf(__('Choose View entries to edit one item in “%s”. Saving updates it everywhere it appears.', 'etchwp-gutenberg'), group);
    }
    if (field && (posts || ['relationship', 'post', 'post_object'].includes(field.type))) {
        return sprintf(__('Edit the linked entries in WordPress. To change which ones appear, use Edit loop and open %1$s → %2$s.', 'etchwp-gutenberg'),
            field.group, field.title);
    }
    if (field) return sprintf(__('Use Edit loop to open %1$s → %2$s on this page. Save the page after editing.', 'etchwp-gutenberg'),
        field.group, field.title);
    if (loop.kind === 'local') return __('Choose Edit loop, select an item in the list and edit its fields. Apply your changes and save this page.', 'etchwp-gutenberg');
    if (loop.kind === 'shared') return __('Edit the shared list in Etch to update it everywhere. Use Edit loop to make a separate copy for this page.', 'etchwp-gutenberg');
    if (posts) return __('Open the original entry in WordPress to edit its content. The loop controls which entries appear here.', 'etchwp-gutenberg');
    return __('These values come from the loop. Check the loop’s source in Etch to see where to edit its items.', 'etchwp-gutenberg');
}

function FieldLocation({ location, source }) {
    const media = window.etchCanvasLinks?.media;
    switch (location.kind) {
        case 'title': return __('Title at the top of the editor', 'etchwp-gutenberg');
        case 'image': return source?.image || __('Featured image', 'etchwp-gutenberg');
        case 'alt': return media ? <>
            <a href={media} target="_blank" rel="noopener noreferrer">{__('Media Library', 'etchwp-gutenberg')}
                <span aria-hidden="true" className="dashicons dashicons-external" />
                <span className="screen-reader-text">{__('Opens in a new tab', 'etchwp-gutenberg')}</span>
            </a>{' → '}{__('Select the image → Alternative Text', 'etchwp-gutenberg')}
        </> : __('Ask a media editor to update Alternative Text in the Media Library.', 'etchwp-gutenberg');
        case 'content': return __('Main content area', 'etchwp-gutenberg');
        case 'excerpt': return __('Settings sidebar → Excerpt', 'etchwp-gutenberg');
        case 'slug': return __('Settings sidebar → Slug', 'etchwp-gutenberg');
        case 'index': return __('Automatic position in the list', 'etchwp-gutenberg');
        case 'acf':
        case 'metabox': {
            const provider = location.kind === 'acf' ? 'ACF' : 'Meta Box';
            const path = location.labels.length ? location.labels : [provider];
            return [...path, ...location.keys.map(label)].join(' → ');
        }
        case 'row': return location.keys.map(label).join(' → ');
        default: return __('Original entry', 'etchwp-gutenberg');
    }
}

export function LoopReferences({ block, fields, hasDraft }) {
    const { clientId, attributes } = block;
    const [showReferences, setShowReferences] = wp.element.useState(false);
    const [expanded, setExpanded] = wp.element.useState(false);
    const enabled = useSelect((get) => canEdit(get('core/block-editor'), clientId), [clientId]);
    const loop = loopSource(attributes, presets());
    const list = enabled && fixedSource(attributes, loop);
    const posts = !!list || presets()[attributes.loopId]?.config?.type === 'wp-query';
    const source = loopField(attributes, presets(), select('core/editor').getCurrentPostId());
    const field = locate(source, useFields(source));
    const title = loopTitle(attributes);
    return <section className="ec-references" aria-label={title}>
        <div className="ec-scope-note">
            <span className="dashicons dashicons-editor-ul" aria-hidden="true" />
            <strong>{title}</strong>
            {list ? <Button variant="secondary" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? __('Hide list', 'etchwp-gutenberg') :
                    list.type === 'person' ? __('View People', 'etchwp-gutenberg') : __('View entries', 'etchwp-gutenberg')}
            </Button> : enabled && <Button variant="secondary" disabled={hasDraft} onClick={() => openEditor(clientId)}
                title={hasDraft ? __('Apply or cancel your changes before editing the loop.', 'etchwp-gutenberg') : undefined}>
                {loop.kind === 'query' && !loop.count && !field ? __('View loop', 'etchwp-gutenberg') : __('Edit loop', 'etchwp-gutenberg')}
            </Button>}
            {!(list && expanded) && <p>{enabled ? sourceInstructions(list, loop, field, posts) :
                __('Ask an editor with access to this loop to update its items.', 'etchwp-gutenberg')}</p>}
        </div>
        {list && expanded && <>
            <LoopItems attributes={attributes} source={list} />
            <Button className="ec-choose-link" variant="secondary" disabled={hasDraft} onClick={() => openEditor(clientId)}
                title={hasDraft ? __('Apply or cancel your changes before editing the loop.', 'etchwp-gutenberg') : undefined}>
                {__('Edit selection', 'etchwp-gutenberg')}
            </Button>
        </>}
        {!!fields.length && <>
            <div className="ec-location-heading">{__('Where to edit each field', 'etchwp-gutenberg')}</div>
            <dl>
                {fields.map(({ key, name, value }) => <div key={key}>
                    <dt>{name}</dt>
                    <dd><FieldLocation source={list}
                        location={referenceLocation(value, attributes, posts, list?.fields)} />
                        {showReferences && <code>{value}</code>}</dd>
                </div>)}
            </dl>
            <Button className="ec-show-references" variant="tertiary" size="small" aria-expanded={showReferences}
                onClick={() => setShowReferences(!showReferences)}>
                {showReferences ? __('Hide field references', 'etchwp-gutenberg') : __('Show field references', 'etchwp-gutenberg')}
            </Button>
        </>}
    </section>;
}

export function Entry({ block, close }) {
    const { clientId, attributes, name } = block;
    const component = name === 'etch/component';
    const definition = useDefinition(component ? attributes.ref : null);
    const loop = component ? null : loopSource(attributes, presets());
    const source = !component && loopField(attributes, presets(), select('core/editor').getCurrentPostId());
    const field = locate(source, useFields(source));
    const enabled = useSelect((get) => canEdit(get('core/block-editor'), clientId), [clientId]);
    const example = itemTitle(component ? attributes.attributes : loop.rows?.[0]);
    const title = attributes.metadata?.name || definition?.name || loop?.name || field?.title || example ||
        (component ? __('Component', 'etchwp-gutenberg') : __('Loop items', 'etchwp-gutenberg'));
    const parentLoop = useLoopName(clientId);
    const loopName = component && parentLoop;
    const list = enabled && !source && fixedSource(attributes, loop);
    const summary = list ? sprintf(attributes.loopParams?.$ecSelection ? __('Custom list · %s', 'etchwp-gutenberg') :
        __('Automatic list · %s', 'etchwp-gutenberg'), list.group) :
        loopName ? sprintf(__('All items in %s', 'etchwp-gutenberg'), loopName) :
        component ? __('Component', 'etchwp-gutenberg') :
        loop.kind === 'local' ? __('Local list', 'etchwp-gutenberg') :
        loop.count ? __('Display count', 'etchwp-gutenberg') :
        loop.kind === 'shared' ? __('Shared list', 'etchwp-gutenberg') :
        field ? field.title : __('Protected loop', 'etchwp-gutenberg');
    return <Button className="ec-entry" disabled={!enabled} onClick={() => {
        if (!close) revealSection(block);
        close?.();
        openEditor(clientId);
    }}>
        <span aria-hidden="true" className={'dashicons dashicons-' + (component ? 'block-default' : 'editor-ul')} />
        <span><strong>{title}</strong><small>{summary}{!loopName && example && title !== example ? ' · ' + example : ''}</small></span>
        <span aria-hidden="true" className="dashicons dashicons-arrow-right-alt2" />
    </Button>;
}

function SingleTool({ block }) {
    const component = block.name === 'etch/component';
    const definition = useDefinition(component ? block.attributes.ref : null);
    if (component && !definition?.properties?.length) return null;
    const loop = !component && loopSource(block.attributes, presets());
    const list = !component && fixedSource(block.attributes, loop);
    const label = component ? __('Edit content', 'etchwp-gutenberg') :
        list?.type === 'person' ? __('Choose people', 'etchwp-gutenberg') :
        list ? __('Choose entries', 'etchwp-gutenberg') :
        loop.kind === 'query' && !loop.count ? __('View loop', 'etchwp-gutenberg') : __('Edit loop', 'etchwp-gutenberg');
    return <ToolbarButton className="ec-section-trigger" icon="edit" aria-label={label}
        onClick={() => openEditor(block.clientId)}>{label}</ToolbarButton>;
}

export function SectionTool({ clientId }) {
    const targets = useSelect((get) => {
        const store = get('core/block-editor');
        if (!canEdit(store, clientId) || store.hasMultiSelection()) return [];
        return sectionBlocks(store, clientId).filter(block => canEdit(store, block.clientId));
    }, [clientId]);
    if (!targets.length) return null;
    const label = __('Edit section', 'etchwp-gutenberg');
    return <BlockControls group="other">
        {targets.length === 1 ? <SingleTool block={targets[0]} /> :
            <Dropdown contentClassName="ec-section-popover" popoverProps={{ placement: 'bottom-start' }}
                renderToggle={({ isOpen, onToggle }) => (
                    <ToolbarButton className="ec-section-trigger" icon="edit" aria-label={label}
                        aria-expanded={isOpen} isPressed={isOpen} onClick={onToggle}>
                        {label}<span aria-hidden="true" className="dashicons dashicons-arrow-down-alt2" />
                    </ToolbarButton>
                )}
                renderContent={({ onClose }) => (
                    <div className="ec-section-options" role="group" aria-label={label}>
                        {targets.map(block => <Entry key={block.clientId} block={block} close={onClose} />)}
                    </div>
                )} />}
    </BlockControls>;
}
