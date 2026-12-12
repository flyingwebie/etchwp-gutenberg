import test from 'node:test';
import assert from 'node:assert/strict';
import { linkBindings, linkMetadata, linkMode, linkOptions, updateLink, validDestination } from '../src/links.js';

const home = 'https://example.com/blog/';
const field = (key, value) => ({ key, type: { primitive: 'string' }, default: value });
const anchor = (key, target) => ({
    blockName: 'etch/element', attrs: { tag: 'a', attributes: { href: '{props.' + key + '}', target } },
});
const nested = (ref, attributes) => ({ blockName: 'etch/component', attrs: { ref, attributes } });

test('internal and external defaults use the site origin and allow anchors', () => {
    for (const value of ['/contact/', '?page_id=6', '#booking', home + 'team', '//example.com/p']) {
        assert.equal(linkMode(value, home), 'internal');
        assert.ok(validDestination(value));
    }
    for (const value of ['https://example.com.other.org/', 'http://example.org/a?b=1&c=2', '//other.org/', 'mailto:a@example.com', 'tel:+123']) {
        assert.equal(linkMode(value, home), 'external');
        assert.ok(validDestination(value));
    }
    for (const value of ['javascript:alert(1)', 'data:text/html,Hello', 'https://', 'https://user:pass@example.org',
        'https://site.test/a b', '/"{props.key}', '/\\other.org/', '///other.org', 'ftp://test', '', null]) {
        assert.equal(validDestination(value), false);
    }
});

test('trace exact link bindings through multiple components, guard against cycles and skip non-link props', async () => {
    const defs = [
        { id: 1, blocks: [nested(2, { path: '{props.trip}', url: '{props.copy}', tab: '{props.tab}' })] },
        { id: 2, blocks: [nested(3, { place: '{props.path}', tab: '{props.tab}' }), nested(1, { trip: '{props.path}' })] },
        { id: 3, blocks: [anchor('place', '{props.tab}')] },
    ];
    const bindings = await linkBindings(defs[0], (ref) => defs[ref - 1]);
    assert.deepEqual([...bindings], [['trip', { targetKey: 'tab', target: '{props.tab}' }]]);
    const fields = [field('trip', '/go/'), field('tab', '_self'), field('copy', 'See trip')];
    const links = linkOptions(fields, {}, [], { bindings });
    assert.equal(links.size, 1);
    assert.equal(links.get('trip').pair, 'tab');
    const [values, edit] = updateLink({ other: 1 }, 'trip', links.get('trip'), { url: '/go/', target: '_blank' }, true);
    assert.deepEqual(values, { other: 1, tab: '_blank' });
    assert.equal(edit.value.paired, true);
    assert.deepEqual(updateLink(values, 'trip', links.get('trip'), undefined)[0], { other: 1 });
});

test('group controls respect target defaults and ignore stale or dynamic links', async () => {
    const bindings = await linkBindings({ id: 8, blocks: [anchor('cta.link', '_blank')] });
    const fields = [field('link', '/default')];
    const settings = { bindings, links: { 'cta.link': { url: '/original', target: '_self', id: 4 } } };
    const options = (raw) => linkOptions(fields, raw, ['cta'], settings).get('link');
    assert.equal(options({}).blank, true);
    assert.equal(options({ link: '/original' }).blank, false);
    assert.equal(options({ link: '/recent' }).link.id, undefined);
    assert.equal(options({ link: '{this.acf.action}' }), undefined);
    assert.equal(options({ link: '{this.metabox.action}' }), undefined);
});

test('never hijack a shared target, a dynamic expression or an unrelated field', async () => {
    const bindings = await linkBindings({ id: 2, blocks: [anchor('a', '{props.tab}'), anchor('b', '{props.tab}')] });
    const fields = [field('a', '/a'), field('b', '/b'), field('tab', '_self')];
    assert.equal(linkOptions(fields, {}, [], { bindings }).get('a').pair, null);
    bindings.delete('b');
    assert.equal(linkOptions(fields, { tab: '{this.acf.target}' }, [], { bindings }).get('a').pair, null);
    assert.equal(linkOptions(fields, {}, [], { bindings }).has('b'), false);
});

test('metadata stays scoped to a component and reset keeps other buttons and block metadata', () => {
    const initial = { name: 'Trip', bindings: { foo: 6 } };
    const first = linkMetadata(initial, 10, 'first', { url: '/a', target: '_blank' });
    const next = linkMetadata(first, 10, 'second', { url: '/a', target: '_self' });
    assert.deepEqual(linkMetadata(next, 10, 'second', undefined), first);
    assert.deepEqual(linkMetadata(first, 10, 'first', undefined), initial);
    assert.deepEqual(linkMetadata(first, 20, 'second', { url: '/b' }).etchCanvasLinks.links, { second: { url: '/b' } });
    assert.equal(initial.etchCanvasLinks, undefined);
});
