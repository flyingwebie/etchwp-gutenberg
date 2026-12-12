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
    if (r.status() >= 400 && /etch-api|etchwp-gutenberg|etch-canvas/.test(r.url())) errors.push(r.status() + ' ' + r.url());
});
try {
    const guest = await page.request.get(TEST_URL + '/wp-json/etch-canvas/v1/links?contextId=' + TEST_POST + '&type=page');
    assert.equal(guest.status(), 401);
    await page.goto(TEST_URL + '/wp-login.php');
    await page.fill('#user_login', TEST_USER);
    await page.fill('#user_pass', TEST_PASSWORD);
    await page.click('#wp-submit');
    await page.waitForURL(/wp-admin/);
    await page.goto(TEST_URL + '/wp-admin/post.php?post=' + TEST_POST + '&action=edit');
    await page.waitForFunction(() => window.wp?.data?.select('core/editor')?.getCurrentPostId());
    await page.evaluate(() => wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false));

    const canvas = page.frameLocator('iframe[name="editor-canvas"]');
    const modal = page.locator('.ec-modal');
    const link = modal.locator('.ec-link').first();
    const guide = modal.locator('.ec-link').last();
    const toggle = (group) => group.getByLabel('Open in a new tab');
    const search = link.getByRole('searchbox');
    const types = link.getByLabel('Content type');
    const button = (el, name) => el.getByRole('button', { name, exact: true });
    const data = () => page.evaluate(() => wp.data.select('core/block-editor').getBlocks().map(b => b.attributes));
    const open = async (index = 0) => {
        await canvas.getByText('View itinerary', { exact: true }).first().waitFor();
        if (!await page.locator('.ec-nav').isVisible()) await button(page, 'Etch content').first().click();
        await page.locator('.ec-entry').nth(index).click();
        await link.waitFor();
    };
    const apply = button(modal, 'Apply changes');
    const save = async () => {
        await page.evaluate(() => wp.data.dispatch('core/editor').savePost());
        assert.ok(await page.evaluate(() => wp.data.select('core/editor').didPostSaveRequestSucceed()));
        await page.reload();
        await page.waitForFunction(() => window.wp?.data?.select('core/editor')?.getCurrentPostId());
        await canvas.getByText('View itinerary', { exact: true }).first().waitFor();
    };
    const front = async () => {
        const response = await page.request.get(TEST_URL + '/?page_id=' + TEST_POST);
        assert.ok(response.ok());
        const html = await response.text();
        assert.match(html, /<a [^>]*class="btn--primary"[^>]*>View itinerary<\/a>/);
        return page.evaluate((html) => Array.from(new DOMParser().parseFromString(html, 'text/html')
            .querySelectorAll('article a')).map(el => [el.getAttribute('href'), el.target, el.rel]), html);
    };
    await open();
    if (process.env.TEST_ACSS === '1') {
        const styled = canvas.locator('a.btn--primary').filter({ hasText: 'View itinerary' }).first();
        assert.ok(await styled.evaluate(el => parseFloat(getComputedStyle(el).paddingLeft) > 0));
    }
    const original = await data();
    assert.equal(await button(link, 'Internal').getAttribute('aria-pressed'), 'true');
    assert.equal(await toggle(link).isChecked(), false);
    await toggle(link).check();
    await button(link, 'Change').click();
    assert.ok(await apply.isDisabled());
    await button(link, 'Keep current link').click();
    assert.ok(await toggle(link).isChecked());
    await button(link, 'Remove link').click();
    await search.fill('#booking');
    await link.getByText('Use this path', { exact: true }).click();
    await link.getByText('#booking', { exact: true }).waitFor();
    await button(modal, 'Cancel').click();
    assert.deepEqual(await data(), original);

    await open();
    await button(link, 'Change').click();
    assert.deepEqual(await types.locator('option').allTextContents(), ['Pages', 'Posts', 'Locations', 'Trips']);
    assert.equal(await types.locator('optgroup').getAttribute('label'), 'Custom post types');
    const title = 'Coast road ' + TEST_POST;
    await search.fill(title);
    await link.getByText(title + ' page', { exact: true }).waitFor();
    await types.selectOption('post');
    await link.getByText(title + ' post', { exact: true }).waitFor();
    await types.selectOption('ec_location');
    await search.fill('Route ' + TEST_POST + ' stop');
    await button(link, 'Next').click();
    await link.getByText('Page 2', { exact: true }).waitFor();
    assert.equal(await link.locator('.ec-link-results button').count(), 1);
    await types.selectOption('ec_trip');
    await link.getByText(/No results/).waitFor();
    await search.fill(title);
    const destination = link.getByText(title + ' ec_trip', { exact: true });
    await destination.waitFor();
    assert.equal(await link.locator('.ec-link-results button').count(), 1);
    await destination.click();
    const permalink = await link.locator('.ec-link-selected small').first().innerText();
    assert.ok(permalink.includes('/trips/'));
    await toggle(link).check();
    await button(guide, 'External').click();
    const url = guide.getByLabel('External URL');
    await url.fill('javascript:alert(1)');
    await guide.getByRole('alert').waitFor();
    assert.ok(await apply.isDisabled());
    const outside = 'https://example.org/a?c=1&d=3#site';
    await url.fill(outside);
    await toggle(guide).check();
    await apply.click();
    await open(1);
    await button(link, 'Change').click();
    await types.selectOption('ec_trip');
    await search.fill(title);
    await destination.click();
    await apply.click();
    await open(2);
    assert.ok(await toggle(link).isChecked());
    await button(link, 'Change').click();
    await search.fill(title);
    await link.getByText(title + ' page', { exact: true }).click();
    const pageUrl = await link.locator('.ec-link-selected small').first().innerText();
    await toggle(link).uncheck();
    await apply.click();
    const draft = await data();
    assert.equal(draft[0].attributes.buttonLink, permalink);
    assert.equal(draft[0].attributes.guide, outside);
    assert.equal(draft[0].attributes.guideTarget, '_blank');
    assert.equal(draft[0].metadata.name, 'Trip overview');
    assert.equal(draft[1].attributes.buttonLink, permalink);
    await save();
    assert.deepEqual(await data(), draft);
    const rendered = await front();
    assert.deepEqual(rendered[0], [permalink, '_blank', 'nofollow sponsored noopener']);
    assert.deepEqual(rendered[1], [outside, '_blank', 'noopener']);
    assert.deepEqual(rendered[2], [permalink, '', 'nofollow sponsored']);
    assert.deepEqual(rendered[4], [pageUrl, '', '']);
    const pageId = draft[2].metadata.etchCanvasLinks.links.reservation.id;
    const updated = await page.evaluate((id) => wp.apiFetch({
        path: '/wp/v2/pages/' + id, method: 'POST', data: { slug: 'renamed-' + id },
    }), pageId);
    assert.notEqual(updated.link, pageUrl);
    assert.deepEqual((await front())[4], [updated.link, '', '']);
    await open();
    assert.ok(await toggle(link).isChecked());
    assert.equal(await url.inputValue(), outside);
    await link.getByText(title + ' ec_trip', { exact: true }).waitFor();
    await button(guide, 'Reset').click();
    await guide.getByText('/explore', { exact: true }).waitFor();
    await toggle(link).uncheck();
    await apply.click();
    await save();
    const sameTab = await front();
    assert.deepEqual(sameTab[0], [permalink, '', 'nofollow sponsored']);
    assert.deepEqual(sameTab[1], ['/explore', '_self', '']);
    await open();
    await button(link, 'External').click();
    await link.getByLabel('External URL').fill(outside);
    await toggle(link).check();
    await apply.click();
    await save();
    assert.deepEqual((await front())[0], [outside, '_blank', 'nofollow sponsored noopener']);
    assert.deepEqual(errors, []);
    console.log('Passed permissions, internal search, CPTs, pagination, external URLs, nested links, slug changes, target isolation, reset, reload and front end.');
} catch (error) {
    console.error(errors, (await page.locator('body').innerText()).slice(-680));
    throw error;
} finally {
    await browser.close();
}
