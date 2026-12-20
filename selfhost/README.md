# Keep your Raeomatic skies yourself

Raeomatic always saves your sky in the browser you play in. To open it on another device, it can also keep your
skies somewhere else. Free Raeomatic accounts on [raeomatic.com](https://raeomatic.com/) do this for you. If you'd
rather keep them on your own hosting, here are the ways, easiest first.

| Way | What you need | Opens on any device? |
| --- | --- | --- |
| [Backup file](#1-backup-file) | Nothing | You move the file yourself |
| [One PHP file](#2-one-php-file) | Web hosting with PHP and SFTP (most cheap hosts) | Yes |
| [WordPress plugin](#3-wordpress-plugin) | A WordPress site | Yes |
| Your own GitHub repo | A free GitHub account | Coming later |
| Google Drive | A Google account | Maybe, later |

All of them save the same sky file, so you can move between them any time: download your file from one and open
it in another.

## 1. Backup file

Already in the game. **Save → Download** saves your sky as a `.json` file. On the other device, choose the file
under **Save → Or open a .json file**, then **Open this file** (or **Add to my sky** to add it to the sky that's
there). Nothing to set up, and nothing leaves
your device unless you send the file somewhere.

## 2. One PHP file

A copy of Raeomatic plus one file, `starmatic-save.php`, that keeps your skies on your own web hosting.

1. Download **starmatic-selfhost-php.zip** from [Raeomatic's releases](https://github.com/voltarae/raeomatic/releases)
   (or make it: `python3 tools/build_selfhost.py`). Unzip it: you get a `starmatic` folder.
2. Upload the folder to your hosting with your SFTP app (FileZilla, Cyberduck, Transmit…), for example to
   `public_html/starmatic`. Your host needs PHP 7.4 or newer, which nearly every host has.
3. Open `https://your-site/starmatic/starmatic-save.php` in your browser. Choose a password (10 characters or more).
   The page gives you one line to paste into `starmatic-save.php` in place of
   `const STARMATIC_PASSWORD_HASH = '';`. Paste it, save, and upload that one file again. (The line is a
   scrambled form of your password. The password itself isn't kept anywhere.)
4. Open `https://your-site/starmatic/`, choose **Save → Save place → Connect**, and type your password. Do the same
   once on each device.

That's all. Each device gets its own pass, so you only type the password once per device.
`starmatic-save.php` in your browser shows your skies (download or delete them) and the devices that save there
(sign one out, or all of them).

How it keeps your skies safe:

- The skies are in a folder beside the file with a random name, and every file in it starts with a line of PHP
  that refuses to show it, so they can't be read from the web. Better still, if your host lets you, set
  `STARMATIC_DATA` at the top of the file to a folder outside your web folder.
- Only a hash of each device's pass is kept. Ten wrong passwords in 15 minutes and it stops listening for a while.
- The last 15 versions of each sky are kept, in case a save goes wrong.
- Use `https://` for your site, so the password and your skies travel encrypted. Most hosts give you free HTTPS.

Settings at the top of the file: `STARMATIC_MAX_SKIES` (50), `STARMATIC_KEEP_VERSIONS` (15), and
`STARMATIC_GAMES` if you want only your own copy of the game to be able to save there.

Already have Raeomatic somewhere and only want the save file? Put `starmatic-save.php` anywhere with PHP, and add
this before Raeomatic's own script in your copy's `index.html`:

```html
<script>
window.STARMATIC_SERVER = { kind: "password", name: "my save place",
  api: "https://your-site/starmatic-save.php?r=/", page: "https://your-site/starmatic-save.php" };
</script>
```

## 3. WordPress plugin

For a WordPress site. You log in with your WordPress account, so there's no extra password.

1. Download **starmatic-saves.zip** from [Raeomatic's releases](https://github.com/voltarae/raeomatic/releases)
   (or make it: `python3 tools/build_selfhost.py`).
2. In your dashboard: **Plugins → Add New → Upload Plugin**, choose the zip, then **Activate**.
3. **Settings → Raeomatic saves** has the link to your copy of the game
   (`https://your-site/wp-content/plugins/starmatic-saves/app/`). Open it, choose **Save → Raeomatic account →
   Connect**, log in to WordPress and say yes. Do the same once on each device.

Your skies and devices are on your **Profile** page in the dashboard (play, download, delete, sign a device out).
By default only administrators can save skies. To let everyone with an account on your site keep skies, choose
**Anyone with an account on this site** in Settings → Raeomatic saves.

The skies are kept as private posts, with each sky's file in your uploads folder (a folder with a random name,
every file starting with a line of PHP that refuses to show it). Deleting a WordPress user deletes their skies.

## For developers: the save API

Every save place answers the same few calls, so the game doesn't care which one it talks to. The game is told
where with `window.STARMATIC_SERVER = {kind, api, connect, page, name}` (see the "Raeomatic account" part of
`index.html`). Calls carry the device's pass in `X-Starmatic-Token`.

- `kind: "account"`: the game opens `connect` with `?return=<game address>&state=<random>&device=<name>`; the server
  logs the player in, asks, and sends them back to `return#stm_token=…&stm_state=…&stm_name=…`. The server must
  only send passes back to game addresses it knows.
- `kind: "password"`: the game sends `POST connect {password, device}` and gets `{token, name}`.
- `GET me` → `{name, skies: [summary…], maxSkies}`
- `POST skies {title, data}` → `201 summary + {data}`
- `GET skies/<id>` → `summary + {data}`; with `meta=1`, the summary only
- `PUT skies/<id> {data, base}` → the new summary, or `409 {code: "stm_clash", sky: summary + {data}}` when
  another device saved since version `base`
- `DELETE skies/<id>`
- A summary is `{id, title, rev, updated, device, orbit, galaxies, snacks, size, goal, level}`. `401` means the pass
  no longer works (the game asks to connect again).

`selfhost/test/php-save.test.mjs` plays these calls against the PHP file: `node --test selfhost/test/*.test.mjs`.
