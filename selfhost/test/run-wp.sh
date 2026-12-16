#!/usr/bin/env bash
# Tests for the WordPress plugin (selfhost/wordpress/starmatic-saves): a throwaway WordPress on SQLite with the
# plugin and its copy of the game (from tools/build_selfhost.py), served by PHP's own web server.
# Usage: selfhost/test/run-wp.sh
#   WP_SRC      a WordPress folder to copy (otherwise the latest WordPress is downloaded from wordpress.org)
#   SQLITE_SRC  the SQLite Database Integration plugin folder (otherwise downloaded from GitHub)
set -u
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd)
export PORT=${PORT:-8892} WORK=$(mktemp -d)
export WP_ROOT="$WORK/wp" SITE="http://127.0.0.1:$PORT"
trap 'kill ${PHP_PID:-} 2>/dev/null; rm -rf "$WORK"' EXIT
if [ -n "${WP_SRC:-}" ]; then cp -r "$WP_SRC" "$WP_ROOT"
else curl -sSfL https://wordpress.org/latest.tar.gz | tar xz -C "$WORK" && mv "$WORK/wordpress" "$WP_ROOT" || { echo "Couldn't download WordPress"; exit 1; }; fi
SQ="$WP_ROOT/wp-content/plugins/sqlite-database-integration"
mkdir -p "$WP_ROOT/wp-content/plugins" "$WP_ROOT/wp-content/database"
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
\$table_prefix = 'wp_';
if ( ! defined( 'ABSPATH' ) ) { define( 'ABSPATH', __DIR__ . '/' ); }
require_once ABSPATH . 'wp-settings.php';
PHP
python3 "$ROOT/tools/build_selfhost.py" --out "$WORK/dist" >/dev/null || exit 1
(cd "$WP_ROOT/wp-content/plugins" && unzip -q "$WORK/dist/starmatic-saves.zip")
php -r '
$_SERVER["HTTP_HOST"] = parse_url(getenv("SITE"), PHP_URL_HOST) . ":" . parse_url(getenv("SITE"), PHP_URL_PORT);
define("WP_INSTALLING", true); require getenv("WP_ROOT") . "/wp-load.php"; require_once ABSPATH . "wp-admin/includes/upgrade.php";
wp_install("Raeomatic saves test", "owner", "owner@example.com", true, "", "owner-pass-1");
wp_insert_user(array("user_login" => "guest", "user_pass" => "guest-pass-1", "user_email" => "guest@example.com", "role" => "subscriber", "display_name" => "Guest"));
update_option("active_plugins", array("starmatic-saves/starmatic-saves.php"));' || { echo "WordPress setup failed"; exit 1; }
cat > "$WP_ROOT/router.php" <<'PHP'
<?php $p = parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH ); $f = __DIR__ . $p;
if ( $p !== '/' && file_exists( $f ) && ! is_dir( $f ) && substr( $p, -4 ) !== '.php' ) { return false; }
if ( is_dir( $f ) && file_exists( rtrim( $f, '/' ) . '/index.html' ) ) { return false; }
if ( substr( $p, -4 ) === '.php' && file_exists( $f ) ) { chdir( dirname( $f ) ); require $f; return; }
require __DIR__ . '/index.php';
PHP
PHP_CLI_SERVER_WORKERS=4 php -S "127.0.0.1:$PORT" -t "$WP_ROOT" "$WP_ROOT/router.php" >"$WORK/php.log" 2>&1 &
PHP_PID=$!
for i in $(seq 50); do curl -s -o /dev/null "$SITE/" && break; sleep 0.2; done
node --test --test-concurrency=1 "$HERE/wp-plugin.test.mjs"; fail=$?
notes=$(grep -i "starmatic-saves" "$WORK/debug.log" 2>/dev/null | grep -iv deprecated | head -20)
[ -n "$notes" ] && { echo "── PHP notices from the plugin"; echo "$notes"; fail=1; }
exit $fail
