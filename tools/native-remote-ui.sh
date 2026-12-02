#!/usr/bin/env bash
# Optional upstream Qt UI; the default headless appliance does not require Qt.
set -euo pipefail
version=0.88.0
root="${UCVR_NATIVE_UI_DIR:-${XDG_DATA_HOME:-$HOME/.local/share}/ucvr/native-remote-ui}"
case "$(uname -m)" in
  x86_64|amd64)
    asset="remote-ui-v$version-Linux-x64-static.tar.gz"
    digest="6a6c8ce3b2b320603d2d1ea45da6c67f144d6f0138f264cf080ce0f6093f3ed3";;
  aarch64|arm64)
    asset="remote-ui-v$version-UCR2-static.tar.gz"
    digest="98e78c641a60c85be9746a1f43e7a3255302619176bc1ed36215cb301abc0386";;
  *) echo "Unsupported native UI architecture" >&2; exit 2;;
esac
install_root="$root/$version/$(uname -m)"
install_ui() {
  umask 077
  mkdir -p "$root"
  local tmp
  tmp="$(mktemp -d "$root/.download.XXXXXXXX")"
  trap 'rm -rf "$tmp"' RETURN
  curl --fail --location --silent --show-error --proto '=https' --tlsv1.2 \
    "https://github.com/unfoldedcircle/remote-ui/releases/download/v$version/$asset" -o "$tmp/release.tar.gz"
  printf '%s  %s\n' "$digest" "$tmp/release.tar.gz" | sha256sum --check
  mkdir -p "$tmp/extracted"
  tar --extract --gzip --file "$tmp/release.tar.gz" --directory "$tmp/extracted" --no-same-owner --no-same-permissions
  local exe
  exe="$(find "$tmp/extracted" -type f -name remote-ui -print -quit)"
  [[ -n "$exe" ]] || { echo "Official archive contains no remote-ui executable" >&2; exit 1; }
  chmod u+x "$exe"
  mkdir -p "$(dirname "$install_root")"
  if [[ -e "$install_root" ]]; then echo "Already installed at $install_root"; return; fi
  mv "$tmp/extracted" "$install_root"
}
case "${1:-run}" in
  install) install_ui; exit;;
  run|check) ;;
  *) echo "Usage: $0 [install|check|run]" >&2; exit 2;;
esac
binary="${UCVR_NATIVE_UI_BINARY:-}"
if [[ -z "$binary" ]]; then
  [[ -d "$install_root" ]] || { echo "Run $0 install first" >&2; exit 1; }
  binary="$(find "$install_root" -type f -name remote-ui -print -quit)"
fi
[[ -x "$binary" ]] || { echo "Native Remote UI executable not found" >&2; exit 1; }
if command -v ldd >/dev/null && ldd "$binary" 2>/dev/null | grep -q 'not found'; then
  echo "Native executable requires additional host shared libraries:" >&2
  ldd "$binary" >&2
  exit 1
fi
if [[ -n "${UCVR_NATIVE_WEBVIEW_LIBRARY_DIR:-}" ]]; then
  export LD_LIBRARY_PATH="$UCVR_NATIVE_WEBVIEW_LIBRARY_DIR${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi
if [[ "${UCVR_NATIVE_WEBVIEW_REQUIRED:-true}" == true ]]; then
  python3 "$(dirname "$0")/native-webview-check.py" "${UCVR_NATIVE_WEBVIEW_LIBRARY_DIR:+$UCVR_NATIVE_WEBVIEW_LIBRARY_DIR/}libucwebview.so.1"
fi
if [[ "${1:-run}" == check ]]; then echo "Remote UI $version executable and requested WebView dependencies checked."; exit; fi
: "${UC_TOKEN_PATH:?Set UC_TOKEN_PATH to a private file matching the Core UCVR_CORE_TOKEN}"
[[ -s "$UC_TOKEN_PATH" && -r "$UC_TOKEN_PATH" ]] || { echo "Missing or unreadable local UI token file" >&2; exit 1; }
# The release's UCR2 binary is built for a device. Choose the supported host
# platform plugin and display environment explicitly when needed.
export UC_MODEL="${UC_MODEL:-DEV}"
export UC_SOCKET_URL="${UC_SOCKET_URL:-ws://127.0.0.1:11090/ws}"
export UC_DISPLAY_WIDTH="${UC_DISPLAY_WIDTH:-480}"
export UC_DISPLAY_HEIGHT="${UC_DISPLAY_HEIGHT:-800}"
export UC_DISPLAY_SCALE="${UC_DISPLAY_SCALE:-1}"
exec "$binary"
