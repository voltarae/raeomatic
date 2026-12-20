<?php
/**
 * Raeomatic's account pages, in the game's own look (paper, ink and teal, Bebas Neue and Courier Prime, a starry band):
 *   log in, sign up, account, log out and privacy, at /index.php?raeo=login …
 * WordPress's own log-in screens (forgot password, new password) get the same look.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

const RAEO_PAGES = array( 'login', 'join', 'account', 'logout', 'privacy' );

add_action( 'init', function () {
    $page = isset( $_GET['raeo'] ) ? (string) $_GET['raeo'] : '';
    if ( ! in_array( $page, RAEO_PAGES, true ) ) { return; }
    nocache_headers();
    header( 'X-Frame-Options: DENY' );
    header( 'Referrer-Policy: same-origin' );
    call_user_func( 'raeo_page_' . $page );
    exit;
}, 1 );

/* ------------------------------------------------------------------ */
/* the look                                                            */
/* ------------------------------------------------------------------ */

function raeo_css() {
    $f = function ( $n ) { return esc_url( home_url( '/fonts/' . $n ) ); };
    return '@font-face{font-family:"Bebas Neue";font-display:swap;src:url(' . $f( 'bebas-neue-latin-400-normal.woff2' ) . ') format("woff2")}
@font-face{font-family:"Courier Prime";font-weight:400;font-display:swap;src:url(' . $f( 'courier-prime-latin-400-normal.woff2' ) . ') format("woff2")}
@font-face{font-family:"Courier Prime";font-weight:700;font-display:swap;src:url(' . $f( 'courier-prime-latin-700-normal.woff2' ) . ') format("woff2")}
:root{--paper:#fff;--ink:#0d0d0d;--line:#ddd;--gray:#5b5b5b;--teal:#139a93;--teal-deep:#0b5d59;--teal-soft:#d6f1ee;--night:#0b2725;--gold:#f6c35a;--bad:#ffd9d2;--good:#d6f1ee;
  --head:"Bebas Neue","Arial Narrow",Impact,sans-serif;--type:"Courier Prime","Courier New",Courier,monospace}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;background:var(--paper);color:var(--ink);font:16.5px/1.55 var(--type)}
a{color:var(--teal-deep)}a:hover{color:var(--ink)}
:focus-visible{outline:3px solid var(--ink);outline-offset:3px}
.skip{position:absolute;left:-999px}.skip:focus{left:1rem;top:1rem;background:var(--gold);color:var(--ink);padding:.5rem 1rem;z-index:9}
.top{position:relative;padding:1.6rem 1rem 1.3rem;text-align:center;color:#fff;border-bottom:3px solid var(--ink);
  background:radial-gradient(circle at 12% 30%,#fff 0 1.5px,transparent 2px),radial-gradient(circle at 78% 22%,#fff3a8 0 2px,transparent 2.5px),radial-gradient(circle at 88% 70%,#9eddd8 0 1.5px,transparent 2px),radial-gradient(circle at 35% 78%,#fff 0 1.2px,transparent 1.8px),radial-gradient(circle at 60% 40%,#fff 0 1px,transparent 1.5px),var(--night)}
.top a.home{display:inline-block;color:#fff;text-decoration:none;font:400 clamp(2.4rem,9vw,3.6rem)/.9 var(--head);letter-spacing:.02em}
.top a.home span{background:linear-gradient(transparent 62%,var(--teal) 62%)}
.top .kick{display:block;margin:.35rem 0 0;font-size:.85rem;color:#cfeff0}
main{max-width:34rem;margin:0 auto;padding:1.5rem 1rem 3rem}
main.wide{max-width:46rem}
.card{background:var(--paper);border:3px solid var(--ink);box-shadow:6px 6px 0 var(--teal);padding:1.25rem 1.25rem 1.5rem;margin:0 0 1.5rem}
h1{font:400 2.4rem/.95 var(--head);letter-spacing:.02em;margin:0 0 .8rem}
h2{font:400 1.6rem/1 var(--head);letter-spacing:.03em;margin:1.6rem 0 .6rem;border-top:2px solid var(--ink);padding-top:.9rem}
label,legend{display:block;font-weight:700;margin:.9rem 0 .3rem;padding:0}
fieldset{border:0;margin:0;padding:0}
input[type=text],input[type=email],input[type=password],select{width:100%;font:inherit;font-size:16px;padding:.6rem .7rem;border:2px solid var(--ink);background:#fff;color:var(--ink);border-radius:0;min-height:46px}
.row{display:grid;grid-template-columns:3fr 2fr;gap:.6rem}.row label{margin-top:0;font-weight:400;font-size:.95rem}
.hint{color:var(--gray);font-size:.92rem;margin:.3rem 0 0}
.check{display:flex;gap:.6rem;align-items:flex-start;font-weight:400}.check input{width:1.4rem;height:1.4rem;margin-top:.15rem}
button,.btn{display:inline-block;font:700 1rem/1.2 var(--type);padding:.7rem 1.15rem;margin:1.1rem .5rem 0 0;border:2px solid var(--ink);background:var(--paper);color:var(--ink);cursor:pointer;text-decoration:none;box-shadow:3px 3px 0 var(--ink);min-height:46px}
button.go,.btn.go{background:var(--teal);color:#fff}
button.go:hover,.btn.go:hover{background:var(--teal-deep)}
button.danger{background:var(--bad)}
button:disabled{opacity:.6;cursor:wait}
.msg{padding:.7rem 1rem;border:2px solid var(--ink);margin:0 0 1rem;font-weight:700}
.msg.bad{background:var(--bad)}.msg.good{background:var(--good)}
.msg:empty{display:none}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.kid{text-align:center}.kid .star{font:400 3.2rem/1 var(--head);color:var(--gold);text-shadow:2px 2px 0 var(--ink)}
table{width:100%;border-collapse:collapse;margin:.5rem 0}th,td{text-align:left;padding:.45rem .5rem;border-bottom:2px solid #ddd}td.n,th.n{text-align:right}
.links{text-align:center;color:var(--gray)}
footer{text-align:center;color:var(--gray);font-size:.9rem;padding:0 1rem 2rem}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}}';
}

function raeo_shell( $title, $body, $wide = false ) {
    header( 'Content-Type: text/html; charset=utf-8' );
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
       . '<meta name="robots" content="noindex"><meta name="theme-color" content="#0b2725"><title>' . esc_html( $title ) . ' · Raeomatic</title>'
       . '<link rel="icon" href="' . esc_url( home_url( '/icons/icon-192.png' ) ) . '">'
       . '<style>' . raeo_css() . '</style></head><body>'
       . '<a class="skip" href="#main">Skip to the form</a>'
       . '<header class="top"><a class="home" href="' . esc_url( raeo_home() ) . '"><span>Rae-o-matic</span></a><span class="kick">A learning game by Volta Rae</span></header>'
       . '<main id="main" tabindex="-1"' . ( $wide ? ' class="wide"' : '' ) . '>' . $body . '</main>'
       . '<footer><a href="' . esc_url( raeo_home() ) . '">Back to Raeomatic</a> · <a href="' . esc_url( raeo_url( 'privacy' ) ) . '">Privacy</a></footer>'
       . '</body></html>';
}

/* ------------------------------------------------------------------ */
/* log in                                                              */
/* ------------------------------------------------------------------ */

function raeo_page_login() {
    if ( is_user_logged_in() ) { wp_safe_redirect( raeo_next() ); return; }
    $err = '';
    if ( ( $_SERVER['REQUEST_METHOD'] ?? '' ) === 'POST' ) {
        if ( ! isset( $_POST['_raeononce'] ) || ! wp_verify_nonce( $_POST['_raeononce'], 'raeo_login' ) ) {
            $err = 'That form ran out. Try again.';
        } elseif ( ! raeo_limit( 'login-' . raeo_ip(), 20, 15 * MINUTE_IN_SECONDS ) ) {
            $err = 'Too many tries. Wait 15 minutes, or reset your password.';
        } else {
            $user = wp_signon( array( 'user_login' => wp_unslash( (string) ( $_POST['log'] ?? '' ) ), 'user_password' => (string) ( $_POST['pwd'] ?? '' ), 'remember' => ! empty( $_POST['rememberme'] ) ), is_ssl() );
            if ( is_wp_error( $user ) ) { $err = 'That email and password don\'t match an account.'; }
            else { wp_safe_redirect( raeo_next() ); return; }
        }
    }
    $next = raeo_next();
    $open = raeo_settings()['open'] === '1';
    $body = '<div class="card"><h1>Log in</h1>'
        . '<p>Log in to keep your skies in your Raeomatic account, so they open on any device.</p>'
        . '<div class="msg bad" role="alert" id="err">' . esc_html( $err ) . '</div>'
        . '<form method="post" action="' . esc_url( raeo_url( 'login' ) ) . '">'
        . wp_nonce_field( 'raeo_login', '_raeononce', false, false )
        . '<input type="hidden" name="next" value="' . esc_attr( $next ) . '">'
        . '<label for="log">Email</label><input type="email" id="log" name="log" autocomplete="username" required value="' . esc_attr( wp_unslash( (string) ( $_POST['log'] ?? '' ) ) ) . '">'
        . '<label for="pwd">Password</label><input type="password" id="pwd" name="pwd" autocomplete="current-password" required>'
        . '<label class="check"><input type="checkbox" name="rememberme" value="1" checked> Keep me logged in on this device</label>'
        . '<button class="go" type="submit">Log in</button></form>'
        . '<p class="hint"><a href="' . esc_url( wp_lostpassword_url( $next ) ) . '">Forgot your password?</a></p></div>'
        . ( $open ? '<p class="links">New here? <a href="' . esc_url( raeo_url( 'join', array( 'next' => $next ) ) ) . '">Make a free Raeomatic account</a>.</p>' : '' );
    raeo_shell( 'Log in', $body );
}

function raeo_page_logout() {
    if ( is_user_logged_in() ) {
        if ( ! isset( $_GET['_wpnonce'] ) || ! wp_verify_nonce( $_GET['_wpnonce'], 'raeo_logout' ) ) {
            raeo_shell( 'Log out', '<div class="card"><h1>Log out?</h1><p><a class="btn go" href="' . esc_url( raeo_url( 'logout', array( '_wpnonce' => wp_create_nonce( 'raeo_logout' ) ) ) ) . '">Log out</a></p></div>' );
            return;
        }
        wp_logout();
    }
    wp_safe_redirect( raeo_next( raeo_home() ) );
}

/* ------------------------------------------------------------------ */
/* sign up: birth month and year first, then the account               */
/* ------------------------------------------------------------------ */

/** The note a player under 13 sees. Kept the same if they go back, for a day (no second try with another year). */
function raeo_kid_html() {
    return '<div class="card kid" id="kid" tabindex="-1"' . ' hidden><p class="star" aria-hidden="true">★</p><h1>Keep playing!</h1>'
        . '<p>Raeomatic accounts are for players 13 and older for now.</p>'
        . '<p>You can still play every part of the game. Your sky saves on this device, and <b>Save → Download</b> keeps a copy you can open anywhere.</p>'
        . '<p><a class="btn go" href="' . esc_url( raeo_home() ) . '">Back to Raeomatic</a></p></div>';
}

function raeo_page_join() {
    if ( is_user_logged_in() ) { wp_safe_redirect( raeo_next() ); return; }
    if ( raeo_settings()['open'] !== '1' ) {
        raeo_shell( 'Sign up', '<div class="card"><h1>Sign-ups are closed</h1><p>New accounts are paused for now. You can still play: your sky saves on this device.</p></div>' );
        return;
    }
    $keys = raeo_turnstile();
    $cfg = array( 'api' => raeo_api_base(), 'next' => raeo_next(), 'login' => raeo_url( 'login', array( 'next' => raeo_next() ) ) );
    $months = array( 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December' );
    $mo = '<option value="">Month</option>'; foreach ( $months as $i => $m ) { $mo .= '<option value="' . ( $i + 1 ) . '">' . $m . '</option>'; }
    $yr = '<option value="">Year</option>'; for ( $y = (int) gmdate( 'Y' ); $y >= (int) gmdate( 'Y' ) - 100; $y-- ) { $yr .= '<option>' . $y . '</option>'; }
    $body = '<div class="card" id="join"><h1>Make a Raeomatic account</h1>'
        . '<p>It\'s free. Your skies save to your account, so they open on any device.</p>'
        . '<div class="msg" role="status" aria-live="polite" id="msg"></div>'
        . '<form id="step0" novalidate><fieldset><legend>When were you born?</legend>'
        . '<div class="row"><div><label for="bm">Month</label><select id="bm" required>' . $mo . '</select></div>'
        . '<div><label for="by">Year</label><select id="by" required>' . $yr . '</select></div></div></fieldset>'
        . '<p class="hint">We ask everyone. Your birth month and year aren\'t kept.</p>'
        . '<button class="go" type="submit">Next</button></form>'
        . '<form id="step1" hidden novalidate>'
        . '<label for="name">Player name</label><input type="text" id="name" maxlength="24" autocomplete="nickname" required aria-describedby="name-hint">'
        . '<p class="hint" id="name-hint">What Starla calls you. A nickname is great.</p>'
        . '<label for="email">Email</label><input type="email" id="email" autocomplete="email" required aria-describedby="email-hint">'
        . '<p class="hint" id="email-hint">We\'ll send a 6-digit code to check it. It\'s never shown to anyone.</p>'
        . '<div class="hp" aria-hidden="true"><label for="website">Leave this empty</label><input type="text" id="website" tabindex="-1" autocomplete="off"></div>'
        . ( $keys ? '<div class="cf-turnstile" data-sitekey="' . esc_attr( $keys['site'] ) . '" data-action="raeomatic_signup"></div>' : '' )
        . '<button class="go" type="submit">Send my code</button></form>'
        . '<form id="step2" hidden novalidate>'
        . '<p id="sent" tabindex="-1"></p>'
        . '<label for="code">6-digit code</label><input type="text" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required>'
        . '<label for="pass">Choose a password</label><input type="password" id="pass" autocomplete="new-password" minlength="8" required aria-describedby="pass-hint">'
        . '<p class="hint" id="pass-hint">At least 8 characters.</p>'
        . '<button class="go" type="submit">Make my account</button> <button type="button" id="again">Start over</button></form></div>'
        . raeo_kid_html()
        . '<p class="links" id="have">Already have an account? <a href="' . esc_url( $cfg['login'] ) . '">Log in</a>.</p>'
        . ( $keys ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>' : '' )
        . '<script>(function(){var C=' . wp_json_encode( $cfg ) . ',t0=Date.now(),pass="",pending="",KID="raeomatic-u13",$=function(i){return document.getElementById(i)};'
        . 'function say(m,k){var e=$("msg");e.className="msg "+(k||"");e.textContent=m;}'
        . 'function api(p,b){return fetch(C.api+p.replace(/^\//,""),{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j&&j.message||"Something went wrong. Try again.");return j;});});}'
        . 'function busy(f,on){Array.prototype.forEach.call(f.querySelectorAll("button"),function(b){b.disabled=on;});}'
        . 'function kid(){$("join").hidden=true;$("have").hidden=true;$("kid").hidden=false;$("kid").focus();}'
        . 'try{if(+localStorage.getItem(KID)>Date.now()-864e5)kid();}catch(_){}'
        . '$("step0").addEventListener("submit",function(e){e.preventDefault();var f=e.target,m=$("bm").value,y=$("by").value;'
        . 'if(!m){say("Pick your birth month.","bad");$("bm").focus();return;}if(!y){say("Pick your birth year.","bad");$("by").focus();return;}'
        . 'busy(f,true);say("");api("join/age",{month:+m,year:+y}).then(function(j){if(j.kid){try{localStorage.setItem(KID,String(Date.now()));}catch(_){}kid();return;}'
        . 'pass=j.agePass;f.hidden=true;$("step1").hidden=false;$("name").focus();}).catch(function(x){say(x.message,"bad");}).then(function(){busy(f,false);});});'
        . '$("step1").addEventListener("submit",function(e){e.preventDefault();var f=e.target,n=$("name").value.trim(),m=$("email").value.trim();'
        . 'if(!n){say("Add a player name.","bad");$("name").focus();return;}if(!/^\S+@\S+\.\S+$/.test(m)){say("Add your email address.","bad");$("email").focus();return;}'
        . 'var cap=(f.querySelector("[name=cf-turnstile-response]")||{}).value||"";busy(f,true);say("Sending your code…");'
        . 'api("join/start",{agePass:pass,name:n,email:m,website:$("website").value,took:Date.now()-t0,captcha:cap}).then(function(j){pending=j.pending;f.hidden=true;$("step2").hidden=false;say("");'
        . '$("sent").textContent="We sent a 6-digit code to "+j.email+". It can take a minute; check your spam folder too.";$("code").focus();})'
        . '.catch(function(x){say(x.message,"bad");if(window.turnstile)try{turnstile.reset();}catch(_){}}).then(function(){busy(f,false);});});'
        . '$("step2").addEventListener("submit",function(e){e.preventDefault();var f=e.target;if($("pass").value.length<8){say("Make your password at least 8 characters.","bad");$("pass").focus();return;}'
        . 'busy(f,true);say("Making your account…");api("join/finish",{pending:pending,code:$("code").value,password:$("pass").value,next:C.next}).then(function(j){say("Your account is ready! Taking you back…","good");location.href=j.next;})'
        . '.catch(function(x){say(x.message,"bad");busy(f,false);});});'
        . '$("again").addEventListener("click",function(){pending="";$("step2").hidden=true;$("step1").hidden=false;say("");$("name").focus();});})();</script>';
    raeo_shell( 'Sign up', $body );
}

/* ------------------------------------------------------------------ */
/* account                                                             */
/* ------------------------------------------------------------------ */

function raeo_page_account() {
    if ( ! is_user_logged_in() ) { wp_safe_redirect( raeo_url( 'login', array( 'next' => raeo_url( 'account' ) ) ) ); return; }
    if ( ! raeo_can() ) {
        raeo_shell( 'Account', '<div class="card"><h1>Not a Raeomatic account</h1><p>This WordPress account can\'t keep Raeomatic skies. <a href="' . esc_url( admin_url() ) . '">Go to the dashboard</a>.</p></div>' );
        return;
    }
    $u = wp_get_current_user();
    $cfg = array( 'api' => raeo_api_base(), 'nonce' => wp_create_nonce( 'wp_rest' ), 'home' => raeo_home(), 'playerOnly' => raeo_player_only( $u->ID ) );
    $body = '<div class="card"><h1>Hi, ' . esc_html( $u->display_name ) . '!</h1>'
        . '<div class="msg" role="status" aria-live="polite" id="msg"></div>'
        . apply_filters( 'raeo_account_sections', '', $u )   // skies.php adds the player's skies and devices
        . '<h2>Player name</h2><form id="f-name"><label for="name">What Starla calls you</label><input type="text" id="name" maxlength="24" value="' . esc_attr( $u->display_name ) . '">'
        . '<button class="go" type="submit">Save</button></form>'
        . '<h2>Email and password</h2><form id="f-sec"><label for="email">Email</label><input type="email" id="email" autocomplete="email" value="' . esc_attr( $u->user_email ) . '">'
        . '<label for="newpass">New password</label><input type="password" id="newpass" autocomplete="new-password" minlength="8" aria-describedby="np-hint"><p class="hint" id="np-hint">Leave it empty to keep your password.</p>'
        . '<label for="cur">Current password</label><input type="password" id="cur" autocomplete="current-password" required aria-describedby="cur-hint"><p class="hint" id="cur-hint">Needed to change your email or password.</p>'
        . '<button class="go" type="submit">Save changes</button></form>'
        . '<h2>Your data</h2><p><button type="button" id="export">Download my data</button></p>'
        . ( $cfg['playerOnly'] ? '<form id="f-del"><p>Delete your account and your skies for good.</p>'
        . '<label for="delpass">Your password</label><input type="password" id="delpass" autocomplete="current-password" required>'
        . '<button class="danger" type="submit">Delete my account</button></form>' : '' )
        . '<p><a class="btn" href="' . esc_url( raeo_url( 'logout', array( '_wpnonce' => wp_create_nonce( 'raeo_logout' ) ) ) ) . '">Log out</a> <a class="btn go" href="' . esc_url( raeo_home() ) . '">Back to Raeomatic</a></p></div>'
        . '<script>(function(){var C=' . wp_json_encode( $cfg ) . ',$=function(i){return document.getElementById(i)};'
        . 'function say(m,k){var e=$("msg");e.className="msg "+(k||"");e.textContent=m;if(m)e.scrollIntoView({block:"nearest"});}'
        . 'function api(m,p,b){return fetch(C.api+p,{method:m,credentials:"same-origin",headers:{"Content-Type":"application/json","X-WP-Nonce":C.nonce},body:b?JSON.stringify(b):undefined}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j&&j.message||"Something went wrong. Try again.");return j;});});}'
        . '$("f-name").addEventListener("submit",function(e){e.preventDefault();api("POST","me",{name:$("name").value}).then(function(j){$("name").value=j.name;say("Saved.","good");}).catch(function(x){say(x.message,"bad");});});'
        . '$("f-sec").addEventListener("submit",function(e){e.preventDefault();api("POST","me",{email:$("email").value,password:$("newpass").value||undefined,current:$("cur").value}).then(function(){$("cur").value="";$("newpass").value="";say("Saved.","good");}).catch(function(x){say(x.message,"bad");});});'
        . '$("export").addEventListener("click",function(){api("GET","me/export").then(function(j){var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(j,null,2)],{type:"application/json"}));a.download="raeomatic-my-data.json";a.click();}).catch(function(x){say(x.message,"bad");});});'
        . 'var d=$("f-del");if(d)d.addEventListener("submit",function(e){e.preventDefault();if(!confirm("Delete your Raeomatic account and all your skies? This can\'t be undone."))return;'
        . 'api("DELETE","me",{current:$("delpass").value}).then(function(){location.href=C.home;}).catch(function(x){say(x.message,"bad");});});'
        . '})();</script>';
    raeo_shell( 'Your account', $body, true );
}

/* ------------------------------------------------------------------ */
/* privacy                                                             */
/* ------------------------------------------------------------------ */

function raeo_page_privacy() {
    $ts = raeo_turnstile() ? '<li>The sign-up page uses Cloudflare Turnstile to check that you\'re a person. Cloudflare sees your visit to that page.</li>' : '';
    $body = '<div class="card"><h1>Privacy</h1>'
        . '<p>You can play all of Raeomatic without an account. Without one, your sky stays in your own browser.</p>'
        . '<h2>With a Raeomatic account</h2><ul>'
        . '<li>We keep your email, your player name, your password (scrambled, never readable), and your skies: your goal, galaxies, classes, study log, snacks, pictures you add and your star bot, with the last 15 versions of each, so you can open them on any device.</li>'
        . '<li>Each device you connect gets its own pass. We keep a scrambled copy of it, its name (like "iPad · Safari") and when it last saved.</li>'
        . '<li>Your email is only used to send you a sign-up code or a password reset. It\'s never shown or shared.</li>'
        . '<li>A log-in cookie keeps you logged in. Raeomatic has no ads and no trackers.</li>' . $ts
        . '<li>Accounts are for people 13 and older. Sign-up asks for your birth month and year to check; they aren\'t kept. Players under 13 play without an account.</li></ul>'
        . '<h2>Your choices</h2><p>On <a href="' . esc_url( raeo_url( 'account' ) ) . '">your account page</a> you can change your name, sign a device out, download everything we keep, or delete your account and skies for good.</p>'
        . '<p>Questions? Write to Volta through <a href="https://voltarae.com/">voltarae.com</a>.</p></div>';
    raeo_shell( 'Privacy', $body );
}

/* ------------------------------------------------------------------ */
/* WordPress's own log-in screens, in Raeomatic's look                 */
/* ------------------------------------------------------------------ */

add_action( 'login_enqueue_scripts', function () {
    echo '<style>' . raeo_css() . '
body.login{background:var(--paper);color:var(--ink)}
.login h1 a{background:none!important;width:auto!important;height:auto!important;text-indent:0!important;font:400 2.6rem/.9 var(--head);color:var(--ink)!important}
.login form{background:var(--paper)!important;border:3px solid var(--ink)!important;box-shadow:6px 6px 0 var(--teal)!important;color:var(--ink)}
.login label{color:var(--ink)}
.login .message,.login .notice,.login #login_error{border:2px solid var(--ink)!important;color:var(--ink)}
.login #nav a,.login #backtoblog a,.privacy-policy-page-link a{color:var(--teal-deep)!important}
.wp-core-ui .button-primary{background:var(--teal)!important;border:2px solid var(--ink)!important;color:#fff!important;box-shadow:3px 3px 0 var(--ink)!important;border-radius:0!important;text-shadow:none!important}
.language-switcher{display:none}</style>';
} );
add_filter( 'login_headerurl', 'raeo_home' );
add_filter( 'login_headertext', function () { return 'Rae-o-matic'; } );
add_filter( 'login_site_html_link', function () { return '<a href="' . esc_url( raeo_home() ) . '">&larr; Back to Raeomatic</a>'; } );
/* WordPress's own emails come from Raeomatic, not "WordPress". */
add_filter( 'wp_mail_from_name', function ( $n ) { return $n === 'WordPress' ? 'Raeomatic' : $n; } );
add_filter( 'retrieve_password_title', function () { return 'Reset your Raeomatic password'; } );
