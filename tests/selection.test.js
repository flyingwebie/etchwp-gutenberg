import test from 'node:test';
import assert from 'node:assert/strict';
import { choiceFor, choicePath, eligibleItems, outsideIds, selectionDraft, selectionIds } from '../src/selection.js';

const source = { version: 'v1', limit: 3 };
const original = { loopId: 'people', metadata: { name: 'Board' } };
const manual = { ...original, ...selectionDraft(original, source, [12, 9]) };

test('only an ordered list of IDs is added to the instance and resetting removes it', () => {
    assert.deepEqual(selectionIds(manual, source), [12, 9]);
    assert.deepEqual(selectionDraft(manual, source, [12, 9]), {});
    assert.deepEqual(selectionDraft(original, source, null), {});
    assert.deepEqual(selectionDraft(manual, source, null), { loopParams: undefined });
    assert.deepEqual(Object.keys(selectionDraft(manual, source, [9, 12])), ['loopParams']);
    assert.deepEqual(original, { loopId: 'people', metadata: { name: 'Board' } });
    assert.equal(choiceFor({ ...manual, loopParams: { ...manual.loopParams, $count: 2 } }), null);
});

test('rejects stale, unrelated, malformed or oversized selections', () => {
    assert.equal(selectionIds(manual, { ...source, version: 'v2' }), null);
    assert.equal(selectionIds({ ...manual, loopId: 'patrons' }, source), null);
    assert.equal(selectionIds({ ...manual, target: 'slice(1)' }, source), null);
    for (const ids of [[], [3, 3], [3, 4, 5, 6], [1.5], [0], [-4], ['8'], [null], ['{this.id}']]) {
        const sample = { ...original, ...selectionDraft(original, source, ids) };
        assert.equal(selectionIds(sample, source), null);
    }
});

test('only signed outside picks are requested on reopen and accepted on revalidation', () => {
    const outside = { p9: 'receipt' };
    const custom = { ...original, ...selectionDraft(original, source, [12, 9], outside) };
    assert.deepEqual(outsideIds(custom, source), [9]);
    assert.deepEqual(outsideIds(manual, source), []);
    assert.deepEqual(selectionDraft(custom, source, [12, 9], outside), {});
    assert.deepEqual(selectionDraft(custom, source, [12, 9]), selectionDraft(original, source, [12, 9]));
    assert.match(choicePath(1, 'people', source, [9]), /include=9$/);
    const data = { items: [{ id: 12 }], extra: [{ id: 9, token: 'receipt' }, { id: 7, token: 'another' }] };
    assert.equal(eligibleItems(custom, data).size, 2);
    assert.equal(eligibleItems(manual, data).size, 1);
    data.extra[0].token = 'invalid';
    assert.equal(eligibleItems(custom, data).has(9), false);
    assert.equal(eligibleItems(custom, data).has(12), true);
    assert.deepEqual(selectionDraft(custom, source, null), { loopParams: undefined });
});
