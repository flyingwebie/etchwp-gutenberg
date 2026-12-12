import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const { TEST_URL, TEST_USER, TEST_PASSWORD, TEST_POST, CHROME_PATH } = process.env;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(TEST_URL).hostname) && /^\d+$/.test(TEST_POST));
const browser = await chromium.launch({ executablePath: CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1450, height: 1100 } });
const errors = [];
page.setDefaultTimeout(10000);
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => {
    if (r.status() >= 400 && /etch-api|etchwp-gutenberg/.test(r.url())) errors.push(r.status() + ' ' + r.url());
});
try {
    await page.goto(TEST_URL + '/wp-login.php');
    await page.fill('#user_login', TEST_USER);
    await page.fill('#user_pass', TEST_PASSWORD);
    await page.click('#wp-submit');
    await page.waitForURL(/wp-admin/);
    await page.goto(TEST_URL + '/wp-admin/post.php?post=' + TEST_POST + '&action=edit');
    await page.waitForFunction(() => window.wp?.data?.select('core/editor')?.getCurrentPostId());
    await page.evaluate(() => wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false));

    const canvas = page.frameLocator('iframe[name="editor-canvas"]');
    const title = canvas.getByRole('textbox', { name: 'Trip title' }).first();
    const row = (text) => canvas.locator('.ec-row').filter({ hasText: text });
    const blocks = () => page.evaluate(() => wp.data.select('core/block-editor').getBlocks().map(b => b.attributes));
    const modal = page.locator('.ec-modal');
    const button = (name) => modal.getByRole('button', { name, exact: true });
    const field = (name) => modal.getByLabel(name, { exact: true });
    const apply = () => button('Apply changes').click();
    const persisted = () => page.evaluate(async () => {
        const [component] = wp.data.select('core/block-editor').getBlocks();
        const definition = await wp.apiFetch({ path: '/etch-api/components/' + component.attributes.ref });
        return { definition, list: window.etchGlobal.loops['ec-shared'].config.data };
    });

    await row('Galway').waitFor();
    assert.equal(await title.innerText(), 'Coastal walk');
    const initial = await blocks();
    const shared = await persisted();
    assert.equal(await canvas.locator('.ec-inline').count(), 8);
    await title.click();
    await page.locator('.block-editor-block-toolbar').getByText('Edit content', { exact: true }).click();
    await field('Trip title').fill('Unsaved');
    await button('Cancel').click();
    assert.deepEqual((await blocks())[0], initial[0]);
    await title.click();
    await title.press('End');
    await page.keyboard.type(' in June');
    await canvas.getByRole('textbox', { name: 'Location' }).first().fill('Howth');
    const description = canvas.getByRole('textbox', { name: 'Description' }).first();
    await description.press('End');
    await page.keyboard.type(' today');
    const paragraph = canvas.locator('.ec-inline.lead');
    const styledLink = paragraph.locator('a.btn--primary');
    if (process.env.TEST_ACSS === '1') {
        assert.ok(await paragraph.evaluate(p => parseFloat(getComputedStyle(p).fontSize) > parseFloat(getComputedStyle(p.nextElementSibling).fontSize)));
        assert.ok(await styledLink.evaluate(a => parseFloat(getComputedStyle(a).paddingLeft) > 0));
    }
    await paragraph.click({ position: { x: 4, y: 12 } });
    await paragraph.press('Home');
    for (let i = 0; i < 5; i++) await paragraph.press('Shift+ArrowRight');
    await paragraph.press('ControlOrMeta+b');
    await paragraph.press('Home');
    await page.keyboard.type('Please ');

    await row('Galway').click();
    assert.equal(await field('Stop name').inputValue(), 'Galway');
    await field('Stop name').fill('Donegal');
    await button('Move up').click();
    await apply();
    await row('Donegal').waitFor();
    await row('Two').click();
    await button('Duplicate item').click();
    await field('Name').fill('Three');
    await apply();
    await row('Three').waitFor();

    // Etch can record an additional lock update when mounting a new text block.
    for (let step = 0; step < 2 && JSON.parse((await blocks())[3].target).length === 3; step++) {
        await page.evaluate(() => wp.data.dispatch('core/editor').undo());
        await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    assert.equal(JSON.parse((await blocks())[3].target).length, 2);
    await page.evaluate(() => wp.data.dispatch('core/editor').redo());
    await row('Three').waitFor();
    await row('Three').click();
    await button('Add item').click();
    await field('Name').fill('Four');
    await button('Remove item').click();
    await button('Remove').click();
    await apply();
    assert.equal(JSON.parse((await blocks())[3].target).length, 3);

    await page.getByRole('button', { name: 'Etch content', exact: true }).first().click();
    await page.locator('.ec-entry').filter({ hasText: 'Recent articles' }).click();
    await field('Count').fill('2');
    await apply();
    await page.locator('.ec-entry').filter({ hasText: 'Shared cities' }).click();
    assert.ok(await button('Apply changes').isDisabled());
    await button('Use a local copy').click();
    await field('Name').fill('Malaga');
    await apply();
    const data = await blocks();
    assert.equal(data[0].attributes.title, 'Coastal walk in June');
    assert.equal(data[0].attributes.info, '{{"location":"Howth","keep":42}}');
    assert.equal(data[0].attributes.description, '<p>Travel <strong>light</strong> today</p>');
    assert.equal(data[0].attributes.stops, '{[{"name":"Donegal"},{"name":"Cork"}]}');
    assert.deepEqual(data[1], initial[1]);
    assert.equal(data[2].content, '<p class="lead text--xl">Please <strong>Bring</strong> <em>boots</em> <a href="/notes" class="btn--primary">Notes</a></p><p>Second paragraph</p>');
    assert.deepEqual(JSON.parse(data[3].target), [{name:'One',other:{keep:42}}, {name:'Two'}, {name:'Three'}]);
    assert.equal(data[4].loopId, undefined);
    assert.deepEqual(JSON.parse(data[4].target), [{ name: 'Malaga' }]);
    assert.deepEqual(data[5].loopParams, { $count: 2 });
    assert.deepEqual(data.slice(6), initial.slice(6));

    await page.evaluate(() => wp.data.dispatch('core/editor').savePost());
    assert.equal(await page.evaluate(() => wp.data.select('core/editor').didPostSaveRequestSucceed()), true);
    await page.reload();
    await row('Donegal').waitFor();
    await row('Three').waitFor();
    assert.equal(await title.innerText(), 'Coastal walk in June');
    assert.equal(await styledLink.getAttribute('href'), '/notes');
    assert.deepEqual(await blocks(), JSON.parse(JSON.stringify(data)));
    assert.deepEqual(await persisted(), shared);
    const response = await page.request.get(TEST_URL + '/?page_id=' + TEST_POST);
    const html = await response.text();
    assert.match(html, /<h2>Coastal walk in June<\/h2>.*Howth.*Donegal.*Cork/);
    assert.match(html, /<h2>Mountain walk<\/h2>/);
    assert.match(html, /Please <strong>Bring<\/strong> <em>boots<\/em>/);
    assert.match(html, /<a href="\/notes" class="btn--primary">Notes<\/a>/);
    assert.match(html, /<p>One<\/p><p>Two<\/p><p>Three<\/p>/);
    assert.match(html, /<p>Malaga<\/p>/);
    // AutomaticCSS includes active plugin slugs in the administrator dashboard data.
    const editorAssets = /etchwp-gutenberg\/assets\/|ec-editable|ec-inline|etchCanvasPreview|etchCanvasLinks/;
    assert.doesNotMatch(html, editorAssets);
    const visitor = await browser.newPage();
    await visitor.goto(TEST_URL + '/?page_id=' + TEST_POST);
    assert.equal(await visitor.locator('#wpadminbar').count(), 0);
    assert.equal(await visitor.getByRole('heading', { name: 'Coastal walk in June' }).count(), 1);
    assert.doesNotMatch(await visitor.content(), editorAssets);
    await visitor.close();
    assert.deepEqual(errors, []);
    console.log('Passed Gutenberg editing, cancel, undo/redo, persistence, shared data and front-end checks.');
} catch (error) {
    console.error(errors, (await page.locator('body').innerText()).slice(-900));
    throw error;
} finally {
    await browser.close();
}
