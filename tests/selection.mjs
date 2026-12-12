import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const { TEST_URL, TEST_USER, TEST_PASSWORD, TEST_POST, CHROME_PATH } = process.env;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(TEST_URL).hostname) && /^\d+$/.test(TEST_POST));
const browser = await chromium.launch({ executablePath: CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1350, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.setDefaultTimeout(10000);
const wpURL = TEST_URL + '/wp-admin/post.php?post=' + TEST_POST + '&action=edit';
const etchURL = TEST_URL + '/?etch=magic&post_id=' + TEST_POST;
const grid = page.frameLocator('iframe[name="editor-canvas"]').locator('.ec-grid').first();
const modal = page.locator('.ec-modal');
const items = modal.locator('.ec-entries').first();
const titles = () => items.locator('strong').allTextContents();
const button = name => modal.getByRole('button', { name, exact: true });
const select = async () => {
    await page.evaluate(() => {
        const board = wp.data.select('core/block-editor').getBlocks()[0].innerBlocks[1].innerBlocks[0];
        wp.hooks.doAction('etchCanvas.open', { clientId: board.clientId });
    });
    await items.waitFor();
};
const finish = async name => {
    await button(name).click();
    await modal.waitFor({ state: 'detached' });
};
const read = () => page.evaluate(() => {
    const [board, experts] = wp.data.select('core/block-editor').getBlocks();
    const loop = board.innerBlocks[1].innerBlocks[0];
    return { attributes: loop.attributes, template: wp.blocks.serialize(loop.innerBlocks),
        other: wp.blocks.serialize([experts]), preset: window.etchGlobal.loops['ec-board'] };
});
async function save() {
    await page.evaluate(async () => {
        await wp.data.dispatch('core/editor').savePost();
        if (!wp.data.select('core/editor').didPostSaveRequestSucceed()) throw Error('Save failed');
    });
}
async function preview(expected) {
    await grid.locator('article').nth(expected.length - 1).waitFor();
    for (let i = 0; i < 50; i++) {
        const names = await grid.locator('h3').allTextContents();
        if (JSON.stringify(names) === JSON.stringify(expected)) return;
        await page.waitForTimeout(100);
    }
    assert.deepEqual(await grid.locator('h3').allTextContents(), expected);
}
async function publicView(expected) {
    const guest = await browser.newPage();
    await guest.goto(TEST_URL + '/?page_id=' + TEST_POST);
    assert.deepEqual(await guest.locator('.ec-grid').first().locator('h3').allTextContents(), expected);
    await guest.close();
}
try {
    await page.goto(TEST_URL + '/wp-login.php');
    await page.fill('#user_login', TEST_USER);
    await page.fill('#user_pass', TEST_PASSWORD);
    await page.click('#wp-submit');
    await page.waitForURL(/wp-admin/);
    await page.goto(wpURL);
    await grid.locator('article').nth(2).waitFor();
    await page.evaluate(() => wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false));
    const before = await read();
    await select();
    assert.equal(await button('Automatic').getAttribute('aria-pressed'), 'true');
    const initial = await titles();
    assert.equal(initial.length, 3);
    await preview(initial);
    const [first, second, third] = initial;
    await button('Choose entries').click();
    assert.ok(await button('Choose Morgan').isDisabled());
    await button('Remove ' + first + ' from this list').click();
    await button('Remove ' + second + ' from this list').click();
    assert.ok(await button('Remove ' + third + ' from this list').isDisabled());
    await button('Choose ' + first).click();
    assert.deepEqual(await titles(), [third, first]);
    await finish('Cancel');
    assert.deepEqual(await read(), before);
    await select();
    await button('Choose entries').click();
    // Simulate a change in permissions between opening and applying the draft.
    await page.route('**/etch-canvas/v1/loop-items?*', route => route.fulfill({ json: { available: false } }), { times: 1 });
    await button('Apply changes').click();
    await modal.getByText(/Could not verify the current selection/).waitFor();
    assert.deepEqual(await read(), before);
    await finish('Cancel');
    await select();
    await button('Choose entries').click();
    await button('Move ' + third + ' up').click();
    const ordered = [first, third, second];
    assert.deepEqual(await titles(), ordered);
    await finish('Apply changes');
    await preview(ordered);
    await page.evaluate(() => wp.data.dispatch('core/editor').undo());
    await preview(initial);
    await page.evaluate(() => wp.data.dispatch('core/editor').redo());
    await preview(ordered);
    await select();
    await button('Remove ' + first + ' from this list').click();
    await button('Choose Morgan').click();
    await button('Remove ' + second + ' from this list').click();
    const chosen = [third, 'Morgan'];
    assert.deepEqual(await titles(), chosen);
    await finish('Apply changes');
    await preview(chosen);
    const edited = await read();
    const { loopParams, ...attrs } = edited.attributes;
    assert.equal(loopParams.$ecSelection.ids.length, 2);
    assert.deepEqual({ ...edited, attributes: attrs }, before);
    await save();
    await publicView(chosen);
    if (process.env.TEST_EDITOR !== '1') {
        await page.goto(etchURL);
        await page.waitForFunction(() => window.etch?.blocks.find({ type: 'etch/loop' }).length === 2);
        await page.getByText(/Etch previews the automatic list/).waitFor();
        await page.getByRole('button', { name: 'Dismiss list preview notice' }).click();
        assert.deepEqual(await page.evaluate(async () => {
            const api = window.etch.blocks;
            const params = api.getJson(api.find({ type: 'etch/loop' })[0]).loopParams;
            await window.etch.saveAsync();
            return params;
        }), loopParams);
        await publicView(chosen);
        console.log('Passed Etch builder save and custom list notice.');
    }
    await page.goto(wpURL);
    await preview(chosen);
    await page.setViewportSize({ width: 380, height: 820 });
    await select();
    assert.deepEqual(await titles(), chosen);
    assert.ok(await modal.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
        el.querySelector('.ec-loop-items').scrollWidth <= el.querySelector('.ec-loop-items').clientWidth + 1));
    await button('Restore automatic list').click();
    assert.deepEqual(await titles(), initial);
    await finish('Apply changes');
    await save();
    await publicView(initial);
    await page.reload();
    await preview(initial);
    assert.equal((await read()).attributes.loopParams, undefined);
    assert.deepEqual(errors, []);
    console.log('Passed loop selection, reordering, minimum, cancel, undo/redo, template and preset isolation, public output and mobile reset.');
} catch (error) {
    console.error(errors.slice(0, 3), await modal.allInnerTexts());
    throw error;
} finally {
    await browser.close();
}
