import assert from 'node:assert/strict';

// Read all measurements in one browser turn. Gutenberg can replace its
// RichText nodes during hydration, detaching individual element handles.
function metrics(docBody) {
    const view = docBody.ownerDocument.defaultView;
    function measure(el) {
        const css = view.getComputedStyle(el);
        const keys = ['fontSize', 'lineHeight', 'color', 'backgroundColor', 'paddingLeft', 'paddingTop', 'width', 'marginTop'];
        return Object.fromEntries(keys.map(key => [key, css[key]]));
    }
    const hosts = docBody.querySelectorAll('.etch-passthrough-block');
    const content = docBody.querySelector('.wp-block-post-content');
    const block = (index, selector) => hosts.length ? hosts[index].shadowRoot.querySelector(selector) : content.querySelector(selector);
    return {
        width: view.innerWidth,
        plain: measure(block(0, 'p')),
        link: measure(block(1, 'a[href$="/news/"]')),
        styled: measure(block(4, 'p.text--xl')),
        heading: measure(block(5, 'h2.wp-block-heading')),
    };
}

export async function gutenbergReference(page, url, id) {
    await page.goto(url + '/wp-admin/post.php?post=' + id + '&action=edit');
    const editor = page.frameLocator('iframe[name="editor-canvas"]');
    await editor.locator('.wp-block-post-content p.text--xl').waitFor();
    await editor.locator('h2.wp-block-heading').first().waitFor();
    await editor.locator('body').evaluate(async el => { await el.ownerDocument.fonts.ready; });
    const reference = await editor.locator('body').evaluate(metrics);
    assert.ok(parseFloat(reference.styled.fontSize) > parseFloat(reference.plain.fontSize));
    assert.ok(parseFloat(reference.styled.paddingTop) > 0);
    assert.notEqual(reference.styled.backgroundColor, reference.plain.backgroundColor);
    return reference;
}

export async function checkAutomaticCSS(page, nodes, reference) {
    const ready = (color) => page.waitForFunction(expected => {
        const doc = document.getElementById('etch-iframe').contentDocument;
        const el = doc.querySelectorAll('.etch-passthrough-block')[4]?.shadowRoot?.querySelector('p.text--xl');
        return el && doc.defaultView.getComputedStyle(el).color === expected;
    }, color);
    await ready(reference.styled.color);
    // Allow ACSS's link color transition to finish after the stylesheet loads.
    await nodes.nth(1).locator('a').evaluate(el => Promise.all(el.getAnimations().map(anim => anim.finished)));
    const actual = await page.frameLocator('#etch-iframe').locator('body').first().evaluate(metrics);
    assert.deepEqual(actual, reference);

    // Check ACSS codebox updates and Etch's replacement of a cache-busted link.
    const head = page.frameLocator('#etch-iframe').locator('head');
    await head.evaluate(el => {
        const style = el.ownerDocument.createElement('style');
        style.id = 'automaticcss-core-inline-css';
        style.textContent = '.text--xl {color: rgb(1, 2, 3)}';
        el.append(style);
    });
    await ready('rgb(1, 2, 3)');
    await head.evaluate(el => el.querySelector('style#automaticcss-core-inline-css').textContent = '.text--xl {color: rgb(4, 5, 6)}');
    await ready('rgb(4, 5, 6)');
    await head.evaluate(el => {
        el.querySelector('style#automaticcss-core-inline-css').remove();
        el.querySelector('#automaticcss-core').href += '&reload=1';
    });
    await nodes.nth(4).locator('link[href$="reload=1"]').waitFor({ state: 'attached' });
    await ready(reference.styled.color);
    console.log('Passed AutomaticCSS comparison with Gutenberg at ' + reference.width + 'px and live style changes.');
}
