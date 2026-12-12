<?php
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'local' !== wp_get_environment_type() ) {
	exit;
}
require __DIR__ . '/fixture-helpers.php';

$acf = function_exists( 'update_field' );
$mb  = function_exists( 'rwmb_set_meta' );
$template = array(
	ec_fixture_text( 'h2', '{props.heading}' ),
	ec_fixture_block( 'loop', array( 'target' => 'props.stops', 'itemId' => 'stop' ), array( ec_fixture_text( 'p', '{stop.name}' ) ) ),
);
if ( ! $mb ) {
	array_pop( $template );
}
$ref = ec_fixture_insert( 'Linked card', 'wp_block', $template );
update_post_meta( $ref, 'etch_component_html_key', 'LinkedCard' . $ref );
update_post_meta( $ref, 'etch_component_properties', array(
	array( 'key' => 'heading', 'name' => 'Card heading', 'type' => array( 'primitive' => 'string' ) ),
	array( 'key' => 'stops', 'name' => 'Stops', 'type' => array( 'primitive' => 'array', 'specialized' => 'repeater' ),
		'properties' => array( array( 'key' => 'name', 'name' => 'Stop name', 'type' => array( 'primitive' => 'string' ) ) ) ),
) );
$loops = get_option( 'etch_loops', array() );
$loops['ec-links'] = array( 'name' => 'Linked posts', 'key' => 'ecLinks', 'global' => true,
	'config' => array( 'type' => 'wp-query', 'args' => array( 'post_type' => 'post', 'relationship' => array( 'id' => '$rel_field', 'from' => '$from_id' ) ) ) );
update_option( 'etch_loops', $loops );
$blocks = array(
	ec_fixture_block( 'component', array( 'ref' => $ref, 'attributes' => array( 'heading' => $acf ? '{this.acf.ec_heading}' : 'Trip', 'stops' => $mb ? '{this.metabox.ec_stops}' : '{[]}' ) ) ),
	ec_fixture_text( 'p', '{this.acf.ec_details.place}' ),
	ec_fixture_text( 'p', '{this.metabox.ec_contact.person}' ),
	ec_fixture_text( 'p', '{this.metabox.ec_banner}' ),
	ec_fixture_block( 'raw-html', array( 'content' => '{this.metabox.ec_body}' ) ),
	ec_fixture_block( 'loop', array( 'target' => 'this.metabox.ec_stops', 'itemId' => 'place' ), array( ec_fixture_text( 'p', '{place.name}' ) ) ),
	ec_fixture_block( 'loop', array( 'target' => 'this.acf.ec_related', 'itemId' => 'article' ), array( ec_fixture_text( 'p', '{article.title}' ) ) ),
	ec_fixture_block( 'loop', array( 'loopId' => 'ec-links', 'loopParams' => array( '$rel_field' => "'ec_links'", '$from_id' => 'this.id' ), 'itemId' => 'linked' ), array( ec_fixture_text( 'p', '{linked.title}' ) ) ),
	ec_fixture_block( 'loop', array( 'target' => 'this.acf.ec_visits', 'itemId' => 'visit' ), array( ec_fixture_text( 'p', '{visit.city}' ) ) ),
);
if ( ! $acf || ! acf_get_field_type( 'repeater' ) ) {
	unset( $blocks[8] );
}
if ( ! $mb ) {
	unset( $blocks[2], $blocks[3], $blocks[4], $blocks[5], $blocks[7] );
}
if ( ! $acf ) {
	unset( $blocks[1], $blocks[6] );
}
$page = ec_fixture_insert( 'Custom fields test', 'page', array_values( $blocks ) );
$post = ec_fixture_insert( 'Linked story ' . $page, 'post', array() );
ec_fixture_insert( 'Extra story ' . $page, 'post', array() );
if ( $acf ) {
	update_field( 'field_ec_heading', 'West coast', $page );
	update_field( 'field_ec_details', array( 'place' => 'Clare', 'count' => 7 ), $page );
	update_field( 'field_ec_related', array( $post ), $page );
	if ( acf_get_field_type( 'repeater' ) ) {
		update_field( 'field_ec_visits', array( array( 'city' => 'London', 'spots' => array( array( 'spot' => 'Bank' ) ) ) ), $page );
		update_field( 'field_ec_sections', array( array( 'acf_fc_layout' => 'intro', 'intro_title' => 'Start' ) ), $page );
	}
}
if ( $mb ) {
	rwmb_set_meta( $page, 'ec_banner', 'Welcome' );
	rwmb_set_meta( $page, 'ec_body', '<p>Take <strong>care</strong></p>' );
	rwmb_set_meta( $page, 'ec_contact', array( 'person' => 'Chris', 'phone' => '01234' ) );
	rwmb_set_meta( $page, 'ec_stops', array( array( 'name' => 'Dublin', 'notes' => array( array( 'note' => 'Train' ) ) ), array( 'name' => 'Cork' ) ) );
	rwmb_set_meta( $page, 'ec_codes', array( 'A1', 'B2' ) );
	MB_Relationships_API::add( $page, $post, 'ec_links' );
}
echo $page . PHP_EOL;
