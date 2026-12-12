import { move } from './model.js';
import { choiceFor, selectionIds, choicePath } from './selection.js';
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
        {(page > 1 || more) && <div className="ec-entries-pages">
            <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>{__('Previous', 'etchwp-gutenberg')}</Button>
            <span role="status">{sprintf(__('Page %d', 'etchwp-gutenberg'), page)}</span>
            <Button variant="secondary" disabled={!more} onClick={() => setPage(page + 1)}>{__('Next', 'etchwp-gutenberg')}</Button>
        </div>}
    </>}</LoadEntries>;
}

function Row({ item, action }) {
    const title = item.title || sprintf(__('Untitled entry #%d', 'etchwp-gutenberg'), item.id);
    return <a href={item.url} target="_blank" rel="noopener noreferrer">
        {item.image ? <img src={item.image} alt="" width="40" height="40" /> :
            <span aria-hidden="true" className="ec-entry-icon dashicons dashicons-media-document" />}
        <strong>{title}</strong>
        <span>{action} <span aria-hidden="true" className="dashicons dashicons-external" />
            <span className="screen-reader-text">{__('Opens in a new tab', 'etchwp-gutenberg')}</span></span>
    </a>;
}

function Choices({ attributes, source, data, onChoose }) {
    const people = source.type === 'person';
    const items = data.items;
    const ids = selectionIds(attributes, source);
    const byId = new Map(items.map(item => [item.id, item]));
    const valid = ids?.filter(id => byId.has(id));
    const max = source.limit > 0 ? Math.min(items.length, source.limit) : items.length;
    const defaults = items.slice(0, max).map(item => item.id);
    const selected = valid?.length ? valid : defaults;
    const changed = choiceFor(attributes) && (!ids || valid.length !== ids.length);
    const manual = !!valid?.length;
    const active = !!onChoose && manual;
    const [search, setSearch] = useState('');
    const available = items.filter(item => !selected.includes(item.id));
    const action = people ? __('Edit profile', 'etchwp-gutenberg') : __('Edit entry', 'etchwp-gutenberg');
    const matched = available.filter(item => available.length <= 6 || item.title.toLowerCase().includes(search.trim().toLowerCase()));
    const toggle = (id, include) => {
        setSearch('');
        if (include && selected.length < max) onChoose([...selected, id]);
        if (!include && selected.length > 1) onChoose(selected.filter(value => value !== id));
    };
    return <>
        {changed && <p className="ec-choice-warning" role="alert">
            {valid?.length ? __('Some selected entries are no longer available. Review the remaining list.', 'etchwp-gutenberg') :
                __('Your saved selection is unavailable. The automatic list is showing.', 'etchwp-gutenberg')}
        </p>}
        {onChoose && !!items.length && <div className="ec-choice-modes" role="group" aria-label={__('Selection mode', 'etchwp-gutenberg')}>
            <Button aria-pressed={!manual} onClick={() => onChoose(null)}>
                {__('Automatic', 'etchwp-gutenberg')}
            </Button>
            <Button aria-pressed={manual} onClick={() => onChoose(selected)}>
                {people ? __('Choose people', 'etchwp-gutenberg') : __('Choose entries', 'etchwp-gutenberg')}
            </Button>
        </div>}
        {onChoose && !!items.length && <p className="ec-choice-help">{active ?
            __('Use the arrows to reorder or × to remove from this list only. Profiles stay in their group. New entries must be added here manually.', 'etchwp-gutenberg') :
            __('The developer’s list updates automatically as the group changes. Choose a custom list to control who appears here.', 'etchwp-gutenberg')}</p>}
        {active && <div className="ec-choice-title">
            <strong role="status">{sprintf(__('Showing %1$d of %2$d', 'etchwp-gutenberg'), selected.length, items.length)}</strong>
            <Button variant="link" onClick={() => onChoose(null)}>{__('Restore automatic list', 'etchwp-gutenberg')}</Button>
        </div>}
        {selected.length ? <ul className="ec-entries" aria-label={source.group}>
            {selected.map((id, index) => {
                const item = byId.get(id);
                const title = item.title || '#' + id;
                return <li key={id} className={active ? 'ec-choice-row' : undefined}>
                    <Row item={item} action={action} />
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
        {onChoose && !!choiceFor(attributes) && !manual && <Button variant="link" onClick={() => onChoose(null)}>
            {__('Restore automatic list', 'etchwp-gutenberg')}</Button>}
    </>;
}

export function LoopItems({ attributes, source, onChoose }) {
    const { loopId } = attributes;
    const contextId = wp.data.useSelect(get => get('core/editor').getCurrentPostId(), []);
    const path = choicePath(contextId, loopId, source);
    return <section className="ec-loop-items">
        <div className="ec-items-intro">
            <div><strong>{source.label} → {source.group}</strong>
                <span><span className="dashicons dashicons-lock" aria-hidden="true" />{__('Protected loop', 'etchwp-gutenberg')}</span>
            </div>
            <p>{source.type === 'person' ?
                __('Edit profile opens a new tab. Changes to a person’s name, role, biography or photo appear everywhere.', 'etchwp-gutenberg') :
                __('Edit entry opens a new tab. Changes to the original entry appear everywhere.', 'etchwp-gutenberg')}</p>
        </div>
        <LoadEntries path={path}>{data => data.available ?
            <Choices attributes={attributes} source={source} data={data} onChoose={onChoose} /> :
            <><p className="ec-entries-note">{__('Selection requires access to the whole group and supports up to 100 published entries. The automatic list is shown for reference.', 'etchwp-gutenberg')}</p>
                <Entries loopId={loopId} source={source} />
                {onChoose && choiceFor(attributes) && <Button variant="link" onClick={() => onChoose(null)}>
                    {__('Restore automatic list', 'etchwp-gutenberg')}</Button>}
            </>}
        </LoadEntries>
    </section>;
}
