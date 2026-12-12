import { paragraphEditor, paragraphReplacement } from './paragraph.js';

export const editCSS = `
    .ec-edit, .ec-tools {
        font: 500 13px/1.4 system-ui, sans-serif; color: #fafafa; background: #26262b;
        border: 1px solid #494950; box-shadow: 0 2px 6px #0002; border-radius: 6px;
        z-index: 20; pointer-events: auto; cursor: default; text-transform: none;
    }
    .ec-edit, .ec-tools button {
        display: inline-flex; align-items: center; justify-content: center;
        font: 500 13px/1.4 system-ui, sans-serif; color: #fafafa; cursor: pointer;
        padding: 5px 9px; min-height: 30px; gap: 5px; letter-spacing: normal;
    }
    .ec-edit { position: absolute; inset-inline-end: 6px; top: 4px; opacity: 0; pointer-events: none; }
    :host(:hover) .ec-edit, .ec-edit:focus-visible { opacity: 1; pointer-events: auto; }
    .ec-tools {
        position: relative; display: flex; width: fit-content; max-width: 100%; margin: 8px auto 4px;
        align-items: center; flex-wrap: wrap; padding: 4px; gap: 3px; text-align: start;
    }
    .ec-tools button { background: transparent; border: 0; border-radius: 4px; }
    .ec-tools .ec-done { background: #62e2d5; color: #122421; }
    .ec-tools .ec-note { padding: 3px 8px; color: #d7d7de; font-size: 12px; }
    .ec-tools [role=alert] { color: #ffbeb8; }
    .ec-tools button:hover, .ec-edit:hover { background: #45454f; color: white; }
    .ec-tools button:focus-visible, .ec-edit:focus-visible { outline: 2px solid #37b9ae; outline-offset: 1px; }
    .ec-document.ec-editing, .ec-document.ec-editing * {
        pointer-events: auto!important; cursor: text!important; user-select: text!important; -webkit-user-select: text!important;
    }
    .ec-document.ec-editing p { outline: 2px solid #28b4a5; outline-offset: 3px; }
    .ec-document p:empty { min-height: 1lh; }
    .ec-document p:empty::before { content: attr(aria-placeholder); opacity: .55; }
`;

export function paragraphCanvas(doc, schedule, settings) {
    const targets = new WeakMap();
    let active;

    function available() {
        const query = new URLSearchParams(location.search);
        const api = window.etch?.blocks;
        return !!settings.editPost && query.get('post_id') === String(settings.editPost) &&
            !query.has('template_id') && typeof api?.replace === 'function' && !api.isInComponentEditMode?.();
    }

    function button(label, action, title = label) {
        const el = doc.createElement('button');
        el.type = 'button';
        el.title = title;
        el.textContent = label;
        el.addEventListener('mousedown', e => e.preventDefault());
        el.addEventListener('click', e => {
            e.stopPropagation();
            action();
        });
        return el;
    }

    function attach(node, state, block) {
        targets.delete(node);
        if (!state?.editable) return;
        const editor = paragraphEditor(state.content, block);
        if (!editor) return;
        const edit = button('Edit', () => begin(node), 'Edit paragraph (double-click the text)');
        edit.setAttribute('aria-label', 'Edit paragraph');
        edit.className = 'ec-edit';
        editor.p.setAttribute('aria-placeholder', 'Write text…');
        // Keep toolbar clicks and in-progress keystrokes out of Etch's block
        // selection, drag handlers and global shortcuts.
        for (const type of ['mousedown', 'pointerdown', 'mouseup', 'pointerup', 'click', 'dblclick', 'keydown', 'keyup']) {
            edit.addEventListener(type, stop);
        }
        state.root.append(edit);
        targets.set(node, { ...editor, state, edit });
    }

    function stop(e) { e.stopPropagation(); }

    function error(message) {
        active.note.setAttribute('role', 'alert');
        active.note.textContent = message;
        active.p.focus();
        return false;
    }

    // Etch keeps Save selected briefly after the network request completes.
    // Its saveAsync() also ignores requests in this state. Keep the draft
    // open so a second Save can't look successful when it did nothing.
    function readyToSave() {
        return !document.querySelector('button.save-button[selected="true"]') ||
            error('Etch is finishing the last save. Try Save again in a moment.');
    }

    function finish(apply) {
        if (!active) return true;
        const { node, id, read, initial, state, listeners } = active;
        if (apply) {
            let html;
            try { html = read(); }
            catch { return error('Unsupported formatting. Undo or cancel this edit.'); }
            if (html !== initial) {
                try {
                    const api = window.etch.blocks;
                    const next = available() && node.isConnected && node.dataset.etchId === id &&
                        paragraphReplacement(api.getJson(id), state.markup, html);
                    if (!next) return error('Paragraph changed. Copy your text before cancelling.');
                    api.replace(id, next);
                } catch {
                    return error('Etch could not apply the edit. Copy your text before cancelling.');
                }
            }
        }
        listeners.abort();
        active = null;
        // Re-render from Etch, including after Cancel. replace() issues a new
        // block ID and the builder may reuse or remove the original host.
        state.markup = null;
        schedule();
        return true;
    }

    function begin(node, pointer) {
        const target = targets.get(node);
        if (!target || active?.node === node || !available() || !finish(true)) return;
        const { state, p, read, edit } = target;
        const id = node.dataset.etchId;
        const api = window.etch.blocks;
        try {
            if (!paragraphReplacement(api.getJson(id), state.markup, '')) return;
            api.select(id);
        } catch { return; }
        const listeners = new AbortController();
        const { signal } = listeners;
        const tools = doc.createElement('div');
        tools.className = 'ec-tools';
        tools.setAttribute('role', 'group');
        tools.setAttribute('aria-label', 'Edit paragraph');
        const note = doc.createElement('span');
        note.className = 'ec-note';
        note.textContent = 'Save in Etch after editing';
        const done = button('Done', () => finish(true), 'Apply to Etch (Enter)');
        done.className = 'ec-done';
        tools.append(note, button('Cancel', () => finish(false), 'Cancel (Esc)'), done);
        active = { ...target, node, id, listeners, note, initial: read() };
        edit.replaceWith(tools);
        state.content.inert = false;
        state.content.classList.add('ec-editing');
        p.contentEditable = 'true';
        p.setAttribute('role', 'textbox');
        p.setAttribute('aria-label', 'Paragraph text');
        p.setAttribute('aria-multiline', 'true');
        p.focus();
        if (pointer && doc.caretPositionFromPoint) {
            const pos = doc.caretPositionFromPoint(pointer.clientX, pointer.clientY, { shadowRoots: [state.root] });
            if (pos && p.contains(pos.offsetNode)) doc.getSelection()?.collapse(pos.offsetNode, pos.offset);
        }
        for (const type of ['mousedown', 'pointerdown', 'mouseup', 'pointerup', 'click', 'dblclick', 'keyup', 'input']) {
            state.root.addEventListener(type, stop, { signal });
        }
        state.root.addEventListener('keydown', e => {
            stop(e);
            if (e.isComposing) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                finish(false);
            } else if (e.key === 'Enter' && !e.shiftKey && p.contains(e.target)) {
                e.preventDefault();
                finish(true);
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && window.etch.saveAsync) {
                e.preventDefault();
                if (readyToSave() && finish(true)) window.etch.saveAsync().catch(() => {
                    window.alert('Etch could not save. Please retry with the Save button.');
                });
            }
        }, { signal });
        p.addEventListener('beforeinput', e => {
            if (e.inputType === 'insertParagraph' && !e.isComposing) {
                e.preventDefault();
                finish(true);
            }
        }, { signal });
        p.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); }, { signal });
        p.addEventListener('drop', e => { e.preventDefault(); stop(e); }, { signal });
        p.addEventListener('paste', e => {
            e.preventDefault();
            stop(e);
            const text = e.clipboardData?.getData('text/plain')?.replace(/[\r\n]+/g, ' ');
            if (text) doc.execCommand('insertText', false, text);
        }, { signal });
        // Commit before the parent builder processes a Save click. Never
        // publish in response to a click inside the paragraph or an edit.
        function outside(e) {
            if (e.composedPath().includes(state.root)) return;
            const saving = e.target.closest?.('button.save-button');
            if ((saving && !readyToSave()) || !finish(true)) {
                e.preventDefault();
                e.stopImmediatePropagation();
            }
        }
        for (const surface of [doc, window]) {
            for (const type of ['pointerdown', 'mousedown', 'click']) {
                surface.addEventListener(type, outside, { signal, capture: true });
            }
        }
    }

    function doubleClick(e) {
        if (!targets.has(e.target) || active?.node === e.target) return;
        e.preventDefault();
        e.stopPropagation();
        begin(e.target, e);
    }
    doc.addEventListener('dblclick', doubleClick, true);
    return {
        available, attach,
        editing: node => active?.node === node,
        prune() {
            if (active && (!active.node.isConnected || active.node.dataset.etchId !== active.id)) finish(false);
        },
        destroy() {
            active?.listeners.abort();
            doc.removeEventListener('dblclick', doubleClick, true);
        },
    };
}
