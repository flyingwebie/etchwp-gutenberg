import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { checkAutomaticCSS, gutenbergReference } from './automaticcss.mjs';

const { TEST_URL, TEST_USER, TEST_PASSWORD, TEST_POST, CHROME_PATH } = process.env;
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(TEST_URL).hostname) && /^\d+$/.test(TEST_POST));
const browser = await chromium.launch({ executablePath: CHROME_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1450, height: 1100 } });
const errors = [];
page.setDefaultTimeout(10000);
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => {
    if (r.status() >= 400 && /etch-api\/post\/|etchwp-gutenberg/.test(r.url())) errors.push(r.status() + ' ' + r.url());
});
try {
    await page.goto(TEST_URL + '/wp-login.php');
    await page.fill('#user_login', TEST_USER);
    await page.fill('#user_pass', TEST_PASSWORD);
    await page.click('#wp-submit');
    await page.waitForURL(/wp-admin/);
    const post = TEST_URL + '/?p=' + TEST_POST;
    await page.goto(post);
    const script = '/wp-content/plugins/etchwp-gutenberg/assets/builder.js';
    assert.equal(await page.locator('script[src*="' + script + '"]').count(), 0);
    const before = await page.locator('p').allTextContents();

    await page.goto(TEST_URL + '/?etch=magic&post_id=' + TEST_POST);
    await page.waitForFunction(() => window.etchCanvasPreview && window.etchGlobal?.nonce);
    await page.locator('script[src*="' + script + '"]').waitFor({ state: 'attached' });
    const data = await page.evaluate(async (id) => {
        const { baseUrl, nonce } = window.etchGlobal;
        const path = baseUrl + 'etch-api/post/' + id + '?_fields=blocks';
        const { blocks } = await (await fetch(path, { headers: { 'X-WP-Nonce': nonce } })).json();
        const styles = window.etchGlobal.iframe?.additionalStylesheets || [];
        return { blocks, settings: window.etchCanvasPreview, globals: { baseUrl, nonce }, styles };
    }, TEST_POST);
    assert.ok(data.blocks.length >= 5);
    const hasAPI = await page.waitForFunction(() => window.etch?.blocks?.find({ type: 'etch/passthrough' }).length, null,
        { timeout: 4000 }).then(() => true, () => false);
    const tree = hasAPI ? await page.evaluate(() => {
        const blocks = window.etch.blocks;
        return blocks.find({ type: 'etch/passthrough' }).map(id => blocks.getJson(id));
    }) : data.blocks.map((gutenbergBlock, id) => ({ id: 'legacy-' + id, gutenbergBlock }));
    assert.deepEqual(tree.map(item => item.gutenbergBlock.innerHTML), data.blocks.map(block => block.innerHTML));
    const automatic = data.styles.some(style => style.id === 'automaticcss-core');
    if (process.env.TEST_ACSS !== undefined) assert.equal(automatic, process.env.TEST_ACSS === '1');
    const reference = automatic ? await gutenbergReference(page, TEST_URL, TEST_POST) : null;

    // Reproduce the builder's host markup on a separate test page. This uses
    // real Etch block JSON and exercises DOM behaviour even without activation.
    for (const modern of hasAPI ? [true, false] : [false]) {
        await page.goto(post);
        await page.evaluate(({ data, tree, modern, id, width }) => {
            history.replaceState(null, '', '/?etch=magic&post_id=' + id);
            window.etchGlobal = data.globals;
            window.etchCanvasPreview = data.settings;
            document.body.replaceChildren();
            const mount = document.createElement('div');
            mount.id = 'etch-builder';
            document.body.append(mount);
            if (modern) window.etch = { blocks: { getJson: (id) => tree.find(item => item.id === id) } };
            else delete window.etch;
            window.mountCanvas = () => {
                const frame = document.createElement('iframe');
                frame.id = 'etch-iframe';
                frame.style.cssText = 'width:' + width + 'px;height:930px;border:0;max-width:none';
                mount.replaceChildren(frame);
                const doc = frame.contentDocument;
                const style = doc.createElement('style');
                style.textContent = 'body {margin:0; font-family:system-ui} .etch-passthrough-block {height:50px; border:1px solid grey; display:flex; background-image:linear-gradient(gray,white);text-align:center;text-transform:uppercase; font:12px sans-serif;}';
                doc.head.append(style);
                for (const { id, url } of data.styles) {
                    const link = doc.createElement('link');
                    link.rel = 'stylesheet';
                    link.id = id;
                    const href = new URL(url);
                    href.searchParams.set('etch_rand', 'test');
                    link.href = href.href;
                    doc.head.append(link);
                }
                for (const item of tree) {
                    const el = doc.createElement('div');
                    el.className = 'etch-builder-block etch-passthrough-block';
                    el.dataset.etchId = item.id;
                    el.textContent = item.gutenbergBlock.blockName;
                    el.onclick = () => window.selected = item.id;
                    doc.body.append(el);
                }
            };
        }, { data, tree, modern, id: TEST_POST, width: reference?.width || 940 });
        await page.addScriptTag({ url: TEST_URL + script });
        await page.evaluate(() => window.mountCanvas());
        const frame = page.frameLocator('#etch-iframe');
        const nodes = frame.locator('.etch-passthrough-block');
        const first = nodes.first();
        await first.locator('p').waitFor();
        const expected = data.blocks.slice(0, 5).map(b => b.innerHTML);
        const texts = await page.evaluate(html => html.map(value =>
            new DOMParser().parseFromString(value, 'text/html').querySelector('p').textContent), expected);
        for (const [i, text] of texts.entries()) {
            assert.equal(await nodes.nth(i).locator('p').textContent(), text);
            assert.ok(before.some(value => value.replaceAll('’', "'") === text.replaceAll('’', "'")));
            assert.equal(await nodes.nth(i).evaluate(n => n.textContent), 'core/paragraph');
        }
        const appearance = await first.evaluate(n => [getComputedStyle(n).backgroundImage, getComputedStyle(n).textTransform]);
        assert.deepEqual(appearance, ['none', 'none']);
        if (reference) await checkAutomaticCSS(page, nodes, reference);
        else assert.equal(await first.evaluate(el => el.shadowRoot.querySelectorAll('link').length), 1);
        await first.click();
        assert.equal(await page.evaluate(() => window.selected), tree[0].id);
        await page.locator('#etch-iframe').evaluate(el => el.style.width = '360px');
        const mobile = await first.locator('p').evaluate(p => [p.offsetLeft, p.clientWidth, p.ownerDocument.body.scrollWidth]);
        assert.ok(mobile[0] > 0 && mobile[1] < 360 && mobile[2] <= 360);
        await page.locator('#etch-iframe').evaluate(el => el.style.width = '940px');
        if (tree.length > 5) {
            assert.equal(await first.locator('strong').innerText(), 'installed');
            const second = nodes.nth(1);
            assert.equal(await second.locator('em').innerText(), 'arrive');
            assert.equal(await second.locator('a').getAttribute('href'), TEST_URL + '/news/');
            await second.locator('a').click({ force: true });
            assert.equal(await page.evaluate(() => window.selected), tree[1].id);
            assert.equal(await nodes.nth(2).locator('p').evaluate(p => getComputedStyle(p).textAlign), 'center');
            assert.equal(await nodes.nth(3).locator('p').evaluate(p => getComputedStyle(p).color), 'rgb(36, 85, 68)');
            assert.deepEqual(await nodes.nth(5).locator('ul > li').allTextContents(), ['Keep a record', 'Share sightings']);
            assert.equal(await nodes.nth(6).locator('blockquote cite').textContent(), 'School project');
            assert.equal(await nodes.nth(7).locator('.ec-document').count(), 0);
        }
        await first.evaluate(n => n.parentElement.append(n));
        assert.equal(await nodes.last().locator('p').textContent(), texts[0]);
        await page.evaluate(() => window.mountCanvas());
        await first.locator('p').waitFor();
        assert.equal(await first.locator('p').textContent(), texts[0]);
        if (modern) {
            await page.evaluate(() => {
                const original = window.etch.blocks.getJson;
                window.etch.blocks.getJson = id => id === 'test' ? {
                    type: 'etch/passthrough',
                    gutenbergBlock: {
                        blockName: 'core/html',
                        innerHTML: '<p onclick="bad()" style="position:fixed;color:blue">Preview only</p>' +
                            '<script>bad()</script><a href="javascript:bad()">Link</a><iframe></iframe>' +
                            '<img src="data:image/svg+xml,bad" onerror="bad()"><form><input></form>',
                    },
                } : original(id);
                document.querySelector('#etch-iframe').contentDocument.querySelector('[data-etch-id]').dataset.etchId = 'test';
            });
            await first.getByText('Preview only').waitFor();
            assert.equal(await first.locator('script, [onclick], [href]:not(link), iframe, img, form, input').count(), 0);
            assert.equal(await first.locator('p').evaluate(p => p.style.position), '');
            await first.evaluate(n => {
                const original = window.parent.etch.blocks.getJson;
                window.parent.etch.blocks.getJson = id => id === 'media-test' ? {
                    type: 'etch/passthrough',
                    gutenbergBlock: {
                        blockName: 'core/group',
                        innerHTML: '<details><summary>About the photo</summary><p>At dusk</p></details>' +
                            '<div class="wp-block-gallery has-nested-images columns-2">' +
                            '<figure class="wp-block-image">One</figure><figure class="wp-block-image">Two</figure></div>' +
                            '<video autoplay poster="/poster.jpg"><source src="/track.mp4"></video>' +
                            '<video poster="javascript:bad()"></video><audio autoplay></audio>' +
                            '<button class="wp-block-accordion-heading__toggle">More information</button>',
                    },
                } : original(id);
                n.dataset.etchId = 'media-test';
            });
            await first.getByText('At dusk').waitFor();
            await first.getByText('More information').waitFor();
            assert.equal(await first.locator('.wp-block-gallery.is-layout-flex').count(), 1);
            assert.equal(await first.locator('button, video, audio, source').count(), 0);
            assert.equal(await first.locator('img').count(), 1);
            assert.ok((await first.locator('img').getAttribute('src')).endsWith('/poster.jpg'));
            await page.waitForFunction(() => {
                const root = document.querySelector('#etch-iframe').contentDocument.querySelector('[data-etch-id]').shadowRoot;
                const images = root.querySelectorAll('figure');
                return images.length === 2 && images[0].offsetTop === images[1].offsetTop && images[1].offsetLeft > images[0].offsetLeft;
            });
            await first.evaluate(n => n.dataset.etchId = 'missing');
            await first.locator('p').waitFor({ state: 'detached' });
            assert.equal(await first.evaluate(el => el.textContent), 'core/paragraph');
        }
        console.log('Passed Etch ' + (modern ? 'block API' : 'legacy post read') + ' canvas test for ' + tree.length + ' blocks.');
    }
    await page.goto(post);
    assert.deepEqual(await page.locator('p').allTextContents(), before);
    assert.deepEqual(errors, []);
} catch (error) {
    console.error(errors);
    throw error;
} finally {
    await browser.close();
}
