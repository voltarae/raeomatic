#!/usr/bin/env bash
# Tests for Raeomatic's own accounts (server/raeomatic-accounts): a throwaway WordPress on SQLite with the plugin in
# wp-content/mu-plugins and the game's index.html beside it, served by PHP's own web server.
# Usage: server/test/run.sh   (WP_SRC and SQLITE_SRC work as in selfhost/test/run-wp.sh)
set -u
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd)
export PORT=${PORT:-8893} WORK=$(mktemp -d)
export WP_ROOT="$WORK/wp" SITE="http://127.0.0.1:$PORT"
trap 'kill ${PHP_PID:-} 2>/dev/null; rm -rf "$WORK"' EXIT
if [ -n "${WP_SRC:-}" ]; then cp -r "$WP_SRC" "$WP_ROOT"
else curl -sSfL https://wordpress.org/latest.tar.gz | tar xz -C "$WORK" && mv "$WORK/wordpress" "$WP_ROOT" || { echo "Couldn't download WordPress"; exit 1; }; fi
SQ="$WP_ROOT/wp-content/plugins/sqlite-database-integration"
mkdir -p "$WP_ROOT/wp-content/plugins" "$WP_ROOT/wp-content/database" "$WP_ROOT/wp-content/mu-plugins" "$WP_ROOT/wp-content/test-mail"
if [ -n "${SQLITE_SRC:-}" ]; then cp -rL "$SQLITE_SRC" "$SQ"
else
  curl -sSfL -o "$WORK/sq.zip" https://github.com/WordPress/sqlite-database-integration/archive/refs/tags/v2.1.16.zip || { echo "Couldn't download the SQLite plugin"; exit 1; }
  mkdir -p "$WORK/sq" && (cd "$WORK/sq" && unzip -q ../sq.zip) && mv "$WORK"/sq/*/ "$SQ"
fi
sed -e "s#{SQLITE_IMPLEMENTATION_FOLDER_PATH}#$SQ#" -e "s#{SQLITE_PLUGIN}#sqlite-database-integration/load.php#" "$SQ/db.copy" > "$WP_ROOT/wp-content/db.php"
salt() { head -c 24 /dev/urandom | base64 | tr -d '/+='; }
cat > "$WP_ROOT/wp-config.php" <<PHP
<?php
define( 'DB_NAME', 'wp' ); define( 'DB_USER', 'wp' ); define( 'DB_PASSWORD', 'wp' ); define( 'DB_HOST', 'localhost' );
define( 'DB_CHARSET', 'utf8' ); define( 'DB_COLLATE', '' );
define( 'DB_DIR', '$WP_ROOT/wp-content/database/' ); define( 'DB_FILE', '.ht.sqlite' );
define( 'AUTH_KEY', '$(salt)' ); define( 'SECURE_AUTH_KEY', '$(salt)' ); define( 'LOGGED_IN_KEY', '$(salt)' ); define( 'NONCE_KEY', '$(salt)' );
define( 'AUTH_SALT', '$(salt)' ); define( 'SECURE_AUTH_SALT', '$(salt)' ); define( 'LOGGED_IN_SALT', '$(salt)' ); define( 'NONCE_SALT', '$(salt)' );
define( 'WP_HOME', '$SITE' ); define( 'WP_SITEURL', '$SITE' );
define( 'WP_DEBUG', true ); define( 'WP_DEBUG_DISPLAY', false ); define( 'WP_DEBUG_LOG', '$WORK/debug.log' );
define( 'DISABLE_WP_CRON', true ); define( 'AUTOMATIC_UPDATER_DISABLED', true ); define( 'WP_HTTP_BLOCK_EXTERNAL', true );
define( 'RAEO_SAVES_DIR', '$WORK/saves' );
\$table_prefix = 'wp_';
if ( ! defined( 'ABSPATH' ) ) { define( 'ABSPATH', __DIR__ . '/' ); }
require_once ABSPATH . 'wp-settings.php';
PHP
# the plugin, as tools/deploy.py puts it, and the game's page
cp -r "$ROOT/server/raeomatic-accounts.php" "$ROOT/server/raeomatic-accounts" "$WP_ROOT/wp-content/mu-plugins/"
cp "$ROOT/index.html" "$WP_ROOT/index.html"
# emails go to files, so the tests can read the sign-up code
cat > "$WP_ROOT/wp-content/mu-plugins/zz-test-mail.php" <<'PHP'
<?php
define( 'RAEO_TEST_MAIL', true );
add_filter( 'pre_wp_mail', function ( $r, $a ) {
    $to = is_array( $a['to'] ) ? $a['to'][0] : $a['to'];
    file_put_contents( WP_CONTENT_DIR . '/test-mail/' . strtolower( $to ) . '.txt', $a['subject'] . "\n\n" . $a['message'] );
    return true;
}, 10, 2 );
PHP
php -r '
$_SERVER["HTTP_HOST"] = parse_url(getenv("SITE"), PHP_URL_HOST) . ":" . parse_url(getenv("SITE"), PHP_URL_PORT);
define("WP_INSTALLING", true); require getenv("WP_ROOT") . "/wp-load.php"; require_once ABSPATH . "wp-admin/includes/upgrade.php";
wp_install("Raeomatic accounts test", "owner", "owner@example.com", true, "", "owner-pass-1");' || { echo "WordPress setup failed"; exit 1; }
cat > "$WP_ROOT/router.php" <<'PHP'
<?php $p = parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH ); $f = __DIR__ . $p;
if ( $p !== '/' && file_exists( $f ) && ! is_dir( $f ) && substr( $p, -4 ) !== '.php' ) { return false; }
if ( substr( $p, -4 ) === '.php' && file_exists( $f ) ) { chdir( dirname( $f ) ); require $f; return; }
require __DIR__ . '/index.php';
PHP
PHP_CLI_SERVER_WORKERS=4 php -S "127.0.0.1:$PORT" -t "$WP_ROOT" "$WP_ROOT/router.php" >"$WORK/php.log" 2>&1 &
PHP_PID=$!
for i in $(seq 50); do curl -s -o /dev/null "$SITE/index.php" && break; sleep 0.2; done
node --test --test-concurrency=1 "$HERE/accounts.test.mjs"; fail=$?
notes=$(grep -i "raeomatic-accounts" "$WORK/debug.log" 2>/dev/null | grep -iv deprecated | head -20)
[ -n "$notes" ] && { echo "── PHP notices from the plugin"; echo "$notes"; fail=1; }
exit $fail
