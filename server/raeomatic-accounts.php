<?php
/**
 * Plugin Name: Raeomatic accounts
 * Description: Raeomatic's own accounts on raeomatic.com: log in, sign up (13 and older), the account page, and skies saved to the account so they open on any device. Settings → Raeomatic.
 * Author: Volta Rae
 * Author URI: https://voltarae.com
 * License: AGPL-3.0-or-later
 *
 * A "must-use" plugin: WordPress loads every .php file in wp-content/mu-plugins/ by itself, so there is nothing to
 * activate. The code is in the raeomatic-accounts/ folder beside this file. tools/deploy.py puts both there from
 * the repo's server/ folder each time Raeomatic is uploaded.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }
if ( defined( 'RAEO_LOADED' ) ) { return; }
define( 'RAEO_LOADED', true );

require_once __DIR__ . '/raeomatic-accounts/core.php';
require_once __DIR__ . '/raeomatic-accounts/skies.php';
require_once __DIR__ . '/raeomatic-accounts/pages.php';
