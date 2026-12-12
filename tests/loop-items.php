<?php
// wp eval-file tests/loop-items.php --user=1 on a disposable install.
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'local' !== wp_get_environment_type() ) {
	exit;
}
require __DIR__ . '/fixture-helpers.php';

$check = static function ( $ok, $message ) {
	if ( ! $ok ) {
		WP_CLI::error( $message );
	}
};
$slug = 'ec-list-' . wp_unique_id() . '-' . wp_rand();
$term = wp_insert_term( $slug, 'category' );
$ids  = array();
foreach ( range( 0, 13 ) as $index ) {
	$ids[] = wp_insert_post( array(
		'post_title'    => 'Member ' . $index . ' ' . $slug,
		'post_status'   => 0 === $index ? 'draft' : 'publish',
		'menu_order'    => $index,
		'post_category' => array( $term['term_id'] ),
	) );
}
$other = ec_fixture_insert( 'Elsewhere' . $slug, 'post', array() );
$page  = ec_fixture_insert( 'Members', 'page', array(
	ec_fixture_block( 'element', array(), array( ec_fixture_block( 'loop', array( 'loopId' => 'ec-members' ) ) ) ),
) );
$args  = array(
	'post_type' => 'post', 'posts_per_page' => 12, 'orderby' => 'menu_order', 'order' => 'ASC',
	'tax_query' => array( array( 'taxonomy' => 'category', 'field' => 'slug', 'terms' => array( $slug ) ) ),
);
// Change the registry in this test process only.
add_filter( 'pre_option_etch_loops', static function () use ( &$args ) {
	return array( 'ec-members' => array( 'config' => array( 'type' => 'wp-query', 'args' => $args ) ) );
} );
global $post;
$post    = get_post( $page );
$version = EtchCanvas\loop_sources()['ec-members']['version'];
$fetch   = static function ( $context, $number = 1, $method = 'GET', $view = 'entries', $params = array() ) use ( $version ) {
	$request = new WP_REST_Request( $method, '/etch-canvas/v1/loop-items' );
	$request->set_query_params( array(
		'contextId' => $context, 'loopId' => 'ec-members', 'version' => $version, 'page' => $number, 'view' => $view,
	) + $params );
	return rest_do_request( $request );
};
$first  = $fetch( $page )->get_data();
$second = $fetch( $page, 2 )->get_data();
$check( array_column( $first['items'], 'id' ) === array_slice( $ids, 1, 10 ) && $first['more'], 'Incorrect published items or order' );
$check( array_column( $second['items'], 'id' ) === array_slice( $ids, 11, 2 ) && ! $second['more'], 'Incorrect pagination or limit' );
$check( empty( $fetch( $page, 3 )->get_data()['items'] ), 'Leaked items beyond the display limit' );
$check( 409 === $fetch( $other )->get_status(), 'Wrong context accepted' );
$check( 404 === $fetch( $page, 1, 'POST' )->get_status(), 'Unexpected write route' );
$choices = static fn() => $fetch( $page, 1, 'GET', 'choices' )->get_data();
$check( $choices()['available'] && array_column( $choices()['items'], 'id' ) === array_slice( $ids, 1 ),
	'Eligible records after the display limit should be available for replacements' );
$check( 400 === $fetch( $page, 1, 'GET', 'other' )->get_status(), 'Unknown view accepted' );

$manual = static fn( $picks ) => ec_fixture_block( 'loop', array(
	'loopId'	 => 'ec-members',
	'loopParams' => array( '$ecSelection' => array( 'version' => $version, 'loop' => 'ec-members', 'ids' => $picks ) ),
) );
$render = static fn( $block ) => apply_filters( 'render_block_data', $block, $block, null );
$displayed = static fn( $block ) => array_column( json_decode( $render( $block )['attrs']['target'], true ), 'id' );
$selected = $manual( array( $ids[13], $ids[2] ) );
$check( $displayed( $selected ) === array( $ids[13], $ids[2] ), 'Incorrect manual order' );
$check( isset( EtchCanvas\saved_loop_ids( array( $selected ) )['ec-members'] ), 'Cannot edit saved selection' );
foreach ( array( array(), array( 0 ), array( 1.5 ), array( '4' ), array( $ids[1], $ids[1] ), array_slice( $ids, 1 ),
	array( $other ), array( $ids[0] ) ) as $bad ) {
	$check( $render( $manual( $bad ) ) === $manual( $bad ), 'Invalid or unavailable IDs changed the automatic query' );
}
$other_loop = $selected;
$other_loop['attrs']['loopParams']['$count'] = 1;
$check( $render( $other_loop ) === $other_loop && ! EtchCanvas\saved_loop_ids( array( $other_loop ) ), 'Other loop settings changed' );
$check( $displayed( $manual( array( $other, $ids[5], $ids[0] ) ) ) === array( $ids[5] ), 'Wrong group or draft exposed' );
// Only deliberate, verified exceptions may cross a group boundary.
$directory = static fn( $search ) => $fetch( $page, 1, 'GET', 'directory', array( 'search' => $search ) );
$row = $directory( 'Elsewhere' . $slug )->get_data()['items'][0];
$check( $row['id'] === $other && isset( $row['token'] ), 'Cannot browse other published entries' );
$check( ! isset( $directory( 'Member 1 ' . $slug )->get_data()['items'][0]['token'] ), 'In-group pick should keep its filter' );
$check( ! in_array( $ids[0], array_column( $directory( 'Member 0 ' . $slug )->get_data()['items'], 'id' ), true ), 'Draft in directory' );
$check( 400 === $fetch( $page, 1, 'GET', 'choices', array( 'include' => '0,1' ) )->get_status(), 'Malformed IDs were accepted' );
$mix = $manual( array( $ids[2], $other, $ids[4] ) );
$mix['attrs']['loopParams']['$ecSelection']['outside'] = array( 'p' . $other => $row['token'] );
$check( $displayed( $mix ) === array( $ids[2], $other, $ids[4] ), 'Outside record not included in order' );
$forged = $mix;
$forged['attrs']['loopParams']['$ecSelection']['outside'][ 'p' . $other ] = str_repeat( '0', 64 );
$check( $displayed( $forged ) === array( $ids[2], $ids[4] ), 'Invalid exception accepted' );
$post = get_post( $other );
$check( $displayed( $mix ) === array( $ids[2], $ids[4] ), 'Exception transferred to a different page' );
$post = get_post( $page );
wp_update_post( array( 'ID' => $other, 'post_password' => 'protected' ) );
$check( ! $directory( 'Elsewhere' . $slug )->get_data()['items'] && $displayed( $mix ) === array( $ids[2], $ids[4] ), 'Protected entry exposed' );
wp_update_post( array( 'ID' => $other, 'post_password' => '' ) );
$original = get_current_user_id();
wp_set_current_user( 0 );
$check( 401 === $directory( '' )->get_status(), 'Guest directory access' );
$check( $displayed( $mix ) === array( $ids[2], $other, $ids[4] ), 'Guest list lost approved selection' );
$check( $displayed( $selected ) === array( $ids[13], $ids[2] ), 'Guest rendering differs from the editor' );
$check( 401 === $fetch( $page, 1, 'GET', 'choices' )->get_status(), 'Guest choices exposed' );
wp_set_current_user( $original );
wp_set_post_categories( $ids[13], array() );
$check( $displayed( $selected ) === array( $ids[2] ), 'Removed group member still visible' );
wp_set_post_categories( $ids[13], array( $term['term_id'] ) );
$deny = static function ( $caps, $cap, $user_id, $args ) use ( $ids ) {
	return 'edit_post' === $cap && $ids[3] === ( $args[0] ?? 0 ) ? array( 'do_not_allow' ) : $caps;
};
add_filter( 'map_meta_cap', $deny, 10, 4 );
$check( array( 'available' => false ) === $choices(), 'Partial access should disable selection without exposing entries' );
$filtered = $fetch( $page )->get_data();
$check( count( $filtered['items'] ) === 9 && ! in_array( $ids[3], array_column( $filtered['items'], 'id' ), true ), 'Per-record permission ignored' );
remove_filter( 'map_meta_cap', $deny, 10 );
$denied = static function ( $caps, $cap, $user_id, $args ) use ( $other ) {
	return 'edit_post' === $cap && $other === ( $args[0] ?? 0 ) ? array( 'do_not_allow' ) : $caps;
};
add_filter( 'map_meta_cap', $denied, 10, 4 );
$check( ! $directory( 'Elsewhere' . $slug )->get_data()['items'], 'Hidden name in directory' );
$check( ! $fetch( $page, 1, 'GET', 'choices', array( 'include' => (string) $other ) )->get_data()['available'], 'Revoked record accepted' );
remove_filter( 'map_meta_cap', $denied, 10 );
$restrict = static fn( $caps, $cap ) => 'edit_others_posts' === $cap ? array( 'do_not_allow' ) : $caps;
add_filter( 'map_meta_cap', $restrict, 10, 2 );
$check( 403 === $directory( '' )->get_status() && ! isset( $choices()['published'] ), 'Restricted editor can browse all' );
remove_filter( 'map_meta_cap', $restrict, 10 );
$args['order'] = 'DESC';
$check( $render( $selected ) === $selected, 'Custom order survived a preset change' );
$check( 409 === $fetch( $page )->get_status(), 'Stale query accepted' );
$args['posts_per_page'] = '$count ?? 3';
$check( ! EtchCanvas\loop_sources(), 'Parameterized group was treated as fixed' );
wp_set_current_user( 0 );
$check( 401 === $fetch( $page )->get_status(), 'Guest access accepted' );
WP_CLI::success( 'Verified automatic and custom lists, order, pagination, limits, group changes, guest rendering, access and stale presets.' );
