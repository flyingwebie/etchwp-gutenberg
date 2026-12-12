import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const { TEST_URL, TEST_USER, TEST_PASSWORD, TEST_POST, CHROME_PATH } = process.env;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(TEST_URL).hostname) && /^\d+$/.test(TEST_POST));
const browser = await chromium.launch({ executablePath: CHROME_PATH || undefined });
const desktop = { width: 1540, height: 950 };
const mobile = { width: 390, height: 850 };
const page = await browser.newPage({ viewport: desktop });
page.setDefaultTimeout(11000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const edit = TEST_URL + '/wp-admin/post.php?post=' + TEST_POST + '&action=edit';
const canvas = page.frameLocator('iframe[name="editor-canvas"]');
const toolbar = page.locator('.block-editor-block-toolbar');
const modal = page.locator('.ec-modal');
const library = page.locator('.media-modal:visible');
const button = (parent, name) => parent.getByRole('button', { name, exact: true });
const photo = canvas.locator('.ec-example-story img');
const banner = canvas.locator('.ec-example-banner').first();
const byId = canvas.locator('.ec-media-photo');
const change = button(toolbar, 'Change image');
const state = () => page.evaluate(() => {
    const [story, a, b, bound, media] = wp.data.select('core/block-editor').getBlocks();
    const read = block => block.attributes.attributes;
    return { photo: read(story.innerBlocks[0]), banner: read(a), other: read(b), bound: read(bound), media: read(media) };
});
async function pick(trigger, { cancel = false, beforeSelect } = {}) {
    await trigger.click();
    await library.getByText('Media Library', { exact: true }).first().click();
    const item = library.locator('.attachment[aria-label="Replacement badge"]').first();
    await item.click();
    const id = await item.getAttribute('data-id');
    if (beforeSelect) await beforeSelect();
    await library.locator(cancel ? '.media-modal-close' : '.media-button-select').click();
    await library.waitFor({ state: 'hidden' });
    return id;
}
async function layout(root, small) {
    const bands = root.locator('.ec-example-banner');
    await bands.nth(1).locator('img').waitFor();
    const stats = await bands.evaluateAll(nodes => nodes.map(n => {
        const image = n.querySelector('img');
        const rect = n.getBoundingClientRect();
        const bg = image.getBoundingClientRect();
        const css = getComputedStyle(image);
        return {
            position: css.position, fit: css.objectFit, height: rect.height,
            fills: ['top', 'left', 'bottom', 'right'].every(edge => Math.abs(rect[edge] - bg[edge]) < 1),
            fits: [...n.querySelectorAll('h2, p, a')].every(child => {
                const c = child.getBoundingClientRect();
                return c.width > 0 && c.left >= rect.left && c.right <= rect.right && c.top >= rect.top && c.bottom <= rect.bottom;
            }),
        };
    }));
    assert.equal(stats.length, 2);
    for (const { height, ...info } of stats) {
        assert.deepEqual(info, { position: 'absolute', fit: 'cover', fills: true, fits: true });
        if (small) assert.ok(height >= 320);
        else assert.equal(height, 420);
    }
    const ordinary = root.locator('.ec-example-story img');
    assert.ok(['static', 'relative'].includes(await ordinary.evaluate(n => getComputedStyle(n).position)));
    assert.equal(await ordinary.evaluate(n => n.clientHeight), 302);
}
async function signedOut(expected) {
    const guest = await browser.newPage({ viewport: desktop });
    await guest.goto(TEST_URL + '/?page_id=' + TEST_POST);
    assert.equal(await guest.locator('script[src*="etchwp-gutenberg/"], link[href*="etchwp-gutenberg/"]').count(), 0);
    await layout(guest, false);
    await guest.setViewportSize(mobile);
    await layout(guest, true);
    for (const sel of ['.ec-example-photo', '.ec-example-banner img', '.ec-media-photo']) {
        const image = guest.locator(sel).first();
        assert.equal(await image.getAttribute('src'), expected.photo.src);
        assert.equal(await image.getAttribute('alt'), expected.photo.alt);
    }
    assert.equal(await guest.locator('.ec-example-banner img').last().getAttribute('alt'), expected.other.imageAlt);
    await guest.close();
}
try {
    await page.goto(TEST_URL + '/wp-login.php');
    await page.fill('#user_login', TEST_USER);
    await page.fill('#user_pass', TEST_PASSWORD);
    await page.click('#wp-submit');
    await page.waitForURL(/wp-admin/);
    await page.goto(edit);
    await page.waitForFunction(() => window.wp?.data?.select('core/block-editor')?.getBlocks()?.length);
    await page.evaluate(() => wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false));
    await layout(canvas, false);
    const before = await state();
    const url = before.other.imageUrl;
    const alt = 'Blue and white badge';
    await photo.click();
    await pick(change, { cancel: true });
    assert.deepEqual(await state(), before);
    // Simulate another block control updating the image during selection.
    await pick(change, { beforeSelect: () => page.evaluate(() => {
        const block = wp.data.select('core/block-editor').getBlocks()[0].innerBlocks[0];
        wp.data.dispatch('core/block-editor').updateBlockAttributes(block.clientId, {
            attributes: { ...block.attributes.attributes, alt: 'New caption' },
        });
    }) });
    assert.deepEqual((await state()).photo, { ...before.photo, alt: 'New caption' });
    await page.evaluate(() => wp.data.dispatch('core/editor').undo());
    assert.deepEqual(await state(), before);
    const id = await pick(change);
    const replacement = { ...before, photo: { ...before.photo, src: url, alt } };
    assert.deepEqual(await state(), replacement);
    await page.evaluate(() => wp.data.dispatch('core/editor').undo());
    assert.deepEqual(await state(), before);
    await page.evaluate(() => wp.data.dispatch('core/editor').redo());
    assert.deepEqual(await state(), replacement);

    await banner.click({ position: { x: 12, y: 15 } });
    await pick(change);
    const edited = { ...replacement, banner: { ...before.banner, imageUrl: url, imageAlt: alt } };
    assert.deepEqual(await state(), edited);
    await page.evaluate(() => wp.data.dispatch('core/editor').undo());
    assert.deepEqual(await state(), replacement);
    for (const action of ['Cancel', 'Apply changes']) {
        await banner.click({ position: { x: 12, y: 15 } });
        await button(toolbar, 'Edit content').click();
        const preview = modal.locator('.ec-image-preview img');
        await preview.waitFor();
        assert.equal(await preview.getAttribute('src'), before.banner.imageUrl);
        await pick(button(modal, 'Change image'));
        assert.equal(await preview.getAttribute('src'), url);
        assert.equal(await modal.getByLabel('Background Image Alt', { exact: true }).inputValue(), alt);
        assert.deepEqual(await state(), replacement);
        await button(modal, action).click();
        await modal.waitFor({ state: 'hidden' });
        assert.deepEqual(await state(), action === 'Cancel' ? replacement : edited);
    }
    await page.evaluate(() => {
        wp.data.dispatch('core/block-editor').selectBlock(wp.data.select('core/block-editor').getBlocks()[3].clientId);
    });
    await change.waitFor({ state: 'detached' });
    await byId.click();
    await pick(change);
    const expected = { ...edited, media: { ...before.media, mediaId: id } };
    assert.deepEqual(await state(), expected);
    await page.setViewportSize(mobile);
    await banner.click({ position: { x: 12, y: 15 } });
    await button(toolbar, 'Edit content').waitFor();
    await layout(canvas, true);
    const box = await change.boundingBox();
    assert.ok(box.width >= 32 && box.x >= 0 && box.x + box.width <= mobile.width);
    await page.setViewportSize(desktop);
    await page.evaluate(async () => {
        await wp.data.dispatch('core/editor').savePost();
        if (!wp.data.select('core/editor').didPostSaveRequestSucceed()) throw Error('Save failed');
    });
    await signedOut(expected);
    if (process.env.TEST_ETCH === '1') {
        await page.goto(TEST_URL + '/?etch=magic&post_id=' + TEST_POST);
        await page.waitForFunction(() => window.etch?.blocks.find({ type: 'etch/component' }).length === 2);
        await page.evaluate(async () => { await window.etch.saveAsync(); });
        await signedOut(expected);
    }
    await page.goto(edit);
    await layout(canvas, false);
    assert.deepEqual(await state(), expected);
    assert.equal(await photo.getAttribute('alt'), alt);
    assert.equal(await banner.locator('img').getAttribute('alt'), alt);
    assert.deepEqual(errors, []);
    console.log('Passed banner layout, media picker, cancel, alt, undo/redo, protected data, mobile, save, reload and guest output.', { etchSave: process.env.TEST_ETCH === '1' });
} catch (error) {
    console.error(errors.slice(0, 3));
    throw error;
} finally {
    await browser.close();
}
