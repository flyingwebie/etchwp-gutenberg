<?php
namespace EtchCanvas;

defined( 'ABSPATH' ) || exit;

// Only send labels for direct references on this page. The field registry
// provides these without reading any individual record.
function loop_field_labels( string $type, array $references ): array {
	$labels = array();
	$add    = static function ( $provider, $group, $fields ) use ( &$labels, $references ) {
		$mb = 'metabox' === $provider;
		foreach ( $fields as $field ) {
			$key  = $field[ $mb ? 'id' : 'name' ] ?? '';
			$name = $field[ $mb ? 'name' : 'label' ] ?? '';
			if ( ! isset( $references[ $provider ][ $key ] ) || ! is_string( $name ) || ! $name ||
				in_array( $field['type'] ?? '', array( 'password', 'hidden', 'message', 'tab', 'heading' ), true ) ) {
				continue;
			}
			$path     = $provider . '.' . $key;
			$location = array_values( array_filter( array( wp_strip_all_tags( $group ), wp_strip_all_tags( $name ) ) ) );
			// A repeated key in different panels is ambiguous without the record.
			$labels[ $path ] = isset( $labels[ $path ] ) && $labels[ $path ] !== $location ? array() : $location;
		}
	};
	if ( isset( $references['metabox'] ) && function_exists( 'rwmb_get_registry' ) ) {
		foreach ( rwmb_get_registry( 'meta_box' )->get_by( array( 'object_type' => 'post' ) ) as $box ) {
			if ( in_array( $type, (array) $box->post_types, true ) ) {
				$add( 'metabox', $box->title, $box->fields );
			}
		}
	}
	if ( isset( $references['acf'] ) && function_exists( 'acf_get_field_groups' ) && function_exists( 'acf_get_fields' ) ) {
		foreach ( acf_get_field_groups( array( 'post_type' => $type ) ) as $group ) {
			$add( 'acf', $group['title'], acf_get_fields( $group ) ?: array() );
		}
	}
	return array_filter( $labels );
}

// Only support fixed queries that can be reproduced without evaluating
// expressions or accepting post types, filters or ordering from the browser.
function fixed_loop( $loop, bool $editing = true ): ?array {
	$config = $loop['config'] ?? array();
	$args   = $config['args'] ?? null;
	if ( 'wp-query' !== ( $config['type'] ?? null ) || ! is_array( $args ) ||
		array_diff( array_keys( $args ), array( 'post_type', 'posts_per_page', 'orderby', 'order', 'tax_query' ) ) ||
		! is_string( $args['post_type'] ?? null ) || ! is_array( $args['tax_query'] ?? null ) ||
		1 !== count( $args['tax_query'] ) ||
		! in_array( $args['orderby'] ?? 'date', array( 'date', 'ID', 'menu_order', 'title', 'name', 'modified' ), true ) ||
		! in_array( $args['order'] ?? 'DESC', array( 'ASC', 'DESC', 'asc', 'desc' ), true ) ) {
		return null;
	}
	$limit = filter_var( $args['posts_per_page'] ?? get_option( 'posts_per_page' ), FILTER_VALIDATE_INT );
	if ( -1 !== $limit && $limit < 1 ) {
		return null;
	}
	$filter = $args['tax_query'][0] ?? null;
	if ( ! is_array( $filter ) || ! is_string( $filter['taxonomy'] ?? null ) ||
		array_diff( array_keys( $filter ), array( 'taxonomy', 'field', 'operator', 'include_children', 'terms' ) ) ||
		'slug' !== ( $filter['field'] ?? null ) || 'IN' !== ( $filter['operator'] ?? 'IN' ) ||
		true !== ( $filter['include_children'] ?? true ) || ! is_array( $filter['terms'] ?? null ) ||
		1 !== count( $filter['terms'] ) || ! is_string( $filter['terms'][0] ?? null ) ) {
		return null;
	}
	$type = get_post_type_object( $args['post_type'] );
	$tax  = get_taxonomy( $filter['taxonomy'] );
	if ( ! $type || ! $type->show_ui || ( $editing && ! current_user_can( $type->cap->edit_posts ) ) ||
		! $tax || ! $tax->show_ui || ! is_object_in_taxonomy( $type->name, $tax->name ) ) {
		return null;
	}
	$term = get_term_by( 'slug', $filter['terms'][0], $tax->name );
	if ( ! $term || $term->slug !== $filter['terms'][0] ) {
		return null;
	}
	$args['posts_per_page'] = $limit;
	return array(
		'type'     => $type->name,
		'label'    => $type->labels->name,
		'group'    => $term->name,
		'limit'    => $limit,
		'image'    => $type->labels->featured_image,
		'version'  => hash( 'sha256', wp_json_encode( array( $args, $term->term_id, $term->name ) ) ),
		'args'     => $args,
	);
}

function saved_loop_ids( array $blocks ): array {
	$ids = array();
	foreach ( $blocks as $block ) {
		$attrs = $block['attrs'] ?? array();
		if ( 'etch/loop' === $block['blockName'] && is_string( $attrs['loopId'] ?? null ) &&
			( empty( $attrs['loopParams'] ) || is_selection( $attrs['loopParams'] ) ) && empty( $attrs['target'] ) ) {
			$ids[ $attrs['loopId'] ] = true;
		}
		if ( ! empty( $block['innerBlocks'] ) ) {
			$ids += saved_loop_ids( $block['innerBlocks'] );
		}
	}
	return $ids;
}

// Etch retains native loopParams through builder saves, but drops custom
// metadata. Leave the loop ID and shared preset untouched.
function is_selection( $params ): bool {
	return is_array( $params ) && 1 === count( $params ) && is_array( $params['$ecSelection'] ?? null );
}

function selection_ids( array $choice, array $source, string $id ): ?array {
	$ids = $choice['ids'] ?? null;
	if ( ( $choice['loop'] ?? null ) !== $id || ( $choice['version'] ?? null ) !== $source['version'] ||
		! is_array( $ids ) || ! array_is_list( $ids ) || ! $ids || count( $ids ) > 100 ||
		( $source['limit'] > 0 && count( $ids ) > $source['limit'] ) ) {
		return null;
	}
	$seen = array();
	foreach ( $ids as $key ) {
		if ( ! is_int( $key ) || $key < 1 || isset( $seen[ $key ] ) ) {
			return null;
		}
		$seen[ $key ] = true;
	}
	return $ids;
}

// Only change the render-time copy. Keep the preset's post type, taxonomy
// and maximum. Dynamic values are resolved afresh, never saved to the page.
function render_selection( array $block ): array {
	$attrs = $block['attrs'] ?? array();
	$id    = $attrs['loopId'] ?? null;
	if ( 'etch/loop' !== ( $block['blockName'] ?? '' ) || ! is_string( $id ) ||
		! empty( $attrs['target'] ) || ! is_selection( $attrs['loopParams'] ?? null ) ||
		! trait_exists( \Etch\Traits\DynamicData::class ) ) {
		return $block;
	}
	$source = fixed_loop( get_option( 'etch_loops', array() )[ $id ] ?? null, false );
	$ids    = $source ? selection_ids( $attrs['loopParams']['$ecSelection'], $source, $id ) : null;
	if ( ! $ids ) {
		return $block;
	}
	$query = new \WP_Query( array_merge( $source['args'], array(
		'post__in'            => $ids,
		'orderby'             => 'post__in',
		'post_status'         => 'publish',
		'ignore_sticky_posts' => true,
		'no_found_rows'       => true,
	) ) );
	$resolver = new class() {
		use \Etch\Traits\DynamicData { get_dynamic_data as public data; }
	};
	$rows = array();
	foreach ( $query->posts as $post ) {
		if ( 'publish' === $post->post_status && $source['type'] === $post->post_type && in_array( $post->ID, $ids, true ) ) {
			$rows[ $post->ID ] = $resolver->data( $post );
		}
	}
	$ordered = array_values( array_filter( array_map( static fn( $key ) => $rows[ $key ] ?? null, $ids ) ) );
	$json    = $ordered ? wp_json_encode( $ordered ) : false;
	if ( $json ) {
		unset( $block['attrs']['loopId'], $block['attrs']['loopParams'] );
		$block['attrs']['target'] = $json;
	}
	return $block;
}
add_filter( 'render_block_data', __NAMESPACE__ . '\\render_selection' );

function loop_sources(): array {
	$content = get_post()->post_content ?? '';
	if ( ! has_block( 'etch/loop', $content ) ) {
		return array();
	}
	$links      = array();
	$labels     = array();
	$references = array();
	preg_match_all( '/\{[\w-]+\.(acf|metabox)\.([\w-]+)(?:\.[\w-]+)*\}/', $content, $matches, PREG_SET_ORDER );
	foreach ( $matches as $match ) {
		$references[ $match[1] ][ $match[2] ] = true;
	}
	$loops = (array) get_option( 'etch_loops', array() );
	foreach ( saved_loop_ids( parse_blocks( $content ) ) as $id => $_ ) {
		$source = fixed_loop( $loops[ $id ] ?? null );
		if ( $source ) {
			unset( $source['args'] );
			$type              = $source['type'];
			$labels[ $type ] ??= loop_field_labels( $type, $references );
			$source['fields']  = $labels[ $type ];
			$links[ $id ]      = $source;
		}
	}
	return $links;
}

function loop_items( $request ) {
	$id     = $request['loopId'];
	$post   = get_post( $request['contextId'] );
	$source = fixed_loop( get_option( 'etch_loops', array() )[ $id ] ?? null );
	if ( ! $post || ! $source || $source['version'] !== $request['version'] ||
		! isset( saved_loop_ids( parse_blocks( $post->post_content ) )[ $id ] ) ) {
		return new \WP_Error( 'loop_unavailable', __( 'Reopen the page to check this list.', 'etchwp-gutenberg' ), array( 'status' => 409 ) );
	}

	// Respect the preset's overall limit even when paging a large group.
	$args   = $source['args'];
	$limit  = $args['posts_per_page'];
	$offset = ( $request['page'] - 1 ) * 10;
	$choices = 'choices' === $request['view'];
	$take   = $choices ? 100 : ( -1 === $limit ? 10 : min( 10, $limit - $offset ) );
	if ( $take < 1 ) {
		return array( 'items' => array(), 'more' => false );
	}
	$args['posts_per_page']      = $take + 1;
	$args['offset']              = $choices ? 0 : $offset;
	$args['post_status']         = 'publish';
	$args['ignore_sticky_posts'] = true;
	$args['no_found_rows']       = true;
	$query = new \WP_Query( $args );
	$items = array();
	if ( $choices && $query->post_count > $take ) {
		return array( 'available' => false );
	}
	foreach ( array_slice( $query->posts, 0, $take ) as $item ) {
		if ( 'publish' !== $item->post_status || $item->post_type !== $source['type'] ||
			! current_user_can( 'edit_post', $item->ID ) ) {
			continue;
		}
		$url = esc_url_raw( (string) get_edit_post_link( $item->ID, 'raw' ), array( 'http', 'https' ) );
		if ( $url ) {
			$items[] = array(
				'id'    => $item->ID,
				'title' => wp_strip_all_tags( $item->post_title ),
				'url'   => $url,
				'image' => get_the_post_thumbnail_url( $item, 'thumbnail' ) ?: null,
			);
		}
	}
	if ( $choices ) {
		// Never silently remove records the current user cannot manage.
		if ( count( $items ) !== $query->post_count ) {
			return array( 'available' => false );
		}
		return array( 'available' => true, 'items' => $items );
	}
	return array(
		'items' => $items,
		'more'  => $query->post_count > $take && ( -1 === $limit || $offset + $take < $limit ),
	);
}

add_action( 'rest_api_init', static function () {
	if ( ! \WP_Block_Type_Registry::get_instance()->is_registered( 'etch/loop' ) ) {
		return;
	}
	register_rest_route( 'etch-canvas/v1', '/loop-items', array(
		'methods'             => \WP_REST_Server::READABLE,
		'permission_callback' => static function ( $request ) {
			return current_user_can( 'edit_post', $request['contextId'] );
		},
		'args'                => array(
			'contextId' => array( 'type' => 'integer', 'required' => true, 'minimum' => 1 ),
			'loopId'    => array( 'type' => 'string', 'required' => true, 'maxLength' => 160 ),
			'version'   => array( 'type' => 'string', 'required' => true, 'pattern' => '^[a-f0-9]{64}$' ),
			'page'      => array( 'type' => 'integer', 'default' => 1, 'minimum' => 1, 'maximum' => 100000 ),
			'view'      => array( 'type' => 'string', 'default' => 'entries', 'enum' => array( 'entries', 'choices' ) ),
		),
		'callback'            => __NAMESPACE__ . '\\loop_items',
	) );
} );
