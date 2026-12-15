import test from 'node:test';
import assert from 'node:assert/strict';
import { excludeTextWrappers, rewriteRules, wrapperExclusion as x, splitSelectorList, scopeSelector, scopeRules, insideEtch, outsideEtch } from '../src/canvas-styles.js';

test('span type selectors skip the editor text wrappers', () => {
    assert.equal(excludeTextWrappers('.title span'), `.title span${x}`);
    assert.equal(excludeTextWrappers('span'), `span${x}`);
    assert.equal(excludeTextWrappers('& span'), `& span${x}`);
    assert.equal(excludeTextWrappers('.a > span.b:hover'), `.a > span${x}.b:hover`);
    assert.equal(excludeTextWrappers('.a+span, .b~SPAN::before'), `.a+span${x}, .b~SPAN${x}::before`);
    assert.equal(excludeTextWrappers(':is(span, b) .c'), `:is(span${x}, b) .c`);
    assert.equal(excludeTextWrappers('.a span span'), `.a span${x} span${x}`);
    assert.equal(excludeTextWrappers('svg|span'), `svg|span${x}`);
});

test('other uses of the word are left alone', () => {
    for (const selector of [
        '.span',
        '#span',
        '.my-span',
        'spanner',
        '.a span-like',
        '[class*=span]',
        '[data-x="a span"]',
        '.a:not(span)',
        '.a:not(.b span)',
        '.a\\ span',
        '.title .wp-block-etch-text',
        '.title span.ec-inline',
        'p',
    ]) assert.equal(excludeTextWrappers(selector), selector, selector);
});

test('rewriting twice changes nothing', () => {
    const once = excludeTextWrappers('.a span, .b > span');
    assert.equal(excludeTextWrappers(once), once);
});

test('nested and grouped rules are rewritten', () => {
    const rule = (selectorText, cssRules = []) => ({ selectorText, cssRules });
    const nested = rule('& span');
    const media = { cssRules: [rule('.c span')] };
    const rules = [rule('.a', [nested]), media, rule('.d')];
    assert.equal(rewriteRules(rules), 2);
    assert.equal(nested.selectorText, `& span${x}`);
    assert.equal(media.cssRules[0].selectorText, `.c span${x}`);
    assert.equal(rules[2].selectorText, '.d');
    assert.equal(rewriteRules(rules), 0);
});

test('selector lists split at top-level commas only', () => {
    assert.deepEqual(splitSelectorList('.a, :is(.b, .c) > d,[x="1,2"],.e\\,f'), ['.a', ':is(.b, .c) > d', '[x="1,2"]', '.e\\,f']);
    assert.deepEqual(splitSelectorList(''), []);
});

test('a scope is added to the subject, ahead of pseudo-elements', () => {
    const c = ':where(.z)';
    assert.equal(scopeSelector('.a', c), `.a${c}`);
    assert.equal(scopeSelector('.a > .b:hover, p', c), `.a > .b:hover${c}, p${c}`);
    assert.equal(scopeSelector('*, ::before, ::after', c), `*${c}, ${c}::before, ${c}::after`);
    assert.equal(scopeSelector('.a ::placeholder', c), `.a ${c}::placeholder`);
    assert.equal(scopeSelector('a:before, a:first-child', c), `a${c}:before, a:first-child${c}`);
    assert.equal(scopeSelector('.a:not(::x, .b)', c), `.a:not(::x, .b)${c}`);
    assert.equal(scopeSelector('[data-x="::before"]', c), `[data-x="::before"]${c}`);
});

test('framework rules split into outside and layered inside copies', () => {
    const style = (selectorText, cssText) => ({ selectorText, style: { cssText } });
    const button = style('[class*="btn--"]', 'color: red;');
    const root = style(':root', '--x: 1;');
    const card = style('.card [class*="btn--"]', 'color: blue;');
    const media = { cssText: '@media (min-width: 10px) { .x { color: red; } }', cssRules: [style('.x', 'color: green;'), style('html', 'color: black;')] };
    const font = { cssText: '@font-face { font-family: a; }' };
    const inside = scopeRules([button, root, card, media, font]);
    assert.equal(button.selectorText, `[class*="btn--"]${outsideEtch}`);
    assert.equal(root.selectorText, ':root');
    assert.equal(card.selectorText, '.card [class*="btn--"]');
    assert.equal(media.cssRules[0].selectorText, `.x${outsideEtch}`);
    assert.deepEqual(inside, [
        `[class*="btn--"]${insideEtch} { color: red; }`,
        `@media (min-width: 10px) { .x${insideEtch} { color: green; } }`,
    ]);
});
