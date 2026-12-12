import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const { TEST_URL, TEST_USER, TEST_PASSWORD, TEST_POST, CHROME_PATH } = process.env;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(TEST_URL).hostname) && /^\d+$/.test(TEST_POST));
const browser = await chromium.launch({ executablePath: CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1450, height: 1100 } });
const errors = [];
page.setDefaultTimeout(9000);
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => {
    if (r.status() >= 400 && /etch-api\/post\/|etchwp-gutenberg/.test(r.url())) errors.push(r.status() + ' ' + r.url());
});
const etchURL = TEST_URL + '/?etch=magic&post_id=' + TEST_POST;
const wpURL = TEST_URL + '/wp-admin/post.php?post=' + TEST_POST + '&action=edit';
const tree = () => page.evaluate(() => window.etch.blocks.getTree().map(item => item.gutenbergBlock));
const loadEtch = async () => {
    await page.goto(etchURL);
    await page.waitForFunction(() => window.etch?.blocks.find({ type: 'etch/passthrough' }).length === 8);
    assert.equal(await page.evaluate(() => window.etchCanvasPreview.editPost), Number(TEST_POST));
};
try {
    await page.goto(TEST_URL + '/wp-login.php');
    await page.fill('#user_login', TEST_USER);
    await page.fill('#user_pass', TEST_PASSWORD);
    await page.click('#wp-submit');
    await page.waitForURL(/wp-admin/);
    await loadEtch();
    const before = await tree();
    assert.match(before[0].innerHTML, /Students in Dublin/);
    // Use real Etch blocks, history, persistence and server permissions. This
    // test surface only supplies the absent canvas markup on a disposable site.
    await page.evaluate(() => {
        if (document.querySelector('#etch-iframe')) throw new Error('Use an isolated test install without a live canvas.');
        const f = document.createElement('iframe');
        f.id = 'etch-iframe';
        f.style.cssText = 'position:fixed;inset:30px;width:980px;height:930px;background:white;z-index:10001';
        document.querySelector('#etch-builder').append(f);
        const doc = f.contentDocument;
        const css = doc.createElement('style');
        css.textContent = 'body {margin:0; font: 18px system-ui} .etch-passthrough-block {display:flex; height:50px; user-select:none}';
        doc.head.append(css);
        for (const { id, url } of window.etchGlobal.iframe?.additionalStylesheets || []) {
            const link = doc.createElement('link');
            link.rel = 'stylesheet';
            link.id = id;
            link.href = url;
            doc.head.append(link);
        }
        // Etch remounts the rendered block with its new ID after a replacement.
        window.renderTestBlocks = () => {
            const elements = window.etch.blocks.getTree().map(item => {
                const el = doc.createElement('div');
                el.className = 'etch-passthrough-block';
                el.dataset.etchId = item.id;
                el.textContent = item.gutenbergBlock.blockName;
                el.onclick = () => window.etch.blocks.select(item.id);
                return el;
            });
            doc.body.replaceChildren(...elements);
        };
        window.renderTestBlocks();
        const button = document.createElement('button');
        button.textContent = 'Test Etch Save';
        button.className = 'save-button';
        button.style.cssText = 'position:fixed;right:30px;top:30px;z-index:10010';
        button.onclick = async () => {
            button.setAttribute('selected', 'true');
            await window.etch.saveAsync();
            button.textContent = 'Saved test post';
        };
        document.body.append(button);
    });
    const canvas = page.frameLocator('#etch-iframe');
    const hosts = canvas.locator('.etch-passthrough-block');
    const input = canvas.getByRole('textbox', { name: 'Paragraph text' });
    const button = name => canvas.getByRole('button', { name, exact: true });
    const render = () => page.evaluate(() => window.renderTestBlocks());
    const edit = async i => {
        await hosts.nth(i).dblclick();
        await input.waitFor();
    };
    await hosts.first().locator('.ec-edit').waitFor({ state: 'attached' });
    assert.equal(await canvas.locator('.ec-edit').count(), 5);
    const firstId = () => page.evaluate(() => window.etch.blocks.getTree()[0].id);
    const originalId = await firstId();
    await edit(0);
    await button('Done').click();
    await input.waitFor({ state: 'detached' });
    assert.equal(await firstId(), originalId);
    await edit(0);
    await input.fill('Do not overwrite a different post');
    await page.evaluate(() => history.replaceState(history.state, '', location.href + '&template_id=1'));
    await button('Done').click();
    await canvas.getByRole('alert').waitFor();
    assert.deepEqual(await tree(), before);
    await button('Cancel').click();
    await page.evaluate(url => history.replaceState(history.state, '', url), etchURL);
    await render();
    await edit(0);
    await input.fill('Discard me');
    await input.press('Escape');
    await input.waitFor({ state: 'detached' });
    assert.deepEqual(await tree(), before);
    assert.equal(await firstId(), originalId);
    await hosts.first().hover();
    await hosts.first().getByRole('button', { name: 'Edit paragraph' }).click();
    await input.press('End');
    await page.keyboard.type(' Done & checked.');
    await button('Cancel').click();
    await input.waitFor({ state: 'detached' });
    assert.deepEqual(await tree(), before);
    await edit(0);
    await input.press('Home');
    await page.keyboard.type('In May, ');
    await button('Done').click();
    await input.waitFor({ state: 'detached' });
    const first = (await tree())[0].innerHTML;
    assert.equal(first, before[0].innerHTML.replace('Students', 'In May, Students'));
    await page.waitForFunction(() => window.etch.history.canUndo());
    await page.evaluate(() => window.etch.history.undo());
    await page.waitForFunction(() => window.etch.history.canRedo());
    assert.deepEqual(await tree(), before);
    await page.evaluate(() => window.etch.history.redo());
    await page.waitForFunction(() => window.etch.blocks.getTree()[0].gutenbergBlock.innerHTML.includes('In May, Students'));
    await render();
    await edit(1);
    await input.press('Home');
    await page.keyboard.type('News & views. ');
    await input.press('Enter');
    await input.waitFor({ state: 'detached' });
    assert.equal((await tree())[1].innerHTML, before[1].innerHTML.replace('The swifts', 'News &amp; views. The swifts'));
    await render();
    await edit(2);
    await input.fill('Centred text');
    await input.evaluate(p => {
        const doc = p.ownerDocument;
        for (const [word, commands] of [['Centred', ['bold', 'italic']], ['text', ['strikeThrough', 'underline']]]) {
            const walker = doc.createTreeWalker(p, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode()) && !node.data.includes(word)) {}
            const start = node.data.indexOf(word);
            doc.getSelection().setBaseAndExtent(node, start, node, start + word.length);
            for (const command of commands) doc.execCommand(command);
        }
    });
    await button('Done').click();
    await input.waitFor({ state: 'detached' });
    const formatted = (await tree())[2].innerHTML;
    for (const tag of ['strong', 'em', 's', 'u']) assert.ok(formatted.includes('<' + tag + '>'), formatted);
    await render();
    await edit(2);
    // Drop the selection's active formatting before inserting another line.
    await input.press('ControlOrMeta+a');
    await input.evaluate(p => p.ownerDocument.execCommand('removeFormat'));
    await input.fill('Centred text');
    await input.press('End');
    await input.press('Shift+Enter');
    await page.keyboard.type('Next line');
    await input.press('Enter');
    await input.waitFor({ state: 'detached' });
    assert.equal((await tree())[2].innerHTML, before[2].innerHTML.replace('This paragraph is centred.', 'Centred text<br>Next line'));
    await render();
    await edit(3);
    await input.press('Home');
    await input.evaluate(el => {
        const data = new DataTransfer();
        data.setData('text/plain', 'A <test> ');
        data.setData('text/html', '<img src=x onerror=alert()>');
        el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
    });
    await input.press('Enter');
    await input.waitFor({ state: 'detached' });
    assert.equal((await tree())[3].innerHTML, before[3].innerHTML.replace('A green', 'A &lt;test&gt; A green'));
    await render();
    await edit(4);
    await input.fill('Seven nest boxes are ready.');
    await page.getByText('Test Etch Save', { exact: true }).click();
    await page.getByText('Saved test post', { exact: true }).waitFor();
    const saved = await tree();
    assert.equal(saved[4].innerHTML, before[4].innerHTML.replace('Five', 'Seven'));
    assert.deepEqual(saved.slice(5), before.slice(5));
    assert.deepEqual(saved.map(b => b.attrs), before.map(b => b.attrs));
    const publicPage = await browser.newPage();
    await publicPage.goto(TEST_URL + '/?p=' + TEST_POST);
    await publicPage.getByText('Seven nest boxes are ready.', { exact: true }).waitFor();
    assert.equal(await publicPage.locator('script[src*="etchwp-gutenberg/assets/builder.js"]').count(), 0);
    await publicPage.close();
    await render();
    await edit(4);
    await input.fill('Eight nest boxes are ready.');
    // Mirror the busy state of Etch's Save button, which remains selected
    // for a second after the API completes. Neither route should lose input.
    await input.press('Control+s');
    await canvas.getByRole('alert').waitFor();
    await page.getByText('Saved test post', { exact: true }).click();
    assert.equal(await input.innerText(), 'Eight nest boxes are ready.');
    assert.deepEqual(await tree(), saved);
    await page.waitForTimeout(1050);
    await page.locator('.save-button').evaluate(button => button.setAttribute('selected', 'false'));
    const [response] = await Promise.all([
        page.waitForResponse(r => r.request().method() === 'POST' && r.url().includes('/etch-api/post/' + TEST_POST + '/blocks')),
        input.press('Control+s'),
    ]);
    assert.ok(response.ok());
    saved[4].innerHTML = saved[4].innerHTML.replace('Seven', 'Eight');
    await page.goto(wpURL);
    await page.waitForFunction(() => window.wp?.data?.select('core/block-editor')?.getBlocks()?.length === 8);
    const blocks = await page.evaluate(() => wp.data.select('core/block-editor').getBlocks().map(b => ({
        name: b.name, valid: b.isValid, content: b.attributes.content?.toString(),
    })));
    assert.ok(blocks.every(b => b.valid), JSON.stringify(blocks));
    for (let i = 0; i < 5; i++) {
        assert.equal(blocks[i].name, 'core/paragraph');
        assert.equal(blocks[i].content, saved[i].innerHTML.trim().replace(/^<p[^>]*>|<\/p>$/g, ''));
    }
    await page.evaluate(async () => {
        const first = wp.data.select('core/block-editor').getBlocks()[0];
        wp.data.dispatch('core/block-editor').updateBlockAttributes(first.clientId, { content: 'Back from Gutenberg.' });
        await wp.data.dispatch('core/editor').savePost();
        if (!wp.data.select('core/editor').didPostSaveRequestSucceed()) throw new Error('Gutenberg save failed');
    });
    await loadEtch();
    const after = await tree();
    assert.equal(after[0].innerHTML.trim(), '<p>Back from Gutenberg.</p>');
    for (let i = 1; i < 5; i++) assert.equal(after[i].innerHTML, saved[i].innerHTML);
    assert.deepEqual(errors, []);
    console.log('Passed Etch → Gutenberg → Etch, five native paragraphs, formatting, cancellation, undo/redo and unchanged siblings.');
} catch (error) {
    console.error(errors, (await page.locator('body').innerText()).slice(0,200));
    throw error;
} finally {
    await browser.close();
}
