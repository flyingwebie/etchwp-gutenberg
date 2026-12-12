import { label } from './model.js';
import { locate, observeFields, useFields } from './providers.js';

const { __, _n, sprintf } = wp.i18n;
const { useContext, useEffect, useState } = wp.element;
const { Button } = wp.components;
const action = 'etchCanvas.field';
export const openSource = (field, row) => wp.hooks.doAction(action, { field, row });
export const SourceNavigation = wp.element.createContext(openSource);

function sourceTitle(field) {
    return field.provider === 'acf' ? 'ACF' : 'Meta Box';
}

function typeTitle(field) {
    if (/_relationships_(to|from)$/.test(field.box.id)) return __('Relationship', 'etchwp-gutenberg');
    if (field.cloned) return field.type === 'group' ? __('Repeating group', 'etchwp-gutenberg') :
        __('Repeating field', 'etchwp-gutenberg');
    return label(field.type);
}

// Show the current form state, even while Etch still previews the last save.
function fieldSummary(field) {
    const { node, type, cloned } = field;
    let count;
    if (type === 'relationship') {
        count = node.querySelectorAll('.acf-relationship .values .acf-rel-item').length;
    } else if (type === 'repeater' && !node.querySelector('.acf-pagination')) {
        count = node.querySelectorAll(':scope > .acf-input > .acf-repeater > table > tbody > .acf-row:not(.acf-clone)').length;
    } else if (type === 'flexible_content') {
        count = node.querySelectorAll(':scope > .acf-input > .acf-flexible-content > .values > .layout:not(.acf-clone)').length;
    } else if (cloned) {
        const rows = [...node.querySelectorAll(':scope > .rwmb-input > .rwmb-clone:not(.rwmb-clone-template)')];
        count = /_relationships_(to|from)$/.test(field.box.id) ?
            rows.filter((row) => row.querySelector('select')?.value).length : rows.length;
    }
    return count === undefined ? typeTitle(field) :
        typeTitle(field) + ' · ' + sprintf(_n('%d item', '%d items', count, 'etchwp-gutenberg'), count);
}

export function FieldList() {
    const fields = useFields();
    const [search, setSearch] = useState('');
    const readOnly = wp.data.useSelect((get) => get('core/block-editor').getSettings().readOnly, []);
    if (!fields.length || readOnly) return null;
    const groups = new Map();
    for (const field of fields) {
        const name = sourceTitle(field) + ' · ' + field.group;
        if (![name, field.title, typeTitle(field), field.key].join(' ').toLowerCase().includes(search.toLowerCase())) continue;
        if (!groups.has(field.box)) groups.set(field.box, { name, items: [] });
        groups.get(field.box).items.push(field);
    }
    return <section className="ec-source-list">
        <h3>{__('Post fields', 'etchwp-gutenberg')}</h3>
        {fields.length > 6 && <input type="search" value={search}
            placeholder={__('Find a field', 'etchwp-gutenberg')} aria-label={__('Find a field', 'etchwp-gutenberg')}
            onChange={(e) => setSearch(e.target.value)} />}
        {!groups.size && <p>{__('No matching fields.', 'etchwp-gutenberg')}</p>}
        {[...groups].map(([box, group]) => <details key={box.id} open>
            <summary>{group.name}</summary>
            {group.items.map((f, index) => <Button key={index} className="ec-entry" onClick={() => openSource(f)}>
                <span><strong>{f.title}</strong><small>{fieldSummary(f)}</small></span>
                <span aria-hidden="true" className="dashicons dashicons-arrow-right-alt2" />
            </Button>)}
        </details>)}
    </section>;
}

export function SourceLink({ source, name }) {
    const navigate = useContext(SourceNavigation);
    const field = locate(source, useFields(source));
    if (!field) return <div className="ec-linked">
        <div><strong>{name}</strong><small>{source ?
            sprintf(__('Look for %1$s in the %2$s fields on this post. If it’s hidden, ask a site editor for help.', 'etchwp-gutenberg'),
                source.keys.map(label).join(' → '), sourceTitle(source)) :
            __('Etch supplies this value. Check the component or loop in Etch to find its source.', 'etchwp-gutenberg')}</small></div>
    </div>;
    return <div className="ec-linked">
        <div><strong>{name || field.title}</strong><small>{sourceTitle(field)} · {field.group} · {fieldSummary(field)}</small></div>
        <Button variant="secondary" disabled={!navigate} onClick={() => navigate(field)}>
            {sprintf(__('Edit %s', 'etchwp-gutenberg'), field.title)}
        </Button>
        {!navigate && <small>{__('Apply or cancel your other changes before opening this field.', 'etchwp-gutenberg')}</small>}
    </div>;
}

// Keep the real metabox, nonce, field hierarchy and third-party widgets in
// their original form, including side panels parked by the block editor.
function FieldPanel({ field, row, close }) {
    const { box, node } = field;
    const [host] = useState(() => document.createElement('div'));
    wp.element.useLayoutEffect(() => {
        if (!node.isConnected || wp.data.select('core/block-editor').getSettings().readOnly) {
            close();
            return;
        }
        const previous = document.activeElement;
        const focusable = 'input:not([type=hidden]), textarea, select, [tabindex], button, a[href]:not(.rwmb-clone-icon)';
        const controls = (el) => [...el.querySelectorAll(focusable)].filter((element) =>
            !element.matches(':disabled, [tabindex="-1"]') && element.getClientRects().length);
        const target = row && node.contains(row) ? row : node;
        const shade = document.createElement('div');
        shade.className = 'ec-source-shade';
        shade.addEventListener('click', close);
        box.before(shade);
        const attributes = ['role', 'aria-modal', 'aria-label'].map((key) => [key, box.getAttribute(key)]);
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-label', field.title);
        const ancestor = box.closest('#metaboxes, .edit-post-meta-boxes-main__liner');
        ancestor?.classList.add('ec-source-host');
        box.classList.add('ec-source-open');
        target.classList.add('ec-source-target');
        host.className = 'ec-source-heading';
        box.prepend(host);
        function keydown(event) {
            if (event.defaultPrevented || document.querySelector('.select2-container--open, .media-modal, .acf-popup')) return;
            if (event.key === 'Escape') {
                event.stopPropagation();
                close();
            } else if (event.key === 'Tab') {
                const list = controls(box);
                if (event.target === (event.shiftKey ? list[0] : list.at(-1))) {
                    event.preventDefault();
                    (event.shiftKey ? list.at(-1) : list[0])?.focus();
                }
            }
        }
        box.addEventListener('keydown', keydown);
        const frame = requestAnimationFrame(() => {
            const focus = controls(target).find((el) => !el.matches('[readonly], .rwmb-clone-icon'));
            (focus || host.querySelector('button'))?.focus({ preventScroll: true });
            box.scrollTop += target.getBoundingClientRect().top - box.getBoundingClientRect().top - host.offsetHeight - 14;
        });
        return () => {
            cancelAnimationFrame(frame);
            box.removeEventListener('keydown', keydown);
            shade.remove();
            for (const [key, value] of attributes) {
                if (value === null) box.removeAttribute(key);
                else box.setAttribute(key, value);
            }
            host.remove();
            box.classList.remove('ec-source-open');
            target.classList.remove('ec-source-target');
            ancestor?.classList.remove('ec-source-host');
            if (previous?.isConnected) previous.focus({ preventScroll: true });
        };
    }, [box, node, row, host, close]);
    return wp.element.createPortal(<>
        <div><strong>{field.title}</strong><small>{sourceTitle(field)} · {field.group}</small></div>
        <span>{__('Save the post to keep edits. Reload to refresh loops.', 'etchwp-gutenberg')}</span>
        <Button variant="primary" onClick={close}>{__('Done', 'etchwp-gutenberg')}</Button>
    </>, host);
}

export function SourceTools() {
    const [active, setActive] = useState(null);
    const close = wp.element.useCallback(() => setActive(null), []);
    useEffect(() => {
        const stop = observeFields();
        wp.hooks.addAction(action, 'etch-canvas/source', setActive);
        return () => {
            stop();
            wp.hooks.removeAction(action, 'etch-canvas/source');
        };
    }, []);
    return active ? <FieldPanel {...active} close={close} /> : null;
}
