<?php
// wp eval-file tests/section-fixture.php --user=1 on a disposable install.
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'local' !== wp_get_environment_type() ) {
	exit;
}
require __DIR__ . '/fixture-helpers.php';

$header = ec_fixture_insert( 'SectionHead', 'wp_block', array(
	ec_fixture_block( 'element', array( 'tag' => 'header' ), array(
		ec_fixture_text( 'h2', '{props.title}' ),
	) ),
) );
update_post_meta( $header, 'etch_component_html_key', 'SectionHead' . $header );
update_post_meta( $header, 'etch_component_properties', array(
	array( 'key' => 'title', 'name' => 'Heading', 'type' => array( 'primitive' => 'string' ) ),
	array( 'key' => 'theme', 'name' => 'Theme (light or dark)', 'type' => array( 'primitive' => 'string' ), 'default' => 'light' ),
) );

$card = ec_fixture_insert( 'PersonCard', 'wp_block', array(
	ec_fixture_block( 'element', array( 'tag' => 'article', 'attributes' => array(
		'style' => 'min-height:180px;padding:24px;background:#e8f4f4;border-radius:12px',
	) ), array( ec_fixture_text( 'h3', '{props.name}' ), ec_fixture_text( 'p', '{props.layout}' ) ) ),
) );
update_post_meta( $card, 'etch_component_html_key', 'PersonCard' . $card );
update_post_meta( $card, 'etch_component_properties', array(
	array( 'key' => 'name', 'name' => 'Full Name', 'type' => array( 'primitive' => 'string' ) ),
	array( 'key' => 'role', 'name' => 'Role / Office', 'type' => array( 'primitive' => 'string' ) ),
	array( 'key' => 'bio', 'name' => 'Biography', 'type' => array( 'primitive' => 'string' ) ),
	array( 'key' => 'imageUrl', 'name' => 'Portrait URL', 'type' => array( 'primitive' => 'string' ) ),
	array( 'key' => 'imageAlt', 'name' => 'Portrait Alt', 'type' => array( 'primitive' => 'string' ) ),
	array( 'key' => 'layout', 'name' => 'Layout (vertical or horizontal)', 'type' => array( 'primitive' => 'string' ), 'default' => 'vertical' ),
) );
if ( ! term_exists( 'board', 'category' ) ) {
	wp_insert_term( 'Board', 'category' );
}
$board = get_term_by( 'slug', 'board', 'category' );
// One extra eligible record sits outside the three-card display limit.
wp_insert_post( array( 'post_title' => 'Morgan', 'post_status' => 'publish',
	'post_date' => '2005-01-01 10:00:00', 'post_category' => array( $board->term_id ) ) );
foreach ( array( 'Alex', 'Sam', 'Taylor' ) as $title ) {
	$person = ec_fixture_insert( $title, 'post', array() );
	wp_set_post_categories( $person, array( $board->term_id ) );
}
$loops = get_option( 'etch_loops', array() );
$loops['ec-people'] = array( 'name' => 'People', 'key' => 'ecPeople', 'global' => true,
	'config' => array( 'type' => 'wp-query', 'args' => array( 'post_type' => 'post', 'posts_per_page' => '$count ?? 3' ) ) );
$loops['ec-board'] = array( 'name' => 'Board', 'key' => 'ecBoard', 'global' => true,
	'config' => array( 'type' => 'wp-query', 'args' => array( 'post_type' => 'post', 'posts_per_page' => 3,
		'tax_query' => array( array( 'taxonomy' => 'category', 'field' => 'slug', 'terms' => array( 'board' ) ) ),
	) ) );
update_option( 'etch_loops', $loops );
$sections = array();
foreach ( array( 'Board', 'Experts' ) as $name ) {
	$head = ec_fixture_block( 'component', array( 'ref' => $header, 'metadata' => array( 'name' => 'SectionHead' ),
		'attributes' => array( 'title' => 'The ' . $name ) ) );
	$template = ec_fixture_block( 'component', array( 'ref' => $card, 'metadata' => array( 'name' => 'PersonCard' ),
		'attributes' => array( 'name' => '{item.title}', 'role' => '{item.metabox.person_role}', 'bio' => '{item.metabox.person_bio}',
			'imageUrl' => '{item.image.url}', 'imageAlt' => '{item.image.alt}', 'layout' => 'Board' === $name ? 'vertical' : 'horizontal' ) ) );
	$loop = ec_fixture_block( 'loop', array( 'metadata' => array( 'name' => $name . ' Loop' ),
		'loopId' => 'Board' === $name ? 'ec-board' : 'ec-people', 'itemId' => 'item' ), array( $template ) );
	$grid = ec_fixture_block( 'element', array( 'tag' => 'div', 'attributes' => array(
		'class' => 'ec-grid', 'style' => 'display:grid;grid-template-columns:repeat(3,1fr);gap:24px',
	) ), array( $loop ) );
	$sections[] = ec_fixture_block( 'element', array( 'tag' => 'section', 'attributes' => array( 'style' => 'padding:48px' ) ),
		array( $head, $grid ) );
}
$sections[] = ec_fixture_text( 'p', 'Unrelated text' );
echo ec_fixture_insert( 'People', 'page', $sections ) . PHP_EOL;
