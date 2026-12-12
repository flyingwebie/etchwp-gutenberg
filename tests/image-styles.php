<?php
// Copy to mu-plugins on the disposable test site only. Reproduce author CSS
// on both surfaces, including nested selectors and a responsive override.
if ( ! defined( 'ABSPATH' ) || 'local' !== wp_get_environment_type() ) {
	exit;
}
add_action( 'enqueue_block_assets', static function () {
	wp_register_style( 'ec-image-test', false, array(), null );
	wp_enqueue_style( 'ec-image-test' );
	wp_add_inline_style( 'ec-image-test', '
		.ec-example-wrap { width:100%; max-width:1312px; margin:auto; }
		.ec-example-banner {
			position:relative; min-block-size:420px; border-radius:18px; overflow:hidden;
			background-color:#06262b; display:flex; align-items:center; padding:48px 64px; color:white; box-sizing:border-box;
			& > img { position:absolute; inset:0; inline-size:100%; block-size:100%; object-fit:cover; z-index:0; }
			&::after { content:""; position:absolute; inset:0; z-index:1; background:linear-gradient(90deg, #06262bef, #06262b36); }
			& .ec-example-copy { position:relative; z-index:2; max-inline-size:640px; display:flex; flex-direction:column; align-items:flex-start; gap:22px; }
			& h2, & p { margin:0; color:white; }
			& a { display:inline-flex; background:white; padding:12px 24px; color:#06262b; border-radius:32px; }
		}
		.ec-example-story > img { display:block; width:380px; height:302px; max-width:100%; border-radius:16px; object-fit:cover; }
		@media(max-width:699px){ .ec-example-banner { padding:32px 24px; min-block-size:320px; } }
	' );
} );
