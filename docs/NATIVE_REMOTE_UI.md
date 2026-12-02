# Native Remote UI 0.88.0 (optional)

UC Virtual Remote normally runs headlessly with the bundled browser simulator. For native Qt UI compatibility, use the upstream signed-off release artifact rather than claiming that the JavaScript simulator is the official UI. The launcher selects the architecture-specific **v0.88.0** release and verifies its pinned SHA-256 digest (from the official GitHub release metadata).

## Host setup

Run the following on a graphical Linux host, not inside the default headless container. The host must have the libraries and platform plugin required by the selected official build, including the graphical display stack. The aarch64 artifact is built for Remote Two/3 firmware, not a guaranteed generic Linux desktop binary. A separately built compatible Qt binary can be selected with `UCVR_NATIVE_UI_BINARY`.

1. Set a high-entropy `UCVR_CORE_TOKEN` in the Virtual Remote service environment and restart the service. Put the **same value** in a private local file (mode 0600), without granting it to the browser or a third-party API client.
2. Install the upstream binary:

   ```sh
   bash tools/native-remote-ui.sh install
   ```

3. Make the firmware WebView engine available on the UI host. The separately supplied `libucwebview.so.1` must implement ABI 1 and the library 0.8.0 WebView entity features, with its matching WPE WebKit runtime and helpers. A generic WPE package is not a drop-in replacement. The official Remote UI source explains the ABI in [docs/webview.md](https://github.com/unfoldedcircle/remote-ui/blob/v0.88.0/docs/webview.md). The upstream UI archive does not provide the firmware engine. Obtain a compatible library through authorized distribution or build a compatible implementation; it is **not bundled** by this project.
4. Configure and check the native UI:

   ```sh
   export UC_TOKEN_PATH="$HOME/.config/ucvr/ws-token"
   export UC_SOCKET_URL="ws://127.0.0.1:11090/ws"
   export UCVR_NATIVE_WEBVIEW_LIBRARY_DIR="/path/to/compatible/webview/lib"
   bash tools/native-remote-ui.sh check
   bash tools/native-remote-ui.sh run
   ```

   Use `wss://` when connecting to a non-local Core via a secure proxy. Never expose the local UI token or the unencrypted WebSocket connection to an untrusted network. Set `UC_RESOURCE_PATH` to an appropriate local Core resource directory if the chosen UI build requires it. To launch the UI without its native WebView features, explicitly set `UCVR_NATIVE_WEBVIEW_REQUIRED=false`.

## Behavior

- The authenticated native UI advertises its WebView command capability via `set_ui_info`. Core routes commands to it preferentially and waits for a response. Only the local UI token grants secret-bearing entity responses.
- The upstream UI and compatible native engine implement origin-scoped site settings, native auth, cookie installation, TLS exceptions, device state API and website-data management. The launcher verifies ABI symbols; it cannot guarantee the engine's behavior.
- The browser fallback supports normal HTTP(S) pages with sandboxed iframes, fullscreen opening and reload. It deliberately refuses configurations that require native headers, credentials, cookies, TLS overrides, user-agent changes or device API injection. Browser restrictions such as mixed-content, CSP and frame policy still apply.
- No arbitrary URL proxy or certificate-check bypass is installed in the Core container.

## Verification boundary

The native UI path requires a compatible external engine and actual graphical runtime testing on the target architecture. This launcher is not a claim that the headless Docker image contains WPE, nor that all Core operations have been verified against the official UI. Keep the compatibility version distinction until end-to-end testing succeeds.
