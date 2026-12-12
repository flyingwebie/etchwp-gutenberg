import { linkMode, validDestination } from './links.js';

const { useEffect, useLayoutEffect, useState } = wp.element;
const { Button, ToggleControl, Spinner } = wp.components;
const { __, sprintf } = wp.i18n;
const { home, types } = window.etchCanvasLinks;

function useDestinations(type, search, page, id) {
    const [result, setResult] = useState();
    const [attempt, retry] = useState(0);
    const contextId = wp.data.select('core/editor').getCurrentPostId();
    const params = new URLSearchParams({ contextId, type, search, page });
    if (id) params.set('id', id);
    const path = '/etch-canvas/v1/links?' + params;
    useEffect(() => {
        if (!type) return;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            wp.apiFetch({ path, signal: controller.signal }).then((data) => {
                if (!controller.signal.aborted) setResult({ path, ...data });
            }).catch(() => {
                if (!controller.signal.aborted) setResult({ path, error: true });
            });
        }, search ? 220 : 0);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [type, path, attempt]);
    return [result?.path === path ? result : null, () => { setResult(null); retry(attempt + 1); }];
}

function Selected({ link, title, change }) {
    const [result] = useDestinations(link.id ? link.type : '', '', 1, link.id);
    const item = result?.items?.[0];
    const missing = link.id && result && !item;
    return <div className="ec-link-selected">
        <span className="dashicons dashicons-admin-links" aria-hidden="true" />
        <div>
            <strong>{item?.title || title || types[link.type] || __('Internal link', 'etchwp-gutenberg')}</strong>
            <small>{item?.url || link.url}</small>
            {!!missing && <small role="alert">{__('Check this destination. WordPress could not find it.', 'etchwp-gutenberg')}</small>}
        </div>
        <Button variant="link" onClick={change}>{__('Change', 'etchwp-gutenberg')}</Button>
    </div>;
}

function Browser({ initialType, choose }) {
    const [type, select] = useState(types[initialType] ? initialType : Object.keys(types)[0]);
    const [query, search] = useState('');
    const [page, go] = useState(1);
    const term = query.trim();
    const custom = Object.keys(types).filter((key) => key !== 'page' && key !== 'post');
    const literal = validDestination(term) && linkMode(term, home) === 'internal';
    const [result, retry] = useDestinations(literal ? '' : type, term, page);
    const option = (slug) => <option key={slug} value={slug}>{types[slug]}</option>;
    return <div className="ec-link-browser">
        <div className="ec-link-filters">
            <select value={type} aria-label={__('Content type', 'etchwp-gutenberg')}
                onChange={(e) => { select(e.target.value); go(1); }}>
                {['page', 'post'].filter((slug) => types[slug]).map(option)}
                {!!custom.length && <optgroup label={__('Custom post types', 'etchwp-gutenberg')}>{custom.map(option)}</optgroup>}
            </select>
            <input type="search" value={query} maxLength={160} aria-label={__('Search by title or enter a path', 'etchwp-gutenberg')}
                placeholder={sprintf(__('Search %s or enter a path', 'etchwp-gutenberg'), types[type])}
                onChange={(e) => { search(e.target.value); go(1); }} />
        </div>
        <div className="ec-link-results" role="group" aria-label={types[type]} aria-busy={!literal && !result}>
            {literal ? <button type="button" onClick={() => choose({ url: term })}>
                <strong>{__('Use this path', 'etchwp-gutenberg')}</strong><small>{term}</small>
            </button> : !type ? <p>{__('Enter a page path or anchor.', 'etchwp-gutenberg')}</p> :
                !result ? <Spinner /> :
                result.error ? <p role="alert">{__('Could not load destinations.', 'etchwp-gutenberg')}{' '}
                    <Button variant="link" onClick={retry}>{__('Retry', 'etchwp-gutenberg')}</Button></p> :
                    !result.items?.length ? <p role="status">{__('No results. Try a different title or content type.', 'etchwp-gutenberg')}</p> :
                        result.items.map((item) => <button type="button" key={item.id} onClick={() => choose(item)}>
                            <strong>{item.title || __('Untitled', 'etchwp-gutenberg')}</strong>
                            <small>{item.url}</small>
                        </button>)}
        </div>
        {!literal && result && (page > 1 || result.more) && <div className="ec-link-pages">
            <Button size="small" variant="tertiary" disabled={page === 1} onClick={() => go(page - 1)}>{__('Previous', 'etchwp-gutenberg')}</Button>
            <span>{sprintf(__('Page %d', 'etchwp-gutenberg'), page)}</span>
            <Button size="small" variant="tertiary" disabled={!result.more} onClick={() => go(page + 1)}>{__('Next', 'etchwp-gutenberg')}</Button>
        </div>}
    </div>;
}

export function LinkPicker({ name, options, onChange, onInvalid, reset }) {
    const { link, path, canTarget, blank } = options;
    const savedMode = link.mode || linkMode(link.url, home);
    const [choice, switchMode] = useState(null);
    const mode = choice || savedMode;
    const [browse, show] = useState(false);
    const [typed, enter] = useState(null);
    const [title, setTitle] = useState('');
    const active = mode === savedMode;
    const external = typed ?? (active ? link.url : '');
    const changing = mode === 'internal' && !!link.url && (browse || !active);
    const invalid = mode === 'external' ? !validDestination(external) || !/^(?:https?:\/\/|mailto:|tel:|\/\/)/i.test(external)
        : changing;
    useLayoutEffect(() => {
        onInvalid(path, invalid);
        return () => onInvalid(path, false);
    }, [path, invalid, onInvalid]);
    function choose({ id, type, url, title }) {
        if (!validDestination(url)) return;
        setTitle(title);
        onChange({ url, mode, ...(id ? { id, type } : {}), ...(link.target ? { target: link.target } : {}) });
        show(false);
    }
    function selectMode(value) {
        switchMode(value);
        enter(null);
        show(false);
    }
    const option = (value, label) => <button type="button" aria-pressed={mode === value}
        onClick={() => { if (mode !== value) selectMode(value); }}>{label}</button>;
    return <fieldset className="ec-link">
        <legend>{name}</legend>
        <div className="ec-link-modes">
            {option('internal', __('Internal', 'etchwp-gutenberg'))}
            {option('external', __('External', 'etchwp-gutenberg'))}
        </div>
        {mode === 'external' ? <>
            <input type="url" aria-label={__('External URL', 'etchwp-gutenberg')} aria-invalid={invalid && typed !== null}
                value={external} placeholder="https://example.com" onChange={(e) => {
                    const url = e.target.value.trim();
                    enter(url);
                    if (/^(?:https?:\/\/|mailto:|tel:|\/\/)/i.test(url)) choose({ url });
                }} />
            {invalid && typed !== null && <span role="alert">{__('Enter an https://, http://, mailto: or tel: address.', 'etchwp-gutenberg')}</span>}
        </> : active && link.url && !browse ?
            <Selected link={link} title={title} change={() => show(true)} /> :
            <Browser initialType={link.type} choose={choose} />}
        <div className="ec-link-actions">
            {canTarget && <ToggleControl __nextHasNoMarginBottom label={__('Open in a new tab', 'etchwp-gutenberg')}
                disabled={!link.url || invalid} checked={blank}
                onChange={(checked) => onChange({ ...link, target: checked ? '_blank' : '_self' }, true)} />}
            {changing && <Button variant="link" onClick={() => selectMode(null)}>
                {__('Keep current link', 'etchwp-gutenberg')}
            </Button>}
            {link.url && <Button variant="link" isDestructive onClick={() => {
                selectMode('internal'); setTitle(''); onChange({ url: '' });
            }}>{__('Remove link', 'etchwp-gutenberg')}</Button>}
            {reset && <Button variant="link" onClick={() => {
                selectMode(null); setTitle(''); reset();
            }}>{__('Reset', 'etchwp-gutenberg')}</Button>}
        </div>
    </fieldset>;
}
