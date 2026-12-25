# UC Virtual Remote

[![Build](https://github.com/jstnjx/uc-virtual-remote-arm64/actions/workflows/build.yml/badge.svg)](https://github.com/jstnjx/uc-virtual-remote-arm64/actions/workflows/build.yml)
[![Docker](https://github.com/jstnjx/uc-virtual-remote-arm64/actions/workflows/docker.yml/badge.svg)](https://github.com/jstnjx/uc-virtual-remote-arm64/actions/workflows/docker.yml)
[![Release](https://github.com/jstnjx/uc-virtual-remote-arm64/actions/workflows/release.yml/badge.svg)](https://github.com/jstnjx/uc-virtual-remote-arm64/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A compact multi-architecture virtual Unfolded Circle Remote appliance. The Remote Core, Web Configurator, normal ARM64 custom integrations, and Docker-based external integrations all live inside one top-level container.

> UC Virtual Remote is an independent community project. It is not affiliated with, endorsed by, operated by, or supported by Unfolded Circle ApS.

## Features

### One multi-architecture appliance container

- Multi-architecture image for ARM64 and AMD64 Linux hosts
- Core, Web Configurator and internal Docker run natively on the host architecture
- ARM64 UC integration binaries run directly on ARM64 and through bundled, process-scoped QEMU on AMD64
- Persistent Remote data and internal Docker state under one `/data` mount
- Host networking for local discovery, Wake-on-LAN, mDNS, and Integration API connectivity

### Normal Remote custom integrations

Use the same ARM64 `.tar.gz` packages intended for a physical Remote:

1. Open **Integrations**.
2. Select **Add new**.
3. Select **Install custom**.
4. Upload the normal `aarch64` integration archive.
5. Start setup from the integration card.

The runtime supports the standard package layout with:

```text
driver.json
bin/driver
config/            optional
version.txt        optional
```

Native integrations:

- run directly on ARM64; ARM64 ELF drivers use the bundled `qemu-aarch64-static` launcher on AMD64
- get their own persistent config and data directories
- are automatically supervised and restarted after unexpected exits
- use isolated Integration API ports from the shared integration port range
- preserve config/data when a newer tarball is uploaded with **Update** enabled
- participate in the normal reset-first, uninstall-second integration lifecycle
- expose their process output through the normal integration logs

### External integrations

The existing external-integration installer is retained, but Docker is now internal to the appliance.

The top-level container starts its own Docker daemon and external integrations are created inside it. No host `/var/run/docker.sock` mount is used.

Supported existing flows remain available:

- community integration registry
- GHCR images
- source repository builds
- start, stop, restart, reconnect, update, reset, and uninstall
- per-integration `/config` and `/data` persistence

Source builds happen in the internal Docker daemon for the host architecture. Prebuilt external images must provide a variant for that host architecture; on AMD64, an ARM64-only prebuilt image can fall back to a source build when the registry entry supports it.

### Virtual Remote Core

- Remote Core REST API compatibility through `0.62.0`
- Remote Core WebSocket API compatibility through `0.55.0`
- Integration API compatibility through `0.21.2`
- Number entities (`number`) with slider and stepper display, user display overrides, and the `slider` and `number` activity UI widgets
- `toggle` and `color_wheel` UI widgets, optional media widget controls and dimmed page backgrounds
- Web Views with configurable physical buttons, including HOME
- Press-and-hold remotes and media players (`press_and_hold` feature)
- Activity and macro readiness checks, asynchronous backup jobs, and stopping running sequences
- Persistent entities, activities, macros, profiles, pages, groups, resources, and button mappings
- Remote 3-style configuration and state handling
- Media browsing, search, queue, and playback services
- Voice Assistant entities, assistant lifecycle events, and binary Integration API voice streaming
- Application credentials, logs, backups, software updates, and factory reset
- Virtual Dock, Bluetooth, Wi-Fi, and Remote Simulator support

### Voice Assistant

UC Virtual Remote supports the current `voice_assistant` entity and the Remote voice-stream protocol.

A voice session uses the normal Integration API `voice_start` entity command. After the integration reports `assistant_event: ready`, UC Virtual Remote sends the official binary protobuf stream in this order:

```text
RemoteVoiceBegin
RemoteVoiceData ...
RemoteVoiceEnd
```

Audio can come from one of three sources:

- **manual/raw** — send already-normalized PCM data to the voice ingress endpoint
- **ALSA microphone** — capture from a local Linux audio device such as `default` or `hw:1,0`
- **network audio** — capture an HTTP(S), RTSP, or RTSPS source

Automatic sources are normalized by FFmpeg to the audio format negotiated with the Voice Assistant integration. Capture does not begin until the assistant is ready.

Management endpoints:

```text
GET  /api/voice
POST /api/voice/{entity_id}/start
POST /api/voice/{entity_id}/{session_id}/audio
POST /api/voice/{entity_id}/{session_id}/end
POST /api/voice/{entity_id}/{session_id}/cancel
```

A start request can override the configured source, for example:

```json
{
  "source": {
    "type": "alsa",
    "device": "default"
  },
  "speech_response": true
}
```

or:

```json
{
  "source": {
    "type": "url",
    "url": "rtsp://192.168.1.20/live"
  }
}
```

### Bluetooth LE HID remote

Bluetooth remote entities can use a Linux Bluetooth adapter as a real **Bluetooth LE HID over GATT (HOGP)** peripheral.

The appliance registers and advertises the standard HID service and provides keyboard, relative mouse, consumer-control, and system-control reports. Supported Remote command forms include:

- regular keys such as `KEY_RETURN`, `KEY_UP_ARROW`, `KEY_F1`
- modifier combinations such as `LCTRL+LALT+KEY_DELETE`
- consumer controls such as `CONSUMER_VOLUME_INCREMENT` and `CONSUMER_PLAY_PAUSE`
- system controls such as `SYSTEM_POWER_DOWN` and `SYSTEM_SLEEP`
- mouse commands such as `MOUSE_BTN_1`, `MOUSE_X_-4`, `MOUSE_WHEEL_1`
- two-digit raw keyboard usages and four-digit raw consumer usages
- `remote.send_key` with the optional GUI/meta modifier
- short US-ASCII text strings

Bluetooth pairing and HID require a host Bluetooth adapter accessible through BlueZ and the host system D-Bus. The Home Assistant add-on packaging already exposes the required host D-Bus/device access.

Management endpoints:

```text
GET  /api/hardware/bluetooth/hid
PUT  /api/hardware/bluetooth/hid
POST /api/hardware/bluetooth/hid/report
```

### Web Configurator

- Bundled unofficial Web Configurator based on the published 2.3.3 source
- Full modified source included in the repository
- Material Symbols instead of Font Awesome
- Remote simulation directly inside the configurator
- Two-stage integration deletion: reset first, uninstall second
- Dismissible unofficial-build notice on login

## Requirements

The top-level container must run with `privileged: true` because it starts an internal Docker daemon and exposes the same hardware-management capabilities as UC Virtual Remote.

Required on the host:

- Linux
- Docker Engine
- Docker Compose v2
- Git and curl for the one-command installer

For host-backed features:

- a BlueZ-compatible Bluetooth adapter is required for Bluetooth LE HID
- an ALSA-visible input device is required for local microphone capture
- network voice inputs must be reachable by the appliance

No host-wide ARM64 `binfmt_misc` handler is required. The AMD64 image contains its own scoped ARM64 userspace emulator for normal Remote integration binaries.

## Quick start

```bash
curl -fsSL https://raw.githubusercontent.com/jstnjx/uc-virtual-remote-arm64/main/install.sh | sudo bash
```

Open:

```text
Management:   http://HOST_IP:11090/
Configurator: http://HOST_IP:11090/configurator/
Core WS:      ws://HOST_IP:946/ws
```

For unattended installation:

```bash
curl -fsSL https://raw.githubusercontent.com/jstnjx/uc-virtual-remote-arm64/main/install.sh \
  | sudo UCVR_PIN=1234 TZ=Europe/Berlin bash
```

### Installer options

Pass options after `bash -s --`:

```bash
# newest build of main (the :edge image, published on every push to main)
curl -fsSL https://raw.githubusercontent.com/jstnjx/uc-virtual-remote-arm64/main/install.sh \
  | sudo bash -s -- --channel edge

# a specific release, or build the image locally from the checkout
... | sudo bash -s -- --version 0.18.0
... | sudo bash -s -- --build --no-cache

# all options
... | sudo bash -s -- --help
```

| Option | Purpose |
|---|---|
| `--channel stable\|edge\|source` | `stable` pulls the newest release (`:latest`, default), `edge` the newest main build (`:edge`), `source` builds the image locally. Shortcuts: `--stable`, `--edge`, `--build` |
| `--version VERSION` | Check out tag `vVERSION` and run that release image |
| `--branch NAME` / `--ref REF` | Check out a branch, tag or commit; with `edge`, `--ref` pulls the matching `sha-<commit>` image |
| `--image IMAGE` | Run an exact image reference |
| `--no-cache` | Build without the Docker layer cache |
| `--keep-app-update` | Keep a Software Update installed from the Web Configurator active (see below) |
| `--prune` | Remove dangling images afterwards |
| `--prefix`, `--data-dir`, `--port`, `--pin`, `--name`, `--tz`, `--local` | Installation settings |

The chosen channel is saved in `.env` (`UCVR_CHANNEL`), so later runs without options stay on it. `--version`, `--ref` and `--image` apply to that run only. Every run recreates the container, and the installer prints the image, version and commit that are running.

A Software Update installed from the Web Configurator lives in the data directory and takes precedence over the code in the image. So that the build the installer deploys actually runs, the installer deactivates such an update (it keeps a copy next to `application/active.json`) unless `--keep-app-update` is given.

Configuration is stored in:

```text
/opt/uc-virtual-remote-arm64/.env
```

Persistent data defaults to:

```text
/var/lib/uc-virtual-remote-arm64
```

## Docker layout

```text
Linux host
└─ uc-virtual-remote-arm64           host-native, privileged, host network
   ├─ Virtual Remote Core
   ├─ Web Configurator
   ├─ voice capture / Bluetooth LE HID
   ├─ native integration process A   uploaded Remote tarball
   ├─ native integration process B   uploaded Remote tarball
   └─ dockerd                         internal Docker daemon
      ├─ external integration A
      ├─ external integration B
      └─ source-built integration C
```

The only host persistence mount required by the application is `/data`. The internal Docker image/container store lives at `/data/docker`.

## Compose

```bash
docker compose pull
docker compose up -d --no-build
```

`UCVR_IMAGE` selects the image (default `ghcr.io/jstnjx/uc-virtual-remote-arm64:latest`), for example `UCVR_IMAGE=ghcr.io/jstnjx/uc-virtual-remote-arm64:edge` for the newest main build.

Build locally:

```bash
docker compose build
docker compose up -d --no-build
```

The Compose service uses the multi-architecture image and automatically selects the host-native `linux/arm64` or `linux/amd64` variant.

## Main configuration options

| Variable | Default | Purpose |
|---|---|---|
| `UCVR_REST_PORT` | `11090` | Management, configurator, and REST port |
| `UCVR_PIN` | `1234` with manual Compose | Four-digit Web Configurator PIN |
| `UCVR_NAME` | `Virtual Remote 3` | Remote display name |
| `UCVR_DATA_DIR` | `/data` | Persistent appliance data |
| `UCVR_INTEGRATION_PORT_START` | `11091` | First native/external integration port |
| `UCVR_DIND` | `true` | Start the internal Docker daemon |
| `UCVR_DIND_DATA_ROOT` | `/data/docker` | Internal Docker state |
| `UCVR_DIND_STORAGE_DRIVER` | `overlay2` | Internal Docker storage driver; automatically falls back to `vfs` if startup fails |
| `UCVR_GITHUB_TOKEN` | empty | Optional GitHub token for private repositories and updates |
| `UCVR_FFMPEG` | `ffmpeg` | FFmpeg executable used for automatic Voice Assistant audio capture |
| `UCVR_BT_HID_HELPER` | bundled helper | Optional path override for the Bluetooth LE HID helper |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, or `error` |

## Native integration storage

```text
/data/native-integrations/
├─ packages/        installed tarball contents
├─ config/          UC_CONFIG_HOME per driver
├─ data/            UC_DATA_HOME / STATE_DIRECTORY per driver
├─ logs/            native driver logs
└─ state.json       installed package/runtime metadata
```

Native integration archives are validated before activation. Unsafe paths, symbolic links, special files, incompatible Core API requirements, and non-ARM64 ELF executables are rejected. Package replacement is atomic and a failed update rolls back to the previous installed package.

## Updating

Run the installer again:

```bash
curl -fsSL https://raw.githubusercontent.com/jstnjx/uc-virtual-remote-arm64/main/install.sh | sudo bash
```

It stays on the saved channel. To move to the newest main build, add `-s -- --channel edge` (see [Installer options](#installer-options)).

Application updates are also available from **Settings → Software Update**.

Updating the appliance does not remove native integration packages, native integration configuration, or the internal Docker store.

## Native Remote UI (optional)

The pinned upstream Remote UI v0.89.0 can be installed and launched on a graphical Linux host using `tools/native-remote-ui.sh`. Native Web Views require the compatible external firmware library `libucwebview.so.1` and WPE runtime. See [native UI setup](docs/NATIVE_REMOTE_UI.md) for prerequisites, token configuration, ABI checks and browser fallback limitations.

## Web Configurator source and licensing

The bundled community Web Configurator is built from the published Unfolded Circle Web Configurator 2.3.3 source and is maintained separately from the MIT-licensed UC Virtual Remote backend.

- Modified source: [`web-configurator/`](web-configurator/)
- Build details: [WEB_CONFIGURATOR.md](WEB_CONFIGURATOR.md)
- Modifications: [`web-configurator/MODIFICATIONS.md`](web-configurator/MODIFICATIONS.md)
- Artwork attribution: [`web-configurator/ARTWORK.md`](web-configurator/ARTWORK.md)

The modified Web Configurator is GPL-3.0-only. Retained Unfolded Circle artwork is licensed under CC BY 4.0. Material Symbols are licensed under Apache-2.0.

## Development

Node.js 22.5 or newer is required for backend development.

```bash
npm ci
npm run ci
```

The CI suite guards the advertised REST, WebSocket, and Integration API compatibility levels, Voice Assistant protobuf framing/lifecycle, active-profile event semantics, and Bluetooth LE HID command/report behavior.

Build the committed Web Configurator source with:

```bash
npm run prepare:web-configurator
```

Validate both appliance image variants with Buildx:

```bash
docker buildx build --platform linux/amd64,linux/arm64 -t uc-virtual-remote-arm64:dev .
```

## Uninstall

Remove the application and persistent data, including installed native integrations and the internal Docker store:

```bash
curl -fsSL https://raw.githubusercontent.com/jstnjx/uc-virtual-remote-arm64/main/uninstall.sh \
  | sudo CONFIRM=1 bash
```

Keep all persistent appliance data:

```bash
curl -fsSL https://raw.githubusercontent.com/jstnjx/uc-virtual-remote-arm64/main/uninstall.sh \
  | sudo CONFIRM=1 KEEP_DATA=1 bash
```

## License

The UC Virtual Remote backend is released under the [MIT License](LICENSE).
