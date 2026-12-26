export type SyncSettings = {
  enabled: boolean;
  integration: { image: string; version: string };
  primary: {
    node_name: string;
    agent_port: number;
    agent_public_url: string;
    virtual_dock_port: number;
    network_interface: string;
    network_mac: string;
    network_broadcasts: string[];
    physical_dock_default_token: string;
    physical_dock_tokens: Record<string, string>;
  };
  sync: {
    sections: string[];
    settings_categories: string[];
    interval_seconds: number;
    auto_sync: boolean;
    prune: boolean;
    use_standby_inhibitor: boolean;
    verify_existing_resource_hashes: boolean;
    auto_update_satellites: boolean;
  };
  hardware: {
    enforce_wifi_enabled: boolean;
    keep_wifi_connected_during_standby: boolean;
    disable_standby: boolean;
    simulator_battery_level: number;
    simulator_charging: boolean;
    simulator_wifi_state: string;
  };
};

export type SyncSatellite = {
  peer_id?: string;
  id?: string;
  name?: string;
  url?: string;
  enabled?: boolean;
  online?: boolean;
  managed?: boolean;
  updating?: boolean;
  version?: string | null;
  link?: { connected?: boolean } | null;
  last_error?: string | null;
  last_sync_at?: string | null;
  last_sync_result?: string | null;
};

export type SyncProvisioning = {
  address: string;
  state: "running" | "done" | "error";
  steps: string[];
  error: string | null;
};

export type SyncDiscoveredRemote = {
  identifier: string;
  name?: string;
  address?: string | null;
  url?: string | null;
  version?: string | null;
};

export type SyncState = {
  settings: SyncSettings;
  enabled: boolean;
  applying: boolean;
  configured: boolean;
  credentials: {
    api_key_provisioned: boolean;
    api_key_id: string | null;
    agent_token_provisioned: boolean;
  };
  integration: null | {
    status: string;
    version?: string;
    enabled: boolean;
    configured: boolean;
    error?: string | null;
  };
  managed: null | { container?: string; image?: string; port?: number };
  runtime_update: null | {
    available: boolean;
    available_version: string | null;
    error: string | null;
  };
  job: null | { state?: string; progress?: number; message?: string };
  command: string | null;
  notice: string | null;
  provisioning: SyncProvisioning | null;
  discovered: SyncDiscoveredRemote[] | null;
  agent: {
    health: unknown;
    status: null | {
      version?: string;
      agent_url?: string | null;
      status?: {
        state?: string;
        last_sync_at?: string | null;
        last_sync_result?: string | null;
        last_preview_at?: string | null;
        last_preview_result?: string | null;
      };
    };
    satellites: SyncSatellite[];
  };
  warnings: string[];
  catalog: Array<{ id: string; title: string; items: unknown[] }>;
  updated_at?: string | null;
};
