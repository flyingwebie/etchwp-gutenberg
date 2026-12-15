<?php
/**
 * Plugin Name: Canvas Tools for Etch
 * Description: Edit Gutenberg paragraphs in Etch and manage Etch images, components, loops, formatted HTML, ACF and Meta Box fields in Gutenberg.
 * Version: 0.15.1
 * Requires at least: 6.6
 * Requires PHP: 8.1
 * License: GPL-3.0-or-later
 * Text Domain: etchwp-gutenberg
 */

namespace EtchCanvas;

defined( 'ABSPATH' ) || exit;

const VERSION = '0.15.1';
const HANDLE  = 'etchwp-gutenberg';

require_once __DIR__ . '/includes/links.php';
require_once __DIR__ . '/includes/formatted-text.php';
require_once __DIR__ . '/includes/loop-items.php';

function available(): bool {
	return is_admin() && \WP_Block_Type_Registry::get_instance()->is_registered( 'etch/component' );
}

add_action( 'enqueue_block_editor_assets', function () {
	if ( ! available() ) {
		return;
	}

	wp_enqueue_style( HANDLE, plugins_url( 'assets/editor.css', __FILE__ ), array( 'wp-components' ), VERSION );
	wp_enqueue_script(
		HANDLE,
		plugins_url( 'assets/editor.js', __FILE__ ),
		array( 'wp-api-fetch', 'wp-block-editor', 'wp-components', 'wp-compose', 'wp-data', 'wp-editor', 'wp-element', 'wp-hooks', 'wp-html-entities', 'wp-i18n', 'wp-plugins', 'wp-rich-text' ),
		VERSION,
		true
	);
	wp_add_inline_script( HANDLE, 'window.etchCanvasLinks = ' . wp_json_encode( array(
		'home'        => home_url( '/' ),
		'types'       => link_types(),
		'loopSources' => loop_sources(),
		'media'       => current_user_can( 'upload_files' ) ? admin_url( 'upload.php' ) : null,
	), JSON_HEX_TAG | JSON_HEX_AMP ) . ';', 'before' );
	wp_set_script_translations( HANDLE, 'etchwp-gutenberg' );
}, 30 );

// The canvas may be in a separate iframe. Never enqueue on visitor requests.
add_action( 'enqueue_block_assets', function () {
	if ( available() ) {
		wp_enqueue_style( HANDLE . '-canvas', plugins_url( 'assets/canvas.css', __FILE__ ), array(), VERSION );
		wp_enqueue_script( HANDLE . '-canvas', plugins_url( 'assets/canvas.js', __FILE__ ), array(), VERSION, true );
	}
} );

// Only load inside Etch's authenticated builder shell. The canvas is a
// separate document and can be recreated while changing posts.
add_action( 'wp_enqueue_scripts', static function () {
	if ( ! wp_script_is( 'svelte-app-builder', 'enqueued' ) || ! current_user_can( 'manage_options' ) ||
		'magic' !== ( $_GET['etch'] ?? '' ) ) {
		return;
	}
	$handle = HANDLE . '-builder';
	wp_enqueue_script( $handle, plugins_url( 'assets/builder.js', __FILE__ ), array(), VERSION, true );
	$post_id = isset( $_GET['post_id'] ) && is_string( $_GET['post_id'] ) ? absint( $_GET['post_id'] ) : 0;
	$settings = array(
		'editPost'     => $post_id && ! isset( $_GET['template_id'] ) && current_user_can( 'edit_post', $post_id ) ? $post_id : 0,
		'blockCSS'     => add_query_arg( 'ver', get_bloginfo( 'version' ), includes_url(
			'css/dist/block-library/style' . ( is_rtl() ? '-rtl' : '' ) . '.min.css'
		) ),
		'themeCSS'     => wp_get_global_stylesheet(),
		'contentWidth' => wp_get_global_settings( array( 'layout', 'contentSize' ) ),
	);
	// Etch omits unnamed blocks on read. Whitespace between named blocks
	// is harmless, but actual Classic content can disappear on save.
	if ( $settings['editPost'] ) {
		$content = (string) get_post_field( 'post_content', $post_id, 'raw' );
		if ( has_block( 'etch/loop', $content ) && str_contains( $content, '"$ecSelection":' ) ) {
			$settings['selectionEditor'] = get_edit_post_link( $post_id, 'raw' );
		}
		foreach ( parse_blocks( $content ) as $block ) {
			if ( null === $block['blockName'] && '' !== trim( $block['innerHTML'] ) ) {
				$settings['classicEditor'] = get_edit_post_link( $post_id, 'raw' );
				break;
			}
		}
	}
	wp_add_inline_script( $handle, 'window.etchCanvasPreview = ' . wp_json_encode( $settings, JSON_HEX_TAG | JSON_HEX_AMP ) . ';', 'before' );
}, 99 );
