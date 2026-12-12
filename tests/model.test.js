import test from 'node:test';
import assert from 'node:assert/strict';
import {
    binding, dynamic, fieldAt, fieldChoices, guessFields, inlineValue, itemTitle, loopSource, move, options, queryParams, unpack, validCount,
} from '../src/model.js';
import { htmlTree, replaceLeaf } from '../src/html.js';

const title = { name: 'Title', key: 'title', type: { primitive: 'string' }, default: 'Example' };

test('only infer literal alternatives confirmed by the schema or the current value', () => {
    const field = { ...title, name: 'Layout (vertical or horizontal)', key: 'layout', default: 'vertical' };
    const choices = [{ label: 'Vertical', value: 'vertical' }, { label: 'Horizontal', value: 'horizontal' }];
    assert.deepEqual(fieldChoices(field, 'horizontal'), { name: 'Layout', choices });
    assert.deepEqual(fieldChoices(field, undefined), { name: 'Layout', choices });
    assert.deepEqual(fieldChoices({ ...field, default: undefined }, 'horizontal'), { name: 'Layout', choices });
    assert.equal(inlineValue({ field, value: 'vertical' }), false);
    assert.equal(fieldChoices(field, '{item.layout}'), null);
    assert.equal(fieldChoices({ ...field, default: '' }, 'custom'), null);
    assert.equal(fieldChoices({ ...title, name: 'Section title (H2)' }, 'First'), null);
    assert.equal(fieldChoices({ ...title, name: 'Intro (optional or empty)' }, 'Free text'), null);
    assert.equal(fieldChoices({ ...field, type: { primitive: 'string', specialized: 'url' } }, 'vertical'), null);
});

test('explicit Etch option values take priority over a plain property label', () => {
    const field = { ...title, name: 'Layout (vertical or horizontal)', default: 'vertical' };
    const choices = [{ label: 'Stacked', value: 'v' }, { label: 'Side by side', value: 'h' }];
    assert.deepEqual(fieldChoices({ ...field, options: choices }, 'v'), { choices });
    assert.deepEqual(fieldChoices({ ...field, selectOptionsString: 'Stacked : v\nSide by side : h' }, 'h'), { choices });
});
const fields = [title, { key: 'info', type: { primitive: 'object', specialized: 'group' }, properties: [title] }];

test('only accepts direct, safe bindings', () => {
    assert.deepEqual(binding('{props.info.title}'), ['props', 'info', 'title']);
    for (const raw of ['Before {props.title}', '{props.title.upper()}', '{props.__proto__.a}', '{props[a]}', null]) {
        assert.equal(binding(raw), null);
    }
    assert.ok(dynamic('Click [gallery id="9"]'));
    assert.equal(dynamic('ordinary text'), false);
});

test('instance defaults, explicit empty values and reset remain distinct', () => {
    const values = { keep: false };
    const field = fieldAt(fields, values, ['title']);
    assert.equal(field.value, 'Example');
    assert.deepEqual(field.write(''), { keep: false, title: '' });
    assert.deepEqual(field.write(undefined), values);
    assert.deepEqual(values, { keep: false });
    assert.ok(inlineValue(field));
    assert.equal(inlineValue(fieldAt(fields, { title: '{this.name}' }, ['title'])), false);
    assert.equal(inlineValue(fieldAt(fields, {}, ['info'])), false);
});

test('nested edits preserve the storage format, siblings and unknown keys', () => {
    for (const raw of [{ title: 'Old', id: 8 }, '{"title":"Old","id":8}', '{{"title":"Old","id":8}}']) {
        const original = { info: raw, extra: [1, 2] };
        const field = fieldAt(fields, original, ['info', 'title']);
        const updated = field.write('New');
        assert.equal(typeof updated.info, typeof raw);
        assert.equal(JSON.stringify(updated.info), JSON.stringify(raw).replace('Old', 'New'));
        assert.equal(field.value, 'Old');
        assert.equal(updated.extra, original.extra);
    }
    assert.equal(fieldAt(fields, { info: '{this.custom}' }, ['info', 'title']), null);
    assert.equal(fieldAt(fields, {}, ['missing']), null);
    assert.equal(fieldAt(fields, {}, ['constructor']), null);
    assert.equal(fieldAt(fields, {}, ['info', 'title']).write('Hi').info, '{{"title":"Hi"}}');
});

test('wrapped repeaters keep their wrapper and do not coerce damaged or dynamic data', () => {
    const items = unpack('{[{"a":1},{"a":2}]}', true);
    assert.equal(items.pack(move(items.value, 1, 0)), '{[{"a":2},{"a":1}]}');
    assert.equal(items.value[0].a, 1);
    assert.equal(items.pack([]), '{[]}');
    for (const raw of ['{item.data}', '{[malformed]}', '{}', '[9007199254740993]', '[1e400]']) {
        assert.equal(unpack(raw, true), null);
    }
});

test('a shared preset never becomes local implicitly, even with modifiers', () => {
    const presets = { id: { key: 'names', config: { type: 'json', data: ['a'] } } };
    assert.equal(loopSource({ target: '["a"]' }, presets).kind, 'local');
    assert.equal(loopSource({ target: '[]' }, presets).kind, 'local');
    assert.equal(loopSource({ loopId: 'id' }, presets).kind, 'shared');
    assert.equal(loopSource({ target: 'names' }, presets).kind, 'shared');
    assert.equal(loopSource({ loopId: 'id', target: 'slice(1)' }, presets).kind, 'dynamic');
    assert.equal(loopSource({ loopId: 'unknown', target: '[]' }, presets).kind, 'dynamic');
    assert.equal(loopSource({ target: 'props.stops' }, presets).kind, 'dynamic');
});

test('query controls use declared parameters, types, and existing overrides', () => {
    const args = { posts_per_page: '$count ?? 3', nested: ["$name ?? 'Ireland'", '$flag ?? false', '$count ?? 4'] };
    assert.deepEqual(queryParams(args, { $offset: 6 }), [
        { key: '$count', fallback: 3 }, { key: '$name', fallback: 'Ireland' },
        { key: '$flag', fallback: false }, { key: '$offset', fallback: undefined },
    ]);
    assert.equal(loopSource({loopId: 'recent'}, {recent: {config:{type:'wp-query',args}}}).kind, 'query');
});

test('item labels and fields ignore complex data, keeping it on the row', () => {
    const rows = [{ id: 1, title: 'Hero', custom: { flag: true } }, { enabled: false }];
    assert.deepEqual(guessFields(rows).map((field) => field.key), ['id', 'title', 'enabled']);
    assert.equal(itemTitle(rows[0]), 'Hero');
    assert.equal(itemTitle({ name: '{post.title}' }), undefined);
    assert.deepEqual(options({ selectOptionsString: 'Large : lg\nSmall' }), [
        { label: 'Large', value: 'lg' }, { label: 'Small', value: 'Small' },
    ]);
});

test('only independent post counts can be changed without affecting selection or order', () => {
    const count = (args, loopParams, type = 'wp-query') => loopSource({ loopId: 'id', loopParams },
        { id: { config: { type, args } } }).count;
    const args = { posts_per_page: '$limit ?? 3', order: '$order', tax_query: [{ terms: '$group' }] };
    assert.deepEqual(count(args, { $limit: 5, $extra: 1 }), { key: '$limit', fallback: 3 });
    for (const extra of [{ orderby: '$limit' }, { post_type: '$limit' }, { relationship: { from: '$limit' } },
        { posts_per_page: '$limit + 1' }, { posts_per_page: 4 }]) {
        assert.ok(!count({ ...args, ...extra }));
    }
    assert.ok(!count(args, { $limit: 'this.id' }));
    assert.ok(!count(args, {}, 'wp-users'));
    for (const n of [1, 25, 100]) assert.equal(validCount(n), true);
    for (const n of [-1, 0, '10', '', 1.5, 101, Infinity, NaN]) assert.equal(validCount(n), false);
});

test('only the edited HTML leaf changes, including in lists', () => {
    const input = '<div class="test"><p lang="it">Ciao <strong>Roma</strong></p>\n<ul><li>Uno</li><li>Due</li></ul></div>';
    const parsed = htmlTree(input).parts[0];
    assert.equal(parsed.parts[0].value, 'Ciao <strong>Roma</strong>');
    assert.equal(replaceLeaf(input, parsed.parts[1].parts[0], '<em>One</em>'), input.replace('Uno', '<em>One</em>'));
    assert.ok(htmlTree('a <a href="/news">link</a><br>line'));
    const styled = '<p class="text--xl"><a class="btn--primary" href="/news">News</a></p>';
    const paragraph = htmlTree(styled).parts[0];
    assert.equal(paragraph.attrs.className, 'text--xl');
    assert.equal(replaceLeaf(styled, paragraph, paragraph.value.replace('News', 'Updates')), styled.replace('News', 'Updates'));
    assert.equal(htmlTree('<p><a class="btn--{props.variant}" href="/news">News</a></p>'), null);
    assert.ok(htmlTree(''));
    assert.equal(replaceLeaf(input, parsed.parts[0], '<script>x</script>'), null);
});

test('leaves unsafe, mixed layout, shortcode, malformed and dynamic HTML to Etch', () => {
    for (const raw of [
        '<svg onload="bad"></svg>', '<p onclick="bad()">Click</p>', '<p>{this.title}</p>',
        '<p>[gallery]</p>', '<script>alert(1)</script>', '<p>invalid', '<!-- wp:paragraph -->',
        '<p><a href="java&#x09;script:x">x</a></p>', '<a href="data:text/html,hi">x</a>',
        '<p>ok</p>mixed', '<div style="background:red">x</div>', '<p>&#123;props.title&#125;</p>',
    ]) assert.equal(htmlTree(raw), null, raw);
});
