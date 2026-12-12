import { ImagePreview } from './image-tool.jsx';
import { binding, dynamic, fieldChoices, guessFields, itemTitle, label, move, own, record, safeKey, safeURL, setKey, unpack } from './model.js';
import { FormatEditor } from './format-editor.jsx';
import { formattedValue } from './formatted-text.js';
import { htmlTree } from './html.js';
import { fieldSource, referenceLoop } from './sources.js';
import { SourceLink } from './provider-ui.jsx';
import { LoopReferences, loopTitle } from './section-tool.jsx';
import { linkOptions, updateLink } from './links.js';
import { LinkPicker } from './link-picker.jsx';

const { useState } = wp.element;
const { Button, ToggleControl, SelectControl, TextControl, TextareaControl } = wp.components;
const { MediaUploadCheck, MediaUpload } = wp.blockEditor;
const { __, sprintf } = wp.i18n;
const sizes = { __next40pxDefaultSize: true, __nextHasNoMarginBottom: true };

function Literal({ name, value, onChange, url = false, ...props }) {
    const [error, setError] = useState('');
    const Control = url ? TextControl : TextareaControl;
    return <Control {...sizes} {...props} label={name} value={value ?? ''} help={error}
        onChange={(next) => {
            if (dynamic(next) || /<\/?[a-z][^>]*>/i.test(next) || (url && !safeURL(next))) {
                setError(__('Enter a literal value without tags, expressions or unsupported URLs.', 'etchwp-gutenberg'));
                return;
            }
            setError('');
            onChange(next);
        }} />;
}

function MediaField({ name, value, onChange, mediaId }) {
    return <div className="ec-media">
        <Literal name={name} url value={value || ''} type={mediaId ? 'number' : 'text'}
            onChange={onChange} />
        <MediaUploadCheck>
            <MediaUpload allowedTypes={mediaId ? undefined : ['image']} value={mediaId ? Number(value) : undefined}
                onSelect={(media) => onChange(mediaId ? String(media.id) : media.url)}
                render={({ open }) => <Button variant="secondary" onClick={open}>
                    {__('Media library', 'etchwp-gutenberg')}
                </Button>} />
        </MediaUploadCheck>
    </div>;
}

export function Scalar({ name, value, onChange, field = {}, component = false, help }) {
    const { primitive = typeof value, specialized } = field.type || {};
    const props = { ...sizes, label: name, value: value ?? '', onChange };
    const flag = primitive === 'boolean' && ['{true}', '{false}'].includes(value);
    if ((dynamic(value) && !flag) || (value != null && typeof value === 'object')) {
        return <SourceLink name={name} source={fieldSource(binding(value))} />;
    }
    if (primitive === 'boolean') {
        return <ToggleControl {...sizes} label={name} checked={[true, 'true', '{true}', 1, '1'].includes(value)}
            onChange={(checked) => onChange(component ? '{' + checked + '}' : checked)} />;
    }
    const select = fieldChoices(field, value);
    if (select) {
        const { choices } = select;
        // A missing choice must not look like the first option is saved.
        if (!choices.some(option => option.value === props.value)) {
            choices.unshift({ value: props.value, label: props.value || __('Select an option', 'etchwp-gutenberg') });
        }
        return <SelectControl {...props} label={select.name || name} options={choices} help={help} />;
    }
    if (specialized === 'image' || specialized === 'wpMediaId') {
        return <MediaField name={name} value={value} onChange={onChange} mediaId={specialized === 'wpMediaId'} />;
    }
    if (primitive === 'number') {
        return <TextControl {...props} type="number" step="any"
            onChange={(next) => onChange(next === '' ? undefined : Number(next))} />;
    }
    if (typeof value === 'string' && /<\/?[a-z][^>]*>/i.test(value)) {
        return <p className="ec-note">{name} · {component && htmlTree(value) ?
            __('Edit formatted text on the canvas.', 'etchwp-gutenberg') :
            __('Formatted content is preserved.', 'etchwp-gutenberg')}</p>;
    }
    if (specialized === 'url') return <Literal name={name} value={value} onChange={onChange} url />;
    if (specialized || !['string', 'undefined'].includes(primitive)) return null;
    return <Literal name={name} value={value} onChange={onChange} rows={String(value ?? '').length > 75 ? 4 : 2} />;
}

export function Fields({ fields, values, onChange, component = true, focus = {}, settings, path = [] }) {
    const [resets, setResets] = useState({});
    const links = linkOptions(fields, values, path, settings);
    const targets = new Set([...links.values()].map((item) => item.pair).filter(Boolean));
    const visible = fields.filter((field) => safeKey(field?.key) && field.type &&
        (['string', 'number', 'boolean'].includes(field.type.primitive) ||
            ['group', 'repeater'].includes(field.type.specialized)) &&
        [undefined, 'url', 'image', 'wpMediaId', 'select', 'group', 'repeater'].includes(field.type.specialized));
    if (!visible.length) return <p className="ec-note">
        {__('No editable fields here. Other settings are available in Etch.', 'etchwp-gutenberg')}
    </p>;
    const loops = settings?.loops || [];
    const references = new Map();
    if (loops.length && !path.length) references.set(loops[0], []);
    const controls = visible.filter(field => {
        if (targets.has(field.key)) return false;
        if (!loops.length) return true;
        const value = values[field.key] ?? field.default;
        const loop = referenceLoop(value, loops);
        if (!loop) return true;
        if (!references.has(loop)) references.set(loop, []);
        references.get(loop).push({ key: field.key, name: field.name || label(field.key), value });
        return false;
    });
    const shared = loops.length && !path.length && controls.length ?
        sprintf(__('These settings affect every card in %s. Choose Apply changes, then save this page.', 'etchwp-gutenberg'), loopTitle(loops[0].attributes)) : null;
    const singleSelect = !!shared && controls.length === 1 && fieldChoices(controls[0], values[controls[0].key] ?? controls[0].default);
    return <div className="ec-fields">
        {[...references].map(([loop, fields]) => <LoopReferences key={loop.clientId}
            block={loop} fields={fields} hasDraft={settings.hasDraft} />)}
        {shared && !singleSelect && <p className="ec-note">{shared}</p>}
        {controls.map((field) => {
            const { key, type, properties } = field;
            const name = field.name || label(key);
            const raw = own(values, key) ? values[key] : undefined;
            const update = (value, link, format) => onChange(setKey(values, key, value), link, format);
            const fullPath = [...path, key].join('.');
            const image = settings?.images?.get(fullPath);
            const options = !image && links.get(key);
            if (options) {
                const write = (value, toggle) => onChange(...updateLink(values, key, options, value, toggle));
                return <LinkPicker key={key} name={name} options={options} onChange={write} onInvalid={settings.onInvalid}
                    reset={raw !== undefined || options.hasOverride ? () => write(undefined) : null} />;
            }
            if (['repeater', 'group'].includes(type.specialized)) {
                const list = type.specialized === 'repeater';
                const parsed = unpack(raw, list);
                if (!parsed || !Array.isArray(properties)) return <SourceLink key={key} name={name} source={fieldSource(binding(raw))} />;
                const write = (value, link, format) => update(parsed.pack(value), link, format);
                if (list && focus.key === key) {
                    return <Items key={key} rows={parsed.value} onChange={write} fields={properties} initial={focus.row} />;
                }
                return <fieldset key={key} className="ec-group">
                    <legend>{name}</legend>
                    {list ? <Items rows={parsed.value} onChange={write} fields={properties} /> :
                        <Fields fields={properties} values={parsed.value} onChange={write} settings={settings} path={[...path, key]} />}
                </fieldset>;
            }
            const current = raw ?? field.default ?? '';
            const target = !type.specialized && type.primitive === 'string' && !fieldChoices(field, current) &&
                settings?.text?.get(fullPath);
            const formatted = target && formattedValue(current, target, settings.options, settings.ref, fullPath);
            function edit(value) {
                if (target.raw) update(formatted.paragraph ? '<p>' + value.html + '</p>' : value.html);
                else update(value.text, null, { path: fullPath, value });
            }
            return <div className="ec-field" key={key}>
                {image ? <>
                    <Literal name={name} value={current} url type={image.byId ? 'number' : 'text'}
                        onChange={next => update(type.primitive === 'number' ? (next === '' ? undefined : Number(next)) : next)} />
                    <ImagePreview target={image} onChange={media => settings.replaceImage(image, media)} />
                </> : formatted ? <FormatEditor key={resets[key] || 0} name={name} path={fullPath} value={formatted} noLinks={target.noLinks}
                    onEdit={edit} onInvalid={settings.onInvalid} /> :
                    <Scalar name={name} value={raw ?? field.default} field={field} component={component} onChange={update}
                        help={singleSelect ? shared : undefined} />}
                {component && raw !== undefined && !dynamic(raw) && typeof raw !== 'object' && <Button variant="link" size="small"
                    label={sprintf(__('Reset %s to default', 'etchwp-gutenberg'), name)}
                    onClick={() => {
                        if (formatted) setResets(prev => ({ ...prev, [key]: (prev[key] || 0) + 1 }));
                        update(undefined, null, target ? { path: fullPath } : null);
                    }}>{__('Reset', 'etchwp-gutenberg')}</Button>}
            </div>;
        })}
    </div>;
}

function rowTitle(value, index) {
    return itemTitle(value) || sprintf(__('Item %d', 'etchwp-gutenberg'), index + 1);
}

export function Items({ rows, onChange, fields, initial = 0, suggested = [] }) {
    const [active, select] = useState(initial);
    const [schema] = useState(() => fields || (rows.length ? guessFields(rows) : suggested));
    const [sample] = useState(() => rows[0]);
    const [confirm, ask] = useState(false);
    const index = Math.min(active, rows.length - 1);
    const row = rows[index];
    const change = (next, i) => { ask(false); onChange(next); select(Math.max(0, i)); };
    function add() {
        const blank = fields || record(sample) || schema.length ? {} :
            typeof sample === 'number' ? 0 : typeof sample === 'boolean' ? false : '';
        change([...rows, blank], rows.length);
    }
    function edit(value) {
        if (value !== undefined) change(rows.map((item, i) => i === index ? value : item), index);
    }
    return <div className="ec-items">
        <div className="ec-items-nav">
            <div className="ec-rows">
                {rows.map((item, i) => <button key={i} type="button" className="ec-row-button"
                    aria-pressed={i === index} onClick={() => { select(i); ask(false); }}>
                    <span>{i + 1}</span><strong>{rowTitle(item, i)}</strong>
                </button>)}
            </div>
            <Button icon="plus-alt2" aria-label={__('Add item', 'etchwp-gutenberg')} variant="secondary" onClick={add}>{__('Add item', 'etchwp-gutenberg')}</Button>
        </div>
        <div className="ec-current">
            {index === -1 ? <p className="ec-note">{__('Add the first item to start this list.', 'etchwp-gutenberg')}</p> : <>
                <div className="ec-actions">
                    <strong>{sprintf(__('Item %1$d of %2$d', 'etchwp-gutenberg'), index + 1, rows.length)}</strong>
                    <Button icon="arrow-up-alt2" label={__('Move up', 'etchwp-gutenberg')} disabled={!index}
                        onClick={() => change(move(rows, index, index - 1), index - 1)} />
                    <Button icon="arrow-down-alt2" label={__('Move down', 'etchwp-gutenberg')} disabled={index === rows.length - 1}
                        onClick={() => change(move(rows, index, index + 1), index + 1)} />
                    <Button icon="admin-page" label={__('Duplicate item', 'etchwp-gutenberg')}
                        onClick={() => change([...rows.slice(0, index + 1), row, ...rows.slice(index + 1)], index + 1)} />
                    <Button icon="trash" isDestructive label={__('Remove item', 'etchwp-gutenberg')} onClick={() => ask(true)} />
                </div>
                {confirm && <div className="ec-confirm">
                    {__('Remove this item?', 'etchwp-gutenberg')}
                    <Button variant="tertiary" onClick={() => ask(false)}>{__('Keep', 'etchwp-gutenberg')}</Button>
                    <Button variant="secondary" isDestructive onClick={() => change(rows.filter((_, i) => i !== index), index)}>
                        {__('Remove', 'etchwp-gutenberg')}
                    </Button>
                </div>}
                {record(row) ? <Fields key={index} fields={schema} values={row} onChange={edit} component={!!fields} /> :
                    <Scalar key={index} name={__('Value', 'etchwp-gutenberg')} value={row} onChange={edit} />}
            </>}
        </div>
    </div>;
}
