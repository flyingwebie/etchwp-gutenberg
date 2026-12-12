<?php
// wp eval-file tests/fixture.php --user=<administrator> on a disposable install.
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'local' !== wp_get_environment_type() ) {
	exit;
}

require __DIR__ . '/fixture-helpers.php';
$ref = ec_fixture_insert( 'Trip card', 'wp_block', array(
	ec_fixture_block( 'element', array( 'tag' => 'article' ), array(
		ec_fixture_text( 'h2', '{props.title}' ),
		ec_fixture_block( 'raw-html', array( 'content' => '{props.description}' ) ),
		ec_fixture_text( 'p', '{props.info.location}' ),
		ec_fixture_block( 'loop', array( 'target' => 'props.stops', 'itemId' => 'stop' ), array(
			ec_fixture_text( 'p', '{stop.name}' ),
		) ),
	) ),
) );
update_post_meta( $ref, 'etch_component_html_key', 'TripCard' . $ref );
$string = array( 'primitive' => 'string' );
update_post_meta( $ref, 'etch_component_properties', array(
	array( 'key' => 'title', 'name' => 'Trip title', 'type' => $string, 'default' => 'Default trip' ),
	array( 'key' => 'description', 'name' => 'Description', 'type' => $string, 'default' => '<p>Travel <strong>light</strong></p>' ),
	array( 'key' => 'info', 'name' => 'Trip details', 'type' => array( 'primitive' => 'object', 'specialized' => 'group' ),
		'properties' => array( array( 'key' => 'location', 'name' => 'Location', 'type' => $string, 'default' => 'West' ) ) ),
	array( 'key' => 'stops', 'name' => 'Stops', 'type' => array( 'primitive' => 'array', 'specialized' => 'repeater' ),
		'properties' => array( array( 'key' => 'name', 'name' => 'Stop name', 'type' => $string ) ) ),
) );
$loops = get_option( 'etch_loops', array() );
$loops['ec-shared'] = array( 'name' => 'Shared cities', 'key' => 'ecShared', 'global' => true,
	'config' => array( 'type' => 'json', 'data' => array( array( 'name' => 'Madrid' ) ) ) );
$loops['ec-posts'] = array( 'name' => 'Recent articles', 'key' => 'ecPosts', 'global' => true,
	'config' => array( 'type' => 'wp-query', 'args' => array( 'post_type' => 'post', 'posts_per_page' => '$count ?? 3' ) ) );
update_option( 'etch_loops', $loops );
$page = ec_fixture_insert( 'Canvas test', 'page', array(
	ec_fixture_block( 'component', array( 'ref' => $ref, 'attributes' => array(
		'title' => 'Coastal walk', 'info' => '{{"location":"Dublin","keep":42}}', 'stops' => '{[{"name":"Cork"},{"name":"Galway"}]}',
	) ) ),
	ec_fixture_block( 'component', array( 'ref' => $ref, 'attributes' => array( 'title' => 'Mountain walk' ) ) ),
	ec_fixture_block( 'raw-html', array( 'content' => '<p class="lead text--xl">Bring <em>boots</em> <a href="/notes" class="btn--primary">Notes</a></p><p>Second paragraph</p>' ) ),
	ec_fixture_block( 'loop', array( 'target' => '[{"name":"One","other":{"keep":42}},{"name":"Two"}]', 'itemId' => 'city' ), array(
		ec_fixture_text( 'p', '{city.name}' ),
	) ),
	ec_fixture_block( 'loop', array( 'loopId' => 'ec-shared', 'itemId' => 'city' ), array(
		ec_fixture_text( 'p', '{city.name}' ),
	) ),
	ec_fixture_block( 'loop', array( 'loopId' => 'ec-posts', 'itemId' => 'article' ), array(
		ec_fixture_text( 'p', '{article.title}' ),
	) ),
	ec_fixture_block( 'raw-html', array( 'content' => '<p>{this.title}</p>' ) ),
	ec_fixture_block( 'raw-html', array( 'content' => '<div>Original widget</div>', 'unsafe' => 'true' ) ),
) );
echo $page . PHP_EOL;
