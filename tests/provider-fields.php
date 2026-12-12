<?php
// Test-only mu-plugin for disposable local WordPress sites.
defined( 'ABSPATH' ) || exit;
if ( 'local' !== wp_get_environment_type() ) {
	return;
}

add_action( 'acf/init', function () {
	$fields = array(
		array( 'key' => 'field_ec_heading', 'name' => 'ec_heading', 'label' => 'ACF heading', 'type' => 'text', 'maxlength' => 40 ),
		array( 'key' => 'field_ec_details', 'name' => 'ec_details', 'label' => 'Details', 'type' => 'group', 'sub_fields' => array(
			array( 'key' => 'field_ec_place', 'name' => 'place', 'label' => 'Place', 'type' => 'text' ),
			array( 'key' => 'field_ec_count', 'name' => 'count', 'label' => 'Count', 'type' => 'number' ),
		) ),
		array( 'key' => 'field_ec_related', 'name' => 'ec_related', 'label' => 'Recommended posts', 'type' => 'relationship', 'post_type' => array( 'post' ),
			'bidirectional' => 1, 'bidirectional_target' => array( 'field_ec_return' ) ),
		array( 'key' => 'field_ec_readonly', 'name' => 'ec_readonly', 'label' => 'Fixed', 'type' => 'text', 'readonly' => true ),
		array( 'key' => 'field_ec_toggle', 'name' => 'ec_toggle', 'label' => 'Show subtitle', 'type' => 'true_false' ),
		array( 'key' => 'field_ec_subtitle', 'name' => 'ec_subtitle', 'label' => 'Subtitle', 'type' => 'text',
			'conditional_logic' => array( array( array( 'field' => 'field_ec_toggle', 'operator' => '==', 'value' => '1' ) ) ),
		),
	);
	if ( acf_get_field_type( 'repeater' ) ) {
		$fields[] = array( 'key' => 'field_ec_visits', 'name' => 'ec_visits', 'type' => 'repeater', 'label' => 'Visits', 'sub_fields' => array(
			array( 'key' => 'field_ec_city', 'name' => 'city', 'label' => 'City', 'type' => 'text' ),
			array( 'key' => 'field_ec_spots', 'name' => 'spots', 'label' => 'Spots', 'type' => 'repeater', 'sub_fields' => array(
				array( 'key' => 'field_ec_spot', 'name' => 'spot', 'type' => 'text', 'label' => 'Spot' ),
			) ),
		) );
		$fields[] = array( 'key' => 'field_ec_sections', 'name' => 'ec_sections', 'label' => 'Sections', 'type' => 'flexible_content',
			'layouts' => array( 'layout_ec_intro' => array( 'key' => 'layout_ec_intro', 'name' => 'intro', 'label' => 'Intro', 'display' => 'block', 'sub_fields' => array(
				array( 'key' => 'field_ec_intro', 'name' => 'intro_title', 'label' => 'Intro title', 'type' => 'text' ),
			) ) ) );
	}
	acf_add_local_field_group( array( 'key' => 'group_ec_test', 'title' => 'Itinerary', 'fields' => $fields,
		'location' => array( array( array( 'param' => 'post_type', 'operator' => '==', 'value' => 'page' ) ) ),
	) );
	acf_add_local_field_group( array( 'key' => 'group_ec_inverse', 'title' => 'References',
		'fields' => array( array( 'key' => 'field_ec_return', 'name' => 'ec_return', 'label' => 'Referenced by', 'type' => 'relationship', 'post_type' => array( 'page' ) ) ),
		'location' => array( array( array( 'param' => 'post_type', 'operator' => '==', 'value' => 'post' ) ) ),
	) );
} );

add_filter( 'rwmb_meta_boxes', function ( $boxes ) {
	$boxes[] = array( 'id' => 'person-details', 'title' => 'Person Details', 'post_types' => array( 'post' ), 'fields' => array(
		array( 'id' => 'person_role', 'name' => 'Role or Office', 'type' => 'text' ),
		array( 'id' => 'person_bio', 'name' => 'Short Biography', 'type' => 'textarea' ),
		array( 'id' => 'person_quote', 'name' => 'Featured Quote', 'type' => 'text' ),
	) );
	$boxes[] = array( 'id' => 'ec-trip', 'title' => 'Trip info', 'post_types' => array( 'page' ), 'fields' => array(
		array( 'id' => 'ec_banner', 'name' => 'Banner', 'type' => 'text' ),
		array( 'id' => 'ec_disabled', 'name' => 'Disabled field', 'type' => 'text', 'disabled' => true ),
		array( 'id' => 'ec_body', 'name' => 'Body copy', 'type' => 'textarea' ),
		array( 'id' => 'ec_contact', 'name' => 'Contact', 'type' => 'group', 'fields' => array(
			array( 'id' => 'person', 'name' => 'Person', 'type' => 'text' ),
			array( 'id' => 'phone', 'name' => 'Phone', 'type' => 'text' ),
		) ),
		array( 'id' => 'ec_stops', 'name' => 'Destinations', 'type' => 'group', 'clone' => true, 'sort_clone' => true, 'fields' => array(
			array( 'id' => 'name', 'name' => 'Stop name', 'type' => 'text' ),
			array( 'id' => 'notes', 'name' => 'Notes', 'type' => 'group', 'clone' => true, 'fields' => array(
				array( 'id' => 'note', 'name' => 'Note', 'type' => 'text' ),
			) ),
		) ),
		array( 'id' => 'ec_codes', 'name' => 'Codes', 'type' => 'text', 'clone' => true, 'clone_as_multiple' => true ),
	) );
	return $boxes;
} );
add_action( 'mb_relationships_init', function () {
	MB_Relationships_API::register( array( 'id' => 'ec_links', 'from' => 'page', 'to' => 'post' ) );
} );
