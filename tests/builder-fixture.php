<?php
// wp eval-file tests/builder-fixture.php --user=1 on a disposable install.
if ( ! defined( 'WP_CLI' ) || ! WP_CLI || 'local' !== wp_get_environment_type() ) {
	exit;
}

$content = <<<'BLOCKS'
<!-- wp:paragraph -->
<p>Students in Dublin <strong>installed</strong> their first swift nest boxes.</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>The swifts <em>arrive</em> in May. <a href="/news/" target="_blank" rel="noreferrer noopener">Read the story</a>.</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph {"align":"center"} -->
<p class="has-text-align-center">This paragraph is centred.</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph {"style":{"color":{"text":"#245544"}}} -->
<p class="has-text-color" style="color:#245544">A green paragraph with an ampersand &amp; a <br>line break.</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph {"className":"text--xl text--light bg--dark section--xs"} -->
<p class="text--xl text--light bg--dark section--xs">Five nest boxes are ready.</p>
<!-- /wp:paragraph -->

<!-- wp:group -->
<div class="wp-block-group"><!-- wp:heading -->
<h2 class="wp-block-heading">How to help</h2>
<!-- /wp:heading -->

<!-- wp:list -->
<ul class="wp-block-list"><!-- wp:list-item -->
<li>Keep a record</li>
<!-- /wp:list-item -->

<!-- wp:list-item -->
<li>Share sightings</li>
<!-- /wp:list-item --></ul>
<!-- /wp:list --></div>
<!-- /wp:group -->

<!-- wp:quote -->
<blockquote class="wp-block-quote"><!-- wp:paragraph -->
<p>A safe place to nest.</p>
<!-- /wp:paragraph --><cite>School project</cite></blockquote>
<!-- /wp:quote -->

<!-- wp:latest-posts /-->
BLOCKS;

echo wp_insert_post( wp_slash( array(
	'post_title'   => 'Swift nest boxes go up at a Dublin school',
	'post_content' => $content,
	'post_type'    => 'post',
	'post_status'  => 'publish',
) ) ) . PHP_EOL;
