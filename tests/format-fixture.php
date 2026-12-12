<?php
// wp eval-file tests/format-fixture.php --user=1 on a disposable install.
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'local' !== wp_get_environment_type() ) {
	exit;
}
require __DIR__ . '/fixture-helpers.php';
$ref = ec_fixture_insert( 'PageHead', 'wp_block', array(
	ec_fixture_block( 'element', array( 'tag' => 'header' ), array(
		ec_fixture_text( 'span', '{props.eyebrow}' ),
		ec_fixture_text( 'h1', '{props.title}' ),
		ec_fixture_text( 'p', '{props.lead}' ),
		ec_fixture_text( 'span', '{props.crumb}' ),
		ec_fixture_block( 'element', array( 'tag' => 'a', 'attributes' => array( 'href' => '{props.parentUrl}' ) ), array(
			ec_fixture_block( 'text', array( 'content' => '{props.parentLabel}' ) ),
		) ),
		ec_fixture_block( 'raw-html', array( 'content' => '{props.note}' ) ),
	) ),
) );
update_post_meta( $ref, 'etch_component_html_key', 'PageHead' . $ref );
$props = array();
foreach ( array(
	'eyebrow' => 'Eyebrow label', 'title' => 'Page title (H1)', 'lead' => 'Lead copy', 'crumb' => 'Current breadcrumb',
	'parentLabel' => 'Optional parent crumb label', 'parentUrl' => 'Optional parent crumb URL', 'note' => 'Note',
) as $key => $label ) {
	$props[] = array( 'key' => $key, 'name' => $label, 'type' => array( 'primitive' => 'string' ), 'default' => 'Default' );
}
update_post_meta( $ref, 'etch_component_properties', $props );
$values = array(
	'eyebrow' => 'People', 'title' => 'The people behind the project', 'lead' => 'A small board runs the project.',
	'crumb' => 'People', 'parentLabel' => 'About', 'parentUrl' => '/about/', 'note' => '<p>Welcome <em>back</em></p>',
);
echo ec_fixture_insert( 'Formatting checks', 'page', array(
	ec_fixture_block( 'component', array( 'ref' => $ref, 'metadata' => array( 'name' => 'PageHead' ),
		'options' => array( 'otherSetting' => 'kept' ), 'attributes' => $values ) ),
	ec_fixture_text( 'p', 'Unrelated content' ),
) ) . PHP_EOL;
