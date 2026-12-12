<?php
// wp eval-file tests/fixture.php --user=<administrator> on a disposable install.
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'local' !== wp_get_environment_type() ) {
	exit;
}

function ec_fixture_block( $name, $attributes, $children = array() ) {
	return array(
		'blockName'    => 'etch/' . $name,
		'attrs'        => $attributes,
		'innerBlocks'  => $children,
		'innerHTML'    => '',
		'innerContent' => array_fill( 0, count( $children ), null ),
	);
}

function ec_fixture_text( $tag, $text ) {
	return ec_fixture_block( 'element', array( 'tag' => $tag ), array(
		ec_fixture_block( 'text', array( 'content' => $text ) ),
	) );
}

function ec_fixture_insert( $title, $type, $blocks ) {
	return wp_insert_post( wp_slash( array(
		'post_title'   => $title,
		'post_type'    => $type,
		'post_status'  => 'publish',
		'post_content' => serialize_blocks( $blocks ),
	) ) );
}

