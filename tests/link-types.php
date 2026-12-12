<?php
// Test-only mu-plugin for disposable local WordPress sites.
defined( 'ABSPATH' ) || exit;
if ( 'local' !== wp_get_environment_type() ) {
	return;
}
add_action( 'init', static function () {
	register_post_type( 'ec_trip', array(
		'label' => 'Trips', 'public' => true, 'show_in_rest' => false, 'rewrite' => array( 'slug' => 'trips' ),
	) );
	register_post_type( 'ec_location', array( 'label' => 'Locations', 'public' => true, 'show_in_rest' => true ) );
	register_post_type( 'ec_staff', array( 'label' => 'Staff records', 'public' => false ) );
} );
