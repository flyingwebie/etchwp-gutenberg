import { canEdit, useDefinition } from './etch.js';
import { componentImages, imageURL, libraryImage, standaloneImage } from './images.js';
import { dynamic } from './model.js';

const { useRef } = wp.element;
const { useSelect, select, dispatch } = wp.data;
const { __ } = wp.i18n;
const { Button, ToolbarButton, PanelBody, TextControl } = wp.components;
const { BlockControls, InspectorControls, MediaUploadCheck, MediaUpload } = wp.blockEditor;

function warn(message) {
    dispatch('core/notices').createWarningNotice(message, { type: 'snackbar' });
}

export function ImagePicker({ target, onChange, onOpen, toolbar = false }) {
    if (!window.etchCanvasLinks?.media) return null;
    const label = target.value ? __('Change image', 'etchwp-gutenberg') : __('Choose image', 'etchwp-gutenberg');
    const Control = toolbar ? ToolbarButton : Button;
    return <MediaUploadCheck>
        <MediaUpload allowedTypes={['image']} multiple={false} title={label}
            value={target.byId && target.value ? Number(target.value) : undefined}
            onSelect={media => {
                const image = libraryImage(media);
                if (image) onChange(image);
                else warn(__('Choose an image from the Media Library.', 'etchwp-gutenberg'));
            }}
            render={({ open }) => <Control className="ec-image-trigger" icon="format-image"
                variant={toolbar ? undefined : 'secondary'} aria-label={label}
                onClick={() => { onOpen?.(); open(); }}><span>{label}</span></Control>} />
    </MediaUploadCheck>;
}

export function ImagePreview({ target, onChange }) {
    return <div className="ec-image-preview">
        {!target.byId && imageURL(target.value) && <img src={target.value} alt="" loading="lazy" referrerPolicy="no-referrer" />}
        <ImagePicker target={target} onChange={onChange} />
    </div>;
}

function editable(store, id) {
    if (!canEdit(store, id) || store.hasMultiSelection()) return false;
    return !store.getBlockParents(id).some(parent => {
        const name = store.getBlockName(parent);
        return name === 'etch/component' || name === 'etch/loop' ||
            (name === 'etch/element' && store.getBlockAttributes(parent)?.tag === 'picture');
    });
}

export function ImageTool({ block }) {
    const { name, clientId, attributes } = block;
    const component = name === 'etch/component';
    const definition = useDefinition(component ? attributes.ref : null);
    const eligible = useSelect(get => editable(get('core/block-editor'), clientId), [clientId]);
    const original = useRef();
    if (!eligible || !window.etchCanvasLinks?.media) return null;
    const images = component && componentImages(definition, attributes.attributes);
    const target = component ? images.size === 1 && images.values().next().value : standaloneImage(name, attributes);
    if (!target) return null;

    function start() {
        original.current = select('core/block-editor').getBlockAttributes(clientId);
    }
    function apply(image) {
        const store = select('core/block-editor');
        const latest = store.getBlockAttributes(clientId);
        if (!latest || !original.current || !editable(store, clientId) || store.getBlockName(clientId) !== name ||
            latest.ref !== original.current.ref || latest.tag !== original.current.tag ||
            latest.attributes !== original.current.attributes) {
            warn(__('This image changed while the library was open. Select the image again.', 'etchwp-gutenberg'));
            return;
        }
        dispatch('core/block-editor').updateBlockAttributes(clientId, { attributes: target.replace(image) });
    }
    const alt = attributes.attributes?.alt;
    return <>
        <BlockControls group="other">
            <ImagePicker target={target} onOpen={start} onChange={apply} toolbar />
        </BlockControls>
        {!component && <InspectorControls>
            <PanelBody title={__('Image', 'etchwp-gutenberg')}>
                <div className="ec-image-inspector">
                    <ImagePicker target={target} onOpen={start} onChange={apply} />
                    {(!target.byId || alt != null) && (alt == null || typeof alt === 'string' && !dynamic(alt)) &&
                        <TextControl label={__('Alternative text', 'etchwp-gutenberg')} value={alt ?? ''}
                            __next40pxDefaultSize __nextHasNoMarginBottom
                            help={__('Describe this image, or leave empty if decorative.', 'etchwp-gutenberg')}
                            onChange={value => {
                                if (!dynamic(value) && !/[<>]/.test(value)) {
                                    block.setAttributes({ attributes: { ...attributes.attributes, alt: value } });
                                }
                            }} />}
                </div>
            </PanelBody>
        </InspectorControls>}
    </>;
}
