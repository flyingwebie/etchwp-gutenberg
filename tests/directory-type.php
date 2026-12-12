<?php
// Test-only mu-plugin for a disposable site.
if ( ! defined( 'ABSPATH' ) || 'local' !== wp_get_environment_type() ) {
	return;
}
add_action( 'init', static function () {
	register_post_type( 'person', array(
		'label' => 'People', 'public' => true, 'show_in_rest' => false, 'supports' => array( 'title', 'page-attributes' ),
	) );
	register_taxonomy( 'person_group', 'person', array(
		'label' => 'People Groups', 'public' => true, 'hierarchical' => true,
	) );
} );
