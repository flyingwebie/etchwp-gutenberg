<?php
// wp eval-file tests/formatted-text.php --user=1 on a disposable install.
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'local' !== wp_get_environment_type() ) {
	exit;
}
require __DIR__ . '/fixture-helpers.php';

$check = static function ( $ok, $message ) {
	if ( ! $ok ) {
		WP_CLI::error( $message );
	}
};
$ref = ec_fixture_insert( 'Heading', 'wp_block', array( ec_fixture_text( 'h1', '{props.title}' ) ) );
update_post_meta( $ref, 'etch_component_html_key', 'Heading' . $ref );
update_post_meta( $ref, 'etch_component_properties', array(
	array( 'key' => 'title', 'name' => 'Heading', 'type' => array( 'primitive' => 'string' ) ),
) );

$button = ec_fixture_insert( 'Button', 'wp_block', array( ec_fixture_text( 'button', '{props.title}' ) ) );
update_post_meta( $button, 'etch_component_html_key', 'Button' . $button );
update_post_meta( $button, 'etch_component_properties', get_post_meta( $ref, 'etch_component_properties', true ) );
$render = static function ( $nodes, $title = 'Title', $override_ref = null, $template = null ) use ( $ref ) {
	$ref = $template ?? $ref;
	$options = array( 'etchCanvasText' => array( 'ref' => $override_ref ?? $ref, 'fields' => array( 'title' => $nodes ) ) );
	$instance = ec_fixture_block( 'component', array(
		'ref' => $ref, 'options' => $options, 'attributes' => array( 'title' => $title ),
	) );
	return trim( do_blocks( serialize_block( $instance ) ) );
};
wp_set_current_user( 0 );
$bold = array( array( 'strong', array( 'Title' ) ) );
$check( '<h1><strong>Title</strong></h1>' === $render( $bold ), 'Formatting missing' );
$check( '<h1>Changed</h1>' === $render( $bold, 'Changed' ), 'Stale content overrode changed copy' );
$check( '<h1>Title</h1>' === $render( $bold, 'Title', $ref + 1 ), 'Wrong component accepted' );
$check( '<h1><a href="/news/">Title</a></h1>' === $render( array( array( 'a', array( 'Title' ), '/news/' ) ) ), 'Safe link lost' );
$check( '<h1>A<br>B</h1>' === $render( array( 'A', array( 'br' ), 'B' ), "A\nB" ), 'Line break lost' );
$check( '<button>Title</button>' === $render( array( array( 'a', array( 'Title' ), '/news/' ) ), 'Title', null, $button ), 'Link nested inside button' );
$check( '<button><strong>Title</strong></button>' === $render( $bold, 'Title', null, $button ), 'Lost safe button formatting' );
$check( '<h1><em>A &amp; B</em></h1>' === $render( array( array( 'em', array( 'A &amp; B' ) ) ), 'A &amp; B' ), 'Entities escaped twice' );
foreach ( array(
	array( array( 'a', array( 'Title' ), 'https://name@example.org/' ) ),
	array( array( 'a', array( 'Title' ), 'https://example.org/"' ) ),
	array( array( 'a', array( 'Title' ), '/{props.title}' ) ),
	array( array( 'a', array( 'Title' ), '/[gallery]' ) ),
	array( array( 'img', array( 'Title' ) ) ),
	array( array( 'strong', array( 'Title' ), 'style' ) ),
	array( array( 'a', array( 'Title' ), 'javascript:void(0)' ) ),
	array( array( 'a', array( 'Title' ), 'data:text/plain,sample' ) ),
	array( array( 'a', array( 'Title' ), '//example.org' ) ),
	array( array( 'a', array( array( 'a', array( 'Title' ), '/news/' ) ), '/other/' ) ),
	array( array( 'br', array( 'Title' ) ) ), array( null ), array( array() ),
) as $invalid ) {
	$check( '<h1>Title</h1>' === $render( $invalid ), 'Invalid tokens changed escaped output' );
}
$check( '<h1><em>&lt;test&gt;</em></h1>' === $render( array( array( 'em', array( '<test>' ) ) ), '<test>' ), 'Text was interpreted as HTML' );
WP_CLI::success( 'Verified guest output, server validation, escaping, component isolation and stale values.' );
