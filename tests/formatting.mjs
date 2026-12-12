import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const { TEST_URL, TEST_USER, TEST_PASSWORD, TEST_POST, CHROME_PATH } = process.env;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(TEST_URL).hostname) && /^\d+$/.test(TEST_POST));
const browser = await chromium.launch({ executablePath: CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1350, height: 925 } });
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const edit = TEST_URL + '/wp-admin/post.php?post=' + TEST_POST + '&action=edit';
const modal = page.locator('.ec-modal');
const canvas = page.frameLocator('iframe[name="editor-canvas"]');
const field = name => modal.getByRole('group', { name: name + ' editor', exact: true });
const button = (parent, name) => parent.getByRole('button', { name, exact: true });
const title = field('Page title (H1)');
const lead = field('Lead copy');
const source = lead.locator('textarea');
const apply = button(modal, 'Apply changes');
const state = () => page.evaluate(() => wp.data.select('core/block-editor').getBlocks().map(b => b.attributes));
const open = async () => {
    await page.evaluate(() => wp.hooks.doAction('etchCanvas.open', {
        clientId: wp.data.select('core/block-editor').getBlocks()[0].clientId,
    }));
    await title.waitFor();
};
const highlight = async (group, search) => {
    const input = group.locator('[contenteditable=true]');
    await input.evaluate((element, word) => {
        element.focus();
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const node = walker.currentNode;
            const index = node.data.indexOf(word);
            if (index < 0) continue;
            const range = new Range();
            range.setStart(node, index);
            range.setEnd(node, index + word.length);
            const selection = document.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
            return;
        }
        throw Error('Text not found');
    }, search);
};
const save = async () => page.evaluate(async () => {
    await wp.data.dispatch('core/editor').savePost();
    if (!wp.data.select('core/editor').didPostSaveRequestSucceed()) throw Error('Save failed');
});
const guestCheck = async () => {
    const guest = await browser.newPage();
    await guest.goto(TEST_URL + '/?page_id=' + TEST_POST);
    const header = guest.locator('header').filter({ hasText: 'A small board' }).first();
    assert.equal(await header.locator('h1 strong em').innerText(), 'people');
    assert.equal(await header.locator('p strong').first().innerText(), 'board');
    assert.ok((await header.locator('p').first().textContent()).includes('board & team'));
    assert.equal(await header.locator('a[href="/team/"]').innerText(), 'team');
    assert.equal(await header.locator('sup').innerText(), '2');
    assert.equal(await header.locator('sub').innerText(), '2');
    assert.equal(await header.locator('p code').innerText(), 'note');
    assert.equal(await header.locator('s').innerText(), 'old');
    assert.equal(await header.locator('a[href="/about/"]').innerText(), 'About');
    await guest.close();
};
try {
    await page.goto(TEST_URL + '/wp-login.php');
    await page.fill('#user_login', TEST_USER);
    await page.fill('#user_pass', TEST_PASSWORD);
    await page.click('#wp-submit');
    await page.waitForURL(/wp-admin/);
    await page.goto(edit);
    await canvas.locator('.ec-inline').first().waitFor();
    await page.evaluate(() => wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false));
    const before = await state();
    await open();
    assert.equal(await modal.locator('.ec-format').count(), 6);
    assert.equal(await button(field('Optional parent crumb label'), 'Link').count(), 0);
    await highlight(title, 'people');
    await title.locator('[contenteditable=true]').evaluate(element => {
        const data = new DataTransfer();
        data.setData('text/plain', 'readers');
        data.setData('text/html', '<strong>pasted</strong><img src="/ignored.jpg">');
        element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    assert.equal(await title.getByRole('textbox').innerText(), 'The readers behind the project');
    assert.equal(await title.locator('strong, img').count(), 0);
    const eyebrow = field('Eyebrow label');
    const text = eyebrow.getByRole('textbox');
    await text.click();
    await text.press('End');
    await text.press('Enter');
    await text.locator('br').first().waitFor({ state: 'attached' });
    await page.keyboard.type('Team');
    await highlight(eyebrow, 'Team');
    await text.press('ControlOrMeta+b');
    await button(eyebrow, 'HTML').click();
    assert.equal(await eyebrow.locator('textarea').inputValue(), 'People<br><strong>Team</strong>');
    await button(eyebrow, 'Visual').click();
    await highlight(eyebrow, 'Team');
    await button(eyebrow, 'Bold').click();
    assert.equal(await text.locator('strong').count(), 0);
    await button(lead, 'HTML').click();
    await source.fill('<strong>unsaved</strong>');
    await source.fill('<em>incomplete');
    assert.ok(await apply.isDisabled());
    await button(modal, 'Reset Lead copy to default').click();
    assert.equal(await lead.getByRole('textbox').innerText(), 'Default');
    await button(modal, 'Cancel').click();
    await modal.waitFor({ state: 'detached' });
    assert.deepEqual(await state(), before);
    await open();
    await highlight(title, 'people');
    await button(title, 'Bold').click();
    await page.waitForFunction(() => document.getSelection().toString() === 'people');
    await button(title, 'Italic').click();
    assert.equal(await title.locator('strong em').innerText(), 'people');
    await button(lead, 'HTML').click();
    for (const html of ['<iframe></iframe>', '<strong onclick="test">test</strong>', '{props.title}',
        '[gallery]', '<a href="javascript:void(0)">unsafe</a>', '<em>unfinished']) {
        await source.fill(html);
        assert.ok(await apply.isDisabled());
        assert.ok(await button(lead, 'Visual').isDisabled());
        assert.equal(await lead.locator('[contenteditable=true], iframe').count(), 0);
    }
    await source.fill('A small <strong>board</strong> &amp; team<br>H<sub>2</sub>O x<sup>2</sup> <s>old</s>');
    await button(lead, 'Visual').click();
    await highlight(lead, 'team');
    await button(lead, 'Link').click();
    const url = lead.getByLabel('Link address');
    await url.fill('data:text/plain,sample');
    assert.ok(await button(lead, 'Apply link').isDisabled());
    assert.ok(await apply.isDisabled());
    await url.fill('/team/');
    await button(lead, 'Apply link').click();
    await lead.locator('a[href="/team/"]').waitFor();
    await button(field('Note'), 'HTML').click();
    await field('Note').locator('textarea').fill('<code>note</code>');
    await apply.click();
    await modal.waitFor({ state: 'detached' });
    await canvas.locator('h1 strong em').first().waitFor();
    const after = await state();
    assert.equal(after[0].attributes.title, before[0].attributes.title);
    assert.equal(after[0].attributes.lead, 'A small board & team\nH2O x2 old');
    assert.equal(after[0].attributes.note, '<p><code>note</code></p>');
    assert.equal(after[0].options.otherSetting, 'kept');
    assert.equal(after[0].attributes.parentUrl, '/about/');
    assert.deepEqual(after[1], before[1]);
    await save();
    await guestCheck();
    if (process.env.TEST_ETCH === '1') {
        await page.goto(TEST_URL + '/?etch=magic&post_id=' + TEST_POST);
        await page.waitForFunction(() => window.etch?.blocks.find({ type: 'etch/component' }).length === 1);
        await page.evaluate(async () => { await window.etch.saveAsync(); });
        await guestCheck();
    }
    await page.goto(edit);
    await canvas.locator('h1 strong em').first().waitFor();
    await open();
    assert.deepEqual((await state())[0].options.etchCanvasText, after[0].options.etchCanvasText);
    await page.setViewportSize({ width: 375, height: 820 });
    assert.ok(await title.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await button(lead, 'HTML').click();
    assert.match(await source.inputValue(), /<a href="\/team\/">team<\/a>/);
    await button(lead, 'Visual').click();
    await highlight(lead, 'team');
    await button(lead, 'Link').click();
    await button(lead, 'Unlink').click();
    assert.equal(await lead.locator('a').count(), 0);
    await button(modal, 'Cancel').click();
    await modal.waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 1350, height: 925 });
    const heading = canvas.getByRole('textbox', { name: 'Page title (H1)', exact: true }).first();
    await heading.click();
    await heading.press('Home');
    for (let i = 0; i < 3; i++) await heading.press('Shift+ArrowRight');
    await heading.press('ControlOrMeta+b');
    await heading.locator('strong', { hasText: 'The' }).waitFor();
    await open();
    await button(title, 'HTML').click();
    assert.match(await title.locator('textarea').inputValue(), /^<strong>The<\/strong>/);
    await title.locator('textarea').fill('<em>History</em>');
    await apply.click();
    await heading.getByText('History', { exact: true }).waitFor();
    await page.evaluate(() => wp.data.dispatch('core/editor').undo());
    await heading.locator('strong', { hasText: 'The' }).waitFor();
    assert.equal(await heading.locator('strong em').innerText(), 'people');
    await page.evaluate(() => wp.data.dispatch('core/editor').redo());
    await heading.getByText('History', { exact: true }).waitFor();
    await guestCheck();
    assert.deepEqual(errors, []);
    console.log('Passed visual and HTML formatting, links, validation, cancel, reset, mobile, inline edits, undo/redo, reload and guest output.', { etchSave: process.env.TEST_ETCH === '1' });
} catch (error) {
    console.error(errors.slice(0, 3), (await modal.allInnerTexts()).join('').slice(0, 700));
    throw error;
} finally {
    await browser.close();
}
