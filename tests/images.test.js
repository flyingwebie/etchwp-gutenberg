import test from 'node:test';
import assert from 'node:assert/strict';
import { componentImages, imageBindings, libraryImage, standaloneImage } from '../src/images.js';

const media = { id: 21, type: 'image', url: 'https://site.test/uploads/photo.jpg', alt: 'Falcon above the valley' };
const selected = libraryImage(media);
const field = key => ({ key, type: { primitive: 'string' } });
const element = (attributes, tag = 'img', innerBlocks) => ({
    blockName: 'etch/element', attrs: { tag, attributes }, innerBlocks,
});
const image = element({ src: '{props.photo}', alt: '{props.description}' });
const banner = { properties: ['photo', 'description', 'heading'].map(field), blocks: [element({}, 'section', [image])] };
const original = { photo: '/old.jpg', description: 'Cliffs', heading: 'Explore' };
const choose = values => standaloneImage('etch/element', element(values).attrs);

test('the picker accepts image attachments with safe URLs and literal alt text', () => {
    assert.deepEqual(selected, { id: '21', url: media.url, alt: media.alt });
    for (const invalid of [{ type: 'video' }, { id: 0 }, { url: 'data:image/png,abc' }, { url: 'mailto:artist' },
        { url: '//site.test/a.jpg' }, { url: '/{props.img}' }, { url: 'https://user:pass@example.com/' }]) {
        assert.equal(libraryImage({ ...media, ...invalid }), null);
    }
    for (const alt of ['<b>Caption</b>', '{this.title}', '[gallery]']) {
        assert.equal(libraryImage({ ...media, alt }).alt, '');
    }
});

test('standalone photos preserve the element, presentation and intentional or connected alt text', () => {
    const attrs = { src: '/first.jpg', alt: 'Old', loading: 'lazy', class: 'photo', width: '340', height: '240' };
    const updated = choose(attrs).replace(selected);
    assert.deepEqual(updated, { ...attrs, src: media.url, alt: media.alt });
    assert.equal(attrs.src, '/first.jpg');
    for (const alt of ['', '{this.acf.caption}', '{row.alt}']) {
        assert.equal(choose({ ...attrs, alt }).replace(selected).alt, alt);
    }
    assert.equal(choose({ src: '/old', role: 'presentation' }).replace(selected).alt, undefined);
});

test('expressions, shortcodes, custom srcsets and scripted sources do not get a replacement button', () => {
    for (const src of ['{this.image.url}', '/thumb/{post.id}', '[thumbnail]', '{item.acf.photo}']) {
        assert.equal(choose({ src }), null);
    }
    assert.equal(choose({ src: '/old', srcset: '/second 2x' }), null);
    assert.equal(standaloneImage('etch/element', { tag: 'img', script: { code: 'custom' } }), null);
    assert.equal(standaloneImage('etch/element', { tag: 'a' }), null);
    assert.equal(standaloneImage('etch/dynamic-image', { attributes: { mediaId: '{this.featuredMediaId}' } }), null);
});

test('media-ID based images keep the saved ID type, responsive settings and native library alt fallback', () => {
    for (const mediaId of [11, '11']) {
        const attributes = { mediaId, useSrcSet: 'true', maximumSize: 'large' };
        const target = standaloneImage('etch/dynamic-image', { attributes });
        assert.deepEqual(target.replace(selected), { ...attributes, mediaId: mediaId === 11 ? 21 : '21' });
    }
    const def = { properties: [{ key: 'id', type: { primitive: 'number', specialized: 'wpMediaId' } }],
        blocks: [{ blockName: 'etch/dynamic-image', attrs: { attributes: { mediaId: '{props.id}' } } }] };
    assert.deepEqual(componentImages(def, { id: 11 }).get('id').replace(selected), { id: 21 });
});

test('direct image properties update only the instance, preserve other drafts and follow default values', () => {
    const target = componentImages(banner, original).get('photo');
    assert.equal(target.value, '/old.jpg');
    assert.deepEqual(target.replace(selected), { photo: media.url, description: media.alt, heading: 'Explore' });
    assert.equal(original.photo, '/old.jpg');
    for (const description of ['', '{this.acf.alt}']) {
        assert.equal(componentImages(banner, { ...original, description }).get('photo').replace(selected).description, description);
    }
    assert.equal(componentImages(banner, { photo: '{person.image.url}' }).size, 0);
    const def = { ...banner, properties: [{ ...field('photo'), default: '/default.jpg' }] };
    assert.equal(componentImages(def).get('photo').value, '/default.jpg');
    assert.deepEqual(componentImages(def).get('photo').replace(selected), { photo: media.url });
});

test('group image and alt updates preserve serialization and sibling values', () => {
    const group = { key: 'cover', type: { specialized: 'group' }, properties: banner.properties };
    const def = { properties: [group], blocks: [element({ src: '{props.cover.photo}', alt: '{props.cover.description}' })] };
    const values = { cover: '{' + JSON.stringify(original) + '}', label: 'Keep' };
    const target = componentImages(def, values).get('cover.photo');
    assert.deepEqual(target.replace(selected), { label: 'Keep', cover: '{' +
        JSON.stringify({ ...original, photo: media.url, description: media.alt }) + '}' });
});

test('separate photos and shared captions cannot overwrite each other', () => {
    const def = { ...banner, properties: [...banner.properties, field('other')],
        blocks: [image, element({ src: '{props.other}', alt: '{props.description}' })] };
    const slots = componentImages(def, original);
    assert.equal(slots.size, 2);
    assert.deepEqual(slots.get('other').replace(selected), { ...original, other: media.url });
    const text = { blockName: 'etch/text', attrs: { content: '{props.description}' } };
    const shared = componentImages({ ...banner, blocks: [image, text] }, original);
    assert.equal(shared.get('photo').replace(selected).description, 'Cliffs');
});

test('no guesses from prop names, forwarded components, picture sources, loops or embedded expressions', () => {
    assert.equal(imageBindings([
        element({ href: '{props.imageUrl}' }, 'a'), element({}, 'picture', [image]),
        { blockName: 'etch/loop', innerBlocks: [image] }, { blockName: 'etch/component', innerBlocks: [image] },
        element({ src: '/files/{props.photo}' }), element({ src: '{props.__proto__.photo}' }),
    ]).size, 0);
});
