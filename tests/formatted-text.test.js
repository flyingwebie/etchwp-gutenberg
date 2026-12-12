import test from 'node:test';
import assert from 'node:assert/strict';
import { formattedValue, parseFormatting, readTokens, textBindings, withFormatting } from '../src/formatted-text.js';

test('canonicalizes inline formatting, entities, links and breaks outside the DOM', () => {
    const source = '<b>One</b> &amp; <i>two</i><br/><a href="/news/?a=1&amp;b=2">More</a>';
    const parsed = parseFormatting(source);
    assert.equal(parsed.text, 'One & two\nMore');
    assert.equal(parsed.html, '<strong>One</strong> &amp; <em>two</em><br><a href="/news/?a=1&amp;b=2">More</a>');
    assert.deepEqual(readTokens(parsed.nodes), parsed);
    assert.equal(parseFormatting(source, true), null);
    assert.equal(parseFormatting('<s>old</s> <code>new</code> H<sub>2</sub>O x<sup>2</sup>').text, 'old new H2O x2');
    assert.equal(parseFormatting('').html, '');
});

test('rejects unknown elements, attributes, invalid nesting, expressions, controls and unsafe destinations', () => {
    for (const html of [
        '<strong>unfinished', 'extra</em>', '<i><b>mixed</i></b>', '<!-- comment -->', '<div>block</div>',
        '<img src="/photo">', '<script>ignored</script>', '<iframe></iframe>', '<svg></svg>',
        '<b style="color:red">text</b>', '<b onclick="test">test</b>', '<a>no destination</a>',
        '<a href="javascript:void(0)">bad</a>', '<a href="data:text/plain,sample">bad</a>',
        '<a href="https://name@example.org/">bad</a>', '<a href="https://name:password@example.org/">bad</a>',
        '<a href="//example.org">bad</a>', '<a href="https://example.org" target="_blank">bad</a>',
        '<a href="https://example.org" href="/other">bad</a>', '<a href="/a"><a href="/b">nested</a></a>',
        '{this.title}', '[gallery]', '&#123;props.title&#125;', '&#91;gallery&#93;', '&lt;img src="/photo"&gt;',
        'a'.repeat(50001), '<b>'.repeat(14) + 'text' + '</b>'.repeat(14),
    ]) assert.equal(parseFormatting(html), null, html.slice(0, 60));
    for (const bad of [[['img', []]], [['a', ['ok'], 'ftp://example.org']], [['br', []]], [[1, ['text']]], new Array(2050).fill('a')]) {
        assert.equal(readTokens(bad), null);
    }
});

test('only direct component copy is eligible and linked labels cannot contain links', () => {
    const text = (key, extra = {}) => ({ blockName: 'etch/text', attrs: { content: '{props.' + key + '}', ...extra } });
    const blocks = [
        text('title'), text('details.name'), text('code', { script: { code: 'x' } }),
        { blockName: 'etch/element', attrs: { tag: 'a', attributes: { href: '{props.url}' } }, innerBlocks: [text('label')] },
        { blockName: 'etch/raw-html', attrs: { content: '{props.raw}', unsafe: 'true' } },
        { blockName: 'etch/element', attrs: { tag: 'style' }, innerBlocks: [text('styles')] },
        { blockName: 'etch/component', innerBlocks: [text('other')] },
    ];
    const result = textBindings(blocks);
    assert.equal(result.get('title').raw, false);
    assert.equal(result.get('details.name').noLinks, false);
    assert.equal(result.get('label').noLinks, true);
    for (const key of ['url', 'styles', 'code', 'raw', 'other']) assert.ok(!result.get(key));
});

test('formatting follows only the exact copy and instance and can reset independently', () => {
    const policy = { raw: false, noLinks: false };
    const plain = { custom: true };
    const formatted = parseFormatting('<strong>Example</strong>');
    const options = withFormatting(plain, 42, 'heading', formatted);
    assert.equal(formattedValue('Example', policy, options, 42, 'heading').html, formatted.html);
    assert.equal(formattedValue('Example', policy, options, 10, 'heading').html, 'Example');
    assert.equal(formattedValue('New', policy, options, 42, 'heading').html, 'New');
    assert.equal(formattedValue('{item.title}', policy, options, 42, 'heading'), null);
    assert.deepEqual(withFormatting(options, 42, 'heading'), plain);
    assert.deepEqual(withFormatting(options, 42, 'heading', parseFormatting('Plain')), plain);
    assert.equal(formattedValue('<p><em>Text</em></p>', { raw: true }).paragraph, true);
    assert.equal(formattedValue('<p class="lead">Keep this</p>', { raw: true }), null);
});

test('entity normalization preserves text and link queries under WordPress filtering', () => {
    const source = '<em>Birds &amp; wildlife</em> <a href="/news/?a=1&amp;b=2">More</a>';
    const parsed = parseFormatting(source);
    const options = withFormatting({}, 17, 'group.copy', parsed);
    for (const value of ['Birds & wildlife More', 'Birds &amp; wildlife More']) {
        assert.equal(formattedValue(value, {}, options, 17, 'group.copy').html, source);
    }
    const second = withFormatting(options, 17, 'eyebrow', parseFormatting('<strong>People</strong>'));
    assert.deepEqual(withFormatting(second, 17, 'eyebrow'), options);
    assert.equal(formattedValue('Birds &amp; wildlife More', { noLinks: true }, options, 17, 'group.copy').html.includes('<a '), false);
});
