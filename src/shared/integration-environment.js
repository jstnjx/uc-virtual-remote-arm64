// Integrations that use the Core API expect it on port 80 of the Remote they
// run on. UC Remote Sync reads a different address from these variables.
export function coreEndpointEnvironment(platform) {
  return platform.restPort
    ? {
        REMOTE_SYNC_REMOTE_ADDRESS: "127.0.0.1",
        REMOTE_SYNC_REMOTE_PORT: String(platform.restPort)
      }
    : {};
}
