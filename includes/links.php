<?php
namespace EtchCanvas;

use Etch\Blocks\Global\ComponentSlotContextProvider;

defined( 'ABSPATH' ) || exit;

// Use the actual post type registry. Some public CPTs have no REST collection.
function link_types(): array {
	$types = array();
	foreach ( get_post_types( array( 'public' => true ), 'objects' ) as $type ) {
		if ( 'attachment' === $type->name || ! is_post_type_viewable( $type ) ) {
			continue;
		}
		$types[ $type->name ] = $type->labels->name;
	}
	natcasesort( $types );
	return array_intersect_key( array_merge( array( 'page' => '', 'post' => '' ), $types ), $types );
}

add_action( 'rest_api_init', function () {
	if ( ! \WP_Block_Type_Registry::get_instance()->is_registered( 'etch/component' ) ) {
		return;
	}
	register_rest_route( 'etch-canvas/v1', '/links', array(
		'methods'             => \WP_REST_Server::READABLE,
		'permission_callback' => static function ( $request ) {
			return current_user_can( 'edit_post', $request['contextId'] );
		},
		'args'                => array(
			'contextId' => array( 'type' => 'integer', 'required' => true, 'minimum' => 1 ),
			'type'      => array( 'type' => 'string', 'required' => true ),
			'search'    => array( 'type' => 'string', 'default' => '', 'maxLength' => 160, 'sanitize_callback' => 'sanitize_text_field' ),
			'page'      => array( 'type' => 'integer', 'default' => 1, 'minimum' => 1, 'maximum' => 100000 ),
			'id'        => array( 'type' => 'integer', 'minimum' => 1 ),
		),
		'callback'            => static function ( $request ) {
			$type = $request['type'];
			if ( ! isset( link_types()[ $type ] ) ) {
				return new \WP_Error( 'invalid_link_type', __( 'That content type is unavailable.', 'etchwp-gutenberg' ), array( 'status' => 400 ) );
			}
			$args = array(
				'post_type'              => $type,
				'post_status'            => 'publish',
				's'                      => $request['search'],
				'search_columns'         => array( 'post_title' ),
				'posts_per_page'         => 10,
				'paged'                  => $request['page'],
				'orderby'                => array( 'title' => 'ASC', 'ID' => 'ASC' ),
				'ignore_sticky_posts'    => true,
				'update_post_meta_cache' => false,
				'update_post_term_cache' => false,
			);
			if ( $request['id'] ) {
				$args['p'] = $request['id'];
			}
			$query = new \WP_Query( $args );
			$items = array();
			foreach ( $query->posts as $post ) {
				$url = get_permalink( $post );
				if ( ! $url || $post->post_type !== $type || ! is_post_publicly_viewable( $post ) ) {
					continue;
				}
				$items[] = array(
					'id'    => $post->ID,
					'type'  => $type,
					'title' => wp_strip_all_tags( $post->post_title ),
					'url'   => $url,
				);
			}
			return array( 'items' => $items, 'more' => $query->max_num_pages > $request['page'] );
		},
	) );
} );

// Etch renders a fresh hierarchy for each component. Read its instance metadata
// while that hierarchy is active so even identical URLs in different buttons
// can have different targets. Ignore anything except a direct property binding.
function link_setting( $binding ): ?array {
	if ( ! is_string( $binding ) || ! preg_match( '/^\{props\.([\w-]+(?:\.[\w-]+)*)\}$/D', $binding, $match ) ||
		! is_callable( array( ComponentSlotContextProvider::class, 'current_component_block' ) ) ) {
		return null;
	}
	$instance = ComponentSlotContextProvider::current_component_block();
	$attrs    = $instance->parsed_block['attrs'] ?? array();
	$settings = $attrs['metadata']['etchCanvasLinks'] ?? null;
	if ( ! is_array( $settings ) || empty( $attrs['ref'] ) || $attrs['ref'] !== ( $settings['ref'] ?? null ) ) {
		return null;
	}
	$link = $settings['links'][ $match[1] ] ?? null;
	return is_array( $link ) && is_string( $link['url'] ?? null ) ? $link : null;
}

// Forward the setting through a nested button component, only for this render.
add_filter( 'render_block_data', static function ( $block ) {
	if ( 'etch/component' !== ( $block['blockName'] ?? '' ) || empty( $block['attrs']['ref'] ) ||
		! is_array( $block['attrs']['attributes'] ?? null ) ||
		! is_array( $block['attrs']['metadata'] ?? array() ) ) {
		return $block;
	}
	$ref      = $block['attrs']['ref'];
	$settings = $block['attrs']['metadata']['etchCanvasLinks'] ?? array();
	$links    = ( $settings['ref'] ?? null ) === $ref && is_array( $settings['links'] ?? null ) ? $settings['links'] : array();
	foreach ( $block['attrs']['attributes'] as $name => $binding ) {
		$link = link_setting( $binding );
		if ( $link ) {
			$links[ $name ] = $link;
			$block['attrs']['metadata']['etchCanvasLinks'] = array( 'ref' => $ref, 'links' => $links );
		}
	}
	return $block;
} );

function render_link( string $html, array $block ): string {
	$link = link_setting( $block['attrs']['attributes']['href'] ?? null );
	if ( ! $link || '' === $link['url'] ) {
		return $html;
	}
	$tag = new \WP_HTML_Tag_Processor( $html );
	if ( ! $tag->next_tag() || 'A' !== $tag->get_tag() || $tag->get_attribute( 'href' ) !== $link['url'] ) {
		return $html;
	}
	// A slug may have changed since the editor selected the page.
	if ( is_int( $link['id'] ?? null ) && $link['id'] > 0 ) {
		$post = get_post( $link['id'] );
		if ( $post && $post->post_type === ( $link['type'] ?? null ) && is_post_publicly_viewable( $post ) ) {
			$url = get_permalink( $post );
			if ( $url && $url !== $link['url'] ) {
				$tag->set_attribute( 'href', esc_url_raw( $url, array( 'http', 'https' ) ) );
			}
		}
	}
	$target = ! empty( $link['paired'] ) ? $tag->get_attribute( 'target' ) : ( $link['target'] ?? null );
	if ( '_blank' === $target ) {
		$tag->set_attribute( 'target', '_blank' );
		$rel = preg_split( '/\s+/', trim( (string) $tag->get_attribute( 'rel' ) ), -1, PREG_SPLIT_NO_EMPTY );
		$rel = array_filter( $rel, static fn( $token ) => 'opener' !== strtolower( $token ) );
		if ( ! in_array( 'noopener', array_map( 'strtolower', $rel ), true ) ) {
			$rel[] = 'noopener';
		}
		$tag->set_attribute( 'rel', implode( ' ', $rel ) );
	} elseif ( '_self' === $target && empty( $link['paired'] ) ) {
		$tag->remove_attribute( 'target' );
	}
	return $tag->get_updated_html();
}
add_filter( 'render_block_etch/element', __NAMESPACE__ . '\\render_link', 10, 2 );
add_filter( 'render_block_etch/dynamic-element', __NAMESPACE__ . '\\render_link', 10, 2 );
