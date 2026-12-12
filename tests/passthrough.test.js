import test from 'node:test';
import assert from 'node:assert/strict';
import { blockMarkup, legacyPairs } from '../src/passthrough.js';
import { paragraphParts, paragraphReplacement } from '../src/paragraph.js';

const paragraph = (html) => ({ blockName: 'core/paragraph', innerHTML: html, innerBlocks: [], innerContent: [html] });
const a = paragraph('<p>First &amp; <strong>second</strong></p>');
const b = paragraph('<p>Third</p>');
const group = {
    blockName: 'core/group', innerBlocks: [a, b],
    innerHTML: '<div>...</div>', innerContent: ['<div>', null, '...', null, '</div>'],
};
const node = (id, name = 'core/paragraph') => ({ dataset: { etchId: id }, textContent: name });

test('reconstructs nested saved markup in place and leaves the parsed document intact', () => {
    const original = JSON.stringify(group);
    assert.equal(blockMarkup(group), '<div><p>First &amp; <strong>second</strong></p>...<p>Third</p></div>');
    assert.equal(JSON.stringify(group), original);
    assert.equal(blockMarkup({ ...group, innerContent: ['<div>', null, '</div>'] }), '');
    assert.equal(blockMarkup({ blockName: 'core/latest-posts', innerHTML: '' }), '');
    assert.equal(blockMarkup(null), '');
});

test('older Etch uses complete placeholder sequences and keeps a group as one block', () => {
    const blocks = [{ blockName: 'etch/element', innerBlocks: [a, b] }, group];
    const first = node('id1'), second = node('id2', 'core/paragraph - Note'), last = node('id3', 'core/group');
    const pairs = legacyPairs(blocks, [first, second, last]);
    assert.equal(pairs.get('id1'), a);
    assert.equal(pairs.get('id2'), b);
    assert.equal(pairs.get('id3'), group);
    for (const nodes of [[first], [first, first, last], [first, last, second], [first, second, node('id3', 'core/image')]]) {
        assert.equal(legacyPairs(blocks, nodes).size, 0);
    }
});

test('never renders a query template or its empty branch as the current result', () => {
    for (const name of ['core/query', 'core/terms-query', 'core/query-no-results']) {
        const query = { ...group, blockName: name };
        assert.equal(blockMarkup(query), '');
        assert.equal(blockMarkup({ ...group, innerBlocks: [a, query] }), '<div><p>First &amp; <strong>second</strong></p>...</div>');
    }
});

test('changes both WordPress HTML representations and retains authoring data without mutating Etch', () => {
    const start = '\n<p class="text--xl" id="stop" style="color:#245544" title="a > b">';
    const block = { ...paragraph(start + 'Original</p>\n'), attrs: { className: 'text--xl', anchor: 'stop' } };
    const item = { id: 'a', parentId: 'b', styles: [], version: 1, type: 'etch/passthrough',
        context: { name: 'Intro' }, options: {}, children: [], gutenbergBlock: block };
    const prior = JSON.stringify(item);
    const edited = paragraphReplacement(item, block.innerHTML, 'New &amp; <strong>improved</strong>');
    const expected = start + 'New &amp; <strong>improved</strong></p>\n';
    assert.deepEqual(edited.gutenbergBlock, { ...block, innerHTML: expected, innerContent: [expected] });
    assert.deepEqual(edited.context, item.context);
    assert.deepEqual(Object.keys(edited).sort(), ['children','context','gutenbergBlock','options','type','version']);
    assert.equal(JSON.stringify(item), prior);
    assert.equal(paragraphReplacement(item, 'out of date', 'new'), null);
    assert.equal(paragraphReplacement({ ...item, type: 'etch/text' }, block.innerHTML, 'new'), null);
});

test('declines ambiguous, nested, locked, bound and mismatched paragraphs', () => {
    assert.ok(paragraphParts(paragraph('<p></p>')));
    for (const item of [group, paragraph('<p>one</p><p>two</p>'), paragraph('<p><!--keep--></p>'),
        { ...a, innerContent: ['changed'] }, { ...a, innerBlocks: [b] }, { ...a, attrs: { lock: { remove: true } } },
        { ...a, attrs: { metadata: { bindings: { content: { source: 'core/post-meta' } } } } }]) {
        assert.equal(paragraphParts(item), null);
    }
});
