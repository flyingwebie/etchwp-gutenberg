<?php
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'local' !== wp_get_environment_type() ) {
	exit;
}
require __DIR__ . '/fixture-helpers.php';
$ref = ec_fixture_insert( 'Trip overview', 'wp_block', array(
	ec_fixture_block( 'element', array( 'tag' => 'article' ), array(
		ec_fixture_text( 'h2', '{props.title}' ),
		ec_fixture_block( 'element', array( 'tag' => 'a', 'attributes' => array( 'href' => '{props.buttonLink}', 'rel' => 'nofollow sponsored', 'class' => 'btn--primary' ) ), array(
			ec_fixture_block( 'text', array( 'content' => '{props.label}' ) ),
		) ),
		ec_fixture_block( 'element', array( 'tag' => 'a', 'attributes' => array( 'href' => '{props.guide}', 'target' => '{props.guideTarget}' ) ), array(
			ec_fixture_block( 'text', array( 'content' => 'Guide' ) ),
		) ),
	) ),
) );
update_post_meta( $ref, 'etch_component_html_key', 'TripOverview' . $ref );
$string = array( 'primitive' => 'string' );
update_post_meta( $ref, 'etch_component_properties', array(
	array( 'key' => 'title', 'name' => 'Title', 'type' => $string, 'default' => 'The coast road' ),
	array( 'key' => 'label', 'name' => 'Button label', 'type' => $string, 'default' => 'View itinerary' ),
	array( 'key' => 'buttonLink', 'name' => 'Button link', 'type' => array( 'primitive' => 'string', 'specialized' => 'url' ), 'default' => '/ireland/coast-road/itinerary' ),
	array( 'key' => 'guide', 'name' => 'Guide link', 'type' => $string, 'default' => '/explore' ),
	array( 'key' => 'guideTarget', 'name' => 'Guide target', 'type' => $string, 'default' => '_self' ),
) );
$button = ec_fixture_insert( 'Booking button', 'wp_block', array(
	ec_fixture_block( 'element', array( 'tag' => 'a', 'attributes' => array( 'href' => '{props.destination}', 'target' => '_blank' ) ), array(
		ec_fixture_block( 'text', array( 'content' => 'Reservations' ) ),
	) ),
) );
update_post_meta( $button, 'etch_component_html_key', 'BookingButton' . $button );
update_post_meta( $button, 'etch_component_properties', array(
	array( 'key' => 'destination', 'name' => 'Destination', 'type' => $string, 'default' => '/index/' ),
) );
$wrapper = ec_fixture_insert( 'Reservation panel', 'wp_block', array(
	ec_fixture_block( 'element', array( 'tag' => 'article' ), array(
		ec_fixture_block( 'component', array( 'ref' => $button, 'attributes' => array( 'destination' => '{props.reservation}' ) ) ),
	) ),
) );
update_post_meta( $wrapper, 'etch_component_html_key', 'ReservationPanel' . $wrapper );
update_post_meta( $wrapper, 'etch_component_properties', array(
	array( 'key' => 'reservation', 'name' => 'Book now', 'type' => $string, 'default' => '/reservations/' ),
) );
$page = ec_fixture_insert( 'West of Ireland', 'page', array(
	ec_fixture_block( 'component', array( 'ref' => $ref, 'metadata' => array( 'name' => 'Trip overview' ) ) ),
	ec_fixture_block( 'component', array( 'ref' => $ref, 'attributes' => array( 'label' => 'Second button' ) ) ),
	ec_fixture_block( 'component', array( 'ref' => $wrapper ) ),
) );
foreach ( array( 'page', 'post', 'ec_trip', 'ec_location', 'ec_staff' ) as $type ) {
	ec_fixture_insert( "Coast road $page $type", $type, array() );
}
wp_insert_post( array( 'post_title' => "Coast road $page private", 'post_status' => 'private', 'post_type' => 'ec_trip' ) );
wp_insert_post( array( 'post_title' => "Coast road $page draft", 'post_status' => 'draft', 'post_type' => 'ec_trip' ) );
for ( $i = 1; $i <= 11; $i++ ) {
	ec_fixture_insert( "Route $page stop $i", 'ec_location', array() );
}
echo $page . PHP_EOL;
