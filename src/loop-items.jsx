import { move } from './model.js';
import { choiceFor, selectionIds, choicePath, eligibleItems, outsideIds } from './selection.js';
const { __, sprintf } = wp.i18n;
const { Button, Spinner } = wp.components;
const { useEffect, useState } = wp.element;

export function fixedSource(attributes, loop) {
    if (!attributes.loopId || attributes.target || loop?.kind !== 'query' || (loop.params.length && !choiceFor(attributes))) return null;
    return window.etchCanvasLinks?.loopSources?.[attributes.loopId] || null;
}

function LoadEntries({ path, children }) {
    const [attempt, retry] = useState(0);
    const [result, setResult] = useState(null);
    useEffect(() => {
        const request = new AbortController();
        wp.apiFetch({ path, signal: request.signal }).then(data => {
            if (!request.signal.aborted) setResult({ path, data });
        }).catch(error => {
            if (!request.signal.aborted) setResult({ path, error });
        });
        return () => request.abort();
    }, [path, attempt]);
    if (result?.path !== path) return <div className="ec-entries-status" role="status">
        <Spinner />{__('Loading entries…', 'etchwp-gutenberg')}
    </div>;
    if (result.error) return <div className="ec-entries-status" role="alert">
        {result.error.code === 'loop_unavailable' ?
            __('The saved list or your access has changed. Save any page edits before reopening the editor.', 'etchwp-gutenberg') :
            <>{__('Could not load the list.', 'etchwp-gutenberg')}
                <Button variant="secondary" onClick={() => { setResult(null); retry(attempt + 1); }}>
                    {__('Try again', 'etchwp-gutenberg')}
                </Button></>}
    </div>;
    return children(result.data);
}

function Pagination({ page, more, setPage }) {
    return (page > 1 || more) && <div className="ec-entries-pages">
        <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>{__('Previous', 'etchwp-gutenberg')}</Button>
        <span role="status">{sprintf(__('Page %d', 'etchwp-gutenberg'), page)}</span>
        <Button variant="secondary" disabled={!more} onClick={() => setPage(page + 1)}>{__('Next', 'etchwp-gutenberg')}</Button>
    </div>;
}

function Entries({ loopId, source }) {
    const contextId = wp.data.useSelect(get => get('core/editor').getCurrentPostId(), []);
    const [page, setPage] = useState(1);
    const query = new URLSearchParams({ contextId, loopId, version: source.version, page });
    const path = '/etch-canvas/v1/loop-items?' + query;
    return <LoadEntries path={path}>{({ items, more }) => <>
        {items.length ? <ul className="ec-entries" aria-label={source.group}>
            {items.map(item => <li key={item.id}>
                <Row item={item} action={source.type === 'person' ? __('Edit profile', 'etchwp-gutenberg') : __('Edit entry', 'etchwp-gutenberg')} />
            </li>)}
        </ul> : <p className="ec-entries-status" role="status">
            {__('There are no published entries you can edit on this page of the list.', 'etchwp-gutenberg')}
        </p>}
        <Pagination page={page} more={more} setPage={setPage} />
    </>}</LoadEntries>;
}

function Row({ item, action, note }) {
    const title = item.title || sprintf(__('Untitled entry #%d', 'etchwp-gutenberg'), item.id);
    return <a href={item.url} target="_blank" rel="noopener noreferrer">
        {item.image ? <img src={item.image} alt="" width="40" height="40" /> :
            <span aria-hidden="true" className="ec-entry-icon dashicons dashicons-media-document" />}
        <span><strong>{title}</strong>{note && <small>{note}</small>}</span>
        <span>{action} <span aria-hidden="true" className="dashicons dashicons-external" />
            <span className="screen-reader-text">{__('Opens in a new tab', 'etchwp-gutenberg')}</span></span>
    </a>;
}

function LoopDetails({ source, count, published, shown }) {
    const order = {
        menu_order: __('Menu order', 'etchwp-gutenberg'), title: __('Title', 'etchwp-gutenberg'),
        name: __('Slug', 'etchwp-gutenberg'), date: __('Publish date', 'etchwp-gutenberg'),
        modified: __('Last modified', 'etchwp-gutenberg'), ID: __('Post ID', 'etchwp-gutenberg'),
    };
    return <div className="ec-items-intro">
        <div><strong>{source.label} → {source.group}</strong>
            <span><span className="dashicons dashicons-lock" aria-hidden="true" />{__('Protected loop', 'etchwp-gutenberg')}</span>
        </div>
        {count != null && <p className="ec-loop-counts" role="status">
            <b>{sprintf(__('%d shown', 'etchwp-gutenberg'), shown)}</b>
            <span>{sprintf(__('%1$d in %2$s', 'etchwp-gutenberg'), count, source.group)}</span>
            {published != null && <span>{sprintf(__('%1$d published in %2$s', 'etchwp-gutenberg'), published, source.label)}</span>}
        </p>}
        <details className="ec-loop-rules">
            <summary>{__('Loop details', 'etchwp-gutenberg')}</summary>
            <dl>
                <dt>{__('Post type', 'etchwp-gutenberg')}</dt><dd>{source.label} ({source.type})</dd>
                <dt>{source.taxonomy}</dt><dd>{source.group}</dd>
                <dt>{__('Display limit', 'etchwp-gutenberg')}</dt><dd>{source.limit === -1 ?
                    __('No limit', 'etchwp-gutenberg') : source.limit}</dd>
                <dt>{__('Automatic order', 'etchwp-gutenberg')}</dt>
                <dd>{order[source.orderBy]} · {source.order === 'ASC' ? __('Ascending', 'etchwp-gutenberg') : __('Descending', 'etchwp-gutenberg')}</dd>
            </dl>
            <p>{sprintf(__('To change the automatic list, edit an entry’s %1$s and select %2$s. That change affects every list using this group.', 'etchwp-gutenberg'), source.taxonomy, source.group)}</p>
        </details>
    </div>;
}

function Directory({ source, loopId, selected, max, add, action, back }) {
    const contextId = wp.data.useSelect(get => get('core/editor').getCurrentPostId(), []);
    const [page, setPage] = useState(1);
    const [input, setInput] = useState('');
    const [search, setSearch] = useState('');
    useEffect(() => {
        if (input.trim() === search) return;
        const timer = setTimeout(() => { setSearch(input.trim()); setPage(1); }, 250);
        return () => clearTimeout(timer);
    }, [input, search]);
    const query = new URLSearchParams({ contextId, loopId, version: source.version, page, search, view: 'directory' });
    const full = selected.length >= max && max !== 1;
    const label = sprintf(__('Search all %s', 'etchwp-gutenberg'), source.label);
    return <div className="ec-directory">
        <div className="ec-directory-controls">
            <Button variant="secondary" icon="arrow-left-alt2" aria-label={__('Back to list', 'etchwp-gutenberg')} onClick={back}>
                {__('Back to list', 'etchwp-gutenberg')}
            </Button>
            <input type="search" aria-label={label} placeholder={label} maxLength={100} value={input} onChange={event => setInput(event.target.value)} />
        </div>
        <p className="ec-choice-help">{__('Adding an entry switches this section to a custom list. Group memberships stay unchanged.', 'etchwp-gutenberg')}</p>
        {full && <p className="ec-choice-warning">{sprintf(__('This list allows up to %d entries. Return to the list and remove one first.', 'etchwp-gutenberg'), max)}</p>}
        <LoadEntries path={'/etch-canvas/v1/loop-items?' + query}>{({ items, more }) => !items ?
            <p role="alert">{__('Reopen the list to check your access.', 'etchwp-gutenberg')}</p> : <>
            <Pagination page={page} more={more} setPage={setPage} />
            {!items.length && <p role="status">{__('No editable entries found on this page.', 'etchwp-gutenberg')}</p>}
            <ul className="ec-entries">
                {items.map(item => <li className="ec-choice-row" key={item.id}>
                    <Row item={item} action={action} note={item.groups.join(', ') || __('No group', 'etchwp-gutenberg')} />
                    {selected.includes(item.id) ? <span className="ec-in-list">{__('In list', 'etchwp-gutenberg')}</span> :
                        <Button variant="secondary" disabled={full}
                            aria-label={sprintf(max === 1 ? __('Replace with %s', 'etchwp-gutenberg') : __('Add %s', 'etchwp-gutenberg'), item.title || '#' + item.id)}
                            onClick={() => add(item)}>
                            {max === 1 ? __('Replace', 'etchwp-gutenberg') : __('Add', 'etchwp-gutenberg')}
                        </Button>}
                </li>)}
            </ul>
        </>}</LoadEntries>
    </div>;
}

function Choices({ attributes, source, data, onChoose: update }) {
    const [browse, setBrowse] = useState(false);
    const [search, setSearch] = useState('');
    const [extras, setExtras] = useState(data.extra || []);
    const browseLabel = sprintf(__('Browse all %s', 'etchwp-gutenberg'), source.label);
    const people = source.type === 'person';
    const items = data.items;
    const ids = selectionIds(attributes, source);
    const byId = eligibleItems(attributes, { items, extra: extras });
    const valid = ids?.filter(id => byId.has(id));
    const max = source.limit > 0 ? Math.min(100, source.limit) : 100;
    const defaults = items.slice(0, max).map(item => item.id);
    const selected = valid?.length ? valid : defaults;
    const changed = choiceFor(attributes) && (!ids || valid.length !== ids.length);
    const manual = !!valid?.length;
    const active = !!update && manual;
    function onChoose(next, added) {
        const outside = {};
        for (const id of next || []) {
            const item = added?.id === id ? added : byId.get(id);
            if (item?.token) outside['p' + id] = item.token;
        }
        update(next, outside);
    }
    function add(item) {
        if (item.token) setExtras([...extras.filter(other => other.id !== item.id), item]);
        onChoose(max === 1 ? [item.id] : [...selected, item.id], item);
        setBrowse(false);
    }
    const available = items.filter(item => !selected.includes(item.id));
    const action = people ? __('Edit profile', 'etchwp-gutenberg') : __('Edit entry', 'etchwp-gutenberg');
    const matched = available.filter(item => available.length <= 6 || item.title.toLowerCase().includes(search.trim().toLowerCase()));
    const toggle = (id, include) => {
        setSearch('');
        if (include && selected.length < max) onChoose([...selected, id]);
        if (!include && selected.length > 1) onChoose(selected.filter(value => value !== id));
    };
    const details = <LoopDetails source={source} count={items.length} published={data.published} shown={selected.length} />;
    if (browse) return <>
        {details}
        <Directory source={source} loopId={attributes.loopId} selected={selected} action={action} add={add}
            max={max} back={() => setBrowse(false)} />
    </>;
    return <>
        {details}
        {changed && <p className="ec-choice-warning" role="alert">
            {valid?.length ? __('Some selected entries are no longer available. Review the remaining list.', 'etchwp-gutenberg') :
                __('Your saved selection is unavailable. The automatic list is showing.', 'etchwp-gutenberg')}
        </p>}
        {update && !!selected.length && <div className="ec-choice-modes" role="group" aria-label={__('Selection mode', 'etchwp-gutenberg')}>
            <Button aria-pressed={!manual} onClick={() => onChoose(null)}>
                {__('Automatic', 'etchwp-gutenberg')}
            </Button>
            <Button aria-pressed={manual} onClick={() => onChoose(selected)}>
                {people ? __('Choose people', 'etchwp-gutenberg') : __('Choose entries', 'etchwp-gutenberg')}
            </Button>
        </div>}
        {update && !!selected.length && <p className="ec-choice-help">{active ?
            __('Use the arrows to reorder or × to remove. Add new entries manually.', 'etchwp-gutenberg') :
            sprintf(data.published != null ?
                __('Automatic follows the %s group. Browse all to add entries from other groups to this section.', 'etchwp-gutenberg') :
                __('Automatic shows published entries from %s.', 'etchwp-gutenberg'), source.group)}</p>}
        {update && (data.published != null || manual) && <div className="ec-choice-title">
            {data.published != null && <Button variant="secondary" icon="search"
                aria-label={browseLabel} onClick={() => setBrowse(true)}>
                {browseLabel}
            </Button>}
            {active && <Button variant="link" onClick={() => onChoose(null)}>{__('Restore automatic list', 'etchwp-gutenberg')}</Button>}
        </div>}
        {selected.some(id => byId.get(id)?.token) && <p className="ec-choice-warning">
            {sprintf(__('Entries marked “This section only” are outside %s. Their original groups will stay unchanged.', 'etchwp-gutenberg'), source.group)}
        </p>}
        {selected.length ? <ul className="ec-entries" aria-label={source.group}>
            {selected.map((id, index) => {
                const item = byId.get(id);
                const title = item.title || '#' + id;
                return <li key={id} className={active ? 'ec-choice-row' : undefined}>
                    <Row item={item} action={action} note={item.token ? __('This section only', 'etchwp-gutenberg') : null} />
                    {active && <div className="ec-choice-actions">
                        <Button icon="arrow-up-alt2" label={sprintf(__('Move %s up', 'etchwp-gutenberg'), title)}
                            disabled={!index} onClick={() => onChoose(move(selected, index, index - 1))} />
                        <Button icon="arrow-down-alt2" label={sprintf(__('Move %s down', 'etchwp-gutenberg'), title)}
                            disabled={index === selected.length - 1} onClick={() => onChoose(move(selected, index, index + 1))} />
                        <Button icon="no-alt" label={sprintf(__('Remove %s from this list', 'etchwp-gutenberg'), title)}
                            disabled={selected.length === 1} onClick={() => toggle(id, false)} />
                    </div>}
                </li>;
            })}
        </ul> : <p>{__('There are no published entries in this group.', 'etchwp-gutenberg')}</p>}
        {active && selected.length === 1 && <p className="ec-entries-note">
            {__('Keep at least one entry in this list.', 'etchwp-gutenberg')}</p>}
        {active && !!available.length && <>
            <div className="ec-choice-title"><strong>{sprintf(__('Available in %s', 'etchwp-gutenberg'), source.group)}</strong>
                {available.length > 6 && <input type="search" aria-label={__('Search available entries', 'etchwp-gutenberg')}
                    placeholder={__('Search by name', 'etchwp-gutenberg')} value={search} onChange={event => setSearch(event.target.value)} />}
            </div>
            {selected.length >= max && max > 1 && <p className="ec-entries-note">
                {sprintf(__('This list allows up to %d entries. Remove one to add another.', 'etchwp-gutenberg'), max)}</p>}
            {!matched.length && <p role="status">{__('No matching entries in this group.', 'etchwp-gutenberg')}</p>}
            <ul className="ec-entries">
                {matched.map(item => <li className="ec-choice-row" key={item.id}>
                    <Row item={item} action={action} />
                    <Button variant="secondary" disabled={max > 1 && selected.length >= max}
                        aria-label={sprintf(__('Choose %s', 'etchwp-gutenberg'), item.title || '#' + item.id)}
                        onClick={() => max === 1 ? onChoose([item.id]) : toggle(item.id, true)}>
                        {max === 1 ? __('Replace', 'etchwp-gutenberg') : __('Add', 'etchwp-gutenberg')}
                    </Button>
                </li>)}
            </ul>
        </>}
        <p className="ec-entries-note">{people ?
            __('Edit profile opens a new tab. Changes to a person’s name, role, biography or photo appear everywhere.', 'etchwp-gutenberg') :
            __('Edit entry opens a new tab. Changes to the original entry appear everywhere.', 'etchwp-gutenberg')}</p>
        {update && !!choiceFor(attributes) && !manual && <Button variant="link" onClick={() => onChoose(null)}>
            {__('Restore automatic list', 'etchwp-gutenberg')}</Button>}
    </>;
}

export function LoopItems({ attributes, source, onChoose }) {
    const { loopId } = attributes;
    const contextId = wp.data.useSelect(get => get('core/editor').getCurrentPostId(), []);
    // Keep the initial request stable while the user edits a local draft.
    const [initial] = useState(() => outsideIds(attributes, source));
    const path = choicePath(contextId, loopId, source, initial);
    return <section className="ec-loop-items">
        <LoadEntries path={path}>{data => data.available ?
            <Choices attributes={attributes} source={source} data={data} onChoose={onChoose} /> :
            <><LoopDetails source={source} /><p className="ec-entries-note">{__('Selection requires access to the whole group and supports up to 100 published entries. The automatic list is shown for reference.', 'etchwp-gutenberg')}</p>
                <Entries loopId={loopId} source={source} />
                {onChoose && choiceFor(attributes) && <Button variant="link" onClick={() => onChoose(null)}>
                    {__('Restore automatic list', 'etchwp-gutenberg')}</Button>}
            </>}
        </LoadEntries>
    </section>;
}
