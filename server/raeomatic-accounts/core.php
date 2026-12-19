<?php
/**
 * Raeomatic accounts: the Raeomatic Player role, Settings → Raeomatic, sign-up and the account API.
 *
 * Adapted from Volta's Arcade accounts (wp/mu-plugins/arcade-accounts/ in voltarae/volta-arcade), in Raeomatic's
 * own look and words, with no scores or high-score boards:
 *   - The Raeomatic Player role (capability raeomatic_play). Players never see wp-admin or the admin bar.
 *   - Sign-up: first the player's birth month and year (an age check that hints at no answer). Players 13 and
 *     older go on to a player name, email and the robot check, then a 6-digit code by email and a password.
 *     Players under 13 get no account for now and keep playing without one; nothing they type is kept or sent.
 *     Settings → Raeomatic has the place for a parent's permission later (see raeo_kids()).
 *   - Everything a player does goes through /index.php?rest_route=/raeomatic/v1/ (cookie log-in, X-WP-Nonce),
 *     which works whatever the permalink setting.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

const RAEO_ROLES_V = '1';
const RAEO_MIN_AGE = 13;

/* ------------------------------------------------------------------ */
/* the Raeomatic Player role                                           */
/* ------------------------------------------------------------------ */

add_action( 'init', function () {
    if ( wp_installing() || ( get_option( 'raeo_roles_v' ) === RAEO_ROLES_V && get_role( 'raeomatic_player' ) ) ) { return; }
    if ( ! get_role( 'raeomatic_player' ) ) {
        add_role( 'raeomatic_player', 'Raeomatic Player', array( 'read' => true, 'raeomatic_play' => true ) );
    }
    $admin = get_role( 'administrator' );
    if ( $admin && ! $admin->has_cap( 'raeomatic_play' ) ) { $admin->add_cap( 'raeomatic_play' ); }
    update_option( 'raeo_roles_v', RAEO_ROLES_V );
}, 5 );

/** Can this account keep skies? Players and administrators. */
function raeo_can( $uid = 0 ) {
    $uid = $uid ? $uid : get_current_user_id();
    return $uid && ( user_can( $uid, 'raeomatic_play' ) || user_can( $uid, 'manage_options' ) );
}
/** A player-only account: no other job on the site. */
function raeo_player_only( $uid ) {
    return user_can( $uid, 'raeomatic_play' ) && ! user_can( $uid, 'manage_options' ) && ! user_can( $uid, 'edit_posts' );
}

/* Players never see wp-admin or the admin bar: their page is Raeomatic's account page. */
add_action( 'admin_init', function () {
    if ( wp_doing_ajax() || ! is_user_logged_in() ) { return; }
    if ( raeo_player_only( get_current_user_id() ) ) { wp_safe_redirect( raeo_url( 'account' ) ); exit; }
} );
add_filter( 'show_admin_bar', function ( $show ) { return is_user_logged_in() && raeo_player_only( get_current_user_id() ) ? false : $show; } );
add_filter( 'login_redirect', function ( $to, $asked, $user ) {
    if ( $user instanceof WP_User && raeo_player_only( $user->ID ) && ( ! $asked || strpos( $asked, '/wp-admin' ) !== false ) ) { return raeo_url( 'account' ); }
    return $to;
}, 20, 3 );

/* ------------------------------------------------------------------ */
/* addresses                                                           */
/* ------------------------------------------------------------------ */

/**
 * The address of one of the account pages (login, join, account, logout, privacy).
 * index.php is named on purpose: Raeomatic's own front page is index.html, so a plain "/?…" might never reach WordPress.
 */
function raeo_url( $page, $args = array() ) {
    $page = preg_replace( '/[^a-z]/', '', (string) $page );
    $url = add_query_arg( 'raeo', $page, home_url( '/index.php' ) );
    return $args ? add_query_arg( array_map( 'rawurlencode', $args ), $url ) : $url;
}
/** The game: Raeomatic's front page (index.html). */
function raeo_home() { return home_url( '/' ); }
function raeo_api_base() { return add_query_arg( 'rest_route', '/raeomatic/v1/', home_url( '/index.php' ) ); }

/* ------------------------------------------------------------------ */
/* the front page stays the game                                       */
/* ------------------------------------------------------------------ */

/* If the server ever hands "/" to WordPress, show the game's index.html, so WordPress's blog never takes its place. */
add_action( 'init', function () {
    if ( ( $_SERVER['REQUEST_METHOD'] ?? 'GET' ) !== 'GET' || is_admin() || wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) { return; }
    $path = (string) parse_url( isset( $_SERVER['REQUEST_URI'] ) ? $_SERVER['REQUEST_URI'] : '/', PHP_URL_PATH );
    $base = rtrim( (string) parse_url( home_url( '/' ), PHP_URL_PATH ), '/' ) . '/';
    if ( $path !== $base ) { return; }
    foreach ( array( 'rest_route', 'raeo', 'p', 'page_id', 'preview', 's', 'feed', 'author', 'cat' ) as $k ) { if ( isset( $_GET[ $k ] ) ) { return; } }
    $file = ABSPATH . 'index.html';
    if ( ! is_readable( $file ) ) { return; }
    status_header( 200 );
    header( 'Content-Type: text/html; charset=utf-8' );
    readfile( $file );
    exit;
}, 0 );

/* ------------------------------------------------------------------ */
/* settings (Settings → Raeomatic)                                     */
/* ------------------------------------------------------------------ */

function raeo_settings() {
    $s = get_option( 'raeo_settings', array() );
    return wp_parse_args( is_array( $s ) ? $s : array(), array( 'open' => '1', 'games' => '' ) );
}
/**
 * Players under 13. "none": they play without an account (their sky stays on their device). This is the only
 * choice for now. A later round can add "parent": a parent's email gets a request to say yes before the account
 * can keep anything. Laws like COPPA in the US set what that check needs, so it waits until it's built and checked.
 */
function raeo_kids() { return 'none'; }
/** Cloudflare Turnstile keys {site, secret}, or null. */
function raeo_turnstile() {
    $r = get_option( 'raeo_turnstile', array() ); $r = is_array( $r ) ? $r : array();
    $site = trim( (string) ( $r['site'] ?? '' ) ); $secret = trim( (string) ( $r['secret'] ?? '' ) );
    return ( $site && $secret ) ? array( 'site' => $site, 'secret' => $secret ) : null;
}
/** Did Cloudflare's check pass? No keys yet: the emailed code is the check. */
function raeo_turnstile_ok( $token, $action = 'raeomatic_signup' ) {
    $keys = raeo_turnstile();
    if ( ! $keys ) { return true; }
    if ( ! is_string( $token ) || $token === '' || strlen( $token ) > 2048 ) { return false; }
    $api = defined( 'RAEO_TURNSTILE_API' ) ? RAEO_TURNSTILE_API : 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
    $r = wp_remote_post( $api, array( 'timeout' => 10, 'body' => array( 'secret' => $keys['secret'], 'response' => $token, 'remoteip' => raeo_ip() ) ) );
    if ( is_wp_error( $r ) ) { return false; }
    $j = json_decode( wp_remote_retrieve_body( $r ), true );
    return is_array( $j ) && ! empty( $j['success'] ) && ( empty( $j['action'] ) || $j['action'] === $action );
}

add_action( 'admin_menu', function () {
    add_options_page( 'Raeomatic', 'Raeomatic', 'manage_options', 'raeomatic', 'raeo_settings_page' );
} );
function raeo_settings_page() {
    if ( ! current_user_can( 'manage_options' ) ) { return; }
    $msg = '';
    if ( isset( $_POST['raeo_save'] ) && check_admin_referer( 'raeo_settings' ) ) {
        $games = array();
        foreach ( preg_split( '/\s+/', (string) wp_unslash( $_POST['games'] ?? '' ) ) as $g ) {
            $g = esc_url_raw( trim( $g ), array( 'https', 'http' ) );
            if ( $g !== '' && preg_match( '#^(https://|http://(localhost|127\.0\.0\.1)[:/])#', $g ) ) { $games[] = rtrim( $g, '/' ) . '/'; }
        }
        update_option( 'raeo_settings', array( 'open' => empty( $_POST['open'] ) ? '0' : '1', 'games' => implode( "\n", array_unique( $games ) ) ) );
        $old = get_option( 'raeo_turnstile', array() ); $old = is_array( $old ) ? $old : array();
        $site = sanitize_text_field( wp_unslash( $_POST['ts_site'] ?? '' ) );
        $secret = sanitize_text_field( wp_unslash( $_POST['ts_secret'] ?? '' ) );
        if ( $secret === '' && ! empty( $old['secret'] ) && $site !== '' ) { $secret = $old['secret']; }   // left blank: keep the saved one
        update_option( 'raeo_turnstile', array( 'site' => $site, 'secret' => $secret ) );
        $msg = 'Saved.';
    }
    $s = raeo_settings(); $rc = get_option( 'raeo_turnstile', array() ); $rc = is_array( $rc ) ? $rc : array();
    $players = count( get_users( array( 'role' => 'raeomatic_player', 'fields' => 'ID' ) ) );
    echo '<div class="wrap"><h1>Raeomatic</h1>';
    if ( $msg ) { echo '<div class="notice notice-success"><p>' . esc_html( $msg ) . '</p></div>'; }
    echo '<p>Raeomatic players: <b>' . intval( $players ) . '</b> (<a href="' . esc_url( admin_url( 'users.php?role=raeomatic_player' ) ) . '">Users</a>) · Pages: '
       . '<a href="' . esc_url( raeo_url( 'join' ) ) . '">sign up</a>, <a href="' . esc_url( raeo_url( 'login' ) ) . '">log in</a>, <a href="' . esc_url( raeo_url( 'account' ) ) . '">account</a>, <a href="' . esc_url( raeo_url( 'privacy' ) ) . '">privacy</a></p>';
    echo '<form method="post">'; wp_nonce_field( 'raeo_settings' );
    echo '<table class="form-table">';
    echo '<tr><th>Sign-ups</th><td><label><input type="checkbox" name="open" value="1"' . checked( $s['open'], '1', false ) . '> Anyone 13 or older can make a free Raeomatic account</label></td></tr>';
    echo '<tr><th>Players under 13</th><td><p>They play without an account. Their sky stays on their own device, and nothing they type at sign-up is kept.</p>'
       . '<p class="description">A parent permission check is planned for later. It isn\'t built yet, so there\'s nothing to turn on.</p></td></tr>';
    if ( function_exists( 'raeostm_games' ) ) {
        echo '<tr><th><label for="raeo-games">Other copies of Raeomatic that can save here</label></th><td>'
           . '<p>Always: ' . implode( ', ', array_map( function ( $g ) { return '<code>' . esc_html( $g ) . '</code>'; }, raeostm_games( false ) ) ) . '</p>'
           . '<textarea id="raeo-games" name="games" rows="3" class="large-text code" placeholder="https://example.com/raeomatic/">' . esc_textarea( $s['games'] ) . '</textarea>'
           . '<p class="description">One address per line, each with https. Leave it empty unless Raeomatic is also played somewhere else.</p></td></tr>';
    }
    echo '<tr><th>Cloudflare Turnstile (the robot check)</th><td>'
       . '<p><label>Site key<br><input name="ts_site" class="regular-text code" value="' . esc_attr( $rc['site'] ?? '' ) . '"></label></p>'
       . '<p><label>Secret key<br><input name="ts_secret" class="regular-text code" value="" placeholder="' . ( ! empty( $rc['secret'] ) ? 'saved (leave blank to keep it)' : '' ) . '" autocomplete="off"></label></p>'
       . '<p class="description">From the free Cloudflare dashboard: <b>Turnstile → Add widget</b>, name it Raeomatic, add the hostname raeomatic.com, widget mode <b>Managed</b>. Until both keys are here, the emailed code is the only check.</p></td></tr>';
    echo '</table><p><button class="button button-primary" name="raeo_save" value="1">Save</button></p></form></div>';
}

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function raeo_ip() { return isset( $_SERVER['REMOTE_ADDR'] ) ? preg_replace( '/[^0-9a-fA-F:.]/', '', (string) $_SERVER['REMOTE_ADDR'] ) : ''; }
/** At most $max tries per $window seconds for this key. */
function raeo_limit( $key, $max, $window ) {
    $k = 'raeo_rl_' . md5( $key );
    $n = (int) get_transient( $k );
    if ( $n >= $max ) { return false; }
    set_transient( $k, $n + 1, $window );
    return true;
}
function raeo_err( $code, $msg, $status ) { return new WP_Error( $code, $msg, array( 'status' => $status ) ); }
/** A player name: letters, numbers, spaces and a little punctuation, at most 24 characters. */
function raeo_clean_name( $s ) {
    $n = trim( preg_replace( '/\s+/u', ' ', preg_replace( '/[^\p{L}\p{N} ._\'-]/u', '', wp_strip_all_tags( (string) $s ) ) ) );
    return mb_substr( $n, 0, 24 );
}
/** Where to go after logging in: only this site's own pages. */
function raeo_next( $fallback = '' ) {
    $n = isset( $_REQUEST['next'] ) ? wp_unslash( (string) $_REQUEST['next'] ) : '';
    $n = $n ? wp_validate_redirect( $n, '' ) : '';
    return $n ? $n : ( $fallback ? $fallback : raeo_url( 'account' ) );
}
/**
 * 13 or older, from the birth month and year they chose (counted as the youngest they could be that month).
 * null when the answer isn't a real month and year. The month and year are never kept.
 */
function raeo_old_enough( $month, $year ) {
    $m = (int) $month; $y = (int) $year; $now = (int) gmdate( 'Y' );
    if ( $m < 1 || $m > 12 || $y < $now - 120 || $y > $now ) { return null; }
    $age = $now - $y - ( (int) gmdate( 'n' ) <= $m ? 1 : 0 );
    return $age >= RAEO_MIN_AGE;
}

/* ------------------------------------------------------------------ */
/* the account API                                                     */
/* ------------------------------------------------------------------ */

add_action( 'rest_api_init', 'raeo_account_routes' );
function raeo_account_routes() {
    $ns = 'raeomatic/v1';
    $mine = array( 'permission_callback' => function () {
        if ( ! is_user_logged_in() ) { return raeo_err( 'raeo_out', 'Log in to your Raeomatic account.', 401 ); }
        return raeo_can() ? true : raeo_err( 'raeo_no', 'This account isn\'t a Raeomatic account.', 403 );
    } );
    $open = array( 'permission_callback' => '__return_true' );

    register_rest_route( $ns, '/me', $mine + array( 'methods' => 'GET', 'callback' => function () {
        $u = wp_get_current_user();
        return array( 'id' => $u->ID, 'name' => $u->display_name, 'email' => $u->user_email, 'playerOnly' => raeo_player_only( $u->ID ) );
    } ) );

    // player name, email, password
    register_rest_route( $ns, '/me', $mine + array( 'methods' => 'POST', 'callback' => function ( WP_REST_Request $r ) {
        $u = wp_get_current_user(); $ch = array( 'ID' => $u->ID );
        if ( $r->get_param( 'name' ) !== null ) {
            $name = raeo_clean_name( $r->get_param( 'name' ) );
            if ( $name === '' ) { return raeo_err( 'raeo_name', 'Add a player name.', 400 ); }
            $ch['display_name'] = $name; $ch['nickname'] = $name;
        }
        $email = $r->get_param( 'email' ); $pass = $r->get_param( 'password' );
        if ( ( $email && $email !== $u->user_email ) || $pass ) {
            if ( ! wp_check_password( (string) $r->get_param( 'current' ), $u->user_pass, $u->ID ) ) { return raeo_err( 'raeo_pass', 'Your current password isn\'t right.', 403 ); }
            if ( $email && $email !== $u->user_email ) {
                if ( ! is_email( $email ) ) { return raeo_err( 'raeo_email', 'That email address doesn\'t look right.', 400 ); }
                if ( email_exists( $email ) ) { return raeo_err( 'raeo_email', 'Another account uses that email.', 409 ); }
                $ch['user_email'] = $email;
            }
            if ( $pass ) {
                if ( strlen( $pass ) < 8 ) { return raeo_err( 'raeo_short', 'Make the new password at least 8 characters.', 400 ); }
                $ch['user_pass'] = $pass;
            }
        }
        if ( count( $ch ) > 1 ) {
            $res = wp_update_user( $ch );
            if ( is_wp_error( $res ) ) { return raeo_err( 'raeo_acct', $res->get_error_message(), 400 ); }
            if ( ! empty( $ch['user_pass'] ) ) { wp_set_auth_cookie( $u->ID, true, is_ssl() ); }   // a new password signs out other log-ins; keep this one
        }
        return array( 'ok' => true, 'name' => get_userdata( $u->ID )->display_name );
    } ) );

    // everything kept about this player, as one file
    register_rest_route( $ns, '/me/export', $mine + array( 'methods' => 'GET', 'callback' => function () {
        $u = wp_get_current_user();
        $out = array( 'raeomatic' => 1, 'made' => gmdate( 'c' ), 'player' => $u->display_name, 'email' => $u->user_email, 'joined' => $u->user_registered );
        return apply_filters( 'raeo_export', $out, $u->ID );   // skies.php adds the player's skies
    } ) );

    // delete the account (player-only accounts); skies.php deletes its skies with it
    register_rest_route( $ns, '/me', $mine + array( 'methods' => 'DELETE', 'callback' => function ( WP_REST_Request $r ) {
        $u = wp_get_current_user();
        if ( ! wp_check_password( (string) $r->get_param( 'current' ), $u->user_pass, $u->ID ) ) { return raeo_err( 'raeo_pass', 'Your password isn\'t right.', 403 ); }
        if ( ! raeo_player_only( $u->ID ) ) { return raeo_err( 'raeo_admin', 'This account does more than play Raeomatic, so it can\'t be deleted here.', 403 ); }
        require_once ABSPATH . 'wp-admin/includes/user.php';
        wp_logout();
        wp_delete_user( $u->ID );
        return array( 'deleted' => 'account' );
    } ) );

    // sign-up: 0) birth month and year; 1) player name, email and the robot check → a code by email; 2) the code and a password → the account
    register_rest_route( $ns, '/join/age', $open + array( 'methods' => 'POST', 'callback' => 'raeo_join_age' ) );
    register_rest_route( $ns, '/join/start', $open + array( 'methods' => 'POST', 'callback' => 'raeo_join_start' ) );
    register_rest_route( $ns, '/join/finish', $open + array( 'methods' => 'POST', 'callback' => 'raeo_join_finish' ) );
}

/* ------------------------------------------------------------------ */
/* sign-up: the age check, then a real-person check                    */
/* ------------------------------------------------------------------ */

/** Step 0: 13 or older gets a pass for the next step (good for 30 minutes); under 13 gets none. Nothing is stored. */
function raeo_join_age( WP_REST_Request $r ) {
    if ( raeo_settings()['open'] !== '1' ) { return raeo_err( 'raeo_closed', 'Sign-ups are closed for now.', 403 ); }
    $ok = raeo_old_enough( $r->get_param( 'month' ), $r->get_param( 'year' ) );
    if ( $ok === null ) { return raeo_err( 'raeo_age', 'Pick your birth month and year.', 400 ); }
    if ( ! $ok ) { return array( 'kid' => true, 'kids' => raeo_kids() ); }
    $t = time();
    return array( 'kid' => false, 'agePass' => $t . '.' . wp_hash( 'raeo_age|' . $t ) );
}
function raeo_age_pass_ok( $pass ) {
    if ( ! is_string( $pass ) || ! preg_match( '/^(\d{9,11})\.([a-f0-9]{32,64})$/', $pass, $m ) ) { return false; }
    return (int) $m[1] > time() - 30 * MINUTE_IN_SECONDS && hash_equals( wp_hash( 'raeo_age|' . $m[1] ), $m[2] );
}
function raeo_join_start( WP_REST_Request $r ) {
    if ( raeo_settings()['open'] !== '1' ) { return raeo_err( 'raeo_closed', 'Sign-ups are closed for now.', 403 ); }
    if ( ! raeo_age_pass_ok( $r->get_param( 'agePass' ) ) ) { return raeo_err( 'raeo_age', 'Start again from the first step.', 400 ); }
    $ip = raeo_ip();
    // a robot fills the hidden "website" box, or sends the form the moment it opens
    if ( (string) $r->get_param( 'website' ) !== '' || (int) $r->get_param( 'took' ) < 2500 ) { return raeo_err( 'raeo_bot', 'That didn\'t go through. Wait a moment and try again.', 400 ); }
    if ( ! raeo_limit( 'join-ip-' . $ip, 8, HOUR_IN_SECONDS ) ) { return raeo_err( 'raeo_slow', 'Too many sign-ups from here. Try again in an hour.', 429 ); }
    $name = raeo_clean_name( $r->get_param( 'name' ) );
    $email = trim( (string) $r->get_param( 'email' ) );
    if ( $name === '' ) { return raeo_err( 'raeo_name', 'Add a player name (a nickname is great).', 400 ); }
    if ( ! is_email( $email ) ) { return raeo_err( 'raeo_email', 'That email address doesn\'t look right.', 400 ); }
    if ( ! raeo_turnstile_ok( $r->get_param( 'captcha' ) ) ) { return raeo_err( 'raeo_captcha', 'We couldn\'t check that you\'re a person. Reload the page and try again.', 400 ); }
    if ( email_exists( $email ) ) { return raeo_err( 'raeo_taken', 'There\'s already an account with that email. Log in instead, or reset your password.', 409 ); }
    if ( ! raeo_limit( 'join-mail-' . strtolower( $email ), 4, HOUR_IN_SECONDS ) ) { return raeo_err( 'raeo_slow', 'We\'ve sent several codes to that address. Check your email, or try again in an hour.', 429 ); }
    $code = str_pad( (string) random_int( 0, 999999 ), 6, '0', STR_PAD_LEFT );
    $id = wp_generate_password( 24, false );
    set_transient( 'raeo_join_' . $id, array( 'name' => $name, 'email' => $email, 'code' => wp_hash( $code ), 'tries' => 0 ), 30 * MINUTE_IN_SECONDS );
    $sent = wp_mail( $email, 'Your Raeomatic code: ' . $code,
        "Hi " . $name . ",\n\nYour Raeomatic code is " . $code . "\n\nType it on the sign-up page to finish making your account. It works for 30 minutes.\n\n"
        . "If you didn't ask for this, you can ignore this email.\n\nRaeomatic\n" . raeo_home() . "\n" );
    if ( ! $sent && ! defined( 'RAEO_TEST_MAIL' ) ) { delete_transient( 'raeo_join_' . $id ); return raeo_err( 'raeo_mail', 'We couldn\'t send the email. Try again in a few minutes.', 500 ); }
    return array( 'pending' => $id, 'email' => $email );
}
function raeo_join_finish( WP_REST_Request $r ) {
    $id = preg_replace( '/[^A-Za-z0-9]/', '', (string) $r->get_param( 'pending' ) );
    $j = $id ? get_transient( 'raeo_join_' . $id ) : false;
    if ( ! is_array( $j ) ) { return raeo_err( 'raeo_late', 'That code has run out. Start again to get a new one.', 410 ); }
    if ( $j['tries'] >= 5 ) { delete_transient( 'raeo_join_' . $id ); return raeo_err( 'raeo_late', 'Too many wrong codes. Start again to get a new one.', 410 ); }
    $code = preg_replace( '/\D/', '', (string) $r->get_param( 'code' ) );
    if ( ! hash_equals( $j['code'], wp_hash( $code ) ) ) {
        $j['tries']++; set_transient( 'raeo_join_' . $id, $j, 30 * MINUTE_IN_SECONDS );
        return raeo_err( 'raeo_code', 'That code isn\'t right. Check the email we sent to ' . $j['email'] . '.', 400 );
    }
    $pass = (string) $r->get_param( 'password' );
    if ( strlen( $pass ) < 8 ) { return raeo_err( 'raeo_short', 'Make your password at least 8 characters.', 400 ); }
    if ( email_exists( $j['email'] ) ) { delete_transient( 'raeo_join_' . $id ); return raeo_err( 'raeo_taken', 'There\'s already an account with that email. Log in instead.', 409 ); }
    $base = sanitize_user( strtolower( strstr( $j['email'], '@', true ) ), true ) ?: 'player';
    $login = $base; $n = 1;
    while ( username_exists( $login ) ) { $login = $base . ( ++$n ); }
    $uid = wp_insert_user( array( 'user_login' => $login, 'user_email' => $j['email'], 'user_pass' => $pass, 'display_name' => $j['name'], 'nickname' => $j['name'], 'role' => 'raeomatic_player' ) );
    if ( is_wp_error( $uid ) ) { return raeo_err( 'raeo_acct', $uid->get_error_message(), 400 ); }
    delete_transient( 'raeo_join_' . $id );
    update_user_meta( $uid, 'raeo_joined', time() );
    update_user_meta( $uid, 'raeo_13plus', 1 );   // they said they were 13 or older; their birth month and year aren't kept
    wp_set_current_user( $uid );
    wp_set_auth_cookie( $uid, true, is_ssl() );
    $next = (string) $r->get_param( 'next' );
    return array( 'ok' => true, 'next' => $next && wp_validate_redirect( $next, false ) ? $next : raeo_url( 'account' ) );
}
