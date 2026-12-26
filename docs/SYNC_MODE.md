# Sync Mode

Sync Mode turns UC Virtual Remote into the managed Primary for [UC Remote Sync](https://github.com/jstnjx/uc-remote-sync). It is developed against Remote Sync 0.11 and needs at least 0.9 for adding remotes.

It is available under **Settings → Sync Mode** and provides:

- managed installation, startup and updates of UC Remote Sync, as a container or, without Docker, as a supervised process
- automatic generation of a dedicated Core API key and Remote Sync agent token
- a preconfigured Primary configuration using the local Virtual Remote Core
- adding physical remotes by address and Web Configurator PIN
- actions for each Satellite: synchronize, preview, pause, update, find again, renew credentials, unpair and remove
- the synchronized sections, optional device settings, scheduling, pruning and automatic Satellite updates
- Primary network, Wake on WLAN, physical Dock token and port settings
- a link to the Remote Sync dashboard

## Adding a physical remote

1. On UC Virtual Remote, open **Settings → Sync Mode → Satellite remotes**.
2. Enter the address of the physical remote and its Web Configurator PIN. **Search network** lists remotes that are ready to pair.
3. Select **Add Remote**.

Remote Sync creates an API key on that remote, installs or updates itself there, sets itself up as a Satellite and pairs. Nothing has to be prepared on the physical remote. The PIN is passed on once and is not stored.

For a Satellite running Remote Sync 0.8 or older, select **Use pairing token** and enter its agent address, normally `<remote-ip>:11081`, and the token it displays.

**Advanced settings → Service status** shows the address the physical remotes use to reach this Primary. If they cannot reach it, for example because UC Virtual Remote runs in a container network of its own, set **Public agent URL override** to a reachable URL such as `http://192.168.1.20:11081` before adding a remote.

## What is synchronized

Docks are only synchronized when a physical Dock token is set under **Advanced settings**. **Device settings** are off by default; after turning them on, choose the kinds of settings to copy. Names, Wi-Fi, network and PIN are never copied.

## Dashboard

Remote Sync has its own dashboard on the agent port, normally `http://<host>:11081/ui`. Sign in with the PIN of UC Virtual Remote. Settings changed there are taken over by Sync Mode. Do not reset the Primary role there; if it happened, **Save changes** in Sync Mode restores it.

## Updating Remote Sync

When a newer version is available, Sync Mode shows **Update Remote Sync**. The configuration and paired remotes are kept, and the previous version is started again if the new one fails. With **Update Remote Sync on paired remotes**, remotes that were added by PIN follow automatically.

## Storage and disabling

The generated Remote Sync configuration is stored with the managed integration configuration. The generated Core API key and Remote Sync agent token are stored separately from the public Sync Mode status payload.

Disabling Sync Mode stops the managed Remote Sync runtime without deleting its configuration, credentials or paired Satellite records.
