#!/usr/bin/env bash
#
# Nexora theme installer
#
# Usage: sudo bash install-nexora.sh [/path/to/panel] [--skip-build] [--yes]
#
# Opens an install session on pteromarket.com, prints a link and waits until
# you approve it there. The theme is only downloaded if your PteroMarket
# account owns a Nexora license.

set -euo pipefail
umask 077

API_URL="${NEXORA_API_URL:-https://pteromarket.com/api/v1}"
PRODUCT="nexora"
INSTALLER_VERSION="3.1.0"

# Ed25519 key used to verify the theme package
PUBKEY_B64="7bDeOFfXaRGaQ5lXibKbXd+ShgCv1eTjg9UtyV4aPEw="

if [ -t 1 ]; then
    R=$'\033[31m'; G=$'\033[32m'; Y=$'\033[33m'; C=$'\033[36m'; B=$'\033[1m'; D=$'\033[2m'; O=$'\033[0m'
    if [ "${COLORTERM:-}" = "truecolor" ] || [ "${COLORTERM:-}" = "24bit" ]; then
        P=$'\033[38;2;168;85;247m'; PL=$'\033[38;2;196;148;255m'
    else
        P=$'\033[38;5;135m'; PL=$'\033[38;5;177m'
    fi
else R=''; G=''; Y=''; C=''; B=''; D=''; O=''; P=''; PL=''; fi
info() { echo "  ${P}>${O} $*"; }
warn() { echo "  ${Y}!${O} $*"; }
LOG=""
die() {
    echo; echo "  ${R}Error: $*${O}" >&2
    if [ -n "$LOG" ] && [ -f "$LOG" ]; then
        echo "  ${D}Last lines of the log ($LOG):${O}" >&2
        tail -n 15 "$LOG" | sed 's/^/    /' >&2
    fi
    echo >&2; exit 1
}

PANEL=""; PASS=(); SKIP_BUILD=0; ASSUME_YES=0
for arg in "$@"; do
    case "$arg" in
        --skip-build) SKIP_BUILD=1; PASS+=("$arg") ;;
        --yes|-y) ASSUME_YES=1; PASS+=("$arg") ;;
        -h|--help) sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
        -*) PASS+=("$arg") ;;
        *) PANEL="$arg" ;;
    esac
done

print_logo() {
    local cols; cols="$(tput cols 2>/dev/null || echo 80)"
    echo
    if [ "$cols" -ge 56 ]; then
        local l1 l2 l3 l4 l5 l6
        l1='  ███╗   ██╗███████╗██╗  ██╗ ██████╗ ██████╗  █████╗ '
        l2='  ████╗  ██║██╔════╝╚██╗██╔╝██╔═══██╗██╔══██╗██╔══██╗'
        l3='  ██╔██╗ ██║█████╗   ╚███╔╝ ██║   ██║██████╔╝███████║'
        l4='  ██║╚██╗██║██╔══╝   ██╔██╗ ██║   ██║██╔══██╗██╔══██║'
        l5='  ██║ ╚████║███████╗██╔╝ ██╗╚██████╔╝██║  ██║██║  ██║'
        l6='  ╚═╝  ╚═══╝╚══════╝╚═╝  ╚═╝ ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝'
        if [ -t 1 ] && [ "${COLORTERM:-}" != "truecolor" ] && [ "${COLORTERM:-}" != "24bit" ]; then
            printf '%s%s%s\n%s%s%s\n%s%s%s\n%s%s%s\n%s%s%s\n%s%s%s\n' \
                $'\033[1;38;5;183m' "$l1" "$O" $'\033[1;38;5;177m' "$l2" "$O" $'\033[1;38;5;171m' "$l3" "$O" \
                $'\033[1;38;5;135m' "$l4" "$O" $'\033[1;38;5;129m' "$l5" "$O" $'\033[1;38;5;93m' "$l6" "$O"
        elif [ -t 1 ]; then
            printf '%s%s%s\n%s%s%s\n%s%s%s\n%s%s%s\n%s%s%s\n%s%s%s\n' \
                $'\033[1;38;2;216;180;254m' "$l1" "$O" $'\033[1;38;2;196;148;255m' "$l2" "$O" $'\033[1;38;2;180;120;255m' "$l3" "$O" \
                $'\033[1;38;2;168;85;247m' "$l4" "$O" $'\033[1;38;2;147;51;234m' "$l5" "$O" $'\033[1;38;2;126;34;206m' "$l6" "$O"
        else
            printf '%s\n%s\n%s\n%s\n%s\n%s\n' "$l1" "$l2" "$l3" "$l4" "$l5" "$l6"
        fi
    else
        echo "  ${B}${P}NEXORA${O}"
    fi
    echo "  ${B}Premium Pterodactyl V2 Theme${O}  ${D}-  installer v$INSTALLER_VERSION${O}"
    echo
}
print_logo

[ "$(id -u)" -eq 0 ] || die "Run as root:  sudo bash $0"
command -v curl >/dev/null || die "curl is required."
command -v php  >/dev/null || die "PHP is required."
php -r 'exit(extension_loaded("sodium") && extension_loaded("openssl") ? 0 : 1);' \
    || die "PHP needs the sodium and openssl extensions (they are bundled with PHP 8, enable them in php.ini)."
case "$PUBKEY_B64" in *REPLACE_WITH*) die "This installer copy is not signed for release (no public key set). Download the official installer from pteromarket.com." ;; esac

# https only, NEXORA_DEV=1 allows http for local testing
PROTO=(--proto '=https' --proto-redir '=https' --tlsv1.2)
if [ "${NEXORA_DEV:-0}" = "1" ]; then PROTO=(--proto '=http,https' --proto-redir '=http,https'); else
    case "$API_URL" in https://*) ;; *) die "The license server address must use https." ;; esac
fi
STORE_URL="$(printf '%s' "$API_URL" | sed -E 's#/api/v[0-9]+/?$##; s#/*$##')"

get_tty() {
    if [ -t 0 ]; then echo "/dev/stdin"; elif [ -r /dev/tty ] && : </dev/tty 2>/dev/null; then echo "/dev/tty"; fi
}

if [ -z "$PANEL" ]; then
    if [ -f ./artisan ]; then PANEL="$(pwd)"; else PANEL="/var/www/pterodactyl"; fi
fi
[ -f "$PANEL/artisan" ] || die "Pterodactyl panel not found in $PANEL. Pass the path:  sudo bash $0 /path/to/panel"
PANEL="$(cd "$PANEL" && pwd)"
[ -f "$PANEL/.env" ] || die "$PANEL/.env not found. Finish setting up the panel first."
PANEL_URL="$(grep -E '^[[:space:]]*APP_URL=' "$PANEL/.env" | tail -n1 | cut -d= -f2- | tr -d '\r' \
    | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e "s/^[\"']//" -e "s/[\"']\$//" -e 's|/*$||')"
[ -n "$PANEL_URL" ] || die "APP_URL is empty in $PANEL/.env. Set it to the address of your panel (e.g. https://panel.example.com)."

# Check the panel version first so an unsupported panel doesn't use up a license install.
# canary = 2.0 dev builds, beta = 2.0.0-beta.1+ (theme platform)
panel_version() {
    sed -n 's/^##[[:space:]]*v\{0,1\}\([0-9][0-9.]*[^[:space:]]*\).*/\1/p' "$PANEL/CHANGELOG.md" 2>/dev/null | head -n1
}
panel_generation() {
    if [ -f "$PANEL/resources/scripts/themes/classic/index.ts" ] || [ -f "$PANEL/resources/scripts/views/View.tsx" ]; then
        if grep -q 'export function registerViewLayer(' "$PANEL/resources/scripts/views/registry.ts" 2>/dev/null \
            && grep -q 'export function mountSlotComponents(' "$PANEL/resources/scripts/extensions/registry.ts" 2>/dev/null \
            && grep -q 'registerClassicTheme' "$PANEL/resources/scripts/views/classic.ts" 2>/dev/null; then
            echo beta
        else
            echo unsupported
        fi
    elif [ -f "$PANEL/resources/scripts/components/dashboard/ServerRow.tsx" ] \
        && [ -f "$PANEL/resources/scripts/components/admin/AdminSidebar.tsx" ]; then
        echo canary
    else
        echo unsupported
    fi
}
[ -f "$PANEL/resources/scripts/router/routeTree.ts" ] \
    || die "This is not Pterodactyl 2.0 (resources/scripts/router/routeTree.ts is missing). Nexora supports 2.0 only."
PANEL_GEN="$(panel_generation)"
if [ "$PANEL_GEN" = "unsupported" ] && [ "${NEXORA_SKIP_PANEL_CHECK:-0}" != "1" ]; then
    die "This panel version is not supported (Pterodactyl ${B}$(panel_version || true)${O}${R}).
    Nexora supports Pterodactyl 2.0 (development builds and 2.0.0-beta.1 / beta.2).
    Nothing was changed and no license install was used."
fi

info "Panel      $PANEL ${D}(Pterodactyl $(panel_version || true), $([ "$PANEL_GEN" = beta ] && echo "2.0 beta" || echo "2.0 development"))${O}"
info "Panel URL  $PANEL_URL ${D}(APP_URL from .env)${O}"

WORK="$(mktemp -d "${TMPDIR:-/tmp}/nexora-online.XXXXXX")"
MAINTENANCE=0
cleanup() {
    if [ "$MAINTENANCE" -eq 1 ]; then
        php "$PANEL/artisan" up >>"${LOG:-/dev/null}" 2>&1 || true
        echo "  ${D}Maintenance mode was turned off again, the panel is online.${O}"
    fi
    rm -rf "$WORK"
    [ -t 1 ] && printf '\033[?25h' || true
}
trap cleanup EXIT
trap 'echo; exit 130' INT TERM

# small php helper for json and crypto
cat >"$WORK/nx.php" <<'NXPHP'
<?php
$c = $argv[1] ?? '';
switch ($c) {
case 'get':      // nx.php get FILE dotted.key
    $v = json_decode((string)@file_get_contents($argv[2]), true);
    foreach (explode('.', $argv[3]) as $k) { $v = (is_array($v) && array_key_exists($k, $v)) ? $v[$k] : null; }
    echo is_bool($v) ? ($v ? '1' : '0') : (is_scalar($v) ? $v : '');
    break;
case 'random':   echo bin2hex(random_bytes(32)); break;
case 'sha256':   echo hash('sha256', $argv[2]); break;
case 'session-body': // product panel_url fingerprint challenge installer_version
    echo json_encode(['product' => $argv[2], 'panel_url' => $argv[3], 'fingerprint' => $argv[4],
        'challenge' => $argv[5], 'installer_version' => $argv[6], 'os' => PHP_OS_FAMILY], JSON_UNESCAPED_SLASHES);
    break;
case 'poll-body': echo json_encode(['client_secret' => $argv[2]]); break;
case 'open':     // enc out sha256 sig_b64 key_b64 pub_b64 session_id
    [$enc, $out, $want, $sig, $key, $pub, $sid] = array_slice($argv, 2);
    $data = (string)@file_get_contents($enc);
    if (strlen($data) < 29) exit(10);
    if (!hash_equals(strtolower($want), hash('sha256', $data))) exit(11);
    $s = base64_decode($sig, true); $p = base64_decode($pub, true);
    if ($s === false || $p === false || strlen($p) !== SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES || strlen($s) !== SODIUM_CRYPTO_SIGN_BYTES) exit(12);
    if (!sodium_crypto_sign_verify_detached($s, $data, $p)) exit(14);
    $k = base64_decode($key, true);
    if ($k === false || strlen($k) !== 32) exit(15);
    // nonce(12) + ciphertext + tag(16), session id as aad
    $plain = openssl_decrypt(substr($data, 12, -16), 'aes-256-gcm', $k, OPENSSL_RAW_DATA, substr($data, 0, 12), substr($data, -16), 'nexora:' . $sid);
    sodium_memzero($k);
    if ($plain === false || substr($plain, 0, 2) !== 'PK') exit(16);
    file_put_contents($out, $plain);
    break;
case 'license': // path key panel_url api_url install_token store_url version fingerprint
    $d = ['key' => $argv[3], 'panel_url' => $argv[4], 'api_url' => $argv[5], 'install_token' => $argv[6],
          'api_key' => $argv[6], // older theme versions read api_key
          'store_url' => $argv[7], 'version' => $argv[8], 'fingerprint' => $argv[9],
          'verified_at' => gmdate('c'), 'installed_at' => gmdate('c')];
    file_put_contents($argv[2], json_encode($d, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n", LOCK_EX);
    break;
}
NXPHP
nx() { php -d memory_limit=1024M "$WORK/nx.php" "$@"; }
json() { nx get "$1" "$2" 2>/dev/null || true; }

# storage/nexora/license.json, the theme re-checks it with pteromarket.com
write_license() {
    mkdir -p "$PANEL/storage/nexora"
    nx license "$PANEL/storage/nexora/license.json" "$LICENSE_KEY" "$PANEL_URL" "$API_URL" "$INSTALL_TOKEN" "$STORE_URL" "$THEME_VERSION" "$FINGERPRINT"
    rm -f "$PANEL/storage/nexora/license-state.json"
    chmod 640 "$PANEL/storage/nexora/license.json"
    local owner; owner="$(stat -c '%U:%G' "$PANEL/storage" 2>/dev/null || echo root:root)"
    chown "$owner" "$PANEL/storage/nexora" "$PANEL/storage/nexora/license.json" 2>/dev/null || true
    php "$PANEL/artisan" cache:forget nexora:license-state >/dev/null 2>&1 || true
}

HTTP_CODE="000"
http() { # http METHOD URL [JSON_BODY] [extra curl args...]  -> HTTP_CODE, body in $WORK/resp.json
    local m="$1" u="$2" b="${3:-}"; shift 3 || shift $#
    local args=(-sS -L --post301 --post302 --connect-timeout 15 --max-time 60 -X "$m" "$u"
        -H "Accept: application/json" -H "User-Agent: nexora-installer/$INSTALLER_VERSION"
        -D "$WORK/headers" -o "$WORK/resp.json" -w '%{http_code}')
    if [ -n "$b" ]; then args+=(-H "Content-Type: application/json" --data-binary "$b"); fi
    HTTP_CODE="$(curl "${PROTO[@]}" "${args[@]}" "$@" 2>/dev/null || true)"
    [ -n "$HTTP_CODE" ] || HTTP_CODE="000"
}

# remove the installer files when the license check fails
SELF="$(readlink -f "$0" 2>/dev/null || echo "$0")"
self_destruct() {
    local d; d="$(dirname "$SELF")"
    case "$(basename "$SELF")" in install-*.sh) [ -f "$SELF" ] && rm -f "$SELF" ;; esac
    rm -f "$d"/nexora-install-guide.html "$d"/INSTALL-GUIDE.txt "$d"/README.txt "$d"/nexora-installer*.zip 2>/dev/null || true
}

explain() { # explain ERROR_CODE  -> message (exit 1)
    case "$1" in
        no_license) self_destruct; die "No Nexora license found on your PteroMarket account.
  ${D}Bought it on BuiltByBit or another site? Open a ticket on pteromarket.com and ask us to move your
  purchase. You will get a license and permission to use the theme. Nothing was downloaded.
  The installer was removed from this server.${O}" ;;
        license_revoked)   self_destruct; die "This license was revoked. Contact support at pteromarket.com. Nothing was downloaded." ;;
        license_inactive)  self_destruct; die "This license is not active. Contact support at pteromarket.com. Nothing was downloaded." ;;
        panel_url_mismatch) die "This license is bound to a different panel URL than $PANEL_URL. Change it in pteromarket.com (My library), or fix APP_URL in $PANEL/.env." ;;
        install_limit)     die "This license reached its install limit. Manage your installs in pteromarket.com (My library)." ;;
        denied_by_user)    die "The install was cancelled on pteromarket.com. Nothing was downloaded." ;;
        session_expired|expired) die "The install link expired. Run the installer again to get a new one." ;;
        file_missing)      die "The theme file is not available yet. Contact support at pteromarket.com." ;;
        denied_by_staff)   self_destruct; die "The PteroMarket team declined this install. Open a ticket on pteromarket.com. Nothing was downloaded." ;;
        too_many_attempts) die "The link was closed after several wrong codes. Run the installer again." ;;
        api_disabled)      die "The license server is switched off at the moment. Try again later." ;;
        rate_limited)      die "Too many attempts. Wait a minute and run the installer again." ;;
        product_not_found) die "Unknown product. Download the newest installer from pteromarket.com." ;;
        *) die "The license server refused the install${1:+ ($1)}. Nothing was downloaded." ;;
    esac
}
transient() { case "$1" in 000|500|502|503|504) return 0 ;; *) return 1 ;; esac; }

# 1. open an install session
MID=""
for f in /etc/machine-id /var/lib/dbus/machine-id; do [ -r "$f" ] && { MID="$(tr -d '[:space:]' <"$f")"; break; }; done
FINGERPRINT="$(nx sha256 "nexora-v1|${MID:-$(hostname)}|$PANEL_URL")"
CLIENT_SECRET="$(nx random)"
CHALLENGE="$(nx sha256 "$CLIENT_SECRET")"

info "Opening a secure install session on pteromarket.com..."
for TRY in 1 2 3; do
    http POST "$API_URL/installer/sessions" "$(nx session-body "$PRODUCT" "$PANEL_URL" "$FINGERPRINT" "$CHALLENGE" "$INSTALLER_VERSION")"
    if transient "$HTTP_CODE" && [ "$TRY" -lt 3 ]; then info "${D}No answer from pteromarket.com, trying again ($TRY/3)...${O}"; sleep 3; continue; fi
    break
done
if [ "$HTTP_CODE" != "200" ] && [ "$HTTP_CODE" != "201" ]; then
    [ "$HTTP_CODE" != "000" ] || die "Could not reach pteromarket.com. Check the internet connection of this server."
    [ "$HTTP_CODE" != "429" ] || explain rate_limited
    explain "$(json "$WORK/resp.json" error.code)"
fi
SID="$(json "$WORK/resp.json" session_id)"
VERIFY_URL="$(json "$WORK/resp.json" verify_url)"
USER_CODE="$(json "$WORK/resp.json" user_code)"
EXPIRES="$(json "$WORK/resp.json" expires_in)"; case "$EXPIRES" in ''|*[!0-9]*) EXPIRES=600 ;; esac
INTERVAL="$(json "$WORK/resp.json" interval)"; case "$INTERVAL" in ''|*[!0-9]*) INTERVAL=3 ;; esac
[ -n "$SID" ] && [ -n "$VERIFY_URL" ] || die "The license server sent an unexpected answer. Run the installer again."
case "$VERIFY_URL" in "$STORE_URL"/*) ;; *) die "The server returned a link that does not belong to $STORE_URL. Refusing to continue." ;; esac

echo
echo "  ${P}--------------------------------------------------------------${O}"
echo "  ${B}Open this link in your browser and approve the install:${O}"
echo "  ${P}--------------------------------------------------------------${O}"
echo
echo "      ${B}${PL}$VERIFY_URL${O}"
echo
echo "      Confirmation code   ${B}${PL}$USER_CODE${O}   ${D}(type it on the page to approve)${O}"
echo "      Panel URL           ${B}$PANEL_URL${O}"
echo
echo "  ${D}Log in to PteroMarket if asked. If your account owns Nexora, approve there and this installer continues by itself.${O}"
echo "  ${D}Link expires in $((EXPIRES / 60)) minutes and works once.${O}"
echo

# 2. wait for approval
DEADLINE=$((SECONDS + EXPIRES)); FAILS=0; STATUS="pending"; STAFF_MSG=0
while :; do
    LEFT=$((DEADLINE - SECONDS)); [ "$LEFT" -gt 0 ] || explain session_expired
    T=0
    while [ "$T" -lt "$INTERVAL" ]; do
        if [ -t 1 ]; then printf '\r  %s Waiting for your approval on PteroMarket...  %02d:%02d\033[K' "${P}*${O}" $((LEFT / 60)) $((LEFT % 60)); fi
        sleep 1; T=$((T + 1)); LEFT=$((LEFT - 1))
    done
    http POST "$API_URL/installer/sessions/$SID/poll" "$(nx poll-body "$CLIENT_SECRET")"
    if transient "$HTTP_CODE"; then FAILS=$((FAILS + 1)); [ "$FAILS" -le 15 ] || { echo; die "Lost the connection to pteromarket.com."; }; continue; fi
    FAILS=0
    if [ "$HTTP_CODE" = "429" ]; then INTERVAL=$((INTERVAL + 2)); continue; fi
    if [ "$HTTP_CODE" = "404" ] || [ "$HTTP_CODE" = "410" ]; then echo; explain session_expired; fi
    if [ "$HTTP_CODE" != "200" ]; then echo; explain "$(json "$WORK/resp.json" error.code)"; fi
    STATUS="$(json "$WORK/resp.json" status)"
    case "$STATUS" in
        pending)
            if [ "$(json "$WORK/resp.json" waiting_for)" = "staff" ]; then
                if [ "$STAFF_MSG" -eq 0 ]; then STAFF_MSG=1; [ -t 1 ] && printf '\r\033[K' || true; info "License ${G}valid${O}. ${D}Waiting for the PteroMarket team to approve this new install (this can take a while)...${O}"; fi
                R_EXP="$(json "$WORK/resp.json" expires_in)"; case "$R_EXP" in ''|*[!0-9]*) ;; *) DEADLINE=$((SECONDS + R_EXP)) ;; esac
            fi
            continue ;;
        approved) break ;;
        denied)  echo; explain "$(json "$WORK/resp.json" reason)" ;;
        *)       echo; explain "$(json "$WORK/resp.json" error.code)" ;;
    esac
done
[ -t 1 ] && printf '\r\033[K' || true
info "Account    ${G}verified${O} ${D}(Nexora license found)${O}"

DL_URL="$(json "$WORK/resp.json" download_url)"
WANT="$(json "$WORK/resp.json" sha256)"
SIG="$(json "$WORK/resp.json" signature)"
PKG_KEY="$(json "$WORK/resp.json" key)"
LICENSE_KEY="$(json "$WORK/resp.json" license_key)"
INSTALL_TOKEN="$(json "$WORK/resp.json" install_token)"
REMOTE_VERSION="$(json "$WORK/resp.json" version)"
rm -f "$WORK/resp.json"
[ -n "$DL_URL" ] && [ -n "$WANT" ] && [ -n "$SIG" ] && [ -n "$PKG_KEY" ] && [ -n "$LICENSE_KEY" ] && [ -n "$INSTALL_TOKEN" ] \
    || die "The approval was incomplete. Run the installer again."
case "$DL_URL" in https://*) ;; http://127.0.0.1*|http://localhost*) [ "${NEXORA_DEV:-0}" = "1" ] || die "Insecure download link refused." ;; *) die "Insecure download link refused." ;; esac

# 3. download, verify, decrypt
info "Downloading the encrypted theme package${REMOTE_VERSION:+ (v$REMOTE_VERSION)}..."
CODE="000"
for TRY in 1 2 3; do
    CODE="$(curl -sS -L "${PROTO[@]}" --connect-timeout 15 --max-time 600 -H "Authorization: Bearer $CLIENT_SECRET" \
        -H "User-Agent: nexora-installer/$INSTALLER_VERSION" -o "$WORK/theme.enc" -w '%{http_code}' "$DL_URL" 2>/dev/null || true)"
    if transient "$CODE" && [ "$TRY" -lt 3 ]; then sleep 3; continue; fi
    break
done
[ "$CODE" = "200" ] || die "The download failed ($CODE). The link works once, run the installer again."

RC=0; nx open "$WORK/theme.enc" "$WORK/theme.zip" "$WANT" "$SIG" "$PKG_KEY" "$PUBKEY_B64" "$SID" || RC=$?
unset PKG_KEY CLIENT_SECRET
case "$RC" in
    0)  info "Package    ${G}signature valid, decrypted${O}" ;;
    11) die "The downloaded file is damaged (checksum mismatch). Nothing was installed. Run the installer again." ;;
    12|14) die "The package signature is not valid. The download may have been tampered with. Nothing was installed." ;;
    15|16) die "The package could not be decrypted. Nothing was installed. Run the installer again." ;;
    *)  die "The package could not be verified (code $RC). Nothing was installed." ;;
esac
rm -f "$WORK/theme.enc"

if command -v unzip >/dev/null; then unzip -q -o "$WORK/theme.zip" -d "$WORK/pkg"
else php -r '$z=new ZipArchive(); exit($z->open($argv[1])===true && $z->extractTo($argv[2]) ? 0 : 1);' "$WORK/theme.zip" "$WORK/pkg"; fi

PKG=""
while IFS= read -r d; do
    if [ -f "$d/VERSION" ] && [ -d "$d/files" ]; then PKG="$d"; break; fi
done < <(find "$WORK/pkg" -maxdepth 4 -type d 2>/dev/null)
if [ -z "$PKG" ]; then
    echo; echo "  ${D}Files in the downloaded package:${O}"
    (cd "$WORK/pkg" && find . -maxdepth 3 2>/dev/null | head -n 30 | sed 's/^/    /') || true
    die "The downloaded package has no VERSION and files/ folder. Contact support at pteromarket.com."
fi

THEME_VERSION="$(tr -d '[:space:]' <"$PKG/VERSION")"
THEME_VERSION="${THEME_VERSION#[vV]}"
info "Theme      v$THEME_VERSION"
if [ -d "$PKG/files/app/Elyron" ] || [ ! -d "$PKG/files/app/Nexora" ]; then
    die "The downloaded package is not the Nexora build (it still has the old Elyron files). Nothing was changed. Upload the Nexora theme package to pteromarket.com, then run this installer again."
fi
export NEXORA_LICENSE_KEY="$LICENSE_KEY"

# 2.0 beta needs files-beta/ (Nexora 1.78.0+)
if [ "$PANEL_GEN" = "beta" ] && [ ! -d "$PKG/files-beta" ]; then
    die "Nexora v$THEME_VERSION does not support Pterodactyl 2.0 beta yet (this package has no 2.0 beta files).
    Nothing was changed. Nexora 1.78.0 and newer support 2.0.0-beta.1 and beta.2."
fi

if [ -f "$PKG/install.sh" ]; then
    trap - EXIT; cleanup_keep() { rm -rf "$WORK"; }; trap cleanup_keep EXIT
    RC=0; bash "$PKG/install.sh" "$PANEL" ${PASS[@]+"${PASS[@]}"} || RC=$?
    [ "$RC" -ne 0 ] || write_license || echo "  ${Y}!${O} Could not save the license in the panel."
    exit "$RC"
fi

[ -f "$PANEL/resources/scripts/router/routeTree.ts" ] \
    || die "This is not Pterodactyl 2.0 (resources/scripts/router/routeTree.ts is missing). Nexora supports 2.0 only."
if [ "$SKIP_BUILD" -eq 0 ]; then
    command -v node >/dev/null || die "Node.js 22 or newer is required."
    command -v npm  >/dev/null || die "npm is required."
    NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
    [ "$NODE_MAJOR" -ge 22 ] || die "Node.js 22 or newer is required (found $(node -v))."
    if [ "$PANEL_GEN" = "beta" ]; then
        node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)' \
            || die "Pterodactyl 2.0 beta needs Node.js 22.12 or newer (found $(node -v)). Nothing was changed."
    fi
fi

# dry run of the patches before touching anything
if [ -f "$PKG/files/patches/apply.php" ] && grep -q -- '--check' "$PKG/files/patches/apply.php"; then
    PRECHECK_OUT="$WORK/precheck.txt"
    PRECHECK_RC=0
    php "$PKG/files/patches/apply.php" --check "$PANEL" >"$PRECHECK_OUT" 2>&1 || PRECHECK_RC=$?
    if [ "$PRECHECK_RC" -ne 0 ]; then
        echo
        grep -E 'FAIL|missing|Unsupported|theme platform|supports' "$PRECHECK_OUT" | head -n 20 | sed 's/^ */    /' >&2 || true
        if [ "$PRECHECK_RC" -eq 3 ]; then
            die "This Pterodactyl version ($(panel_version || true)) is not supported by Nexora v$THEME_VERSION. Nothing was changed."
        fi
        die "Nexora v$THEME_VERSION can not patch this panel (see above). Nothing was changed."
    fi
    info "Panel check  ${G}ok${O} ${D}(all panel patches can be applied)${O}"
fi

OWNER=""
for u in "$(stat -c %U "$PANEL/storage" 2>/dev/null || true)" www-data nginx apache; do
    if [ -n "$u" ] && [ "$u" != "root" ] && id "$u" >/dev/null 2>&1; then OWNER="$u"; break; fi
done
OWNER="${OWNER:-www-data}"
GROUP="$(id -gn "$OWNER" 2>/dev/null || echo "$OWNER")"

NEXORA_TOOL_DIR="/opt/nexora"; NEXORA_BIN="/usr/local/bin/nexora"
if [ -f "$PKG/lib/common.sh" ]; then
    T="$(bash -c '. "$1" >/dev/null 2>&1; echo "${NEXORA_TOOL_DIR:-}|${NEXORA_BIN:-}"' _ "$PKG/lib/common.sh" 2>/dev/null || true)"
    [ -z "${T%%|*}" ] || NEXORA_TOOL_DIR="${T%%|*}"
    [ -z "${T##*|}" ] || NEXORA_BIN="${T##*|}"
fi

CURRENT=""; [ -f "$PANEL/storage/nexora/VERSION" ] && CURRENT="$(tr -d '[:space:]' <"$PANEL/storage/nexora/VERSION")"
LEGACY=0
if [ -d "$PANEL/app/Luna" ] || [ -f "$PANEL/routes/luna.php" ] || [ -d "$PANEL/public/luna" ]; then LEGACY=1; fi
# old Elyron install, gets renamed
RENAMED=0
if [ -d "$PANEL/app/Elyron" ] || [ -f "$PANEL/routes/elyron.php" ] || [ -d "$PANEL/public/elyron" ]; then RENAMED=1; fi

if [ -n "$CURRENT" ]; then info "Installed  v$CURRENT -> v$THEME_VERSION"
elif [ "$LEGACY" -eq 1 ]; then info "Found the Luna theme: it will be converted to Nexora (settings are kept)"
elif [ "$RENAMED" -eq 1 ]; then info "Found the Elyron theme: it will be converted to Nexora (settings and license are kept)"; fi
info "Owner      $OWNER:$GROUP"
[ "$SKIP_BUILD" -eq 1 ] && info "Frontend build: skipped (--skip-build)"
echo

if [ "$ASSUME_YES" -eq 0 ]; then
    TTY="$(get_tty)"
    if [ -n "$TTY" ]; then
        printf '  Install the Nexora theme into this panel? [Y/n] '
        read -r ANSWER < "$TTY" || ANSWER=""
        case "$ANSWER" in n|N|no|NO) echo "  Aborted."; exit 0 ;; esac
        echo
    fi
fi

mkdir -p "$PANEL/storage/logs"
LOG="$PANEL/storage/logs/nexora-install-$(date +%Y%m%d-%H%M%S).log"
{ echo "Theme: $PKG (v$THEME_VERSION)"; echo "Panel: $PANEL"; echo "Owner: $OWNER"; } >"$LOG"
START_TIME=$SECONDS

run() {
    local msg="$1"; shift
    echo "=== $msg" >>"$LOG"
    ( "$@" ) >>"$LOG" 2>&1 &
    local pid=$! spin='|/-\' i=0
    if [ -t 1 ]; then
        printf '\033[?25l'
        while kill -0 "$pid" 2>/dev/null; do
            printf '\r  %s %s' "${C}${spin:i++%4:1}${O}" "$msg"; sleep 0.2
        done
        printf '\033[?25h'
    fi
    if wait "$pid"; then printf '\r  %s %s\033[K\n' "${G}ok${O}" "$msg"; return 0
    else printf '\r  %s %s\033[K\n' "${R}!!${O}" "$msg"; return 1; fi
}
skip() { echo "  ${D}-  $*${O}"; }
artisan() { php "$PANEL/artisan" "$@"; }

TOUCHED=(
    resources/views/templates/wrapper.blade.php
    routes/base.php routes/auth.php
    app/Http/Middleware/SetSecurityHeaders.php
    resources/scripts/router/routeTree.ts
    resources/scripts/router/layouts/AuthenticatedLayout.tsx
    resources/scripts/router/layouts/AdminLayout.tsx
    resources/scripts/components/dashboard/ServerRow.tsx
    resources/scripts/components/admin/AdminSidebar.tsx
    resources/scripts/components/admin/users/UsersContainer.tsx
    resources/scripts/components/auth/LoginContainer.tsx
    resources/scripts/components/auth/LoginFormContainer.tsx
    resources/scripts/components/Avatar.tsx
    resources/scripts/components/elements/AppToaster.tsx
    resources/scripts/components/elements/ScreenBlock.tsx
    resources/scripts/views/classic.ts
    resources/scripts/index.tsx
    public/robots.txt
)

# snapshot of this run, used to roll back if something fails
snapshot_files() {
    local all="$WORK/snapshot-all.txt" keep="$WORK/snapshot-keep.txt" f
    : >"$keep"; : >"$WORK/snapshot-created.txt"
    { cat "$NEW_MANIFEST"; printf '%s\n' "${TOUCHED[@]}"; cat "$PANEL/storage/nexora/files.txt" 2>/dev/null || true; } | sort -u >"$all"
    while IFS= read -r f; do
        [ -n "$f" ] || continue
        if [ -e "$PANEL/$f" ]; then echo "$f" >>"$keep"; else echo "$f" >>"$WORK/snapshot-created.txt"; fi
    done <"$all"
    local d
    { cat "$WORK/snapshot-created.txt"; echo "public/nexora/uploads/x"; echo "public/nexora/og/x"; } | while IFS= read -r f; do
        d="$(dirname "$f")"
        while [ "$d" != "." ] && [ ! -d "$PANEL/$d" ]; do echo "$d"; d="$(dirname "$d")"; done
    done | sort -u >"$WORK/snapshot-dirs.txt"
    tar -cpf "$WORK/snapshot.tar" -C "$PANEL" -T "$keep"
    echo "snapshot: $(wc -l <"$keep") existing file(s), $(wc -l <"$WORK/snapshot-created.txt") new"
}
rollback_files() {
    [ -f "$WORK/snapshot.tar" ] || return 1
    tar -xpf "$WORK/snapshot.tar" -C "$PANEL"
    local f
    while IFS= read -r f; do
        [ -n "$f" ] && rm -f "$PANEL/$f" && echo "removed $f"
    done <"$WORK/snapshot-created.txt"
    sort -r "$WORK/snapshot-dirs.txt" | while IFS= read -r f; do
        [ -n "$f" ] && [ -d "$PANEL/$f" ] && rmdir --ignore-fail-on-non-empty "$PANEL/$f"
    done
    return 0
}

make_backup() {
    local existing=() f
    for f in "${TOUCHED[@]}"; do [ -f "$PANEL/$f" ] && existing+=("$f"); done
    [ "${#existing[@]}" -gt 0 ] || return 0
    tar -czf "$PANEL/storage/nexora-backup-$(date +%Y%m%d-%H%M%S).tar.gz" -C "$PANEL" "${existing[@]}"
}

# dev-build only files, not used on 2.0 beta
BETA_SKIP=(
    resources/scripts/router/layouts/AuthenticatedLayout.tsx
)

NEW_MANIFEST="$WORK/files.txt"
{
    (cd "$PKG/files" && find . -type f ! -path './patches/*' | sed 's|^\./||') | {
        if [ "$PANEL_GEN" = "beta" ]; then grep -vxF -f <(printf '%s\n' "${BETA_SKIP[@]}"); else cat; fi
    }
    if [ "$PANEL_GEN" = "beta" ] && [ -d "$PKG/files-beta" ]; then
        (cd "$PKG/files-beta" && find . -type f | sed 's|^\./||')
    fi
} | sort -u >"$NEW_MANIFEST"

# files-beta/ wins over files/ on beta
source_of() {
    if [ "$PANEL_GEN" = "beta" ] && [ -f "$PKG/files-beta/$1" ]; then echo "$PKG/files-beta/$1"; else echo "$PKG/files/$1"; fi
}

copy_files() {
    local file
    while IFS= read -r file; do
        mkdir -p "$PANEL/$(dirname "$file")"
        cp "$(source_of "$file")" "$PANEL/$file"
        echo "copied $file"
    done <"$NEW_MANIFEST"
    if [ "$PANEL_GEN" = "beta" ]; then
        for file in "${BETA_SKIP[@]}"; do
            if [ -f "$PANEL/$file" ] && grep -qiE 'nexora|elyron' "$PANEL/$file"; then
                rm -f "$PANEL/$file" && echo "removed $file (not used on Pterodactyl 2.0 beta)"
            fi
        done
    fi
    mkdir -p "$PANEL/public/nexora/uploads" "$PANEL/public/nexora/og"
}

# rename elyron state/backups to nexora
convert_previous_name_state() {
    local st="$PANEL/storage" f
    [ -d "$st/elyron" ] && [ ! -d "$st/nexora" ] && mv "$st/elyron" "$st/nexora"
    [ -d "$st/elyron-originals" ] && [ ! -d "$st/nexora-originals" ] && mv "$st/elyron-originals" "$st/nexora-originals"
    for f in "$st"/elyron-backup-*.tar.gz; do
        [ -f "$f" ] && mv "$f" "$st/nexora-backup-${f##*/elyron-backup-}"
    done
    return 0
}

remove_old_files() {
    if [ "$LEGACY" -eq 1 ]; then
        if [ -d "$PANEL/public/luna/uploads" ]; then
            cp -a "$PANEL/public/luna/uploads/." "$PANEL/public/nexora/uploads/"
            echo "moved uploads from public/luna/uploads"
        fi
        rm -rfv "$PANEL/app/Luna" "$PANEL/app/Http/Controllers/Luna" "$PANEL/resources/views/luna" \
            "$PANEL/resources/scripts/luna" "$PANEL/public/luna" \
            "$PANEL/routes/luna.php" "$PANEL/routes/luna-auth.php" \
            "$PANEL/database/migrations/2026_10_08_000001_create_luna_theme_tables.php"
    fi
    if [ "$RENAMED" -eq 1 ]; then
        # keep old uploads
        if [ -d "$PANEL/public/elyron/uploads" ]; then
            cp -a "$PANEL/public/elyron/uploads/." "$PANEL/public/nexora/uploads/"
            echo "moved uploads from public/elyron/uploads"
        fi
        if [ -d "$PANEL/public/elyron/og" ]; then
            cp -a "$PANEL/public/elyron/og/." "$PANEL/public/nexora/og/"
        fi
        rm -rfv "$PANEL/app/Elyron" "$PANEL/app/Jobs/Elyron" "$PANEL/app/Http/Controllers/Elyron" \
            "$PANEL/app/Http/Middleware/Elyron" "$PANEL/app/Console/Commands/Elyron" \
            "$PANEL/resources/views/elyron" "$PANEL/resources/scripts/elyron" "$PANEL/resources/elyron-fonts" \
            "$PANEL/public/elyron" "$PANEL/routes/elyron.php" "$PANEL/routes/elyron-auth.php"
        rm -fv "$PANEL"/database/migrations/*_elyron_*.php
    fi
    local old="$PANEL/storage/nexora/files.txt" f
    [ -f "$old" ] || return 0
    while IFS= read -r f; do
        case "$f" in
            public/nexora/uploads/*) continue ;;
            app/Nexora/*|app/Http/Controllers/Nexora/*|app/Http/Middleware/Nexora/*|resources/views/nexora/*|resources/scripts/nexora/*|public/nexora/*|routes/nexora*.php) ;;
            *) continue ;;
        esac
        if ! grep -qxF "$f" "$NEW_MANIFEST"; then rm -f "$PANEL/$f" && echo "removed $f"; fi
    done <"$old"
}

PM="npm"
if [ -f "$PANEL/pnpm-lock.yaml" ] && command -v pnpm >/dev/null; then PM="pnpm"
elif [ -f "$PANEL/yarn.lock" ] && command -v yarn >/dev/null; then PM="yarn"; fi

frontend_install() {
    cd "$PANEL"
    case "$PM" in
        pnpm) pnpm install --frozen-lockfile || pnpm install ;;
        yarn) yarn install --frozen-lockfile || yarn install ;;
        *)    if [ -f package-lock.json ]; then npm ci --no-audit --no-fund || npm install --no-audit --no-fund
              else npm install --no-audit --no-fund; fi ;;
    esac
}
frontend_build() {
    cd "$PANEL"
    export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=3072}"
    export NODE_ENV=production
    local script="build"
    grep -q '"build:production"' package.json && script="build:production"
    case "$PM" in
        pnpm) pnpm run "$script" ;;
        yarn) yarn run "$script" ;;
        *)    npm run "$script" ;;
    esac
}

clear_caches() {
    artisan optimize:clear || { artisan view:clear; artisan config:clear; artisan route:clear; artisan cache:clear; }
    artisan queue:restart || true
}

save_state() {
    mkdir -p "$PANEL/storage/nexora"
    echo "$THEME_VERSION" >"$PANEL/storage/nexora/VERSION"
    cp "$NEW_MANIFEST" "$PANEL/storage/nexora/files.txt"
    date -u '+%Y-%m-%dT%H:%M:%SZ' >"$PANEL/storage/nexora/installed_at"
    write_license

    if [ ! -f "$PKG/bin/nexora" ]; then echo "no bin/nexora in the package: nexora command not installed"; return 0; fi
    put() { cp "$1" "$2.new" && mv -f "$2.new" "$2"; }
    mkdir -p "$NEXORA_TOOL_DIR/lib"
    local f
    for f in update.sh uninstall.sh update.conf; do [ -f "$PKG/$f" ] && put "$PKG/$f" "$NEXORA_TOOL_DIR/$f"; done
    put "$PKG/VERSION" "$NEXORA_TOOL_DIR/VERSION"
    [ -f "$PKG/lib/common.sh" ] && put "$PKG/lib/common.sh" "$NEXORA_TOOL_DIR/lib/common.sh"
    put "$PKG/bin/nexora" "$NEXORA_BIN"
    printf 'NEXORA_PANEL_DIR=%q\n' "$PANEL" >"$NEXORA_TOOL_DIR/nexora.conf"
    chown -R root:root "$NEXORA_TOOL_DIR" "$NEXORA_BIN"
    chmod 755 "$NEXORA_TOOL_DIR" "$NEXORA_BIN"
    for f in update.sh uninstall.sh; do [ -f "$NEXORA_TOOL_DIR/$f" ] && chmod 755 "$NEXORA_TOOL_DIR/$f"; done
    return 0
}

fix_permissions() {
    chown -R "$OWNER:$GROUP" "$PANEL"
    chmod -R 755 "$PANEL/storage" "$PANEL/bootstrap/cache"
}

if [ "$RENAMED" -eq 1 ]; then convert_previous_name_state; fi
if ! ls "$PANEL"/storage/nexora-backup-*.tar.gz >/dev/null 2>&1; then
    for old in "$PANEL"/storage/luna-backup-*.tar.gz; do
        [ -f "$old" ] && mv "$old" "$PANEL/storage/nexora-backup-${old##*/luna-backup-}" && break
    done
fi
if ls "$PANEL"/storage/nexora-backup-*.tar.gz >/dev/null 2>&1; then
    skip "Backup of the original panel files already exists (kept as the restore point)"
else
    run "Backing up the panel files the theme changes" make_backup || die "Could not create the backup. Nothing was changed."
fi
for f in resources/scripts/components/Avatar.tsx resources/scripts/components/elements/AppToaster.tsx resources/scripts/components/elements/ScreenBlock.tsx resources/scripts/router/layouts/AdminLayout.tsx resources/scripts/components/admin/users/UsersContainer.tsx resources/scripts/views/classic.ts resources/scripts/index.tsx; do
    if [ -f "$PANEL/$f" ] && ! grep -qE "Nexora|Elyron" "$PANEL/$f" && [ ! -f "$PANEL/storage/nexora-originals/$f" ]; then
        mkdir -p "$PANEL/storage/nexora-originals/$(dirname "$f")" && cp "$PANEL/$f" "$PANEL/storage/nexora-originals/$f"
    fi
done

if run "Enabling maintenance mode" artisan down --retry=60; then MAINTENANCE=1; else warn "Could not enable maintenance mode, continuing."; fi

run "Saving a restore point for this run" snapshot_files || die "Could not save a restore point. Nothing was changed."
run "Copying theme files" copy_files \
    || { run "Undoing this run (restoring the panel files)" rollback_files || true; die "Copying the theme files failed. The panel files were restored."; }
if [ -f "$PKG/files/patches/apply.php" ]; then
    if ! run "Patching panel files" php "$PKG/files/patches/apply.php" "$PANEL"; then
        if run "Undoing this run (restoring the panel files)" rollback_files; then
            die "A patch failed (different panel version?). Nothing was kept: the panel files are exactly as before."
        fi
        die "A patch failed and the files could not be restored automatically. Restore them with: tar -xzf \$(ls -1 $PANEL/storage/nexora-backup-*.tar.gz | head -n1) -C $PANEL"
    fi
else
    warn "The package has no files/patches/apply.php, panel files were not patched."
fi
if [ "$LEGACY" -eq 1 ] || [ "$RENAMED" -eq 1 ] || [ -f "$PANEL/storage/nexora/files.txt" ]; then
    run "Removing old theme files" remove_old_files || die "Removing old theme files failed."
else
    skip "No old theme files to remove"
fi

run "Running the database migration" artisan migrate --force || die "The database migration failed."

if [ "$SKIP_BUILD" -eq 1 ]; then
    skip "Installing frontend dependencies (--skip-build)"
    skip "Building the panel (--skip-build)"
else
    run "Installing frontend dependencies ($PM)" frontend_install \
        || { rm -rf "$PANEL/node_modules"; die "Installing dependencies failed. node_modules was removed; fix the error and run the installer again."; }
    if ! run "Building the panel (this takes a few minutes)" frontend_build; then
        run "Undoing this run (restoring the panel files)" rollback_files || true
        die "The panel build failed. The panel files were restored, the panel keeps its previous build. Send the log below to support."
    fi
fi

run "Clearing caches" clear_caches || warn "Clearing caches failed."
run "Saving version and installing the updater" save_state || warn "Could not install the nexora command."
run "Fixing permissions ($OWNER)" fix_permissions || warn "Could not fix all permissions."
if [ "$MAINTENANCE" -eq 1 ]; then
    if run "Disabling maintenance mode" artisan up; then MAINTENANCE=0; else warn "Run 'php artisan up' in $PANEL."; fi
fi

ELAPSED=$((SECONDS - START_TIME))
echo
echo "  ${G}${B}Nexora v$THEME_VERSION installed${O} ${D}in $((ELAPSED / 60))m $((ELAPSED % 60))s${O}"
echo
echo "  ${B}Theme Editor${O}   Admin > Theme Editor  (or /nexora/editor)"
echo "  ${B}Sign up${O}        off by default, enable it in Theme Editor > Sign In / Sign Up"
[ -x "$NEXORA_BIN" ] && echo "  ${B}Update${O}         nexora update"
echo "  ${D}Log: $LOG${O}"
echo
