<?php
/**
 * Raeomatic save place: one PHP file that keeps your Raeomatic skies on your own web hosting.
 * Part of Raeomatic by Volta Rae (https://github.com/voltarae/starmatic), AGPL-3.0-or-later.
 *
 * Put it in the same folder as your copy of Raeomatic (the starmatic-selfhost-php zip has both, set up),
 * on any host with PHP 7.4 or newer. Upload it over SFTP, open it in your browser, and it walks you through
 * choosing a password. In the game, Save → Save place → Connect asks for that password once per device; each
 * device then keeps its own pass, which you can sign out here.
 *
 * Your skies stay on your host, in a folder this file makes beside itself (a random name, and every file in it
 * starts with a PHP line that refuses to show it). Nothing is sent anywhere else.
 */

/* ---- settings: change these, then upload the file again ---------------------------------------- */

// Paste the line this page gives you when you first open it (a hash of your password, not the password).
const STARMATIC_PASSWORD_HASH = '';

// Optional: where to keep the skies. Empty: a folder beside this file. Better, if your host allows it: a folder
// outside your web folder, like '/home/you/starmatic-saves'.
const STARMATIC_DATA = '';

// Optional: which copies of the game may save here, like 'https://you.example'. Empty: any, since the pass, not
// the address, is what lets a device in.
const STARMATIC_GAMES = '';

const STARMATIC_MAX_SKIES = 50;           // skies kept here
const STARMATIC_KEEP_VERSIONS = 15;       // earlier versions kept of each sky
const STARMATIC_MAX_DEVICES = 20;         // devices with a pass

/* ------------------------------------------------------------------------------------------------- */

const STM_MAX_BYTES = 12 * 1024 * 1024;
const STM_GUARD = "<?php http_response_code(404); exit; ?>\n";
error_reporting( 0 );
header( 'X-Content-Type-Options: nosniff' );
header( 'Referrer-Policy: no-referrer' );

if ( isset( $_GET['r'] ) ) { stm_api( (string) $_GET['r'] ); }
stm_page();

/* ---- storage --------------------------------------------------------------------------------------- */

function stm_dir() {
    static $dir = null;
    if ( $dir ) { return $dir; }
    if ( STARMATIC_DATA !== '' ) { $dir = rtrim( STARMATIC_DATA, '/\\' ); }
    else {
        $found = glob( __DIR__ . '/starmatic-data-*', GLOB_ONLYDIR );
        $dir = $found ? $found[0] : __DIR__ . '/starmatic-data-' . bin2hex( random_bytes( 8 ) );
    }
    if ( ! is_dir( $dir . '/skies' ) && ! @mkdir( $dir . '/skies', 0700, true ) ) { stm_fail( 500, 'The save place can\'t make its folder. Check that PHP can write to the folder this file is in.' ); }
    if ( ! file_exists( $dir . '/.htaccess' ) ) {
        @file_put_contents( $dir . '/.htaccess', "Require all denied\nDeny from all\n" );
        @file_put_contents( $dir . '/index.php', STM_GUARD );
    }
    return $dir;
}
/** Read one of the save place's files (JSON after the guard line). */
function stm_read( $name, $fallback = array() ) {
    $f = stm_dir() . '/' . $name . '.php';
    if ( ! is_readable( $f ) ) { return $fallback; }
    $raw = (string) file_get_contents( $f );
    $raw = strpos( $raw, STM_GUARD ) === 0 ? substr( $raw, strlen( STM_GUARD ) ) : '';
    $d = json_decode( $raw, true );
    return is_array( $d ) ? $d : $fallback;
}
function stm_write( $name, $data ) {
    $f = stm_dir() . '/' . $name . '.php';
    $bytes = json_encode( $data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
    if ( $bytes === false ) { stm_fail( 400, 'That sky could not be read.' ); }
    $tmp = $f . '.' . bin2hex( random_bytes( 4 ) ) . '.tmp';
    if ( file_put_contents( $tmp, STM_GUARD . $bytes, LOCK_EX ) === false || ! rename( $tmp, $f ) ) {
        @unlink( $tmp );
        stm_fail( 500, 'The sky could not be saved on the server. Your work is still on your device.' );
    }
    return strlen( $bytes );
}
/** One change at a time. */
function stm_lock() {
    static $h = null;
    if ( ! $h ) { $h = fopen( stm_dir() . '/lock', 'c' ); flock( $h, LOCK_EX ); }
}
function stm_key() {
    $k = stm_read( 'key', null );
    if ( ! $k ) { $k = array( 'k' => bin2hex( random_bytes( 32 ) ) ); stm_write( 'key', $k ); }
    return $k['k'];
}

/* ---- password, passes, and too many tries ------------------------------------------------------- */

function stm_ready() { return strpos( STARMATIC_PASSWORD_HASH, '$' ) === 0; }
function stm_password_ok( $pass ) { return stm_ready() && is_string( $pass ) && password_verify( $pass, STARMATIC_PASSWORD_HASH ); }
function stm_ip() { return hash_hmac( 'sha256', (string) ( $_SERVER['REMOTE_ADDR'] ?? '' ), stm_key() ); }
/** No more than 10 wrong passwords in 15 minutes from one address. */
function stm_tries( $wrong = false ) {
    stm_lock();
    $all = stm_read( 'tries' ); $ip = stm_ip(); $now = time();
    foreach ( $all as $k => $t ) { $all[ $k ] = array_values( array_filter( (array) $t, function ( $x ) use ( $now ) { return $x > $now - 900; } ) ); if ( ! $all[ $k ] ) { unset( $all[ $k ] ); } }
    if ( $wrong ) { $all[ $ip ][] = $now; }
    stm_write( 'tries', $all );
    return count( $all[ $ip ] ?? array() );
}
function stm_devices() { return stm_read( 'devices' ); }
function stm_new_pass( $label ) {
    stm_lock();
    $list = stm_devices();
    usort( $list, function ( $a, $b ) { return ( $b['used'] ?? 0 ) <=> ( $a['used'] ?? 0 ); } );
    $list = array_slice( $list, 0, STARMATIC_MAX_DEVICES - 1 );
    $id = bin2hex( random_bytes( 4 ) ); $secret = bin2hex( random_bytes( 24 ) );
    $label = trim( preg_replace( '/[^\p{L}\p{N} .,()\/-]/u', '', (string) $label ) );
    $list[] = array( 'id' => $id, 'hash' => hash_hmac( 'sha256', $secret, stm_key() ), 'label' => mb_substr( $label !== '' ? $label : 'A device', 0, 60 ), 'made' => time(), 'used' => time() );
    stm_write( 'devices', $list );
    return $id . '.' . $secret;
}
/** The device this pass belongs to, or null. */
function stm_device( $pass ) {
    if ( ! stm_ready() || ! is_string( $pass ) || ! preg_match( '/^([0-9a-f]{8})\.([0-9a-f]{48})$/', $pass, $m ) ) { return null; }
    $want = hash_hmac( 'sha256', $m[2], stm_key() );
    foreach ( stm_devices() as $i => $d ) {
        if ( ( $d['id'] ?? '' ) === $m[1] && hash_equals( (string) ( $d['hash'] ?? '' ), $want ) ) {
            if ( time() - (int) ( $d['used'] ?? 0 ) > 3600 ) { stm_lock(); $l = stm_devices(); if ( isset( $l[ $i ] ) ) { $l[ $i ]['used'] = time(); stm_write( 'devices', $l ); } }
            return $d;
        }
    }
    return null;
}
function stm_name() { return preg_replace( '/:\d+$/', '', (string) ( $_SERVER['HTTP_HOST'] ?? 'your save place' ) ); }

/* ---- skies ------------------------------------------------------------------------------------------ */

function stm_index() { return stm_read( 'skies' ); }   // {id: summary}
function stm_sky_ok( $d ) { return is_array( $d ) && ( isset( $d['goalGalaxy'] ) || isset( $d['galaxies'] ) ) && ( ! isset( $d['galaxies'] ) || is_array( $d['galaxies'] ) ); }
function stm_put( $id, $title, $data, $device ) {
    if ( ! isset( $data['goalGalaxy'] ) ) { $data = array( 'goalGalaxy' => 1 ) + $data; }
    $all = stm_index(); $old = $all[ $id ] ?? null;
    if ( $old ) {
        $hist = 'skies/sky-' . $id . '-' . sprintf( '%06d', $old['rev'] );
        @rename( stm_dir() . '/skies/sky-' . $id . '.php', stm_dir() . '/' . $hist . '.php' );
        $keep = glob( stm_dir() . '/skies/sky-' . $id . '-*.php' ) ?: array();
        sort( $keep );
        while ( count( $keep ) > STARMATIC_KEEP_VERSIONS ) { @unlink( array_shift( $keep ) ); }
    }
    $size = stm_write( 'skies/sky-' . $id, $data );
    $orbit = is_array( $data['orbit'] ?? null ) ? $data['orbit'] : array();
    $all[ $id ] = array( 'id' => (int) $id, 'title' => $title !== null ? $title : ( $old['title'] ?? 'My sky' ), 'rev' => (int) ( $old['rev'] ?? 0 ) + 1, 'updated' => time(),
        'device' => (string) ( $device['label'] ?? '' ), 'size' => $size, 'orbit' => mb_substr( trim( preg_replace( '/[\x00-\x1f<>]/u', '', (string) ( $orbit['name'] ?? '' ) ) ), 0, 24 ),
        'level' => (int) ( $orbit['xp'] ?? 0 ), 'goal' => mb_substr( (string) ( $data['goal']['title'] ?? '' ), 0, 120 ),
        'galaxies' => is_array( $data['galaxies'] ?? null ) ? count( $data['galaxies'] ) : 0, 'snacks' => is_array( $data['snacks'] ?? null ) ? count( $data['snacks'] ) : 0 );
    stm_write( 'skies', $all );
    return $all[ $id ];
}
function stm_list() { $l = array_values( stm_index() ); usort( $l, function ( $a, $b ) { return $b['updated'] <=> $a['updated']; } ); return $l; }
function stm_sky_data( $id ) { return stm_read( 'skies/sky-' . (int) $id, array( 'goalGalaxy' => 1, 'galaxies' => array() ) ); }
function stm_delete( $id ) {
    stm_lock();
    $all = stm_index(); unset( $all[ $id ] ); stm_write( 'skies', $all );
    foreach ( glob( stm_dir() . '/skies/sky-' . (int) $id . '{,-*}.php', GLOB_BRACE ) ?: array() as $f ) { @unlink( $f ); }
}

/* ---- the API the game uses: ?r=/me, ?r=/skies, ?r=/skies/<id>, ?r=/devices, ?r=/connect ----------- */

function stm_json( $status, $body ) {
    http_response_code( $status );
    header( 'Content-Type: application/json; charset=utf-8' );
    header( 'Cache-Control: no-store' );
    echo json_encode( $body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
    exit;
}
function stm_fail( $status, $msg ) {
    if ( isset( $_GET['r'] ) ) { stm_json( $status, array( 'message' => $msg ) ); }
    http_response_code( $status ); echo htmlspecialchars( $msg ); exit;
}
function stm_cors() {
    $origin = (string) ( $_SERVER['HTTP_ORIGIN'] ?? '' );
    if ( STARMATIC_GAMES === '' ) { header( 'Access-Control-Allow-Origin: *' ); }
    elseif ( $origin !== '' && in_array( rtrim( $origin, '/' ), array_map( function ( $g ) { return rtrim( trim( $g ), '/' ); }, explode( ',', STARMATIC_GAMES ) ), true ) ) {
        header( 'Access-Control-Allow-Origin: ' . $origin ); header( 'Vary: Origin' );
    }
    header( 'Access-Control-Allow-Headers: Content-Type, X-Starmatic-Token' );
    header( 'Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS' );
    header( 'Access-Control-Max-Age: 600' );
}
function stm_api( $route ) {
    stm_cors();
    $m = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ( $m === 'OPTIONS' ) { http_response_code( 204 ); exit; }
    if ( ! stm_ready() ) { stm_json( 503, array( 'message' => 'This save place isn\'t set up yet. Open it in a browser to choose its password.' ) ); }
    $raw = file_get_contents( 'php://input', false, null, 0, STM_MAX_BYTES + 4096 );
    $body = $raw ? json_decode( $raw, true ) : array();
    if ( strlen( (string) $raw ) > STM_MAX_BYTES + 4000 ) { stm_json( 413, array( 'message' => 'That sky is too big to keep here (pictures make it big).' ) ); }
    $body = is_array( $body ) ? $body : array();
    $route = '/' . trim( $route, '/' );

    if ( $route === '/connect' && $m === 'POST' ) {
        if ( stm_tries() >= 10 ) { stm_json( 429, array( 'message' => 'Too many wrong passwords. Wait 15 minutes and try again.' ) ); }
        if ( ! stm_password_ok( $body['password'] ?? '' ) ) { stm_tries( true ); usleep( 400000 ); stm_json( 401, array( 'message' => 'That password isn\'t right.' ) ); }
        stm_json( 200, array( 'token' => stm_new_pass( $body['device'] ?? '' ), 'name' => stm_name() ) );
    }
    $dev = stm_device( (string) ( $_SERVER['HTTP_X_STARMATIC_TOKEN'] ?? '' ) );
    if ( ! $dev ) { stm_json( 401, array( 'message' => 'Connect this device again.' ) ); }
    $gone = array( 'code' => 'stm_gone', 'message' => 'That sky isn\'t in this save place.' );

    if ( $route === '/me' && $m === 'GET' ) { stm_json( 200, array( 'name' => stm_name(), 'skies' => stm_list(), 'maxSkies' => STARMATIC_MAX_SKIES ) ); }
    if ( $route === '/skies' && $m === 'GET' ) { stm_json( 200, stm_list() ); }
    if ( $route === '/skies' && $m === 'POST' ) {
        $data = $body['data'] ?? null;
        if ( ! stm_sky_ok( $data ) ) { stm_json( 400, array( 'message' => 'That isn\'t a Raeomatic sky file.' ) ); }
        stm_lock();
        $all = stm_index();
        if ( count( $all ) >= STARMATIC_MAX_SKIES ) { stm_json( 409, array( 'code' => 'stm_many', 'message' => 'This save place has ' . STARMATIC_MAX_SKIES . ' skies already. Delete one on its page to make room.' ) ); }
        $meta = stm_read( 'meta', array( 'next' => 1 ) ); $id = (int) $meta['next']; $meta['next'] = $id + 1; stm_write( 'meta', $meta );
        $title = mb_substr( trim( strip_tags( (string) ( $body['title'] ?? '' ) ) ), 0, 80 );
        $s = stm_put( $id, $title !== '' ? $title : ( trim( (string) ( $data['goal']['title'] ?? '' ) ) ?: 'My sky' ), $data, $dev );
        stm_json( 201, $s + array( 'data' => stm_sky_data( $id ) ) );
    }
    if ( preg_match( '#^/skies/(\d+)$#', $route, $x ) ) {
        $id = (int) $x[1];
        if ( $m === 'GET' ) { $s = stm_index()[ $id ] ?? null; if ( ! $s ) { stm_json( 404, $gone ); } stm_json( 200, ! empty( $_GET['meta'] ) ? $s : $s + array( 'data' => stm_sky_data( $id ) ) ); }
        if ( $m === 'PUT' ) {
            $data = $body['data'] ?? null;
            if ( ! stm_sky_ok( $data ) ) { stm_json( 400, array( 'message' => 'That isn\'t a Raeomatic sky.' ) ); }
            stm_lock();
            $s = stm_index()[ $id ] ?? null; if ( ! $s ) { stm_json( 404, $gone ); }
            if ( (int) ( $body['base'] ?? -1 ) !== (int) $s['rev'] ) {
                stm_json( 409, array( 'code' => 'stm_clash', 'message' => 'This sky was changed on another device.', 'sky' => $s + array( 'data' => stm_sky_data( $id ) ) ) );
            }
            stm_json( 200, stm_put( $id, null, $data, $dev ) );
        }
        if ( $m === 'DELETE' ) { if ( ! isset( stm_index()[ $id ] ) ) { stm_json( 404, $gone ); } stm_delete( $id ); stm_json( 200, array( 'deleted' => true ) ); }
    }
    if ( $route === '/devices' && $m === 'GET' ) {
        stm_json( 200, array_map( function ( $d ) use ( $dev ) { return array( 'id' => $d['id'], 'label' => $d['label'], 'made' => $d['made'], 'used' => $d['used'], 'this' => $d['id'] === $dev['id'] ); }, stm_devices() ) );
    }
    if ( preg_match( '#^/devices/([0-9a-f]{8}|all)$#', $route, $x ) && $m === 'DELETE' ) {
        stm_lock();
        stm_write( 'devices', $x[1] === 'all' ? array() : array_values( array_filter( stm_devices(), function ( $d ) use ( $x ) { return $d['id'] !== $x[1]; } ) ) );
        stm_json( 200, array( 'signedOut' => $x[1] ) );
    }
    stm_json( 404, array( 'message' => 'Not something this save place does.' ) );
}

/* ---- the page you open in a browser: set up, then see your skies and devices ---------------------- */

function stm_page() {
    header( 'X-Frame-Options: DENY' );
    header( "Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'" );
    header( 'Cache-Control: no-store' );
    $post = ( $_SERVER['REQUEST_METHOD'] ?? 'GET' ) === 'POST';
    if ( ! stm_ready() ) {
        $out = '<h1>Set up your Raeomatic save place</h1>';
        if ( $post && isset( $_POST['new'] ) ) {
            $p = (string) $_POST['new'];
            if ( strlen( $p ) < 10 ) { $out .= '<p class="bad">Use at least 10 characters. A few words in a row is easy to remember and hard to guess.</p>'; }
            elseif ( $p !== (string) ( $_POST['again'] ?? '' ) ) { $out .= '<p class="bad">The two passwords aren\'t the same. Try again.</p>'; }
            else {
                $line = "const STARMATIC_PASSWORD_HASH = '" . password_hash( $p, PASSWORD_DEFAULT ) . "';";
                stm_show( $out . '<p>Nearly done. In <b>' . htmlspecialchars( basename( __FILE__ ) ) . '</b> on your computer, replace the line</p><pre>const STARMATIC_PASSWORD_HASH = \'\';</pre><p>with this one, then upload the file again:</p><pre class="pick">' . htmlspecialchars( $line ) . '</pre><p>This is a scrambled form of your password: the password itself isn\'t kept anywhere. Then open Raeomatic, choose <b>Save → Save place → Connect</b>, and type your password.</p>' );
            }
        }
        stm_show( $out . '<p>Choose the password your devices will type once to connect. Nobody can save here or see your skies without it.</p>'
            . '<form method="post"><label>Password<input type="password" name="new" minlength="10" autocomplete="new-password" required></label>'
            . '<label>Same password again<input type="password" name="again" minlength="10" autocomplete="new-password" required></label><button>Next</button></form>'
            . '<p class="hint">Nothing is saved until you paste the line this gives you into the file.</p>' );
    }
    session_name( 'starmatic_save' );
    session_set_cookie_params( array( 'lifetime' => 0, 'path' => strtok( (string) ( $_SERVER['REQUEST_URI'] ?? '/' ), '?' ), 'secure' => ! empty( $_SERVER['HTTPS'] ) && $_SERVER['HTTPS'] !== 'off', 'httponly' => true, 'samesite' => 'Strict' ) );
    session_start();
    $msg = '';
    if ( $post && isset( $_POST['pass'] ) ) {
        if ( stm_tries() >= 10 ) { $msg = '<p class="bad">Too many wrong passwords. Wait 15 minutes and try again.</p>'; }
        elseif ( stm_password_ok( $_POST['pass'] ) ) { session_regenerate_id( true ); $_SESSION['in'] = 1; $_SESSION['n'] = bin2hex( random_bytes( 16 ) ); }
        else { stm_tries( true ); usleep( 400000 ); $msg = '<p class="bad">That password isn\'t right.</p>'; }
    }
    if ( empty( $_SESSION['in'] ) ) {
        stm_show( '<h1>Your Raeomatic save place</h1>' . $msg . '<p>Type the password to see your skies and the devices that save here.</p><form method="post"><label>Password<input type="password" name="pass" autocomplete="current-password" required autofocus></label><button>Open</button></form>' );
    }
    $ok = $post && hash_equals( (string) ( $_SESSION['n'] ?? '' ), (string) ( $_POST['n'] ?? '' ) );
    if ( $ok && isset( $_POST['out'] ) ) { session_destroy(); header( 'Location: ' . basename( __FILE__ ), true, 303 ); exit; }
    if ( $ok && isset( $_POST['get'] ) && isset( stm_index()[ (int) $_POST['get'] ] ) ) {
        $s = stm_index()[ (int) $_POST['get'] ];
        header( 'Content-Type: application/json; charset=utf-8' );
        header( 'Content-Disposition: attachment; filename="' . preg_replace( '/[^A-Za-z0-9 _-]/', '', $s['title'] ) . '.json"' );
        echo json_encode( stm_sky_data( $s['id'] ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT ); exit;
    }
    if ( $ok && isset( $_POST['del'] ) && isset( stm_index()[ (int) $_POST['del'] ] ) ) {
        $s = stm_index()[ (int) $_POST['del'] ];
        if ( empty( $_POST['sure'] ) ) {
            stm_show( '<h1>Delete “' . htmlspecialchars( $s['title'] ) . '”?</h1><p>It goes from this save place for good, with its earlier versions. Devices that had it open keep their own copy.</p>'
                . '<form method="post"><input type="hidden" name="n" value="' . htmlspecialchars( $_SESSION['n'] ) . '"><input type="hidden" name="sure" value="1">'
                . '<button class="danger" name="del" value="' . intval( $s['id'] ) . '">Delete for good</button> <a href="' . htmlspecialchars( basename( __FILE__ ) ) . '" style="color:#8af">Keep it</a></form>' );
        }
        stm_delete( (int) $s['id'] ); $msg = '<p class="good">Deleted “' . htmlspecialchars( $s['title'] ) . '”.</p>';
    }
    if ( $ok && isset( $_POST['dev'] ) ) {
        stm_lock(); $d = (string) $_POST['dev'];
        stm_write( 'devices', $d === 'all' ? array() : array_values( array_filter( stm_devices(), function ( $x ) use ( $d ) { return $x['id'] !== $d; } ) ) );
        $msg = '<p class="good">' . ( $d === 'all' ? 'Every device is signed out.' : 'That device is signed out.' ) . '</p>';
    }
    $n = '<input type="hidden" name="n" value="' . htmlspecialchars( $_SESSION['n'] ) . '">';
    $when = function ( $t ) { return $t ? gmdate( 'j M Y, H:i', (int) $t ) . ' UTC' : ''; };
    $out = '<h1>Your Raeomatic save place</h1>' . $msg . '<h2>Skies</h2>';
    $skies = stm_list();
    if ( ! $skies ) { $out .= '<p>No skies yet. In Raeomatic, choose <b>Save → Save place → Connect</b>.</p>'; }
    foreach ( $skies as $s ) {
        $out .= '<div class="row"><span><b>' . htmlspecialchars( $s['title'] ) . '</b><br><span class="hint">' . ( $s['orbit'] !== '' ? htmlspecialchars( $s['orbit'] ) . ' · ' : '' ) . intval( $s['galaxies'] ) . ' galaxies · saved ' . $when( $s['updated'] ) . ( $s['device'] !== '' ? ' from ' . htmlspecialchars( $s['device'] ) : '' ) . '</span></span>'
            . '<form method="post">' . $n . '<button name="get" value="' . intval( $s['id'] ) . '">Download</button></form>'
            . '<form method="post">' . $n . '<button class="danger" name="del" value="' . intval( $s['id'] ) . '" formnovalidate>Delete</button></form></div>';
    }
    $out .= '<h2>Devices that save here</h2>';
    $devs = stm_devices();
    if ( ! $devs ) { $out .= '<p>None yet.</p>'; }
    foreach ( $devs as $d ) {
        $out .= '<div class="row"><span><b>' . htmlspecialchars( $d['label'] ) . '</b><br><span class="hint">connected ' . $when( $d['made'] ) . ', last used ' . $when( $d['used'] ) . '</span></span><form method="post">' . $n . '<button name="dev" value="' . htmlspecialchars( $d['id'] ) . '">Sign out</button></form></div>';
    }
    if ( $devs ) { $out .= '<form method="post">' . $n . '<button name="dev" value="all">Sign out every device</button></form>'; }
    $out .= '<form method="post">' . $n . '<p><button name="out" value="1">Lock this page</button></p></form>';
    stm_show( $out );
}
function stm_show( $body ) {
    header( 'Content-Type: text/html; charset=utf-8' );
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
        . '<title>Raeomatic save place</title><style>body{font:16px/1.5 system-ui,sans-serif;background:#0d1024;color:#eef;margin:0;padding:24px}main{max-width:560px;margin:auto}'
        . 'h1{font-size:1.5rem}h2{font-size:1.1rem;margin-top:28px}label{display:block;margin:12px 0}input{display:block;width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid #556;background:#161a36;color:#eef;font:inherit}'
        . 'button{font:inherit;padding:8px 14px;border-radius:999px;border:1px solid #8af;background:#24306a;color:#eef;cursor:pointer}button.danger{border-color:#f88;background:#4a1d2a}button:focus-visible,input:focus-visible{outline:3px solid #ffd76a;outline-offset:2px}'
        . '.row{display:flex;gap:10px;align-items:center;padding:10px 0;border-top:1px solid #334}.row span{flex:1}.row form{margin:0}.hint{color:#aab;font-size:.9rem}.bad{color:#ffb3b3}.good{color:#b6f5c8}'
        . 'pre{white-space:pre-wrap;word-break:break-all;background:#161a36;padding:10px;border-radius:10px}.pick{user-select:all;border:1px solid #ffd76a}</style></head><body><main>' . $body . '</main></body></html>';
    exit;
}
