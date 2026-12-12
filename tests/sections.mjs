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
    const grid = canvas.locator('.ec-grid');
    const trigger = page.locator('.block-editor-block-toolbar .ec-section-trigger');
    const menu = page.locator('.ec-section-options');
    const modal = page.locator('.ec-modal');
    const card = modal.getByRole('combobox', { name: 'Layout' });
    const blocks = () => page.evaluate(() => wp.data.select('core/block-editor').getBlocks().slice(0, 2).map(b => {
        const [heading, grid] = b.innerBlocks;
        const loop = grid.innerBlocks[0];
        return [heading.attributes.attributes.title, loop.attributes.loopParams, loop.innerBlocks[0].attributes.attributes];
    }));
    const open = async (label = 'Edit section') => {
        await trigger.first().waitFor();
        assert.equal(await trigger.count(), 1);
        assert.equal((await trigger.innerText()).trim(), label);
        await trigger.click();
        if (label === 'Edit section') await menu.waitFor();
        else await modal.waitFor();
    };
    const close = async (action = 'Cancel') => {
        await modal.locator('.ec-footer').getByRole('button', { name: action, exact: true }).click();
        await modal.waitFor({ state: 'detached' });
    };
    const names = () => menu.locator('strong').allTextContents();
    const selectGrid = async n => {
        const rect = await grid.nth(n).locator('article').first().boundingBox();
        await grid.nth(n).click({ position: { x: rect.width + 12, y: 64 } });
    };
    await grid.nth(1).locator('article').nth(2).waitFor();
    await grid.first().locator('article').nth(2).waitFor();
    const start = await blocks();

    // Select the gap between the cards, just as on the People page.
    await selectGrid(0);
    await open();
    assert.deepEqual(await names(), ['Board Loop', 'PersonCard']);
    assert.ok((await menu.innerText()).includes('All items in Board Loop'));
    await menu.getByRole('button', { name: /^Board Loop/ }).click();
    const entries = modal.locator('.ec-entries');
    await entries.waitFor();
    assert.match(await modal.innerText(), /Posts → Board/);
    assert.match(await modal.innerText(), /Protected loop/);
    assert.equal(await modal.locator('input, textarea, select, a[href*="edit.php"]').count(), 0);
    assert.equal(await modal.getByRole('button', { name: 'Apply changes' }).count(), 0);
    assert.deepEqual((await entries.locator('strong').allTextContents()).sort(), ['Alex', 'Sam', 'Taylor']);
    const sourceLink = entries.getByRole('link', { name: /Sam/ });
    assert.equal(await sourceLink.getAttribute('target'), '_blank');
    const [profile] = await Promise.all([page.waitForEvent('popup'), sourceLink.click()]);
    await profile.waitForLoadState();
    assert.equal(new URL(profile.url()).pathname, '/wp-admin/post.php');
    assert.equal(new URL(profile.url()).searchParams.get('action'), 'edit');
    assert.match(await profile.title(), /Sam/);
    await profile.close();
    await close('Close');
    await menu.waitFor({ state: 'detached' });
    assert.deepEqual(await blocks(), start);

    // Repeated previews share an ID. Only one template in one loop should change.
    await grid.first().locator('article').nth(1).click({ position: { x: 30, y: 100 } });
    await open();
    assert.deepEqual(await names(), ['Board Loop', 'PersonCard']);
    await menu.getByRole('button', { name: /PersonCard/ }).click();
    assert.match(await modal.locator('.ec-scope-note').innerText(), /Board Loop/);
    const references = modal.locator('.ec-references');
    assert.deepEqual(await references.locator('dt').allTextContents(),
        ['Full Name', 'Role / Office', 'Biography', 'Portrait URL', 'Portrait Alt']);
    assert.match(await references.innerText(), /Choose View entries to edit one item in “Board”/);
    const locations = await references.locator('dd').allInnerTexts();
    assert.equal(locations[0], 'Title at the top of the editor');
    if (process.env.TEST_MB === '1') {
        assert.deepEqual(locations.slice(1, 3), ['Person Details → Role or Office', 'Person Details → Short Biography']);
        const fields = await page.evaluate(() => window.etchCanvasLinks.loopSources['ec-board'].fields);
        assert.deepEqual(Object.keys(fields).sort(), ['metabox.person_bio', 'metabox.person_role']);
    }
    assert.equal(locations[3], 'Featured image');
    assert.match(locations[4], /Select the image → Alternative Text/);
    const media = references.getByRole('link', { name: /Media Library/ });
    assert.equal(new URL(await media.getAttribute('href')).pathname, '/wp-admin/upload.php');
    assert.equal(await media.getAttribute('target'), '_blank');
    assert.match(await modal.innerText(), /every card in Board Loop/);
    assert.equal(await references.locator('code').count(), 0);
    await references.getByRole('button', { name: 'Show field references' }).click();
    assert.deepEqual(await references.locator('code').allTextContents(),
        ['{item.title}', '{item.metabox.person_role}', '{item.metabox.person_bio}', '{item.image.url}', '{item.image.alt}']);
    await references.getByRole('button', { name: 'Hide field references' }).click();
    assert.equal(await references.locator('code').count(), 0);
    assert.ok(await modal.getByRole('button', { name: 'Apply changes' }).isDisabled());
    assert.doesNotMatch(await modal.innerText(), /Linked data/);
    assert.deepEqual(await card.locator('option').allTextContents(), ['Vertical', 'Horizontal']);
    assert.equal(await card.inputValue(), 'vertical');
    await card.selectOption('horizontal');
    await references.getByRole('button', { name: 'View entries' }).click();
    await entries.waitFor();
    assert.equal(await entries.getByRole('link').count(), 3);
    assert.ok(await references.getByRole('button', { name: 'Edit selection' }).isDisabled());
    await references.getByRole('button', { name: 'Hide list' }).click();
    assert.equal(await card.inputValue(), 'horizontal');
    await modal.getByRole('button', { name: /Reset/ }).click();
    assert.equal(await card.inputValue(), 'vertical');
    await card.selectOption('horizontal');
    await close();
    assert.deepEqual(await blocks(), start);
    await open();
    await menu.getByRole('button', { name: /PersonCard/ }).click();
    await card.selectOption('horizontal');
    await close('Apply changes');
    const next = structuredClone(start);
    next[0][2].layout = 'horizontal';
    assert.deepEqual(await blocks(), next);

    await selectGrid(1);
    await open();
    assert.deepEqual(await names(), ['Experts Loop', 'PersonCard']);
    assert.equal(await menu.getByRole('link').count(), 0);
    await menu.getByRole('button', { name: /PersonCard/ }).click();
    assert.match(await references.innerText(), /Experts Loop/);
    assert.match(await references.innerText(), /Open the original entry in WordPress/);
    assert.equal(await references.getByRole('link', { name: /Manage Posts/ }).count(), 0);
    assert.equal(await card.inputValue(), 'horizontal');
    await card.selectOption('vertical');
    const editLoop = references.getByRole('button', { name: 'Edit loop' });
    assert.ok(await editLoop.isDisabled());
    await close();
    await open();
    await menu.getByRole('button', { name: /PersonCard/ }).click();
    await editLoop.click();
    const count = modal.getByLabel('Count', { exact: true });
    for (const invalid of ['0', '101', '1.2', '']) {
        await count.fill(invalid);
        assert.ok(await modal.getByRole('button', { name: 'Apply changes' }).isDisabled());
        assert.ok(await modal.getByRole('alert').isVisible());
    }
    await modal.getByRole('button', { name: 'Use preset' }).click();
    assert.equal(await count.inputValue(), '3');
    await count.fill('2');
    await close('Apply changes');
    next[1][1] = { $count: 2 };
    assert.deepEqual(await blocks(), next);

    // Select the larger section, dismiss the menu from the keyboard, then
    // select its heading. A lone target goes straight to the existing dialog.
    await canvas.locator('section[data-type="etch/element"]').first().click({ position: { x: 9, y: 12 } });
    await open();
    assert.deepEqual(await names(), ['SectionHead', 'Board Loop', 'PersonCard']);
    await menu.locator(".ec-entry:focus").waitFor();
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' });
    assert.deepEqual(await blocks(), next);
    await canvas.getByRole('textbox', { name: 'Heading' }).first().click();
    await open('Edit content');
    assert.equal(await modal.getByRole('textbox', { name: 'Heading', exact: true }).innerText(), 'The Board');
    assert.deepEqual(await modal.getByRole('combobox', { name: 'Theme' }).locator('option').allTextContents(), ['Light', 'Dark']);
    assert.equal(await references.count(), 0);
    await close();
    await canvas.getByText('Unrelated text', { exact: true }).click();
    await trigger.waitFor({ state: 'detached' });
    await page.evaluate(() => wp.data.dispatch('core/editor').savePost());
    assert.ok(await page.evaluate(() => wp.data.select('core/editor').didPostSaveRequestSucceed()));
    await page.reload();
    await grid.first().locator('article').nth(2).waitFor();
    assert.deepEqual(await blocks(), next);

    // The global sidebar can open a different section from the one in view.
    await page.setViewportSize({ width: 1200, height: 640 });
    await page.getByRole('button', { name: 'Etch content', exact: true }).first().click();
    await grid.nth(1).evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.locator('.ec-nav').getByRole('button', { name: /^Board Loop/ }).click();
    await entries.waitFor();
    const visible = await grid.first().locator('article').first().evaluate(node => {
        const bounds = node.getBoundingClientRect();
        return bounds.top >= 0 && bounds.bottom <= node.ownerDocument.defaultView.innerHeight;
    });
    assert.equal(visible, true);
    await close('Close');
    assert.deepEqual(await blocks(), next);
    assert.deepEqual(errors, []);
    console.log('Passed section toolbar, filtered records, duplicate cards, scoped apply, cancel, keyboard dismissal and reload.');
} catch (error) {
    console.error(errors.slice(0, 2), await page.locator('.block-editor-block-toolbar,.ec-section-options,.ec-modal').allInnerTexts());
    throw error;
} finally {
    await browser.close();
}
