// Held buttons of remotes and media players.
//
// Remote UI 0.89+ sends a held button as repeated commands with `press: true`
// followed by `<entity type>.stop_send`, whether or not the receiver supports
// it. The Core drops both for an entity without the `press_and_hold` feature.
const HOLDABLE = new Set(["remote", "media_player"]);

export function holdCommand(entity, commandId, params) {
  const command = String(commandId || "").replace(/^(remote|media_player)\./, "");
  if (!HOLDABLE.has(entity?.entity_type)) return { ignore: false, params };
  if ((entity.features || []).includes("press_and_hold")) return { ignore: false, params };
  if (command === "stop_send") return { ignore: true, params };
  if (!params || typeof params !== "object" || !Object.hasOwn(params, "press")) return { ignore: false, params };
  const { press: _press, ...rest } = params;
  return { ignore: false, params: rest };
}
