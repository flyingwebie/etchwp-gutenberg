import test from 'node:test';
import assert from 'node:assert/strict';
import { binding } from '../src/model.js';
import { fieldSource, loopField, referenceLocation, referenceLoop, relationshipRoute } from '../src/sources.js';

test('post references point to the editor, featured image or media attachment', () => {
    const locate = path => referenceLocation('{' + path + '}', { itemId: 'member', indexId: 'n' }, true).kind;
    assert.equal(locate('member.title'), 'title');
    assert.equal(locate('member.image.url'), 'image');
    assert.equal(locate('member.image.alt'), 'alt');
    assert.equal(locate('member.thumbnail'), 'image');
    assert.equal(locate('n'), 'index');
    assert.equal(locate('member.derived'), 'item');
    assert.deepEqual(referenceLocation('{item.image.alt}', {}, false), { kind: 'row', keys: ['image', 'alt'] });
});

test('custom fields prefer registered labels in the correct provider and keep nested paths', () => {
    const labels = { 'acf.profile': ['Contact', 'Address'], 'metabox.profile': ['Person Details', 'Short Biography'] };
    const locate = path => referenceLocation('{item.' + path + '}', {}, true, labels);
    assert.deepEqual(locate('metabox.profile'), { kind: 'metabox', labels: labels['metabox.profile'], keys: [] });
    assert.deepEqual(locate('acf.profile.city'), { kind: 'acf', labels: labels['acf.profile'], keys: ['city'] });
    assert.deepEqual(locate('acf.job_title'), { kind: 'acf', labels: [], keys: ['job_title'] });
});

test('loop references use the nearest matching alias and keep direct custom fields separate', () => {
    const outer = { attributes: { itemId: 'item', indexId: 'i' } };
    const inner = { attributes: { itemId: 'person', indexId: 'j' } };
    const loops = [inner, outer];
    assert.equal(referenceLoop('{person.metabox.person_role}', loops), inner);
    assert.equal(referenceLoop('{item.acf.position}', loops), outer);
    assert.equal(referenceLoop('{i}', loops), outer);
    assert.equal(referenceLoop('{person.image.alt}', loops), inner);
    assert.equal(referenceLoop('{item.title}', [{ attributes: {} }, outer]).attributes.itemId, undefined);
    for (const value of ['{this.acf.title}', '{this.metabox.person_role}', '{props.name}', 'Hello {item.title}', '{item.__proto__}', 'vertical']) {
        assert.equal(referenceLoop(value, loops), null);
    }
});

const direct = (text, scope) => fieldSource(binding(text), scope);
const component = (key, raw, parent = {}) => ({ component: {
    definition: { properties: [{ key, type: { primitive: 'string' } }] },
    values: { [key]: raw }, parent,
} });

test('addresses only current-post fields and resolves group forwarding through components', () => {
    const source = { provider: 'acf', keys: ['hero', 'title'] };
    assert.deepEqual(direct('{this.acf.hero.title}'), source);
    assert.deepEqual(direct('{props.copy}', component('copy', '{props.details.title}',
        component('details', '{this.acf.hero}'))), source);
    assert.deepEqual(direct('{this.metabox.details.title}'), { ...source, provider: 'metabox', keys: ['details', 'title'] });
    for (const invalid of ['{item.acf.title}', '{options.acf.title}', '{this.meta.title}', '{this.acf}',
        '{this.acf.__proto__}', '{this.acf.title.upper()}', '{props.undeclared}', 'Before {this.acf.title}']) {
        assert.equal(direct(invalid), null);
    }
});

test('loop and relationship descendants always return to their source list', () => {
    const source = loopField({ target: 'props.visits' }, {}, 10, component('visits', '{this.acf.visits}'));
    assert.deepEqual(source, { provider: 'acf', keys: ['visits'] });
    const scope = { loop: { alias: 'visit', source } };
    assert.equal(direct('{visit.acf.title}', scope), source);
    assert.equal(loopField({ target: 'visit.places' }, {}, 10, scope), source);
    assert.equal(direct('{props.title}', component('title', '{visit.title}', scope)), source);
    assert.equal(loopField({ target: 'this.acf.rows.slice(3)' }, {}, 10), null);
    assert.equal(loopField({ target: 'this.acf.rows', loopId: 'other' }, {}, 10), null);
});

test('relationship preview resolves only the current end and never edits the saved query', () => {
    const attrs = { loopId: 'related', loopParams: Object.freeze({ $rel: "'destinations'", $post: 'this.id', $count: 3 }) };
    const catalog = { related: { config: { args: {
        relationship: { id: '$rel', from: '$post' }, posts_per_page: '$count',
    } } } };
    const result = relationshipRoute(attrs, catalog, 42);
    assert.deepEqual(result.source, { provider: 'metabox', keys: ['destinations_to'], boxId: 'destinations_relationships_to' });
    assert.deepEqual([...result.protectedKeys], ['$rel', '$post']);
    assert.deepEqual(result.preview, { $rel: "'destinations'", $post: 42, $count: 3 });
    assert.equal(attrs.loopParams.$post, 'this.id');
    assert.equal(relationshipRoute(attrs, catalog, undefined).preview.$post, 'this.id');
    const reverse = { related: { config: { args: { relationship: { id: "$rel ?? 'cities'", to: 42 } } } } };
    assert.equal(loopField({ loopId: 'related' }, reverse, 42).boxId, 'cities_relationships_from');
    assert.equal(loopField(attrs, reverse, 41), null);
});

test('ambiguous and remote queries keep routing parameters protected', () => {
    for (const relationship of [{ id: '$rel', from: 44 }, { id: '$rel', from: 'item.id' },
        { id: '$rel', from: 42, to: 2 }, { id: '$rel', from: ['this.id'] },
        { relation: 'OR', first: { id: '$rel', from: 42 } }]) {
        const route = relationshipRoute({ loopId: 'related', loopParams: { $rel: "'test'" } },
            { related: { config: { args: { relationship } } } }, 42);
        assert.equal(route.source, undefined);
        assert.equal(route.protectedKeys.has('$rel'), true);
    }
});
