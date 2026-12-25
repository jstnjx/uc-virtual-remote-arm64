// Toggle, color wheel and media player widgets of user interface pages.
//
// Core-API reference: doc/ui-widgets.md (REST 0.61, WS 0.54).
import { fieldError } from "./api-errors.js";
import { SLIDER_UPDATE_MODES } from "./entity-options.js";

export const TOGGLE_LABEL_POSITIONS = Object.freeze(["left", "top"]);
export const COLOR_WHEEL_LABEL_POSITIONS = Object.freeze(["top", "bottom"]);
export const COLOR_WHEEL_MIN_SIZE = 2;

const hasAll = (...required) => (features) => required.every((item) => features.has(item));

// Toggle-capable features: entity type -> feature -> definition. `supported`
// checks the entity features required by the widget.
export const TOGGLE_FEATURES = Object.freeze({
  switch: Object.freeze({ on_off: { default: true, supported: () => true } }),
  light: Object.freeze({ on_off: { default: true, supported: () => true } }),
  media_player: Object.freeze({
    on_off: { default: true, supported: hasAll("on_off") },
    mute: { supported: (features) => features.has("mute_toggle") || (features.has("mute") && features.has("unmute")) },
    shuffle: { supported: hasAll("shuffle") }
  }),
  climate: Object.freeze({ on_off: { default: true, supported: hasAll("on_off") } }),
  remote: Object.freeze({ on_off: { default: true, supported: hasAll("on_off") } })
});

const plain = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const featureSet = (entity) => new Set((Array.isArray(entity?.features) ? entity.features : []).map(String));

export function defaultToggleFeature(entityType) {
  const features = TOGGLE_FEATURES[String(entityType || "")];
  return features ? Object.keys(features).find((name) => features[name].default) : null;
}

// Defaults are filled in, but unknown values are kept: they are refused by the
// validation and must not be silently replaced.
export function normalizeToggleItem(value) {
  if (!plain(value)) return value;
  return { ...value, show_name: value.show_name ?? false, label_position: value.label_position ?? "left" };
}

export function normalizeColorWheelItem(value) {
  if (!plain(value)) return value;
  return {
    ...value,
    show_name: value.show_name ?? false,
    label_position: value.label_position ?? "top",
    update_mode: value.update_mode ?? "on_release"
  };
}

function requireBoolean(value, field) {
  if (value !== undefined && typeof value !== "boolean") throw fieldError(field, "INVALID", "must be a boolean");
}

function requireEnum(value, allowed, field) {
  if (value !== undefined && !allowed.includes(value)) throw fieldError(field, "INVALID", `must be one of ${allowed.join(", ")}`);
}

function validateToggle(item, field, { remote, target }) {
  const config = item.toggle;
  if (remote) {
    if (config !== undefined && !plain(config)) throw fieldError(field, "INVALID", "must be an object");
    if (config?.feature !== undefined && config.feature !== "on_off") throw fieldError(`${field}.feature`, "INVALID", "only on_off is supported in a remote entity");
    if (!featureSet(remote).has("on_off")) throw fieldError(field, "INVALID", "the remote entity has no on_off feature");
  } else {
    if (!plain(config)) throw fieldError(field, "REQUIRED", "toggle configuration is required");
    const entity = target(config.entity_id, `${field}.entity_id`);
    const definitions = TOGGLE_FEATURES[entity.entity_type];
    if (!definitions) throw fieldError(`${field}.entity_id`, "INVALID", `${entity.entity_type} entities have no toggle-capable feature`);
    const requested = config.feature;
    const name = requested ?? defaultToggleFeature(entity.entity_type);
    const definition = Object.hasOwn(definitions, name) ? definitions[name] : null;
    if (!definition?.supported(featureSet(entity))) {
      throw fieldError(`${field}.${requested === undefined ? "entity_id" : "feature"}`, "INVALID", `the entity doesn't support the toggle feature ${name}`);
    }
  }
  requireBoolean(config?.show_name, `${field}.show_name`);
  requireEnum(config?.label_position, TOGGLE_LABEL_POSITIONS, `${field}.label_position`);
}

function validateColorWheel(item, index, { remote, target }) {
  if (remote) throw fieldError(`items[${index}].type`, "NOT_SUPPORTED", "color wheel widgets are not supported in a remote entity");
  const field = `items[${index}].color_wheel`;
  const config = item.color_wheel;
  if (!plain(config)) throw fieldError(field, "REQUIRED", "color_wheel configuration is required");
  const entity = target(config.entity_id, `${field}.entity_id`);
  if (entity.entity_type !== "light" || !featureSet(entity).has("color")) {
    throw fieldError(`${field}.entity_id`, "INVALID", "the entity must be a light with the color feature");
  }
  const width = Number(item.size?.width ?? 1);
  const height = Number(item.size?.height ?? 1);
  if (!(width >= COLOR_WHEEL_MIN_SIZE && height >= COLOR_WHEEL_MIN_SIZE)) {
    throw fieldError(`items[${index}].size`, "RANGE", "a color wheel needs at least 2 x 2 grid fields", { min_width: COLOR_WHEEL_MIN_SIZE, min_height: COLOR_WHEEL_MIN_SIZE });
  }
  requireBoolean(config.show_name, `${field}.show_name`);
  requireEnum(config.label_position, COLOR_WHEEL_LABEL_POSITIONS, `${field}.label_position`);
  requireEnum(config.update_mode, SLIDER_UPDATE_MODES, `${field}.update_mode`);
}

// Validate the widgets of one page. `remote` is the remote entity owning the
// page; for an activity, `included` holds the ids of the included entities and
// `lookup` returns a configured entity.
export function validatePageWidgets(items, { remote = null, included = new Set(), lookup = () => null } = {}) {
  const target = (entityId, field) => {
    if (!entityId) throw fieldError(field, "REQUIRED", "entity_id is required");
    const entity = included.has(String(entityId)) ? lookup(String(entityId)) : null;
    if (!entity) throw fieldError(field, "NOT_FOUND", "not an available included entity of the activity");
    return entity;
  };
  (Array.isArray(items) ? items : []).forEach((item, index) => {
    if (item?.type === "toggle") validateToggle(item, `items[${index}].toggle`, { remote, target });
    else if (item?.type === "color_wheel") validateColorWheel(item, index, { remote, target });
    else if (item?.type === "media_player" && item.media_player !== undefined) {
      const field = `items[${index}].media_player`;
      if (!plain(item.media_player)) throw fieldError(field, "INVALID", "must be an object");
      requireBoolean(item.media_player.show_controls, `${field}.show_controls`);
    }
  });
}

// Entity bound to a widget which only works with an included entity.
export function boundEntityId(item) {
  if (item?.type === "toggle") return item.toggle?.entity_id;
  if (item?.type === "color_wheel") return item.color_wheel?.entity_id;
  return undefined;
}

function mapPages(userInterface, mapItems) {
  if (!Array.isArray(userInterface?.pages)) return userInterface;
  return {
    ...userInterface,
    pages: userInterface.pages.map((page) => {
      const result = { ...page };
      for (const key of ["items", "gridCommands"]) if (Array.isArray(page?.[key])) result[key] = mapItems(page[key]);
      return result;
    })
  };
}

// The target of a toggle in a remote entity is always the remote itself.
export function normalizeRemoteUserInterface(userInterface) {
  return mapPages(userInterface, (items) => items.map((item) => {
    if (item?.type !== "toggle" || !plain(item.toggle)) return item;
    const { entity_id: _entityId, ...toggle } = item.toggle;
    return { ...item, toggle: normalizeToggleItem(toggle) };
  }));
}

// Remove the widgets a remote entity can't show from the user interface of an
// integration driver. The rest of the entity is kept.
export function sanitizeDriverRemoteEntity(entity, warn = () => {}) {
  if (entity?.entity_type !== "remote" || !entity.options?.user_interface) return entity;
  const userInterface = mapPages(entity.options.user_interface, (items) => items.filter((item) => {
    if (item?.type === "webview") {
      warn("web view widgets are not supported in a remote entity");
      return false;
    }
    try {
      validatePageWidgets([item], { remote: entity });
      return true;
    } catch (error) {
      warn(error.message);
      return false;
    }
  }));
  return { ...entity, options: { ...entity.options, user_interface: normalizeRemoteUserInterface(userInterface) } };
}
