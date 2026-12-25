/**
 * Toggle and color wheel user interface widgets (Core-API `doc/ui-widgets.md`).
 *
 * UC Virtual Remote implementation, written from the public Core-API
 * documentation.
 */
import { EntityType } from "@/types/enums";

type EntityLike = {
  entity_type?: string;
  features?: string[];
};

type ToggleFeature = "on_off" | "mute" | "shuffle";

/** Toggle-capable features per entity type; the first one is the default. */
const TOGGLE_FEATURES: Record<
  string,
  [ToggleFeature, (features: string[]) => boolean][]
> = {
  [EntityType.switch]: [["on_off", () => true]],
  [EntityType.light]: [["on_off", () => true]],
  [EntityType.media_player]: [
    ["on_off", (features) => features.includes("on_off")],
    [
      "mute",
      (features) =>
        features.includes("mute_toggle") ||
        (features.includes("mute") && features.includes("unmute")),
    ],
    ["shuffle", (features) => features.includes("shuffle")],
  ],
  [EntityType.climate]: [["on_off", (features) => features.includes("on_off")]],
  [EntityType.remote]: [["on_off", (features) => features.includes("on_off")]],
};

export const TOGGLE_ENTITY_TYPES = Object.keys(TOGGLE_FEATURES);
export const DEFAULT_TOGGLE_FEATURE = "on_off";
export const TOGGLE_LABEL_POSITIONS = ["left", "top"];
export const COLOR_WHEEL_LABEL_POSITIONS = ["top", "bottom"];
export const COLOR_WHEEL_MIN_SIZE = 2;

/** Toggle-capable features an entity supports. */
export function toggleFeaturesOf(entity?: EntityLike | null): string[] {
  const features = entity?.features ?? [];
  return (TOGGLE_FEATURES[entity?.entity_type ?? ""] ?? [])
    .filter(([, supported]) => supported(features))
    .map(([feature]) => feature);
}

export function supportsColorWheel(entity?: EntityLike | null): boolean {
  return (
    entity?.entity_type === EntityType.light &&
    (entity.features ?? []).includes("color")
  );
}
