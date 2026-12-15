import { ImageTool } from './image-tool.jsx';
import { binding, fieldAt, inlineValue, loopSource, unpack } from './model.js';
import { htmlTree, replaceLeaf } from './html.js';
import { canEdit, openEditor, presets, useDefinition } from './etch.js';
import { fieldSource, loopField, relationshipRoute } from './sources.js';
import { locate, nativeTarget, useFields } from './providers.js';
import { openSource } from './provider-ui.jsx';
import { SectionTool } from './section-tool.jsx';
import { formattedValue, parseFormatting, textBindings, withFormatting } from './formatted-text.js';
import { choicePath, eligibleItems, outsideIds, selectionIds } from './selection.js';

const { createContext, useContext, useMemo, useState } = wp.element;
const { RichText, useBlockProps } = wp.blockEditor;
const { __ } = wp.i18n;
const Scope = createContext({});
const containers = new Set(['core/group', 'core/columns', 'core/column', 'core/cover']);
const formats = ['core/bold', 'core/italic', 'core/link', 'core/strikethrough', 'core/code',
    'core/subscript', 'core/superscript'];

function Instance({ Original, block, parent }) {
    const definition = useDefinition(block.attributes.ref);
    const scope = useMemo(() => ({
        component: { id: block.clientId, ref: block.attributes.ref, definition, values: block.attributes.attributes || {},
            options: block.attributes.options, text: textBindings(definition?.blocks), parent },
    }), [block.clientId, block.attributes, parent, definition]);
    return <Scope.Provider value={scope}>
        <Original {...block} />
    </Scope.Provider>;
}

// Use the same Etch preview endpoint as a native WP query. Only pass the
// resolved rows to the preview component. Never persist them in the block.
const automaticPreview = {};
function useSelectionPreview(attributes, post) {
    const { loopId } = attributes;
    const source = window.etchCanvasLinks?.loopSources?.[loopId];
    const ids = selectionIds(attributes, source);
    const args = ids && presets()[loopId]?.config?.args;
    const path = args && JSON.stringify([post, args, attributes.loopParams]);
    // On first load suppress the automatic query until the saved IDs resolve.
    // On edits keep the previous cards mounted so Etch retains their locks.
    const [result, setResult] = useState(() => path ? { loopId, target: '[]' } : null);
    wp.element.useEffect(() => {
        if (!path) {
            setResult(null);
            return;
        }
        const request = new AbortController();
        async function preview() {
            const extra = outsideIds(attributes, source);
            let verified = [];
            if (extra.length) {
                const current = await wp.apiFetch({ path: choicePath(post, loopId, source, extra), signal: request.signal });
                if (!current.available) throw Error();
                const entries = eligibleItems(attributes, current);
                verified = extra.filter(id => entries.get(id)?.token);
            }
            const query = async (picks, outside) => {
                if (!picks.length) return [];
                const params = { ...args, post__in: picks, orderby: 'post__in', post_status: 'publish', ignore_sticky_posts: true };
                if (outside) {
                    delete params.tax_query;
                    params.has_password = false;
                }
                const path = '/etch-api/queries/wp-query?query_args=' + encodeURIComponent(JSON.stringify(params));
                const { data } = await wp.apiFetch({ path, signal: request.signal });
                return data.filter(item => picks.includes(item.id));
            };
            const groups = await Promise.all([query(ids.filter(id => !verified.includes(id)), false), query(verified, true)]);
            return groups.flat();
        }
        preview().then(data => {
            if (request.signal.aborted) return;
            const rows = ids.map(id => data.find(item => item.id === id)).filter(Boolean);
            setResult({ loopId, target: rows.length ? JSON.stringify(rows) : null });
        }).catch(() => {
            if (!request.signal.aborted) setResult({ loopId, failed: true });
        });
        return () => request.abort();
    }, [path, loopId]);
    if (!path) return null;
    return result?.loopId === loopId ? result : automaticPreview;
}

function Loop({ Original, block, parent }) {
    const { clientId, attributes } = block;
    const post = wp.data.useSelect((get) => get('core/editor').getCurrentPostId(), []);
    const selected = useSelectionPreview(attributes, post);
    const preview = useMemo(() => {
        if (selected?.target) return { ...attributes, loopId: undefined, loopParams: undefined, target: selected.target };
        if (selected) return { ...attributes, loopParams: undefined };
        const route = relationshipRoute(attributes, presets(), post);
        return route?.preview && attributes.loopId && attributes.loopParams && locate(route.source)
            ? { ...attributes, loopParams: route.preview } : attributes;
    }, [attributes, post, selected]);
    const scope = useMemo(() => {
        let owner;
        const path = binding('{' + attributes.target + '}');
        const component = parent.component;
        if (!component && !parent.loop) {
            const source = loopSource(attributes, presets());
            if (source.kind === 'local') owner = { id: clientId, length: source.rows.length };
        } else if (component && !component.parent.component && !parent.loop &&
            !attributes.loopId && path?.[0] === 'props' && path.length === 2) {
            const prop = fieldAt(component.definition?.properties, component.values, path.slice(1));
            const rows = prop?.field.type.specialized === 'repeater' && unpack(prop.raw, true);
            if (rows) owner = { id: component.id, length: rows.value.length, key: path[1] };
        }
        const source = loopField(attributes, presets(), post, parent);
        return { ...parent, loop: { alias: attributes.itemId || 'item', owner, source } };
    }, [clientId, attributes, parent, post]);
    return <Scope.Provider value={scope}>
        {selected?.failed && <p role="alert">{__('The custom list preview could not load. Showing the automatic list.', 'etchwp-gutenberg')}</p>}
        <Original {...block} attributes={preview} />
    </Scope.Provider>;
}

// Follow direct forwarding through nested instances. A template child is a
// preview, so a change must always terminate at a persisted instance or loop.
function resolve(scope, path) {
    if (!path) return null;
    const [root, ...keys] = path;
    if (scope.loop?.alias === root && scope.loop.owner) return { loop: scope.loop.owner };
    const component = scope.component;
    if (root !== 'props' || !component || !keys.length) return null;
    const lens = fieldAt(component.definition?.properties, component.values, keys);
    if (!lens) return null;
    if (binding(lens.raw)) return resolve(component.parent, binding(lens.raw));
    if (component.parent.component || component.parent.loop || scope.loop || !inlineValue(lens)) return null;
    const key = keys.join('.');
    const policy = component.text.get(key);
    const formatted = policy && !policy.raw && formattedValue(lens.value ?? '', policy, component.options, component.ref, key);
    return {
        formatted, noLinks: policy?.noLinks,
        label: lens.field.name || keys.join(' '),
        value: lens.value ?? '',
        id: component.id,
        write(value) {
            const store = wp.data.select('core/block-editor');
            const attrs = store.getBlockAttributes(component.id);
            if (!attrs || attrs.ref !== component.ref || !canEdit(store, component.id)) return;
            const latest = fieldAt(component.definition.properties, attrs.attributes || {}, keys);
            if (!inlineValue(latest)) return;
            const patch = {};
            if (formatted) {
                const parsed = parseFormatting(value, policy.noLinks);
                if (!parsed) return false;
                const updated = withFormatting(attrs.options, component.ref, key, parsed);
                if (updated !== attrs.options) patch.options = updated;
                value = parsed.text;
            }
            patch.attributes = latest.write(value);
            wp.data.dispatch('core/block-editor').updateBlockAttributes(component.id, patch);
        },
    };
}

function RowTarget({ owner, block, Original, field }) {
    // All iterations share Gutenberg client IDs. Only preselect a row when
    // there is a one-to-one mapping. Otherwise present the entire list.
    const activate = (event) => {
        event.preventDefault();
        event.stopPropagation();
        const el = event.currentTarget;
        if (field) {
            // A unique visible value can help the editor find a row. Do not
            // write to it, or guess using indexes when the preview is stale.
            const text = el.textContent.trim();
            const matches = text ? [...field.node.querySelectorAll('input[type="text"], textarea')]
                .filter((input) => !input.closest('.acf-clone, .rwmb-clone-template') && input.value.trim() === text) : [];
            const row = matches.length === 1 && matches[0].closest('.acf-row, .rwmb-clone, .layout');
            openSource(field, row || undefined);
            return;
        }
        const targets = el.ownerDocument.querySelectorAll('[data-ec-row="' + CSS.escape(block.clientId) + '"]');
        const index = targets.length === owner.length ? Array.from(targets).indexOf(el) : -1;
        openEditor(owner.id, index >= 0 ? index : undefined, owner.key);
    };
    return <span className="ec-row" data-ec-row={block.clientId} role="button" tabIndex={0}
        aria-label={field ? wp.i18n.sprintf(__('Edit %s', 'etchwp-gutenberg'), field.title) : __('Edit loop items', 'etchwp-gutenberg')}
        onMouseDownCapture={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onClickCapture={activate}
        onKeyDown={(e) => { if (['Enter', ' '].includes(e.key)) activate(e); }}>
        <Original {...block} isSelected={false} />
    </span>;
}

function HtmlPart({ node, label, onEdit, allowed = formats, path = '0' }) {
    const Tag = node.tagName || wp.element.Fragment;
    if (node.parts) return <Tag {...node.attrs}>
        {node.parts.map((child, i) => <HtmlPart key={i} node={child} label={label}
            path={path + '-' + i} onEdit={onEdit} />)}
    </Tag>;
    return <RichText {...node.attrs} tagName={node.tagName || 'span'} identifier={'ec-' + path}
        className={'ec-inline ' + (node.attrs.className || '')} aria-label={label}
        value={node.value} allowedFormats={allowed} placeholder={label}
        onChange={(html) => onEdit(node, html)} />;
}

function Editable({ target, html, tree }) {
    const props = useBlockProps({ className: 'ec-editable', 'data-ec-field': target.label });
    const [invalid, warn] = useState(false);
    const [reset, restore] = useState(0);
    function save(value) {
        warn(value === null || (value !== target.value && target.write(value) === false));
    }
    const text = target.value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
    // Gutenberg positions its toolbar using the block wrapper's bounds.
    // An inline field needs a real box even when ACSS removes page gutters.
    const display = tree?.parts ? 'contents' : 'inline';
    return <>
        <span {...props} style={{ ...props.style, display }}
            onBlurCapture={() => {
                if (invalid) {
                    restore(reset + 1);
                    warn(false);
                }
            }}
            onClick={(event) => { if (event.target.closest('a')) event.preventDefault(); }}>
            {html ? <HtmlPart key={reset} node={tree} label={target.label} allowed={target.noLinks ? formats.filter(f => f !== 'core/link') : formats}
                onEdit={(leaf, value) => save(replaceLeaf(target.value, leaf, value))} /> :
                <RichText key={reset} className="ec-inline" tagName="span" identifier="ec-plain"
                    aria-label={target.label} value={text} allowedFormats={[]} placeholder={target.label}
                    onChange={(value) => {
                        const plain = wp.htmlEntities.decodeEntities(value.replace(/<br\s*\/?>/gi, '\n'));
                        save(/[{}]/.test(plain) ? null : plain);
                    }} />}
            {invalid && <span className="ec-warning" role="alert">
                {__('This edit was not applied. Check the formatting and field limits.', 'etchwp-gutenberg')}
            </span>}
        </span>
    </>;
}

function TextTarget({ Original, block, scope }) {
    const { attributes, name, clientId } = block;
    const html = name === 'etch/raw-html';
    const path = binding(attributes.content);
    const source = fieldSource(path, scope);
    const field = locate(source, useFields(source));
    const target = source ? nativeTarget(source, field) : resolve(scope, path);
    const owner = target?.loop?.id || target?.id || scope.component?.id || clientId;
    const enabled = wp.data.useSelect((select) => canEdit(select('core/block-editor'), owner), [owner]);
    const value = target?.formatted?.html ?? target?.value ?? attributes.content;
    const rich = html || !!target?.formatted;
    const tree = useMemo(() => rich && htmlTree(value), [rich, value]);
    if (enabled && !attributes.script?.code && (!html || !attributes.unsafe || attributes.unsafe === 'false')) {
        if (field && (!target || (html && !tree))) return <RowTarget field={field} block={block} Original={Original} />;
        if (target?.loop) return <RowTarget owner={target.loop} block={block} Original={Original} />;
        if (target && (!rich || tree)) return <Editable target={target.formatted ? { ...target, value } : target} html={rich} tree={tree} />;
        if (!scope.component && !scope.loop && tree) {
            return <Editable html tree={tree} target={{
                label: __('Formatted text', 'etchwp-gutenberg'),
                value, write: (content) => block.setAttributes({ content }),
            }} />;
        }
    }
    return <Original {...block} />;
}

// WordPress 7.2 shows an empty inner block list as a placeholder paragraph
// that becomes a real block on the first click or focus. Inside an Etch
// element that is decorative markup (dots, rules, overlays): the placeholder
// breaks its size, matches :has(*) instead of :empty, and a click would save
// a paragraph into the developer's HTML. Slots remain open for content.
export const withoutPlaceholders = wp.compose.createHigherOrderComponent((BlockListBlock) => function EtchBlockListBlock(props) {
    if (props.ghostBlock && props.rootClientId) {
        const parent = wp.data.select('core/block-editor').getBlockName(props.rootClientId);
        if (parent?.startsWith('etch/') && parent !== 'etch/slot-content') return null;
    }
    return <BlockListBlock {...props} />;
}, 'withoutEtchPlaceholders');

export function enhance(Original) {
    function Content(block) {
        const scope = useContext(Scope);
        switch (block.name) {
            case 'etch/component':
                return <Instance Original={Original} block={block} parent={scope} />;
            case 'etch/loop':
                return <Loop Original={Original} block={block} parent={scope} />;
            case 'etch/slot-content':
                return <Scope.Provider value={scope.component?.parent || {}}>
                    <Original {...block} />
                </Scope.Provider>;
            case 'etch/text':
            case 'etch/raw-html':
                return <TextTarget Original={Original} block={block} scope={scope} />;
            default:
                return <Original {...block} />;
        }
    }
    return function CanvasBlock(block) {
        if (!block.name.startsWith('etch/') && !containers.has(block.name)) return <Original {...block} />;
        return <>
            <Content {...block} />
            {block.isSelected && (block.name === 'etch/component' || block.name === 'etch/dynamic-image' ||
                (block.name === 'etch/element' && block.attributes.tag === 'img')) && <ImageTool block={block} />}
            {block.isSelected && <SectionTool clientId={block.clientId} />}
        </>;
    };
}
