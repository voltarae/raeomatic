#!/usr/bin/env python3
"""Make the two self-host downloads in dist/, each with a copy of the game set up to save there.

  dist/starmatic-selfhost-php.zip   the game + selfhost/php/starmatic-save.php: upload the folder to any web host
                                    with PHP (over SFTP), open starmatic-save.php once to choose a password.
  dist/starmatic-saves.zip          the WordPress plugin (selfhost/wordpress/starmatic-saves/) with the game in
                                    its app/ folder: Plugins → Add New → Upload Plugin.

The game itself isn't changed: a few lines added at the top of <head> set window.STARMATIC_SERVER (see the
"Raeomatic account" part of index.html), and that's all. selfhost/README.md explains each way to keep skies.

Usage: python3 tools/build_selfhost.py [--out dist]
"""
import argparse, os, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAME_FILES = ["index.html", "sw.js", "manifest.webmanifest", "LICENSE", "NOTICE.md"]
GAME_FOLDERS = ["fonts", "icons", "constellations"]

PHP_CONFIG = """<script>
/* Raeomatic, set up to save to starmatic-save.php in this folder (made by tools/build_selfhost.py). */
window.STARMATIC_SERVER = {
  kind: "password", name: "your save place on " + location.hostname,
  api: new URL("starmatic-save.php", location.href).href + "?r=/",
  page: new URL("starmatic-save.php", location.href).href
};
</script>
"""
WP_CONFIG = """<script>
/* Raeomatic, set up to save to the WordPress site it's on (the Raeomatic saves plugin; made by
   tools/build_selfhost.py). The game is at <site>/wp-content/plugins/starmatic-saves/app/. */
(function () {
  var here = location.href.split(/[?#]/)[0], i = here.indexOf("/wp-content/"), site = i > 0 ? here.slice(0, i) : location.origin;
  window.STARMATIC_SERVER = {
    kind: "account", name: "your account on " + location.hostname,
    api: site + "/index.php?rest_route=/starmatic/v1/",
    connect: site + "/index.php?starmatic=connect",
    page: site + "/wp-admin/profile.php#starmatic"
  };
})();
</script>
"""


def game_page(config):
    with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as fh:
        html = fh.read()
    at = html.find("<head>")
    if at < 0:
        raise SystemExit("index.html has no <head>")
    at += len("<head>")
    return html[:at] + "\n" + config + html[at:]


def add_game(z, prefix, config):
    z.writestr(prefix + "index.html", game_page(config))
    for f in GAME_FILES[1:]:
        if os.path.isfile(os.path.join(ROOT, f)):
            z.write(os.path.join(ROOT, f), prefix + f)
    for d in GAME_FOLDERS:
        for base, _, files in os.walk(os.path.join(ROOT, d)):
            for f in sorted(files):
                full = os.path.join(base, f)
                z.write(full, prefix + os.path.relpath(full, ROOT))


def build(out):
    os.makedirs(out, exist_ok=True)
    php = os.path.join(out, "starmatic-selfhost-php.zip")
    with zipfile.ZipFile(php, "w", zipfile.ZIP_DEFLATED) as z:
        add_game(z, "starmatic/", PHP_CONFIG)
        z.write(os.path.join(ROOT, "selfhost", "php", "starmatic-save.php"), "starmatic/starmatic-save.php")
        z.write(os.path.join(ROOT, "selfhost", "README.md"), "starmatic/SAVE-PLACE-README.md")
    wp = os.path.join(out, "starmatic-saves.zip")
    plugin = os.path.join(ROOT, "selfhost", "wordpress", "starmatic-saves")
    with zipfile.ZipFile(wp, "w", zipfile.ZIP_DEFLATED) as z:
        for base, _, files in os.walk(plugin):
            for f in sorted(files):
                full = os.path.join(base, f)
                z.write(full, "starmatic-saves/" + os.path.relpath(full, plugin))
        add_game(z, "starmatic-saves/app/", WP_CONFIG)
        z.write(os.path.join(ROOT, "LICENSE"), "starmatic-saves/LICENSE")
    return [php, wp]


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "dist"))
    for p in build(ap.parse_args().out):
        print("made", os.path.relpath(p, ROOT), f"({os.path.getsize(p) // 1024} KB)")
