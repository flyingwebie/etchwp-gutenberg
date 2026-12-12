<?php
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'local' !== wp_get_environment_type() || ! taxonomy_exists( 'person_group' ) ) {
	exit;
}
require __DIR__ . '/fixture-helpers.php';
$groups = array();
foreach ( array( 'Earlier Board', 'Advisors' ) as $label ) {
	$term = term_exists( $label, 'person_group' ) ?: wp_insert_term( $label, 'person_group' );
	$groups[] = (int) $term['term_id'];
}
foreach ( array( 'Kim', 'Ada', 'Sam', 'Ann', 'Bea', 'Cam', 'Drew', 'Erin', 'Fran', 'Gus', 'Hugo', 'Ian', 'Zoe' ) as $index => $name ) {
	$slug = 'ec-test-' . strtolower( $name );
	$person = get_page_by_path( $slug, OBJECT, 'person' );
	$id = wp_insert_post( array(
		'ID' => $person->ID ?? 0, 'post_name' => $slug, 'post_type' => 'person',
		'post_title' => $name, 'post_status' => 'publish', 'menu_order' => $index,
	) );
	wp_set_object_terms( $id, array( $groups[ $index < 3 ? 0 : 1 ] ), 'person_group' );
}
$loops = get_option( 'etch_loops', array() );
$loops['ec-earlier'] = array(
	'name' => 'Earlier Board', 'key' => 'ecEarlier', 'global' => true,
	'config' => array( 'type' => 'wp-query', 'args' => array(
		'post_type' => 'person', 'posts_per_page' => -1, 'order' => 'ASC', 'orderby' => 'menu_order',
		'tax_query' => array( array( 'taxonomy' => 'person_group', 'field' => 'slug', 'terms' => array( 'earlier-board' ) ) ),
	) ),
);
update_option( 'etch_loops', $loops );
$grid = ec_fixture_block( 'element', array( 'tag' => 'section', 'attributes' => array( 'class' => 'ec-grid' ) ), array(
	ec_fixture_block( 'loop', array( 'metadata' => array( 'name' => 'Earlier Board Loop' ), 'loopId' => 'ec-earlier', 'itemId' => 'item' ),
		array( ec_fixture_block( 'element', array( 'tag' => 'article' ), array( ec_fixture_text( 'h3', '{item.title}' ) ) ) ) ),
) );
echo ec_fixture_insert( 'Directory test', 'page', array( $grid, $grid ) ) . PHP_EOL;
