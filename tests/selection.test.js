import test from 'node:test';
import assert from 'node:assert/strict';
import { choiceFor, selectionDraft, selectionIds } from '../src/selection.js';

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
