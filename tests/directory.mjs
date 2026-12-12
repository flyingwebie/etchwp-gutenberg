import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const { TEST_URL, TEST_USER, TEST_PASSWORD, TEST_POST, CHROME_PATH } = process.env;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(TEST_URL).hostname) && /^\d+$/.test(TEST_POST));
const browser = await chromium.launch({ executablePath: CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1300, height: 980 } });
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const edit = TEST_URL + '/wp-admin/post.php?post=' + TEST_POST + '&action=edit';
const grids = page.frameLocator('iframe[name="editor-canvas"]').locator('.ec-grid');
const modal = page.locator('.ec-modal');
const button = name => modal.getByRole('button', { name, exact: true });
const initial = ['Kim', 'Ada', 'Sam'];
const changed = ['Kim', 'Ada', 'Zoe', 'Sam'];
const names = () => modal.locator('.ec-entries strong').allTextContents();
async function open() {
    await page.evaluate(() => wp.hooks.doAction('etchCanvas.open', {
        clientId: wp.data.select('core/block-editor').getBlocks()[0].innerBlocks[0].clientId,
    }));
    await button('Browse all People').waitFor();
}
async function finish(action) {
    await button(action).click();
    await modal.waitFor({ state: 'detached' });
}
async function save() {
    await page.evaluate(async () => {
        await wp.data.dispatch('core/editor').savePost();
        if (!wp.data.select('core/editor').didPostSaveRequestSucceed()) throw Error('Save failed');
    });
}
async function view(expected, guest = false) {
    const site = guest && await browser.newPage();
    if (site) await site.goto(TEST_URL + '/?page_id=' + TEST_POST);
    const list = site ? site.locator('.ec-grid') : grids;
    await list.nth(1).locator('h3').nth(2).waitFor();
    assert.deepEqual(await list.nth(1).locator('h3').allTextContents(), initial);
    for (let i = 0; i < 50; i++) {
        const actual = await list.first().locator('h3').allTextContents();
        if (actual.join() === expected.join()) break;
        await page.waitForTimeout(100);
    }
    assert.deepEqual(await list.first().locator('h3').allTextContents(), expected);
    if (site) await site.close();
}
async function add() {
    await button('Browse all People').click();
    await button('Next').click();
    await button('Add Zoe').waitFor();
    await button('Previous').click();
    await button('Next').waitFor();
    await modal.getByRole('searchbox').fill('Zoe');
    await button('Add Zoe').waitFor();
    assert.deepEqual(await names(), ['Zoe']);
    assert.equal(await modal.locator('.ec-entries small').innerText(), 'Advisors');
    await button('Add Zoe').click();
    assert.equal(await button('Choose people').getAttribute('aria-pressed'), 'true');
    assert.equal(await modal.locator('.ec-entries small').innerText(), 'This section only');
    await button('Move Zoe up').click();
    assert.deepEqual(await names(), changed);
}
try {
    await page.goto(TEST_URL + '/wp-login.php');
    await page.fill('#user_login', TEST_USER);
    await page.fill('#user_pass', TEST_PASSWORD);
    await page.click('#wp-submit');
    await page.waitForURL(/wp-admin/);
    await page.goto(edit);
    await view(initial);
    await page.evaluate(() => wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false));
    await open();
    assert.deepEqual(await names(), initial);
    assert.deepEqual(await modal.locator('.ec-loop-counts > *').allInnerTexts(), ['3 shown', '3 in Earlier Board', '13 published in People']);
    await modal.getByText('Loop details', { exact: true }).click();
    assert.match(await modal.locator('details').innerText(), /People Groups[\s\S]*No limit[\s\S]*Menu order · Ascending/);
    await add();
    await finish('Cancel');
    await view(initial);
    await open();
    await add();
    await finish('Apply changes');
    await view(changed);
    // Etch can add a separate lock history entry when a new card mounts.
    for (let step = 0; step < 2; step++) {
        await page.evaluate(() => wp.data.dispatch('core/editor').undo());
        const custom = await page.evaluate(() => wp.data.select('core/block-editor').getBlocks()[0].innerBlocks[0].attributes.loopParams?.$ecSelection);
        if (!custom) break;
    }
    await view(initial);
    await page.evaluate(() => wp.data.dispatch('core/editor').redo());
    await view(changed);
    await save();
    await view(changed, true);
    if (process.env.TEST_EDITOR !== '1') {
        await page.goto(TEST_URL + '/?etch=magic&post_id=' + TEST_POST);
        await page.waitForFunction(() => window.etch?.blocks.find({ type: 'etch/loop' }).length === 2);
        await page.evaluate(async () => { await window.etch.saveAsync(); });
        await view(changed, true);
    }
    await page.goto(edit);
    await view(changed);
    await page.setViewportSize({ width: 380, height: 830 });
    await open();
    assert.deepEqual(await names(), changed);
    await button('Browse all People').click();
    await button('Next').click();
    await modal.getByText('Zoe', { exact: true }).waitFor();
    assert.ok(await modal.locator('.ec-loop-items').evaluate(n => n.scrollWidth <= n.clientWidth + 1));
    await button('Back to list').click();
    await button('Restore automatic list').click();
    assert.deepEqual(await names(), initial);
    await finish('Apply changes');
    await save();
    await view(initial, true);
    assert.deepEqual(errors, []);
    console.log('Passed group details, all People, paging, search, one-loop additions, undo, save, reload, second instance and mobile reset.');
} catch (error) {
    console.error(errors.slice(0, 3), (await modal.allInnerTexts()).join('').slice(0, 650));
    throw error;
} finally {
    await browser.close();
}
