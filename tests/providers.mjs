import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const { TEST_URL, TEST_USER, TEST_PASSWORD, TEST_POST, CHROME_PATH } = process.env;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(TEST_URL).hostname) && /^\d+$/.test(TEST_POST));
const browser = await chromium.launch({ executablePath: CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1450, height: 1100 } });
const errors = [];
page.setDefaultTimeout(10000);
page.on('pageerror', (e) => errors.push(e.message));
page.on('request', (request) => {
    if (request.url().includes('queries/wp-query') && /\$(rel_field|from_id)/.test(decodeURIComponent(request.url()))) {
        errors.push('Unresolved Meta Box relationship parameter');
    }
});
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
    const acf = process.env.TEST_ACF !== '0';
    const mb = process.env.TEST_MB !== '0';
    const repeater = process.env.TEST_REPEATER === '1';
    const panel = page.locator('.ec-source-open');
    const done = () => panel.getByRole('button', { name: 'Done', exact: true }).click();
    const text = (name) => canvas.getByRole('textbox', { name, exact: true }).first();
    const story = 'Extra story ' + TEST_POST;
    const sidebar = page.getByRole('button', { name: 'Etch content', exact: true }).first();
    const content = () => page.evaluate(() => wp.data.select('core/editor').getEditedPostContent());
    const row = (name, value) => canvas.getByRole('button', { name: 'Edit ' + name, exact: true }).filter({ hasText: value }).first();
    if (mb) await row('Destinations', 'Cork').waitFor();
    if (mb) await row('Posts', 'Linked story').waitFor();
    if (acf) await text('ACF heading').waitFor();
    if (acf) await row('Recommended posts', 'Linked story').waitFor();
    const original = await content();
    await sidebar.click();
    await page.locator('.ec-nav').waitFor();
    const sources = page.locator('.ec-source-list');
    assert.equal(await sources.getByText('Fixed', { exact: true }).count(), 0);
    assert.equal(await sources.getByText('Disabled field', { exact: true }).count(), 0);
    assert.equal(await sources.getByText('Subtitle', { exact: true }).count(), 0);
    if (acf) {
        await sources.getByText('Show subtitle', { exact: true }).click();
        await panel.locator('[data-name="ec_toggle"] input[type="checkbox"]').check();
        await page.keyboard.press('Escape');
        await panel.waitFor({ state: 'detached' });
        await sources.getByText('Subtitle', { exact: true }).waitFor();
        await page.locator('.ec-entry').filter({ hasText: 'Linked card' }).click();
        await page.locator('.ec-modal').getByText('Edit ACF heading').click();
        await panel.locator('[data-name="ec_heading"] input').fill('Wild coast');
        await done();
        await text('ACF heading').fill('a'.repeat(41));
        await canvas.locator('.ec-warning').waitFor();
        assert.equal(await page.locator('[data-name="ec_heading"] input').inputValue(), 'Wild coast');
        await text('Place').click();
        await canvas.locator('.ec-warning').waitFor({ state: 'detached' });
        assert.equal(await text('ACF heading').innerText(), 'Wild coast');
        await text('ACF heading').press('End');
        await page.keyboard.type(' in June');
        await text('Place').fill('Mayo');
        assert.equal(await page.locator('[data-name="ec_heading"] input').inputValue(), 'Wild coast in June');
        await row('Recommended posts', 'Linked story').click();
        await panel.locator('.choices').getByText(story, { exact: true }).click();
        await panel.locator('.values').getByText(story, { exact: true }).waitFor();
        await done();
        if (repeater) {
            await row('Visits', 'London').click();
            await panel.locator('[data-name="spot"] input:visible').first().fill('Tower');
            await panel.locator('[data-name="ec_visits"] > .acf-input > .acf-repeater > .acf-actions [data-event="add-row"]').click();
            await panel.locator('[data-name="city"] input:visible').last().fill('Bath');
            await done();
            if (!await page.locator('.ec-nav').isVisible()) await sidebar.click();
            await page.locator('.ec-source-list').getByText('Sections', { exact: true }).click();
            await panel.locator('[data-name="intro_title"] input:visible').fill('New start');
            await done();
        }
    }
    if (mb) {
        await text('Person').fill('Jill');
        await text('Banner').fill('Good morning');
        await text('Body copy').press('End');
        await page.keyboard.type(' always');
        await row('Destinations', 'Cork').click();
        assert.equal(await panel.locator('.ec-source-target input:visible').first().inputValue(), 'Cork');
        await panel.locator('.ec-source-target input:visible').first().fill('Galway');
        const stops = panel.locator('.rwmb-group-wrapper').filter({ has: page.locator('label[for="ec_stops"]') });
        const items = stops.locator(':scope > .rwmb-input > .rwmb-clone:not(.rwmb-clone-template)');
        await items.first().locator('.add-clone').click();
        await items.first().locator('input[name*="[notes]"]:visible').last().fill('Ferry');
        await stops.locator(':scope > .rwmb-input > .add-clone').click();
        await items.last().locator('input[name*="[name]"]:visible').first().fill('Sligo');
        await panel.locator('input[name^="ec_codes"]:visible').last().fill('C3');
        await done();

        if (!await page.locator('.ec-nav').isVisible()) await sidebar.click();
        await page.locator('.ec-entry').filter({ hasText: 'Linked posts' }).click();
        assert.equal(await page.locator('.ec-modal input, .ec-modal textarea').count(), 0);
        await page.locator('.ec-modal').getByText('Edit Posts').click();
        await panel.locator('.add-clone').click();
        await panel.locator('.select2-selection').last().click();
        await page.locator('.select2-results').getByText(story, { exact: true }).click();
        await done();
    }
    assert.equal(await content(), original, 'Editing provider fields must preserve every block binding.');
    const saved = page.waitForResponse((response) => response.url().includes('meta-box-loader') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Save', exact: true }).first().click();
    assert.ok([200, 302].includes((await saved).status()));
    await page.waitForFunction(() => !wp.data.select('core/editor').isSavingPost() && !wp.data.select('core/edit-post').isSavingMetaBoxes());
    assert.equal(await page.evaluate(() => wp.data.select('core/editor').didPostSaveRequestSucceed()), true);
    await page.reload();
    await page.waitForFunction(() => window.wp?.data?.select('core/editor')?.getCurrentPostId());
    const response = await page.request.get(TEST_URL + '/?page_id=' + TEST_POST);
    assert.ok(response.ok());
    const html = await response.text();
    if (acf) {
        await text('ACF heading').waitFor();
        assert.equal(await text('ACF heading').innerText(), 'Wild coast in June');
        assert.equal(await text('Place').innerText(), 'Mayo');
        assert.equal(await page.locator('[data-name="count"] input').inputValue(), '7');
        assert.equal(await page.locator('[data-name="ec_toggle"] input[type="checkbox"]').isChecked(), true);
        assert.equal(await page.locator('.acf-relationship .values .acf-rel-item').count(), 2);
        assert.match(html, /Wild coast in June.*Mayo/s);
        if (repeater) {
            await row('Visits', 'Bath').waitFor();
            assert.equal(await page.locator('[data-name="spot"] input').first().inputValue(), 'Tower');
            assert.equal(await page.locator('.layout:not(.acf-clone) [data-name="intro_title"] input').first().inputValue(), 'New start');
            assert.match(html, /London.*Bath/s);
        }
    }
    if (mb) {
        await row('Destinations', 'Galway').waitFor();
        await row('Destinations', 'Sligo').waitFor();
        assert.equal(await text('Person').innerText(), 'Jill');
        assert.equal(await page.locator('#ec_contact_phone').inputValue(), '01234');
        assert.deepEqual(await page.locator('#ec-trip input[name^="ec_codes"]').evaluateAll((nodes) => nodes.map(n => n.value).filter(Boolean)), ['A1', 'C3']);
        assert.deepEqual(await page.locator('#ec-trip input[name*="[notes]"]').evaluateAll((nodes) => nodes.map(n => n.value).filter(Boolean)), ['Train', 'Ferry']);
        await row('Posts', story).waitFor();
        assert.match(html, /Jill.*Good morning.*Take <strong>care<\/strong> always.*Dublin.*Galway.*Sligo/s);
    }
    assert.equal(html.split(story).length - 1, Number(acf) + Number(mb));
    assert.equal(await content(), original);
    // Both relationship plugins should have updated the inverse side as well.
    const related = acf ?
        await page.locator('.acf-relationship .values .acf-rel-item').filter({ hasText: story }).getAttribute('data-id') :
        await page.locator('#ec_links_relationships_to select').last().inputValue();
    assert.match(related, /^\d+$/);
    await page.goto(TEST_URL + '/wp-admin/post.php?post=' + related + '&action=edit');
    await page.waitForFunction(() => window.wp?.data?.select('core/editor')?.getCurrentPostId());
    await sidebar.click();
    if (acf) {
        await sources.getByText('Referenced by', { exact: true }).click();
        assert.equal(await panel.locator('.values .acf-rel-item').first().getAttribute('data-id'), TEST_POST);
        await done();
    }
    if (mb) {
        await sources.getByText('Pages', { exact: true }).click();
        assert.equal(await panel.getAttribute('id'), 'ec_links_relationships_from');
        assert.equal(await panel.locator('select').last().inputValue(), TEST_POST);
        await done();
    }
    assert.deepEqual(errors, []);
    console.log('Passed field editing, nested data, relationships, block integrity and front-end output.', { acf, mb, repeater });
} catch (error) {
    console.error(errors, (await page.locator('body').innerText()).slice(-650));
    throw error;
} finally {
    await browser.close();
}
