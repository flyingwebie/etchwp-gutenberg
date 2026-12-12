import test from 'node:test';
import assert from 'node:assert/strict';
import { contentBlocks, sectionBlocks } from '../src/sections.js';

const block = (clientId, name, ...innerBlocks) => ({ clientId, name: 'etch/' + name, innerBlocks });
const card = block('card', 'component', block('generatedLoop', 'loop', block('text', 'text')));
const grid = block('grid', 'element', block('people', 'loop', card));
const section = block('section', 'element', block('header', 'component'), grid);
const page = [section, block('other', 'element', block('otherCard', 'component')), block('plain', 'text')];

const items = new Map(), parents = new Map();
function index(blocks, path = []) {
    for (const b of blocks) {
        items.set(b.clientId, b);
        parents.set(b.clientId, path);
        index(b.innerBlocks, [...path, b.clientId]);
    }
}
index(page);
const store = {
    getBlock: id => items.get(id),
    getBlockName: id => items.get(id)?.name,
    getBlockParents: id => parents.get(id) || [],
};
const ids = blocks => blocks.map(b => b.clientId);
const targets = id => ids(sectionBlocks(store, id));

test('section settings follow the selected bounds and leave the sidebar complete', () => {
    assert.deepEqual(targets('grid'), ['people', 'card']);
    assert.deepEqual(targets('section'), ['header', 'people', 'card']);
    assert.deepEqual(targets('other'), ['otherCard']);
    assert.deepEqual(ids(contentBlocks(page)), ['header', 'people', 'card', 'otherCard']);
});

test('loop results and generated children resolve to their persisted template and loop', () => {
    for (const id of ['people', 'card', 'generatedLoop', 'text']) {
        assert.deepEqual(targets(id), ['people', 'card']);
    }
    assert.deepEqual(targets('header'), ['header']);
});

test('an unrelated selection or a removed instance has no edit action', () => {
    assert.deepEqual(targets('plain'), []);
    assert.deepEqual(targets('deleted'), []);
});
