// The strings surrounding each null belong to the parent block. Concatenating
// innerHTML and children instead would put list items outside their list.
export function blockMarkup(block, depth = 0) {
    if (!block || depth > 64 || typeof block.blockName !== 'string') return '';
    // The saved query is a template. Its no-results branch says nothing
    // about the actual results, which are fetched when WordPress renders it.
    if (['core/query', 'core/query-no-results', 'core/terms-query'].includes(block.blockName)) return '';
    const children = block.innerBlocks || [];
    if (!children.length) return typeof block.innerHTML === 'string' ? block.innerHTML : '';
    if (!Array.isArray(children) || !Array.isArray(block.innerContent)) return '';
    let index = 0;
    const parts = [];
    for (const part of block.innerContent) {
        if (typeof part === 'string') parts.push(part);
        else if (part === null && children[index]) parts.push(blockMarkup(children[index++], depth + 1));
        else return '';
    }
    return index === children.length ? parts.join('') : '';
}

// Pre-public-API Etch provides the parsed post, but its canvas IDs exist only
// in the browser. Pair a complete matching sequence once, then keep those IDs
// through reordering. Never pair a partial canvas or a template with a post.
export function legacyPairs(blocks, nodes) {
    const candidates = [];
    function collect(items) {
        if (!Array.isArray(items)) return;
        for (const block of items) {
            if (!block?.blockName) continue;
            if (block.blockName.startsWith('etch/')) collect(block.innerBlocks);
            else candidates.push(block);
        }
    }
    collect(blocks);
    const pairs = new Map();
    if (nodes.length !== candidates.length) return pairs;
    for (const [i, node] of nodes.entries()) {
        const name = candidates[i].blockName;
        const id = node.dataset.etchId;
        const label = node.textContent.trim();
        if (!id || pairs.has(id) || (label !== name && !label.startsWith(name + ' - '))) return new Map();
        pairs.set(id, candidates[i]);
    }
    return pairs;
}

// Parse in an inert template. Only recreate known presentation elements,
// never adopt plugin markup, executable attributes, forms or custom elements.
const tags = new Set(('p h1 h2 h3 h4 h5 h6 div span article aside section header footer main nav address ' +
    'a abbr b bdi bdo br cite code del em i ins kbd mark q s samp small strong sub sup time u var wbr ' +
    'blockquote pre hr ol ul li dl dt dd details summary figure figcaption img table caption thead tbody tfoot tr th td colgroup col').split(' '));
const attrs = new Set('class dir lang alt title width height colspan rowspan scope start reversed type value'.split(' '));
const styles = /^(?:color|background-color|font-(?:size|weight|style|family)|line-height|letter-spacing|text-(?:align|decoration|transform)|white-space|vertical-align|(?:min-|max-)?(?:width|height)|aspect-ratio|object-(?:fit|position)|flex-basis|gap|(?:margin|padding|border)(?:-(?:top|right|bottom|left|radius|width|style|color))?)$/;

function copyStyle(from, to) {
    for (const key of from) {
        if (key === 'text-decoration-line' && from.getPropertyValue(key) === 'underline') {
            to.setProperty(key, 'underline');
            continue;
        }
        if (!styles.test(key)) continue;
        const value = from.getPropertyValue(key);
        if (!/[\\{};@]|url\s*\(|expression\s*\(/i.test(value)) to.setProperty(key, value);
    }
}

function copyNode(doc, source, depth = 0) {
    if (source.nodeType === 3) return doc.createTextNode(source.data);
    if (depth > 64 || source.namespaceURI !== 'http://www.w3.org/1999/xhtml') return null;
    // Render only the poster. Never mount a player, fetch tracks or autoplay.
    if (source.localName === 'video' && source.hasAttribute('poster')) {
        const poster = source.ownerDocument.createElement('img');
        poster.setAttribute('src', source.getAttribute('poster'));
        poster.alt = 'Video preview';
        return copyNode(doc, poster, depth + 1);
    }
    const toggle = source.localName === 'button' && source.classList.contains('wp-block-accordion-heading__toggle');
    if (!toggle && !tags.has(source.localName)) return null;
    const el = doc.createElement(toggle ? 'span' : source.localName);
    if (el.localName === 'details') el.open = true;
    for (const { name, value } of source.attributes) {
        if (attrs.has(name)) el.setAttribute(name, value);
        if (name === 'style') copyStyle(source.style, el.style);
        if ((name === 'src' && source.localName === 'img') || (name === 'href' && source.localName === 'a')) {
            try {
                const url = new URL(value, doc.baseURI);
                if (/^https?:$/.test(url.protocol) || (name === 'href' && /^(mailto|tel):$/.test(url.protocol))) {
                    el.setAttribute(name, url.href);
                }
            } catch { /* Leave malformed URLs out of the preview. */ }
        }
    }
    if (el.localName === 'img' && !el.hasAttribute('src')) return null;
    for (const child of source.childNodes) {
        const safe = copyNode(doc, child, depth + 1);
        if (safe) el.append(safe);
    }
    return el;
}

export function previewContent(doc, markup, allowEmptyParagraph = false) {
    if (!markup.trim()) return null;
    const template = doc.createElement('template');
    template.innerHTML = markup;
    const content = doc.createElement('div');
    content.className = 'ec-document';
    content.inert = true;
    for (const child of template.content.childNodes) {
        const safe = copyNode(doc, child);
        if (safe) content.append(safe);
    }
    // WordPress adds this layout class at render time. Since 7.2 the
    // column widths in the block library depend on it.
    for (const gallery of content.querySelectorAll('.wp-block-gallery.has-nested-images:not(.is-layout-grid)')) {
        gallery.classList.add('is-layout-flex');
    }
    if (!content.textContent.trim() && !content.querySelector('img, hr, br, .wp-block-spacer') &&
        !(allowEmptyParagraph && content.firstElementChild?.localName === 'p')) return null;
    return content;
}
