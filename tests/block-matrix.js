// Run in the Gutenberg editor. Build independent samples without inserting
// checkout flows, registration forms or template-only blocks into the page.
export function registrySamples() {
    const { getBlockTypes, createBlock, serialize, parse } = wp.blocks;
    const example = ({ name, attributes, innerBlocks = [] }) =>
        createBlock(name, attributes, innerBlocks.map(example));
    return getBlockTypes().map(type => {
        const { name } = type;
        const row = { name, sample: type.example ? 'example' : 'defaults' };
        try {
            let block = example({ ...type.example, name });
            if (name === 'core/missing' || name === 'core/freeform') {
                row.sample = 'fallback';
                block = parse(name === 'core/freeform' ? '<p>Classic text</p>' :
                    '<!-- wp:qa/unknown --><p>Unknown block</p><!-- /wp:qa/unknown -->')[0];
            }
            const raw = serialize([block]);
            row.raw = raw;
            const parsed = parse(raw);
            const valid = blocks => blocks.every(b => b.isValid && valid(b.innerBlocks));
            if (!raw) row.result = 'empty';
            else if (parsed.length !== 1 || parsed[0].name !== name) row.result = 'changed type';
            else if (!valid(parsed)) row.result = 'invalid';
            else {
                let current = raw;
                row.result = 'unstable';
                for (let pass = 0; pass <= 2; pass++) {
                    const next = serialize(pass ? parse(current) : parsed);
                    if (next === current) {
                        row.result = pass ? 'normalized ' + pass : 'stable';
                        break;
                    }
                    current = next;
                }
            }
        } catch (e) {
            row.result = 'error';
            row.error = e.message.slice(0, 100);
        }
        return row;
    });
}

// Construct a page from existing Media Library records. The caller chooses
// where to save it. No uploads, template edits or shared content updates.
export function fieldNotes({ images, video, audio, home }) {
    const { createBlock, getBlockType } = wp.blocks;
    const block = (name, attrs = {}, kids = []) => createBlock('core/' + name, attrs, kids);
    const p = (content, attrs) => block('paragraph', { content, ...attrs });
    const h = (content, level = 2) => block('heading', { level, content });
    const image = (index, caption, extra) => {
        const { id, source_url: url, alt_text: alt } = images[index];
        return block('image', { id, url, alt, sizeSlug: 'full', linkDestination: 'none', caption, ...extra });
    };
    const cells = (tag, ...values) => ({ cells: values.map(content => ({ tag, content })) });
    const link = '<a href="' + home + '" target="_blank" rel="noreferrer noopener">Foundation home</a>';
    const tab = (label, text) => block('tab-panel', { label, anchor: 'notes-' + label.toLowerCase() }, [p(text)]);
    const [cliff, sky, , turn, dusk] = images;
    return [
        h('A morning on the coast'),
        p('At sunrise, a kestrel hovers above the dunes. We watch the tide turn.', { anchor: 'field-notes' }),
        p('A peregrine crosses the headland before the first clouds lift.'),
        p('<strong>Wind</strong> from the <em>west</em> · <strong><em>clear skies</em></strong> · <s>rain</s> · <span style="text-decoration: underline;">dry</span> · <mark style="background-color:#ffed9c">high tide</mark>.<br>H<sub>2</sub>O &amp; 12 m<sup>2</sup> · <code>NE-04</code> · ' + link + '.'),
        p('Press <kbd>Shift</kbd> for the keyboard sample. <span lang="ga">Fáilte</span> to the coast.'),
        p('On the skyline <img class="wp-image-' + sky.id + '" style="width: 64px;" src="' + sky.source_url + '" alt="' + sky.alt_text + '"> a bird hangs in the wind.'),
        p('West coast  ·  06:40', { align: 'center', style: { color: { text: '#14614d' } } }),
        image(0, 'First light on the cliff.', { href: home, linkDestination: 'custom', linkTarget: '_blank', rel: 'noreferrer noopener' }),
        h('From cliff to grassland'),
        block('gallery', { columns: 2, caption: 'Two views of open ground.' }, [
            image(1, 'Hovering over the field.'), image(2, 'The spring meadow.'),
        ]),
        block('media-text', { mediaType: 'image', mediaId: turn.id, mediaUrl: turn.source_url, mediaAlt: turn.alt_text, mediaWidth: 42, mediaSizeSlug: 'full' },
            [h('A change of direction', 3), p('Watch the angle of the wings as the bird turns.')]),
        block('cover', { id: dusk.id, url: dusk.source_url, alt: dusk.alt_text, dimRatio: 40, minHeight: 240 }, [p('<strong>Last light</strong>', { align: 'center' })]),
        block('separator'),
        h('Observation log'),
        block('list', { ordered: true }, [
            block('list-item', { content: '<strong>Start</strong> at the cliff.' }, [
                block('list', {}, [block('list-item', { content: 'Look along the ridgeline.' })])]),
            block('list-item', { content: 'Record the wind direction.' }),
        ]),
        block('quote', { citation: 'Morning notebook' }, [p('The kestrel stays still while the grass moves.')]),
        block('pullquote', { value: 'Count the turns, not just the birds.', citation: 'Field exercise' }),
        block('table', {
            head: [cells('th', 'Time', 'Location', 'Sightings')],
            body: [cells('td', '06:40', 'Cliff', '<strong>2</strong>'), cells('td', '07:15', 'Dunes', '1')],
            foot: [cells('td', 'Total', 'Both sites', '3')], caption: 'Sample counts for layout testing.',
        }),
        block('details', { summary: 'How were the birds counted?' }, [p('One entry per sighting, with the time and place.')]),
        block('accordion', {}, ['Equipment', 'Weather'].map((title, index) =>
            block('accordion-item', {}, [
                block('accordion-heading', { title }),
                block('accordion-panel', {}, [p(index ? 'Light wind, no rain.' : 'Binoculars, pencil and notebook.')]),
            ]))),
        block('tabs', {}, [
            block('tab-list', { tabs: [{ label: 'Morning' }, { label: 'Evening' }] }),
            block('tab-panels', {}, [tab('Morning', 'Look east at dawn.'), tab('Evening', 'Face west at dusk.')]),
        ]),
        h('Sound and motion'),
        block('video', { src: video.source_url, id: video.id, controls: true, preload: 'metadata', poster: sky.source_url, caption: 'Kestrel in flight.' }),
        block('audio', audio ? { src: audio, preload: 'metadata', caption: 'Audio playback test.' } : {}),
        block('file', { href: cliff.source_url, id: cliff.id, fileName: 'Cliff photograph', textLinkHref: cliff.source_url, showDownloadButton: true, downloadButtonText: 'Download photo' }),
        block('spacer', { height: '32px' }),
        block('group', { layout: { type: 'constrained' } }, [
            h('Notebook extracts'),
            block('columns', {}, [
                block('column', {}, [h('Morning', 3), block('verse', { content: 'A dark wing<br>against the light.' })]),
                block('column', {}, [h('Evening', 3), block('preformatted', { content: '19:42   Clear<br>20:04   Dusk' })]),
            ]),
        ]),
        block('code', { content: 'if (count &gt; 0) record(count);' }),
        // WordPress 7 stores Custom HTML in innerContent.
        wp.blocks.parse('<!-- wp:html -->\n<aside><p><strong>Field note</strong> &amp; <em>custom HTML</em>.</p></aside>\n<!-- /wp:html -->')[0],
        block('math', getBlockType('core/math').example.attributes),
        block('icon', { icon: 'core/info', ariaLabel: 'Information' }),
        block('buttons', {}, [
            block('button', { text: 'Foundation home', url: home }),
            block('button', { text: 'Open in a new tab', url: home, linkTarget: '_blank', rel: 'noreferrer noopener' }),
        ]),
        block('social-links', {}, [block('social-link', { url: home, service: 'chain', label: 'Website' })]),
        h('Explore the site'),
        block('search', { label: 'Search', buttonText: 'Find' }),
        block('latest-posts', { postsToShow: 2 }),
        block('categories'), block('archives', { showPostCounts: true }),
        block('calendar'), block('tag-cloud'), block('latest-comments', { commentsToShow: 2 }),
        block('query', { queryId: 51, query: { perPage: 2, pages: 1, offset: 0, postType: 'post', order: 'desc', orderBy: 'date', inherit: false } }, [
            block('post-template', {}, [block('post-title', { level: 3 }), block('post-date'), block('post-excerpt'), block('read-more')]),
            block('query-pagination', {}, [block('query-pagination-previous'), block('query-pagination-numbers'), block('query-pagination-next')]),
            block('query-no-results', {}, [p('No published notes found.')]),
        ]),
    ];
}
