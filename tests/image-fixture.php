<?php
// wp eval-file tests/image-fixture.php --user=1 on a disposable install.
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'local' !== wp_get_environment_type() ) {
	exit;
}
require __DIR__ . '/fixture-helpers.php';
$make_image = static function ( $file, $name, $alt ) {
	$upload = wp_upload_bits( $name . '.png', null, file_get_contents( ABSPATH . WPINC . '/images/' . $file ) );
	$id = wp_insert_attachment( array(
		'post_title' => $name, 'post_status' => 'inherit', 'post_mime_type' => 'image/png',
	), $upload['file'] );
	wp_update_attachment_metadata( $id, wp_generate_attachment_metadata( $id, $upload['file'] ) );
	update_post_meta( $id, '_wp_attachment_image_alt', $alt );
	return array( wp_get_attachment_url( $id ), (string) $id );
};
list( $first, $first_id ) = $make_image( 'w-logo-blue.png', 'First badge', 'Blue badge' );
list( $second ) = $make_image( 'w-logo-blue-white-bg.png', 'Replacement badge', 'Blue and white badge' );
$banner = ec_fixture_insert( 'Photo banner', 'wp_block', array(
	ec_fixture_block( 'element', array( 'tag' => 'section', 'attributes' => array( 'class' => 'ec-example-wrap' ) ), array(
		ec_fixture_block( 'element', array( 'tag' => 'div', 'attributes' => array( 'class' => 'ec-example-banner' ) ), array(
			ec_fixture_block( 'element', array( 'tag' => 'img', 'attributes' => array(
				'src' => '{props.imageUrl}', 'alt' => '{props.imageAlt}', 'loading' => 'lazy',
			) ) ),
			ec_fixture_block( 'element', array( 'tag' => 'div', 'attributes' => array( 'class' => 'ec-example-copy' ) ), array(
				ec_fixture_text( 'h2', '{props.title}' ),
				ec_fixture_text( 'p', '{props.body}' ),
				ec_fixture_block( 'element', array( 'tag' => 'a', 'attributes' => array( 'href' => '{props.buttonUrl}' ) ), array(
					ec_fixture_block( 'text', array( 'content' => '{props.buttonLabel}' ) ),
				) ),
			) ),
		) ),
	) ),
) );
update_post_meta( $banner, 'etch_component_html_key', 'PhotoBanner' . $banner );
$props = array();
foreach ( array( 'title' => 'Heading', 'body' => 'Supporting Copy', 'buttonLabel' => 'Button Label', 'buttonUrl' => 'Button URL',
	'imageUrl' => 'Background Image URL', 'imageAlt' => 'Background Image Alt' ) as $key => $label ) {
	$props[] = array( 'key' => $key, 'name' => $label, 'type' => array( 'primitive' => 'string' ) );
}
update_post_meta( $banner, 'etch_component_properties', $props );
$values = array( 'title' => 'Questions for the board?', 'body' => 'Write to the team for press, partnership or governance enquiries.',
	'buttonLabel' => 'Contact us', 'buttonUrl' => '/contact/', 'imageUrl' => $first, 'imageAlt' => 'Original landscape' );
echo ec_fixture_insert( 'Image checks', 'page', array(
	ec_fixture_block( 'element', array( 'tag' => 'figure', 'attributes' => array( 'class' => 'ec-example-story' ) ), array(
		ec_fixture_block( 'element', array( 'tag' => 'img', 'attributes' => array(
			'src' => $first, 'alt' => 'Original portrait', 'loading' => 'lazy', 'class' => 'ec-example-photo',
		) ) ),
	) ),
	ec_fixture_block( 'component', array( 'ref' => $banner, 'metadata' => array( 'name' => 'Photo banner' ), 'attributes' => $values ) ),
	ec_fixture_block( 'component', array( 'ref' => $banner, 'attributes' => array_merge( $values,
		array( 'title' => 'Explore our work', 'buttonLabel' => 'Choose a project', 'imageUrl' => $second ) ) ) ),
	ec_fixture_block( 'element', array( 'tag' => 'img', 'attributes' => array( 'src' => '{this.image.url}', 'alt' => '{this.image.alt}' ) ) ),
	ec_fixture_block( 'dynamic-image', array( 'attributes' => array(
		'mediaId' => $first_id, 'class' => 'ec-media-photo', 'useSrcSet' => 'true',
	) ) ),
) ) . PHP_EOL;
