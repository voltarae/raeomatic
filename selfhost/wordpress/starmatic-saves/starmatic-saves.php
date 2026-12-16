<?php
/**
 * Plugin Name: Raeomatic saves
 * Description: Keep Raeomatic skies on your own WordPress site. Log in once per device and your skies open anywhere. Comes with its own copy of the game.
 * Version: 1.0.0
 * Requires PHP: 7.4
 * Requires at least: 5.8
 * Author: Volta Rae
 * Author URI: https://voltarae.com/
 * License: AGPL-3.0-or-later
 * License URI: https://www.gnu.org/licenses/agpl-3.0.html
 *
 * Part of Raeomatic (https://github.com/voltarae/starmatic). How it works:
 *   - The game is in app/ (the starmatic-saves zip from Raeomatic's releases has it, set up to save here).
 *     Play it at <your site>/wp-content/plugins/starmatic-saves/app/ (Settings → Raeomatic saves has the link).
 *   - In the game, Save → Raeomatic account → Connect opens /index.php?starmatic=connect on your site. You log in
 *     with your WordPress account and say yes; the device gets its own pass (only a hash is kept here).
 *   - The game saves through /index.php?rest_route=/starmatic/v1/ with the pass in X-Starmatic-Token. Each sky is a
 *     private post with its JSON in a file under uploads/ (in a folder with a random name, every file starting with
 *     a PHP line that refuses to show it). The last 15 versions of each sky are kept.
 *   - Your skies and devices are on your Profile page in the dashboard.
 * Nothing is sent anywhere but your own site.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

const STMSV_KEEP = 15;
const STMSV_MAX_BYTES = 12 * 1024 * 1024;
const STMSV_MAX_DEVICES = 20;
const STMSV_GUARD = "<?php http_response_code(404); exit; ?>\n";

/* ---- settings ----------------------------------------------------------------------------------- */

function stmsv_opts() {
    $o = get_option( 'stmsv', array() );
    return wp_parse_args( is_array( $o ) ? $o : array(), array( 'who' => 'admins', 'games' => '', 'max' => 50 ) );
}
/** Where this plugin's copy of the game is played. */
function stmsv_app_url() { return plugins_url( 'app/', __FILE__ ); }
function stmsv_has_app() { return file_exists( __DIR__ . '/app/index.html' ); }
/** Copies of the game that may connect: the plugin's own, and any listed in the settings. */
function stmsv_games() {
    $g = array_merge( array( stmsv_app_url() ), array_filter( explode( "\n", (string) stmsv_opts()['games'] ) ) );
    return array_values( array_unique( apply_filters( 'stmsv_games', $g ) ) );
}
function stmsv_return_ok( $url ) {
    if ( ! is_string( $url ) || preg_match( '/[\s<>"\'\\\\]/', $url ) ) { return false; }
    foreach ( stmsv_games() as $g ) { if ( $g !== '' && strpos( $url, $g ) === 0 ) { return true; } }
    return false;
}
/** May this account keep skies here? Admins, or every account if the settings say so. */
function stmsv_can( $uid = 0 ) {
    $uid = $uid ? (int) $uid : get_current_user_id();
    if ( ! $uid ) { return false; }
    $ok = stmsv_opts()['who'] === 'everyone' ? user_can( $uid, 'read' ) : user_can( $uid, 'manage_options' );
    return (bool) apply_filters( 'stmsv_can', $ok, $uid );
}
function stmsv_err( $code, $msg, $status ) { return new WP_Error( $code, $msg, array( 'status' => $status ) ); }

/* ---- device passes ------------------------------------------------------------------------------ */

function stmsv_hash( $s ) { return hash_hmac( 'sha256', $s, wp_salt( 'auth' ) ); }
function stmsv_devices( $uid ) { $l = get_user_meta( $uid, 'stmsv_devices', true ); return is_array( $l ) ? $l : array(); }
function stmsv_token_new( $uid, $label ) {
    $list = stmsv_devices( $uid );
    usort( $list, function ( $a, $b ) { return ( $b['used'] ?? 0 ) <=> ( $a['used'] ?? 0 ); } );
    $list = array_slice( $list, 0, STMSV_MAX_DEVICES - 1 );
    $id = bin2hex( random_bytes( 4 ) ); $secret = bin2hex( random_bytes( 24 ) );
    $label = trim( preg_replace( '/[^\p{L}\p{N} .,()\/-]/u', '', (string) $label ) );
    $list[] = array( 'id' => $id, 'hash' => stmsv_hash( $secret ), 'label' => mb_substr( $label !== '' ? $label : 'A device', 0, 60 ), 'made' => time(), 'used' => time() );
    update_user_meta( $uid, 'stmsv_devices', $list );
    return $uid . '.' . $id . '.' . $secret;
}
function stmsv_token_user( $token ) {
    if ( ! is_string( $token ) || ! preg_match( '/^(\d+)\.([0-9a-f]{8})\.([0-9a-f]{48})$/', $token, $m ) ) { return 0; }
    $uid = (int) $m[1];
    if ( ! stmsv_can( $uid ) ) { return 0; }
    $list = stmsv_devices( $uid ); $want = stmsv_hash( $m[3] );
    foreach ( $list as $i => $d ) {
        if ( ( $d['id'] ?? '' ) === $m[2] && hash_equals( (string) ( $d['hash'] ?? '' ), $want ) ) {
            if ( time() - (int) ( $d['used'] ?? 0 ) > 3600 ) { $list[ $i ]['used'] = time(); update_user_meta( $uid, 'stmsv_devices', $list ); }
            $GLOBALS['stmsv_device'] = $d;
            return $uid;
        }
    }
    return 0;
}
function stmsv_is_api() {
    $route = isset( $_GET['rest_route'] ) ? (string) $_GET['rest_route'] : '';
    $uri = isset( $_SERVER['REQUEST_URI'] ) ? (string) $_SERVER['REQUEST_URI'] : '';
    return strpos( $route, '/starmatic/v1' ) === 0 || strpos( $uri, '/wp-json/starmatic/v1' ) !== false;
}
add_filter( 'determine_current_user', function ( $uid ) {
    if ( ! stmsv_is_api() || empty( $_SERVER['HTTP_X_STARMATIC_TOKEN'] ) ) { return $uid; }
    $GLOBALS['stmsv_tried'] = true;
    $t = stmsv_token_user( wp_unslash( $_SERVER['HTTP_X_STARMATIC_TOKEN'] ) );
    return $t ? $t : 0;
}, 30 );
add_filter( 'rest_authentication_errors', function ( $r ) { return ! empty( $GLOBALS['stmsv_tried'] ) ? ( get_current_user_id() ? true : $r ) : $r; }, 200 );
add_filter( 'rest_allowed_cors_headers', function ( $h ) { $h[] = 'X-Starmatic-Token'; return $h; } );

/* ---- skies -------------------------------------------------------------------------------------- */

add_action( 'init', function () {
    register_post_type( 'stmsv_sky', array( 'label' => 'Raeomatic skies', 'public' => false, 'show_ui' => false, 'show_in_rest' => false, 'supports' => array( 'title', 'author' ) ) );
} );
function stmsv_dir() {
    $up = wp_upload_dir( null, false );
    $base = trailingslashit( $up['basedir'] );
    $name = get_option( 'stmsv_dir' );
    if ( ! $name ) { $name = 'starmatic-saves-' . bin2hex( random_bytes( 8 ) ); update_option( 'stmsv_dir', $name, false ); }
    $dir = $base . $name;
    if ( ! is_dir( $dir ) ) {
        wp_mkdir_p( $dir );
        @file_put_contents( $dir . '/.htaccess', "Require all denied\nDeny from all\n" );
        @file_put_contents( $dir . '/index.php', STMSV_GUARD );
    }
    return $dir;
}
function stmsv_file( $p, $rev = 0 ) { return stmsv_dir() . '/user-' . (int) $p->post_author . '/sky-' . (int) $p->ID . ( $rev ? sprintf( '-%06d', $rev ) : '' ) . '.php'; }
function stmsv_posts( $uid ) {
    return get_posts( array( 'post_type' => 'stmsv_sky', 'post_status' => 'private', 'author' => $uid, 'posts_per_page' => -1, 'orderby' => 'modified', 'order' => 'DESC', 'suppress_filters' => true ) );
}
function stmsv_post( $id, $uid = 0 ) {
    $uid = $uid ? $uid : get_current_user_id(); $p = get_post( (int) $id );
    return ( $p && $p->post_type === 'stmsv_sky' && (int) $p->post_author === (int) $uid ) ? $p : null;
}
function stmsv_ok( $d ) { return is_array( $d ) && ( isset( $d['goalGalaxy'] ) || isset( $d['galaxies'] ) ) && ( ! isset( $d['galaxies'] ) || is_array( $d['galaxies'] ) ); }
function stmsv_summary( $p ) {
    $m = get_post_meta( $p->ID, '_stmsv', true ); $m = is_array( $m ) ? $m : array();
    return array( 'id' => $p->ID, 'title' => $p->post_title, 'rev' => (int) ( $m['rev'] ?? 0 ), 'updated' => (int) ( $m['at'] ?? 0 ), 'device' => (string) ( $m['device'] ?? '' ),
        'size' => (int) ( $m['size'] ?? 0 ), 'orbit' => (string) ( $m['orbit'] ?? '' ), 'level' => (int) ( $m['xp'] ?? 0 ), 'goal' => (string) ( $m['goal'] ?? '' ),
        'galaxies' => (int) ( $m['galaxies'] ?? 0 ), 'snacks' => (int) ( $m['snacks'] ?? 0 ) );
}
function stmsv_data( $p ) {
    $f = stmsv_file( $p ); $raw = is_readable( $f ) ? (string) file_get_contents( $f ) : '';
    $d = strpos( $raw, STMSV_GUARD ) === 0 ? json_decode( substr( $raw, strlen( STMSV_GUARD ) ), true ) : null;
    return is_array( $d ) ? $d : array( 'goalGalaxy' => 1, 'galaxies' => array() );
}
function stmsv_put( $p, $data ) {
    if ( ! isset( $data['goalGalaxy'] ) ) { $data = array( 'goalGalaxy' => 1 ) + $data; }
    $bytes = wp_json_encode( $data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
    if ( $bytes === false ) { return stmsv_err( 'stm_bad', 'That sky could not be read.', 400 ); }
    if ( strlen( $bytes ) > STMSV_MAX_BYTES ) { return stmsv_err( 'stm_big', 'That sky is too big to keep here (pictures make it big).', 413 ); }
    $m = get_post_meta( $p->ID, '_stmsv', true ); $m = is_array( $m ) ? $m : array();
    $f = stmsv_file( $p ); wp_mkdir_p( dirname( $f ) );
    if ( file_exists( $f ) ) {
        @rename( $f, stmsv_file( $p, (int) ( $m['rev'] ?? 0 ) ) );
        $old = glob( dirname( $f ) . '/sky-' . $p->ID . '-*.php' ) ?: array(); sort( $old );
        while ( count( $old ) > STMSV_KEEP ) { @unlink( array_shift( $old ) ); }
    }
    $tmp = $f . '.tmp';
    if ( file_put_contents( $tmp, STMSV_GUARD . $bytes, LOCK_EX ) === false || ! rename( $tmp, $f ) ) { return stmsv_err( 'stm_disk', 'The sky could not be saved on the server. Your work is still on your device.', 500 ); }
    $orbit = is_array( $data['orbit'] ?? null ) ? $data['orbit'] : array();
    $dev = $GLOBALS['stmsv_device'] ?? null;
    update_post_meta( $p->ID, '_stmsv', array( 'rev' => (int) ( $m['rev'] ?? 0 ) + 1, 'at' => time(), 'size' => strlen( $bytes ), 'device' => $dev ? (string) $dev['label'] : 'Dashboard',
        'orbit' => mb_substr( trim( preg_replace( '/[\x00-\x1f<>]/u', '', (string) ( $orbit['name'] ?? '' ) ) ), 0, 24 ), 'xp' => (int) ( $orbit['xp'] ?? 0 ),
        'goal' => mb_substr( (string) ( $data['goal']['title'] ?? '' ), 0, 120 ), 'galaxies' => is_array( $data['galaxies'] ?? null ) ? count( $data['galaxies'] ) : 0,
        'snacks' => is_array( $data['snacks'] ?? null ) ? count( $data['snacks'] ) : 0 ) );
    wp_update_post( array( 'ID' => $p->ID ) );
    return true;
}
function stmsv_delete( $p ) {
    foreach ( glob( stmsv_dir() . '/user-' . (int) $p->post_author . '/sky-' . (int) $p->ID . '{,-*}.php', GLOB_BRACE ) ?: array() as $f ) { @unlink( $f ); }
    wp_delete_post( $p->ID, true );
}
add_action( 'delete_user', function ( $uid ) { foreach ( stmsv_posts( $uid ) as $p ) { stmsv_delete( $p ); } } );

/* ---- the API the game uses ---------------------------------------------------------------------- */

add_action( 'rest_api_init', function () {
    $ns = 'starmatic/v1';
    $mine = array( 'permission_callback' => function () {
        if ( ! is_user_logged_in() ) { return stmsv_err( 'stm_out', 'Connect this device again.', 401 ); }
        return stmsv_can() ? true : stmsv_err( 'stm_no', 'This account can\'t keep Raeomatic skies here.', 403 );
    } );
    $sky = '/skies/(?P<id>\d+)';
    $gone = function () { return stmsv_err( 'stm_gone', 'That sky isn\'t in your account.', 404 ); };
    register_rest_route( $ns, '/me', $mine + array( 'methods' => 'GET', 'callback' => function () {
        $u = wp_get_current_user();
        return array( 'id' => $u->ID, 'name' => $u->display_name, 'skies' => array_map( 'stmsv_summary', stmsv_posts( $u->ID ) ), 'maxSkies' => (int) stmsv_opts()['max'] );
    } ) );
    register_rest_route( $ns, '/skies', $mine + array( 'methods' => 'GET', 'callback' => function () { return array_map( 'stmsv_summary', stmsv_posts( get_current_user_id() ) ); } ) );
    register_rest_route( $ns, '/skies', $mine + array( 'methods' => 'POST', 'callback' => function ( WP_REST_Request $r ) {
        $data = $r->get_param( 'data' ); $uid = get_current_user_id(); $max = (int) stmsv_opts()['max'];
        if ( ! stmsv_ok( $data ) ) { return stmsv_err( 'stm_bad', 'That isn\'t a Raeomatic sky file.', 400 ); }
        if ( count( stmsv_posts( $uid ) ) >= $max ) { return stmsv_err( 'stm_many', 'You have ' . $max . ' skies already. Delete one on your Profile page to make room.', 409 ); }
        $title = trim( sanitize_text_field( (string) $r->get_param( 'title' ) ) );
        $id = wp_insert_post( array( 'post_type' => 'stmsv_sky', 'post_status' => 'private', 'post_author' => $uid, 'post_title' => mb_substr( $title !== '' ? $title : ( (string) ( $data['goal']['title'] ?? '' ) ?: 'My sky' ), 0, 80 ) ), true );
        if ( is_wp_error( $id ) ) { return $id; }
        $p = get_post( $id ); $done = stmsv_put( $p, $data );
        if ( is_wp_error( $done ) ) { wp_delete_post( $id, true ); return $done; }
        return new WP_REST_Response( stmsv_summary( $p ) + array( 'data' => stmsv_data( $p ) ), 201 );
    } ) );
    register_rest_route( $ns, $sky, $mine + array( 'methods' => 'GET', 'callback' => function ( WP_REST_Request $r ) use ( $gone ) {
        $p = stmsv_post( $r['id'] ); if ( ! $p ) { return $gone(); }
        return $r->get_param( 'meta' ) ? stmsv_summary( $p ) : stmsv_summary( $p ) + array( 'data' => stmsv_data( $p ) );
    } ) );
    register_rest_route( $ns, $sky, $mine + array( 'methods' => 'PUT', 'callback' => function ( WP_REST_Request $r ) use ( $gone ) {
        $p = stmsv_post( $r['id'] ); if ( ! $p ) { return $gone(); }
        $data = $r->get_param( 'data' );
        if ( ! stmsv_ok( $data ) ) { return stmsv_err( 'stm_bad', 'That isn\'t a Raeomatic sky.', 400 ); }
        $now = stmsv_summary( $p );
        if ( (int) $r->get_param( 'base' ) !== $now['rev'] ) {
            return new WP_REST_Response( array( 'code' => 'stm_clash', 'message' => 'This sky was changed on another device.', 'sky' => $now + array( 'data' => stmsv_data( $p ) ) ), 409 );
        }
        $done = stmsv_put( $p, $data );
        return is_wp_error( $done ) ? $done : stmsv_summary( get_post( $p->ID ) );
    } ) );
    register_rest_route( $ns, $sky, $mine + array( 'methods' => 'DELETE', 'callback' => function ( WP_REST_Request $r ) use ( $gone ) {
        $p = stmsv_post( $r['id'] ); if ( ! $p ) { return $gone(); }
        stmsv_delete( $p ); return array( 'deleted' => true );
    } ) );
} );

/* ---- connect a device: /index.php?starmatic=connect ---------------------------------------------- */

add_action( 'init', function () {
    if ( ( $_GET['starmatic'] ?? '' ) !== 'connect' ) { return; }
    nocache_headers(); header( 'X-Frame-Options: DENY' ); header( 'Referrer-Policy: same-origin' );
    $ret = isset( $_REQUEST['return'] ) ? wp_unslash( (string) $_REQUEST['return'] ) : '';
    $state = preg_replace( '/[^A-Za-z0-9]/', '', (string) ( $_REQUEST['state'] ?? '' ) );
    $device = sanitize_text_field( wp_unslash( (string) ( $_REQUEST['device'] ?? '' ) ) );
    if ( ! stmsv_return_ok( $ret ) || $state === '' || strlen( $state ) > 64 ) {
        stmsv_shell( '<h1>That link doesn\'t work</h1><p>Open Raeomatic and choose <b>Save → Raeomatic account → Connect</b> to connect from there.</p>' . ( stmsv_has_app() ? '<p><a class="btn" href="' . esc_url( stmsv_app_url() ) . '">Open Raeomatic</a></p>' : '' ) );
    }
    $here = add_query_arg( array( 'starmatic' => 'connect', 'return' => rawurlencode( $ret ), 'state' => $state, 'device' => rawurlencode( $device ) ), home_url( '/index.php' ) );
    if ( ! is_user_logged_in() ) { wp_safe_redirect( wp_login_url( $here ) ); exit; }
    $u = wp_get_current_user();
    if ( ! stmsv_can( $u->ID ) ) { stmsv_shell( '<h1>Not this account</h1><p>This account can\'t keep Raeomatic skies on this site. <a href="' . esc_url( wp_logout_url( $here ) ) . '">Log out</a> and log in with another, or ask the site\'s owner.</p>' ); }
    if ( ( $_SERVER['REQUEST_METHOD'] ?? 'GET' ) === 'POST' && wp_verify_nonce( $_POST['n'] ?? '', 'stmsv_connect' ) ) {
        $to = strtok( $ret, '#' ) . '#' . http_build_query( array( 'stm_token' => stmsv_token_new( $u->ID, $device ), 'stm_state' => $state, 'stm_name' => $u->display_name ), '', '&', PHP_QUERY_RFC3986 );
        wp_redirect( $to, 303 ); exit;
    }
    stmsv_shell( '<form method="post"><h1>Connect Raeomatic?</h1><p>You\'re logged in to ' . esc_html( get_bloginfo( 'name' ) ) . ' as <b>' . esc_html( $u->display_name ) . '</b>.</p>'
        . '<p>Raeomatic on <b>' . esc_html( $device !== '' ? $device : 'this device' ) . '</b> will save your skies here, so they open on any device. You can sign a device out any time on your Profile page.</p>'
        . '<input type="hidden" name="n" value="' . esc_attr( wp_create_nonce( 'stmsv_connect' ) ) . '"><input type="hidden" name="return" value="' . esc_attr( $ret ) . '"><input type="hidden" name="state" value="' . esc_attr( $state ) . '"><input type="hidden" name="device" value="' . esc_attr( $device ) . '">'
        . '<button type="submit">Connect</button> <a class="btn" href="' . esc_url( $ret ) . '">Not now</a></form>' );
}, 1 );
function stmsv_shell( $body ) {
    header( 'Content-Type: text/html; charset=utf-8' );
    echo '<!doctype html><html lang="' . esc_attr( get_bloginfo( 'language' ) ) . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Connect Raeomatic</title>'
        . '<style>body{font:16px/1.5 system-ui,sans-serif;background:#0d1024;color:#eef;margin:0;padding:24px}main{max-width:520px;margin:10vh auto;background:#161a36;border-radius:18px;padding:24px}'
        . 'a{color:#9cf}button,.btn{display:inline-block;font:inherit;padding:10px 18px;border-radius:999px;border:1px solid #8af;background:#24306a;color:#eef;text-decoration:none;cursor:pointer}button{background:#ffd76a;color:#1b1b2f;border-color:#ffd76a;font-weight:600}'
        . 'button:focus-visible,a:focus-visible{outline:3px solid #ffd76a;outline-offset:2px}</style></head><body><main>' . $body . '</main></body></html>';
    exit;
}

/* ---- Profile page: your skies and devices --------------------------------------------------------- */

function stmsv_profile( $user ) {
    if ( ! stmsv_can( $user->ID ) || get_current_user_id() !== $user->ID && ! current_user_can( 'edit_user', $user->ID ) ) { return; }
    $act = function ( $do, $id ) use ( $user ) { return wp_nonce_url( add_query_arg( array( 'action' => 'stmsv', 'do' => $do, 'id' => $id, 'user' => $user->ID ), admin_url( 'admin-post.php' ) ), 'stmsv_' . $do . '_' . $id . '_' . $user->ID ); };
    $when = function ( $t ) { return $t ? wp_date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), (int) $t ) : ''; };
    echo '<h2 id="starmatic">Raeomatic skies</h2><table class="form-table" role="presentation"><tr><th>Skies</th><td>';
    $posts = stmsv_posts( $user->ID );
    if ( ! $posts ) { echo '<p>None yet. ' . ( stmsv_has_app() ? 'In <a href="' . esc_url( stmsv_app_url() ) . '">Raeomatic</a>, choose <b>Save → Raeomatic account → Connect</b>.' : '' ) . '</p>'; }
    foreach ( $posts as $p ) {
        $s = stmsv_summary( $p );
        echo '<p><b>' . esc_html( $s['title'] ) . '</b> · ' . intval( $s['galaxies'] ) . ' galaxies · saved ' . esc_html( $when( $s['updated'] ) ) . ( $s['device'] ? ' from ' . esc_html( $s['device'] ) : '' ) . '<br>'
            . ( stmsv_has_app() ? '<a href="' . esc_url( add_query_arg( 'stm_sky', $s['id'], stmsv_app_url() ) ) . '">Play</a> | ' : '' )
            . '<a href="' . esc_url( $act( 'get', $s['id'] ) ) . '">Download</a> | <a class="submitdelete" href="' . esc_url( $act( 'del', $s['id'] ) ) . '" onclick="return confirm(\'Delete this sky for good?\')">Delete</a></p>';
    }
    echo '</td></tr><tr><th>Devices that save here</th><td>';
    $devs = stmsv_devices( $user->ID );
    if ( ! $devs ) { echo '<p>None yet.</p>'; }
    foreach ( $devs as $d ) {
        echo '<p>' . esc_html( $d['label'] ) . ' · last used ' . esc_html( $when( $d['used'] ) ) . ' · <a href="' . esc_url( $act( 'out', $d['id'] ) ) . '">Sign out</a></p>';
    }
    echo '</td></tr></table>';
}
add_action( 'show_user_profile', 'stmsv_profile' );
add_action( 'edit_user_profile', 'stmsv_profile' );
add_action( 'admin_post_stmsv', function () {
    $uid = (int) ( $_GET['user'] ?? 0 ); $do = (string) ( $_GET['do'] ?? '' ); $id = (string) ( $_GET['id'] ?? '' );
    check_admin_referer( 'stmsv_' . $do . '_' . $id . '_' . $uid );
    if ( get_current_user_id() !== $uid && ! current_user_can( 'edit_user', $uid ) ) { wp_die( 'Not yours.', 403 ); }
    if ( $do === 'get' || $do === 'del' ) {
        $p = stmsv_post( (int) $id, $uid ); if ( ! $p ) { wp_die( 'That sky isn\'t here.', 404 ); }
        if ( $do === 'get' ) {
            nocache_headers(); header( 'Content-Type: application/json; charset=utf-8' );
            header( 'Content-Disposition: attachment; filename="' . sanitize_file_name( $p->post_title ) . '.json"' );
            echo wp_json_encode( stmsv_data( $p ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT ); exit;
        }
        stmsv_delete( $p );
    } elseif ( $do === 'out' ) {
        update_user_meta( $uid, 'stmsv_devices', array_values( array_filter( stmsv_devices( $uid ), function ( $d ) use ( $id ) { return ( $d['id'] ?? '' ) !== $id; } ) ) );
    }
    wp_safe_redirect( ( get_current_user_id() === $uid ? admin_url( 'profile.php' ) : get_edit_user_link( $uid ) ) . '#starmatic' ); exit;
} );

/* ---- Settings → Raeomatic saves -------------------------------------------------------------------- */

add_action( 'admin_menu', function () { add_options_page( 'Raeomatic saves', 'Raeomatic saves', 'manage_options', 'starmatic-saves', 'stmsv_settings' ); } );
function stmsv_settings() {
    if ( ! current_user_can( 'manage_options' ) ) { return; }
    if ( isset( $_POST['stmsv_save'] ) && check_admin_referer( 'stmsv_settings' ) ) {
        $games = array();
        foreach ( preg_split( '/\s+/', (string) wp_unslash( $_POST['games'] ?? '' ) ) as $g ) {
            $g = esc_url_raw( trim( $g ), array( 'https', 'http' ) );
            if ( $g !== '' && preg_match( '#^(https://|http://(localhost|127\.0\.0\.1)[:/])#', $g ) ) { $games[] = rtrim( $g, '/' ) . '/'; }
        }
        update_option( 'stmsv', array( 'who' => ( $_POST['who'] ?? '' ) === 'everyone' ? 'everyone' : 'admins', 'games' => implode( "\n", array_unique( $games ) ), 'max' => max( 1, min( 500, (int) ( $_POST['max'] ?? 50 ) ) ) ) );
        echo '<div class="notice notice-success"><p>Saved.</p></div>';
    }
    $o = stmsv_opts();
    echo '<div class="wrap"><h1>Raeomatic saves</h1>';
    echo stmsv_has_app() ? '<p>Play Raeomatic here: <a href="' . esc_url( stmsv_app_url() ) . '"><code>' . esc_html( stmsv_app_url() ) . '</code></a>. In the game, <b>Save → Raeomatic account → Connect</b> asks you to log in here once on each device. Your skies are on your <a href="' . esc_url( admin_url( 'profile.php#starmatic' ) ) . '">Profile</a> page.</p>'
        : '<p>This copy of the plugin has no game in it. Use the <b>starmatic-saves.zip</b> from Raeomatic\'s releases, which has the game set up to save here, or list where your copy is played below.</p>';
    echo '<form method="post">'; wp_nonce_field( 'stmsv_settings' );
    echo '<table class="form-table"><tr><th>Who can save skies here</th><td><label><input type="radio" name="who" value="admins"' . checked( $o['who'], 'admins', false ) . '> Only administrators (just you, on most sites)</label><br>'
       . '<label><input type="radio" name="who" value="everyone"' . checked( $o['who'], 'everyone', false ) . '> Anyone with an account on this site</label></td></tr>'
       . '<tr><th><label for="stmsv-max">Skies per account</label></th><td><input id="stmsv-max" name="max" type="number" min="1" max="500" value="' . intval( $o['max'] ) . '"></td></tr>'
       . '<tr><th><label for="stmsv-games">Other copies of the game</label></th><td><textarea id="stmsv-games" name="games" rows="3" class="large-text code" placeholder="https://you.example/starmatic/">' . esc_textarea( $o['games'] ) . '</textarea>'
       . '<p class="description">Addresses where another copy of Raeomatic is played that may connect here, one per line, each with https. Leave it empty to use only the copy in this plugin.</p></td></tr></table>';
    echo '<p><button class="button button-primary" name="stmsv_save" value="1">Save</button></p></form></div>';
}
add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), function ( $l ) {
    array_unshift( $l, '<a href="' . esc_url( admin_url( 'options-general.php?page=starmatic-saves' ) ) . '">Settings</a>' );
    if ( stmsv_has_app() ) { array_unshift( $l, '<a href="' . esc_url( stmsv_app_url() ) . '">Play</a>' ); }
    return $l;
} );
