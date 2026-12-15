// Etch's Gutenberg blocks wrap every text run in a <span>, and the inline
// editors add their own. The front end prints the bare text, so a rule such
// as `.title span { color: green }` must not reach those editor wrappers.
// :where() keeps the specificity of the original selector.
export const wrapperExclusion = ':where(:not(.wp-block-etch-text, .ec-inline, .ec-row))';

// Add the exclusion after each `span` type selector. Leave class names,
// attribute values, strings and :not() arguments untouched.
export function excludeTextWrappers(selector) {
    if (typeof selector !== 'string' || !/span/i.test(selector) || selector.includes(wrapperExclusion)) return selector;
    // A selector that names a wrapper class means to style it.
    if (/\.(?:wp-block-etch-text|ec-inline|ec-row)(?![\w-])/.test(selector)) return selector;
    let out = '';
    let quote = '';
    let bracket = 0;
    let negated = 0;
    const parens = [];
    let escaped = false;
    for (let i = 0; i < selector.length; i++) {
        const ch = selector[i];
        if (ch === '\\') {
            out += ch + (selector[i + 1] ?? '');
            i++;
            escaped = true;
            continue;
        }
        const follows = !escaped && /(^|[\s>+~(,&|])$/.test(out);
        escaped = false;
        if (quote) {
            if (ch === quote) quote = '';
        } else if (ch === '"' || ch === "'") {
            quote = ch;
        } else if (ch === '[') {
            bracket++;
        } else if (ch === ']') {
            bracket = Math.max(0, bracket - 1);
        } else if (!bracket && ch === '(') {
            const not = /:not$/i.test(out);
            parens.push(not);
            if (not) negated++;
        } else if (!bracket && ch === ')') {
            if (parens.pop()) negated--;
        } else if (!bracket && !negated && follows && /^span(?![\w-])/i.test(selector.slice(i, i + 5))) {
            out += selector.slice(i, i + 4) + wrapperExclusion;
            i += 3;
            continue;
        }
        out += ch;
    }
    return out;
}

// Walk style rules, including rules nested in at-rules and CSS nesting.
export function rewriteRules(rules) {
    let changed = 0;
    for (const rule of Array.from(rules || [])) {
        const selector = rule.selectorText;
        if (selector) {
            const next = excludeTextWrappers(selector);
            if (next !== selector) {
                rule.selectorText = next;
                if (rule.selectorText !== selector) changed++;
            }
        }
        if (rule.cssRules?.length) changed += rewriteRules(rule.cssRules);
    }
    return changed;
}

// Split a selector list at its top-level commas.
export function splitSelectorList(list) {
    const parts = [];
    let depth = 0;
    let quote = '';
    let start = 0;
    for (let i = 0; i < list.length; i++) {
        const ch = list[i];
        if (ch === '\\') {
            i++;
        } else if (quote) {
            if (ch === quote) quote = '';
        } else if (ch === '"' || ch === "'") {
            quote = ch;
        } else if (ch === '(' || ch === '[') {
            depth++;
        } else if (ch === ')' || ch === ']') {
            depth = Math.max(0, depth - 1);
        } else if (ch === ',' && !depth) {
            parts.push(list.slice(start, i).trim());
            start = i + 1;
        }
    }
    parts.push(list.slice(start).trim());
    return parts.filter(Boolean);
}

const pseudoElement = /^(?:::|:(?:before|after|first-line|first-letter)(?![\w-]))/i;

// Add a condition to the element each selector picks, ahead of a pseudo-element.
export function scopeSelector(list, condition) {
    return splitSelectorList(list).map((selector) => {
        let depth = 0;
        let quote = '';
        let at = selector.length;
        for (let i = 0; i < selector.length; i++) {
            const ch = selector[i];
            if (ch === '\\') {
                i++;
            } else if (quote) {
                if (ch === quote) quote = '';
            } else if (ch === '"' || ch === "'") {
                quote = ch;
            } else if (ch === '(' || ch === '[') {
                depth++;
            } else if (ch === ')' || ch === ']') {
                depth = Math.max(0, depth - 1);
            } else if (!depth && ch === ':' && pseudoElement.test(selector.slice(i))) {
                at = i;
                break;
            }
        }
        return selector.slice(0, at) + condition + selector.slice(at);
    }).join(', ');
}

// On the front end Automatic.css puts most of its rules in cascade layers, so
// any Etch style beats them. Its block editor file has no layers and loads
// after Etch's styles, so there it wins ties: [class*="btn--"] restyles an
// Etch button named .card__btn--primary. Inside Etch blocks, move those rules
// to a layer. Everywhere else they stay as they are, because core editor
// styles would otherwise beat them.
const etchBlock = '[data-type^="etch/"]';
export const insideEtch = `:where(${etchBlock}, ${etchBlock} *)`;
export const outsideEtch = `:where(:not(${etchBlock}, ${etchBlock} *))`;
// Automatic.css leaves these outside its layers on the front end too.
const unlayered = /^\s*(?::root|html|body)\s*$|\.card(?![\w-])|content-grid|\.content--|smart-spacing|^\s*body\s+:where\(/i;

// Limit each rule to content outside Etch blocks, in place, and return copies
// of the rules for content inside them.
export function scopeRules(rules) {
    const inside = [];
    for (const rule of Array.from(rules || [])) {
        const selector = rule.selectorText;
        if (typeof selector === 'string') {
            if (!selector || rule.cssRules?.length || unlayered.test(selector)) continue;
            rule.selectorText = scopeSelector(selector, outsideEtch);
            if (rule.selectorText === selector) continue;
            inside.push(`${scopeSelector(selector, insideEtch)} { ${rule.style.cssText} }`);
        } else if (rule.cssRules && /^@(?:media|supports|container)\b/i.test(rule.cssText)) {
            const nested = scopeRules(rule.cssRules);
            if (nested.length) inside.push(`${rule.cssText.slice(0, rule.cssText.indexOf('{')).trim()} { ${nested.join('\n')} }`);
        }
    }
    return inside;
}
