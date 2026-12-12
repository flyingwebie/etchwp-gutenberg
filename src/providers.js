import { label, safeKey } from './model.js';

const forms = 'form.metabox-location-normal, form.metabox-location-advanced, form.metabox-location-side';
const wrappers = '.acf-field[data-type], .rwmb-field';
const ignored = '.acf-clone, .acf-hidden, .acf-block-fields, .rwmb-clone-template, .rwmb-hidden-wrapper, ' +
    '.rwmb-hidden, .rwmb-conditional-hidden, .hidden, [inert], [hidden], [aria-hidden="true"]';

function available(element, box) {
    // Gutenberg collapses the entire metabox region and parks unused forms in
    // #metaboxes. Check provider visibility inside that region independently.
    for (let node = element; node && node !== box.parentElement; node = node.parentElement) {
        if (node.matches(ignored)) return false;
        if (node.classList.contains('inside') && box.classList.contains('closed')) continue;
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
}

function describe(node, box, provider) {
    const acf = provider === 'acf';
    const name = node.querySelector(acf ? ':scope > .acf-label label' : ':scope > .rwmb-label label');
    const input = node.querySelector('input[name], textarea[name], select[name]');
    const key = acf ? node.dataset.name : input?.name.split('[')[0] || name?.htmlFor;
    const type = acf ? node.dataset.type : node.className.match(/\brwmb-([\w-]+)-wrapper\b/)?.[1];
    if (!safeKey(key) || !type || ['password', 'hidden', 'message', 'tab', 'accordion', 'heading', 'divider'].includes(type)) return null;
    if (!available(node, box)) return null;
    const simple = type === 'text' || type === 'textarea';
    const control = simple && node.querySelector(type === 'text' ? 'input[type="text"][name]' : 'textarea[name]');
    const cloned = !acf && !!node.querySelector(':scope > .rwmb-input > .rwmb-clone');
    if (simple && !cloned && (!control || !writable(control, box))) return null;
    return { provider, node, key, type, box, cloned, control: cloned ? null : control,
        title: name?.textContent.trim().replace(/\s*\*$/, '') || label(key),
        group: box.querySelector('.postbox-header .hndle')?.textContent.trim() || box.id };
}

function writable(input, box) {
    return input.isConnected && !input.matches(':disabled, [readonly], [aria-disabled="true"]') &&
        available(input, box) && input.closest('form')?.matches(forms);
}

function collect() {
    const result = [];
    for (const form of document.querySelectorAll(forms)) {
        for (const box of form.querySelectorAll('.postbox')) {
            if (box.closest('form') !== form || !box.id) continue;
            const acf = box.classList.contains('acf-postbox');
            if (!acf && !box.querySelector('.rwmb-meta-box')) continue;
            for (const node of box.querySelectorAll(acf ? '.acf-field[data-type]' : '.rwmb-meta-box .rwmb-field')) {
                if (node.parentElement.closest(wrappers) || node.closest('.postbox') !== box) continue;
                const field = describe(node, box, acf ? 'acf' : 'metabox');
                if (field) result.push(field);
            }
        }
    }
    return result;
}

let fields;
const listeners = new Set();
const registry = () => fields ||= collect();
function notify(event) {
    for (const refresh of listeners) refresh(event?.target);
}

export function observeFields() {
    let frame;
    function schedule() {
        if (frame) return;
        frame = requestAnimationFrame(() => {
            frame = null;
            fields = collect();
            notify();
        });
    }
    const observer = new MutationObserver(schedule);
    const containers = [...document.querySelectorAll(forms)].filter((form) => form.querySelector('.acf-postbox, .rwmb-meta-box'));
    for (const form of containers) {
        observer.observe(form, { childList: true, subtree: true, attributes: true,
            attributeFilter: ['class', 'style', 'disabled', 'readonly', 'hidden', 'aria-hidden', 'name'] });
        form.addEventListener('input', notify);
        form.addEventListener('change', notify);
    }
    schedule();
    return () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        for (const form of containers) {
            form.removeEventListener('input', notify);
            form.removeEventListener('change', notify);
        }
        fields = undefined;
    };
}

export function useFields(enabled = true) {
    const [, refresh] = wp.element.useReducer((i) => i + 1, 0);
    const provider = enabled?.provider;
    const key = enabled?.keys?.[0];
    wp.element.useEffect(() => {
        if (!enabled) return;
        const update = (input) => {
            if (!input || !provider || registry().some((f) =>
                f.key === key && f.provider === provider && f.node.contains(input))) refresh();
        };
        listeners.add(update);
        return () => listeners.delete(update);
    }, [!!enabled, provider, key]);
    return enabled ? registry() : [];
}

// Never walk into a row by numerical index. Paginated, conditional or reordered
// rows cannot safely be paired with the nth rendered block.
export function locate(source, list = registry()) {
    if (!source) return null;
    const { provider, keys, boxId } = source;
    const matches = list.filter((f) => f.provider === provider && f.key === keys[0] && (!boxId || f.box.id === boxId));
    if (matches.length !== 1) return null;
    let field = matches[0];
    if (!field.node.isConnected) return null;
    for (let i = 1; i < keys.length; i++) {
        if (field.type !== 'group' || field.cloned) return { ...field, control: null };
        const prefix = keys[0] + keys.slice(1, i + 1).map((part) => '[' + part + ']').join('');
        const children = [...field.node.querySelectorAll(wrappers)].filter((node) => {
            if (node.parentElement.closest(wrappers) !== field.node) return false;
            if (provider === 'acf') return node.dataset.name === keys[i];
            const name = node.querySelector('[name]')?.name;
            return name === prefix || name?.startsWith(prefix + '[');
        });
        if (children.length !== 1) return null;
        field = describe(children[0], field.box, provider);
        if (!field) return null;
    }
    return field;
}

export function nativeTarget(source, field) {
    const input = field?.control;
    if (!input || !writable(input, field.box)) return null;
    const value = input.value;
    return { label: field.title, value, write(next) {
        if (locate(source)?.control !== input || !writable(input, field.box) || input.value !== value ||
            (input.maxLength >= 0 && next.length > input.maxLength) ||
            (input.tagName === 'INPUT' && /[\r\n]/.test(next))) return false;
        input.value = next;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
    } };
}
