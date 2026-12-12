import { parseFormatting, validTextLink } from './formatted-text.js';

const { useRef, useState, useLayoutEffect } = wp.element;
const { Button } = wp.components;
const { RichText } = wp.blockEditor;
const { __, sprintf } = wp.i18n;
const { create, toggleFormat, toHTMLString, applyFormat, removeFormat, getActiveFormat, insert } = wp.richText;
const tools = [
    ['core/bold', 'editor-bold', __('Bold', 'etchwp-gutenberg')],
    ['core/italic', 'editor-italic', __('Italic', 'etchwp-gutenberg')],
    ['core/strikethrough', 'editor-strikethrough', __('Strikethrough', 'etchwp-gutenberg')],
    ['core/code', 'editor-code', __('Inline code', 'etchwp-gutenberg')],
    ['core/subscript', 'x₂', __('Subscript', 'etchwp-gutenberg')],
    ['core/superscript', 'x²', __('Superscript', 'etchwp-gutenberg')],
];
const formats = tools.map(([type]) => type);
const linkedFormats = [...formats, 'core/link'];
const shortcuts = { b: 'core/bold', i: 'core/italic', k: 'core/link' };

// Gutenberg re-renders the editable DOM when a format is toggled. Restore
// the range so the next toolbar action applies to the same words.
function restoreRange(element, { start, end }) {
    if (!element || start == null || end == null) return;
    const doc = element.ownerDocument;
    const walker = doc.createTreeWalker(element, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    const range = doc.createRange();
    let offset = 0;
    let started = false;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.nodeName === 'BR') {
            if (!started && start === offset) {
                range.setStartBefore(node);
                started = true;
            }
            if (!started && start === offset + 1) {
                range.setStartAfter(node);
                started = true;
            }
            if (started && end === offset + 1) {
                range.setEndAfter(node);
                break;
            }
            offset++;
        }
        if (node.nodeType !== Node.TEXT_NODE) continue;
        const next = offset + node.length;
        if (!started && start >= offset && start <= next) {
            range.setStart(node, start - offset);
            started = true;
        }
        if (started && end >= offset && end <= next) {
            range.setEnd(node, end - offset);
            break;
        }
        offset = next;
    }
    if (!started) return;
    const selection = doc.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
}

export function FormatEditor({ name, value, path, noLinks, onEdit, onInvalid }) {
    const editor = useRef();
    const pending = useRef();
    const [source, setSource] = useState(null);
    const [problem, setProblem] = useState(false);
    const [selection, setSelection] = useState(null);
    const [link, setLink] = useState(null);
    const [hint, setHint] = useState('');
    const [revision, reset] = useState(0);
    const htmlMode = source !== null;
    const invalid = problem || !!link;
    const id = 'text:' + path;
    useLayoutEffect(() => {
        if (!pending.current) return;
        const range = pending.current;
        pending.current = null;
        // Restore before the next keystroke, even when typing faster than a frame.
        restoreRange(editor.current, range);
    }, [value.html, link]);
    useLayoutEffect(() => {
        onInvalid(id, invalid);
        return () => onInvalid(id, false);
    }, [onInvalid, id, invalid]);

    function edit(html) {
        const parsed = parseFormatting(String(html), noLinks);
        setProblem(!parsed);
        setHint('');
        if (parsed) onEdit(parsed);
        else if (!htmlMode) reset(n => n + 1);
    }
    function read() {
        const element = editor.current;
        const current = element?.ownerDocument.getSelection();
        if (!current?.rangeCount) return null;
        const range = current.getRangeAt(0);
        if (!element.contains(range.commonAncestorContainer)) return null;
        return create({ element, range });
    }
    function refresh() {
        setSelection(read());
        setHint('');
    }
    function format(type) {
        const range = read() || selection;
        if (!range || range.start === range.end) {
            setHint(__('Select text first, then choose a format.', 'etchwp-gutenberg'));
            return;
        }
        if (type === 'core/link') {
            if (!noLinks) setLink({ range, url: getActiveFormat(range, type)?.attributes?.url || '' });
            return;
        }
        const next = toggleFormat(range, { type });
        pending.current = next;
        edit(toHTMLString({ value: next }));
        setSelection(next);
    }
    function updateLink(remove) {
        const next = remove ? removeFormat(link.range, 'core/link') :
            applyFormat(link.range, { type: 'core/link', attributes: { url: link.url } });
        pending.current = next;
        edit(toHTMLString({ value: next }));
        setSelection(next);
        setLink(null);
    }
    function discard() {
        setProblem(false);
        setSource(null);
        setSelection(null);
        setHint('');
        reset(n => n + 1);
    }
    function shortcut(event) {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault();
            event.stopPropagation();
            insertText('\n');
            return;
        }
        if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
        const key = event.key.toLowerCase();
        if (!Object.prototype.hasOwnProperty.call(shortcuts, key)) return;
        event.preventDefault();
        event.stopPropagation();
        format(shortcuts[key]);
    }
    // Never pass clipboard HTML, embedded files or drag data into contenteditable.
    function paste(event) {
        event.preventDefault();
        event.stopPropagation();
        insertText(event.clipboardData.getData('text/plain'));
    }
    function insertText(text) {
        const range = read();
        if (!range || !text) return;
        if (text.length > 50000) { setProblem(true); return; }
        const next = insert(range, text);
        pending.current = next;
        edit(toHTMLString({ value: next }));
        setSelection(null);
    }
    return <div className="ec-format" role="group" aria-label={sprintf(__('%s editor', 'etchwp-gutenberg'), name)}>
        <div className="ec-format-heading">
            <span>{name}</span>
            <div className="ec-format-modes">
                <Button size="small" aria-pressed={!htmlMode} disabled={htmlMode && problem}
                    onClick={() => { if (htmlMode) discard(); }}>{__('Visual', 'etchwp-gutenberg')}</Button>
                <Button size="small" aria-pressed={htmlMode} disabled={!!link} onClick={() => {
                    if (!htmlMode) { setSource(value.html); setProblem(false); setHint(''); setSelection(null); }
                }}>{__('HTML', 'etchwp-gutenberg')}</Button>
            </div>
        </div>
        {htmlMode ? <>
            <textarea className="ec-format-code" aria-label={sprintf(__('%s HTML', 'etchwp-gutenberg'), name)}
                spellCheck={false} rows={4} value={source} aria-invalid={problem}
                onChange={event => { setSource(event.target.value); edit(event.target.value); }} />
            <small>{noLinks ? __('Use strong, em, s, code, sub, sup or br. This field is inside a control.', 'etchwp-gutenberg') :
                __('Use strong, em, s, code, sub, sup, br or a link with href. Other tags and attributes are blocked.', 'etchwp-gutenberg')}</small>
        </> : <div className="ec-format-body">
            <div className="ec-format-bar" role="group" aria-label={__('Text formatting', 'etchwp-gutenberg')}>
                {tools.map(([type, icon, label]) => <Button key={type} size="small" label={label}
                    aria-pressed={!!selection && !!getActiveFormat(selection, type)}
                    disabled={!!link} onMouseDown={e => e.preventDefault()} onClick={() => format(type)}
                    icon={icon.length > 2 ? icon : undefined}>{icon.length === 2 ? icon : null}</Button>)}
                {!noLinks && <Button icon="admin-links" size="small" label={__('Link', 'etchwp-gutenberg')}
                    aria-pressed={!!selection && !!getActiveFormat(selection, 'core/link')}
                    disabled={!!link} onMouseDown={e => e.preventDefault()} onClick={() => format('core/link')} />}
            </div>
            {link && <div className="ec-format-link">
                <input type="text" aria-label={__('Link address', 'etchwp-gutenberg')} value={link.url}
                    placeholder={__('https:// or /page/', 'etchwp-gutenberg')} autoFocus
                    onChange={event => setLink({ ...link, url: event.target.value })}
                    onKeyDown={event => {
                        if (event.key === 'Enter' && validTextLink(link.url)) { event.preventDefault(); updateLink(false); }
                        if (event.key === 'Escape') { event.stopPropagation(); setLink(null); }
                    }} />
                <Button variant="primary" size="small" disabled={!validTextLink(link.url)}
                    onClick={() => updateLink(false)}>{__('Apply link', 'etchwp-gutenberg')}</Button>
                {getActiveFormat(link.range, 'core/link') &&
                    <Button size="small" onClick={() => updateLink(true)}>{__('Unlink', 'etchwp-gutenberg')}</Button>}
                <Button size="small" onClick={() => setLink(null)}>{__('Cancel link', 'etchwp-gutenberg')}</Button>
                {link.url && !validTextLink(link.url) && <small role="alert">{__('Enter a valid web address, site path, anchor, email or telephone link.', 'etchwp-gutenberg')}</small>}
            </div>}
            <div inert={link ? true : undefined} onKeyDownCapture={shortcut} onPasteCapture={paste}
                onDropCapture={e => { e.preventDefault(); e.stopPropagation(); }}
                onClick={e => { if (e.target.closest('a')) e.preventDefault(); }}>
                <RichText key={revision} ref={editor} tagName="div" className="ec-format-visual"
                    aria-label={name} value={value.html} onChange={edit} allowedFormats={noLinks ? formats : linkedFormats}
                    onKeyUp={refresh} onMouseUp={refresh} onSelect={refresh} />
            </div>
        </div>}
        {hint && <small role="status">{hint}</small>}
        {problem && <div role="alert" className="ec-format-error">
            {__('Check the tags and link addresses. Scripts, styles, shortcodes and Etch expressions are blocked.', 'etchwp-gutenberg')}{' '}
            <Button variant="link" onClick={discard}>{__('Return to last valid text', 'etchwp-gutenberg')}</Button>
        </div>}
    </div>;
}
