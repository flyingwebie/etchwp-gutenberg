<?php
namespace EtchCanvas;

use Etch\Blocks\Global\ComponentSlotContextProvider;
use Etch\Blocks\Global\CachedPattern;

defined( 'ABSPATH' ) || exit;

// Reconstruct inline HTML from a small grammar. All options come from post
// content and must be treated as untrusted, even on administrator-authored pages.
function formatted_tokens( $nodes, string &$plain, int &$remaining, int $depth = 0, bool $in_link = false ): ?string {
	if ( $depth > 12 || ! is_array( $nodes ) || ! array_is_list( $nodes ) ) {
		return null;
	}
	$html = '';
	foreach ( $nodes as $node ) {
		if ( --$remaining < 0 ) {
			return null;
		}
		if ( is_string( $node ) ) {
			$node = htmlspecialchars_decode( $node, ENT_NOQUOTES );
			if ( preg_match( '/[{}\[\]\x00-\x08\x0b\x0c\x0e-\x1f]/', $node ) || strlen( $plain ) + strlen( $node ) > 200000 ) {
				return null;
			}
			$plain .= $node;
			$html  .= htmlspecialchars( $node, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' );
			continue;
		}
		if ( array( 'br' ) === $node ) {
			$plain .= "\n";
			$html  .= '<br>';
			continue;
		}
		if ( ! is_array( $node ) || ! array_is_list( $node ) ||
			! in_array( $node[0] ?? null, array( 'strong', 'em', 's', 'code', 'sub', 'sup', 'a' ), true ) ) {
			return null;
		}
		$tag  = $node[0];
		$link = 'a' === $tag;
		$attr = '';
		if ( count( $node ) !== ( $link ? 3 : 2 ) ) {
			return null;
		}
		if ( $link ) {
			if ( $in_link || ! is_string( $node[2] ) ) {
				return null;
			}
			$url = htmlspecialchars_decode( $node[2], ENT_NOQUOTES );
			if ( strlen( $url ) > 2048 ||
				preg_match( '~[\x00-\x20<>"\\\\{}\[\]]~', $url ) ||
				! preg_match( '~^(?:https?://[^/]|mailto:.|tel:.|/(?!/)|[?#])~i', $url ) ) {
				return null;
			}
			if ( preg_match( '~^https?://~i', $url ) ) {
				$parts = wp_parse_url( $url );
				if ( empty( $parts['host'] ) || isset( $parts['user'] ) || isset( $parts['pass'] ) ) {
					return null;
				}
			}
			$href = esc_url( $url, array( 'http', 'https', 'mailto', 'tel' ) );
			if ( '' === $href ) {
				return null;
			}
			$attr = ' href="' . $href . '"';
		}
		$children = formatted_tokens( $node[1], $plain, $remaining, $depth + 1, $in_link || $link );
		if ( null === $children ) {
			return null;
		}
		$html .= "<$tag$attr>$children</$tag>";
		if ( strlen( $html ) > 300000 ) {
			return null;
		}
	}
	return $html;
}

// Check the current template, independently of the editor. A developer can
// move a field into a button or replace it after the page was saved.
function text_contexts( array $blocks, array &$contexts, bool $blocked = false, bool $no_links = false ): void {
	foreach ( $blocks as $block ) {
		$name = $block['blockName'] ?? '';
		if ( 'etch/component' === $name ) {
			continue;
		}
		$attrs   = $block['attrs'] ?? array();
		$tag     = is_string( $attrs['tag'] ?? '' ) ? strtolower( $attrs['tag'] ?? '' ) : '';
		$skip    = $blocked || in_array( $tag, array( 'script', 'style', 'textarea', 'title', 'option', 'svg', 'iframe', 'template' ), true );
		$control = $no_links || 'etch/dynamic-element' === $name || in_array( $tag, array( 'a', 'button', 'label' ), true );
		if ( in_array( $name, array( 'etch/text', 'etch/raw-html' ), true ) && is_string( $attrs['content'] ?? null ) ) {
			$key = $attrs['content'];
			if ( $skip || 'etch/raw-html' === $name || ! empty( $attrs['script']['code'] ) ) {
				$contexts[ $key ] = 'blocked';
			} elseif ( 'blocked' !== ( $contexts[ $key ] ?? null ) ) {
				$contexts[ $key ] = $control ? 'control' : ( $contexts[ $key ] ?? 'text' );
			}
		}
		if ( ! empty( $block['innerBlocks'] ) ) {
			text_contexts( $block['innerBlocks'], $contexts, $skip, $control );
		}
	}
}

function render_formatted_text( string $html, array $block ): string {
	$content = $block['attrs']['content'] ?? null;
	if ( ! is_string( $content ) || ! preg_match( '/^\{props\.([\w-]+(?:\.[\w-]+)*)\}$/D', $content, $match ) ||
		! empty( $block['attrs']['script']['code'] ) ||
		! is_callable( array( ComponentSlotContextProvider::class, 'current_component_block' ) ) ) {
		return $html;
	}
	$instance = ComponentSlotContextProvider::current_component_block();
	$attrs    = $instance->parsed_block['attrs'] ?? array();
	$settings = $attrs['options']['etchCanvasText'] ?? null;
	$nodes    = $settings['fields'][ $match[1] ] ?? null;
	$ref      = $attrs['ref'] ?? null;
	if ( ! is_array( $nodes ) || ! is_int( $ref ) || $ref < 1 || $ref !== ( $settings['ref'] ?? null ) ||
		! is_callable( array( CachedPattern::class, 'get_pattern_parsed_blocks' ) ) ) {
		return $html;
	}
	static $contexts = array();
	if ( ! isset( $contexts[ $ref ] ) ) {
		$contexts[ $ref ] = array();
		text_contexts( CachedPattern::get_pattern_parsed_blocks( $ref ), $contexts[ $ref ] );
	}
	$context = $contexts[ $ref ][ $content ] ?? 'blocked';
	if ( 'blocked' === $context ) {
		return $html;
	}
	$plain     = '';
	$remaining = 2048;
	$formatted = formatted_tokens( $nodes, $plain, $remaining, 0, 'control' === $context );
	// If Etch or another editor changed the copy, its output wins. No expression,
	// shortcode or user HTML is ever evaluated by this filter.
	if ( null === $formatted ) {
		return $html;
	}
	if ( htmlspecialchars( $plain, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' ) !== $html ) {
		// Accounts without unfiltered_html get entity-normalized block attributes.
		$normalized = htmlspecialchars( $plain, ENT_NOQUOTES | ENT_SUBSTITUTE, 'UTF-8' );
		if ( htmlspecialchars( $normalized, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' ) !== $html ) {
			return $html;
		}
	}
	$allowed      = array_fill_keys( array( 'strong', 'em', 's', 'code', 'sub', 'sup', 'br' ), array() );
	$allowed['a'] = array( 'href' => true );
	return wp_kses( $formatted, $allowed, array( 'http', 'https', 'mailto', 'tel' ) );
}
add_filter( 'render_block_etch/text', __NAMESPACE__ . '\\render_formatted_text', 10, 2 );
