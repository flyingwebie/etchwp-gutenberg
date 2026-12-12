// The default Gutenberg block position outranks rules such as .banner > img.
// Give that one declaration zero specificity for Etch images only. Keep the
// rest of Gutenberg's styles (including selection and pointer events) intact.
(() => {
    const selector = '.block-editor-block-list__layout .block-editor-block-list__block';
    const images = 'img[data-type="etch/element"], img[data-type="etch/dynamic-image"]';

    function adjust(sheet) {
        if (!sheet) return;
        try {
            for (const [index, rule] of Array.from(sheet.cssRules).entries()) {
                if (rule.selectorText !== selector || rule.style?.position !== 'relative' ||
                    rule.style.getPropertyPriority('position')) continue;
                sheet.insertRule(
                    selector + ':not(:where(' + images + ')), :where(' + selector + ') { position: relative; }',
                    index + 1
                );
                rule.style.removeProperty('position');
                break;
            }
        } catch {
            // A cross-origin or read-only stylesheet must not stop the editor.
        }
    }

    function init() {
        const styles = document.querySelectorAll('#wp-block-editor-content-css, #wp-block-editor-content-inline-css, #wp-block-editor-css');
        for (const style of styles) {
            if (style.sheet) adjust(style.sheet);
            else style.addEventListener('load', () => adjust(style.sheet), { once: true });
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
})();
