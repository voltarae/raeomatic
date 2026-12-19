#!/usr/bin/env python3
"""Upload Raeomatic (the game's own files) to raeomatic.com on DreamHost over SFTP.

Works like the arcade's upload:
  * A file is uploaded only if it differs from the copy on the server.
  * Before a file is replaced, the server's copy is saved to
    ~/site-backups/raeomatic.com-<timestamp>/.
  * Nothing on the server is ever deleted, so WordPress and anything else there is left alone.
  * Only the game's files go up (FILES and DIRS below); tests, tools and notes stay in GitHub.

WordPress is installed in the same folder. The game is the home page: DreamHost opens index.html before
WordPress's index.php, and this makes sure of it by adding one line, "DirectoryIndex index.html index.php",
to the top of the folder's .htaccess when it isn't there (the old .htaccess is backed up first).
WordPress itself stays at raeomatic.com/wp-admin/.

Raeomatic's own accounts (log in, sign up, the account page and skies saved to the account) are a "must-use"
WordPress plugin in server/: raeomatic-accounts.php and the raeomatic-accounts/ folder go to wp-content/mu-plugins/,
where WordPress loads them by itself.

Env: DH_HOST, DH_USER, DH_PASSWORD or DH_SSH_KEY, DH_PORT,
     DH_PATH (the site's folder in the DreamHost user's home),
     DRY_RUN (true = preview only, false = upload).

Run with --list to print the files that would be uploaded, without connecting.
"""
import io, os, posixpath, sys, time

SITE = "raeomatic.com"
HOST = os.environ.get("DH_HOST") or SITE
USER = os.environ.get("DH_USER") or ""
PORT = int(os.environ.get("DH_PORT") or 22)
PATH = (os.environ.get("DH_PATH") or SITE).strip("/")
DRY = (os.environ.get("DRY_RUN") or "true").lower() != "false"
FILES = ["index.html", "sw.js", "manifest.webmanifest"]
DIRS = ["fonts", "icons", "constellations"]
SKIP_FILES = {"README.md", ".DS_Store"}
INDEX_LINE = "DirectoryIndex index.html index.php"


def local_files():
    """Every file to upload, as paths relative to the repo with / separators."""
    out = [f for f in FILES if os.path.isfile(f)]
    for top in DIRS:
        for d, dirs, files in os.walk(top):
            dirs[:] = sorted(x for x in dirs if not x.startswith("."))
            for f in sorted(files):
                if f.startswith(".") or f in SKIP_FILES:
                    continue
                out.append(os.path.normpath(os.path.join(d, f)).replace(os.sep, "/"))
    return sorted(out)


SERVER = "server"
MU = "wp-content/mu-plugins"


def server_files():
    """The accounts plugin: (path in the repo, path on the server)."""
    out = []
    for d, dirs, files in os.walk(SERVER):
        dirs[:] = sorted(x for x in dirs if not x.startswith("."))
        for f in sorted(files):
            if f.endswith(".php"):
                src = os.path.normpath(os.path.join(d, f)).replace(os.sep, "/")
                out.append((src, MU + src[len(SERVER):]))
    return out


def all_files():
    return [(rel, rel) for rel in local_files()] + server_files()


def connect():
    import paramiko
    if not USER:
        sys.exit("::error::Add the DH_USER secret: the DreamHost SFTP user for raeomatic.com.")
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    kw = dict(hostname=HOST, port=PORT, username=USER, timeout=30,
              banner_timeout=30, auth_timeout=30,
              look_for_keys=False, allow_agent=False)
    key = os.environ.get("DH_SSH_KEY")
    if key:
        for cls in (paramiko.Ed25519Key, paramiko.RSAKey, paramiko.ECDSAKey):
            try:
                kw["pkey"] = cls.from_private_key(io.StringIO(key))
                break
            except Exception:
                pass
    elif os.environ.get("DH_PASSWORD"):
        kw["password"] = os.environ["DH_PASSWORD"]
    else:
        sys.exit("::error::Add the DH_PASSWORD secret (the DreamHost SFTP password "
                 "for %s, the user that owns %s)." % (USER, SITE))
    c.connect(**kw)
    return c


def remote_bytes(sftp, path):
    try:
        with sftp.open(path, "rb") as f:
            return f.read()
    except IOError:
        return None


def mkdirs(sftp, path):
    cur = ""
    for p in [x for x in path.strip("/").split("/") if x]:
        cur = cur + "/" + p if cur else p
        try:
            sftp.stat(cur)
        except IOError:
            sftp.mkdir(cur)


def write(summary, head):
    print(summary)
    print("::notice title=%s::%s" % ("Preview" if DRY else "Deployed",
                                     head.replace("### ", "").replace("\n", " ")))
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        open(os.environ["GITHUB_STEP_SUMMARY"], "a").write(summary + "\n")
    open("deploy-result.txt", "w").write(summary + "\n")


def main():
    if not local_files():
        sys.exit("::error::No files to upload: run this from the top of the repo.")
    if "--list" in sys.argv:
        print("\n".join(dest for _, dest in all_files()))
        return

    sftp = connect().open_sftp()
    try:
        sftp.stat(PATH)
    except IOError:
        folders = sorted(a.filename for a in sftp.listdir_attr(".")
                         if a.st_mode and (a.st_mode & 0o170000) == 0o040000
                         and not a.filename.startswith("."))
        sys.exit("::error::There's no ~/%s folder for the DreamHost user %s, so nothing was "
                 "uploaded. If raeomatic.com belongs to another DreamHost user, set the "
                 "DH_USER secret; if its folder has another name, set the DH_PATH "
                 "variable. Folders in this user's home: %s" % (PATH, USER, ", ".join(folders) or "none"))

    files = all_files()

    stamp = time.strftime("%Y%m%d-%H%M%S", time.gmtime())
    backup_root = posixpath.join("site-backups", "%s-%s" % (SITE, stamp))
    changed, same, lines = [], 0, []
    for src, rel in files:
        new = open(src, "rb").read()
        dest = posixpath.join(PATH, rel)
        old = remote_bytes(sftp, dest)
        if old == new:
            same += 1
            continue
        what = "new file" if old is None else "changed (%d → %d bytes)" % (len(old), len(new))
        changed.append(rel)
        lines.append("- `%s`: %s" % (rel, what))
        print(rel, what)
        if DRY:
            continue
        if old is not None:
            mkdirs(sftp, posixpath.join(backup_root, posixpath.dirname(rel)))
            with sftp.open(posixpath.join(backup_root, rel), "wb") as f:
                f.write(old)
        mkdirs(sftp, posixpath.dirname(dest))
        tmp = dest + ".uploading"
        with sftp.open(tmp, "wb") as f:
            f.write(new)
        sftp.chmod(tmp, 0o644)
        try:
            sftp.posix_rename(tmp, dest)
        except Exception:
            try:
                sftp.remove(dest)
            except IOError:
                pass
            sftp.rename(tmp, dest)
        if remote_bytes(sftp, dest) != new:
            sys.exit("::error::%s did not upload correctly" % rel)

    # the game is the home page, ahead of WordPress
    hta = posixpath.join(PATH, ".htaccess")
    old = remote_bytes(sftp, hta)
    if old is None or INDEX_LINE.encode() not in old:
        lines.append("- `.htaccess`: adds `%s` at the top so the game is the home page" % INDEX_LINE)
        print(".htaccess: adds", INDEX_LINE)
        if not DRY:
            if old is not None:
                mkdirs(sftp, backup_root)
                with sftp.open(posixpath.join(backup_root, ".htaccess"), "wb") as f:
                    f.write(old)
            with sftp.open(hta, "wb") as f:
                f.write(INDEX_LINE.encode() + b"\n" + (old or b""))
            sftp.chmod(hta, 0o644)

    head = ("### Preview only: nothing was uploaded." if DRY
            else "### Uploaded to %s." % SITE) + \
        " %d file%s %s, %d already up to date." % (
            len(changed), "" if len(changed) == 1 else "s",
            "would change" if DRY else "changed", same)
    if changed and not DRY and any(l.endswith("bytes)") for l in lines):
        head += "\n\nThe previous copies are on the server in `~/%s/`." % backup_root
    write(head + ("\n\n" + "\n".join(lines) if lines else ""), head)


if __name__ == "__main__":
    main()
