// UI page background contract from Core-API 0.60 / WS 0.53.
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
function invalid(message) {
  throw Object.assign(new Error(message), { status: 400, code: "VALIDATION_ERROR", errorCode: "VALIDATION_ERROR" });
}
export function normalizeUiBackground(value) {
  if (value === null || (value && value.image === "")) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value) || typeof value.image !== "string" || !value.image.trim()) {
    invalid("background.image must be a non-empty image identifier");
  }
  const { image, scale = "fill", align = "center", dim = 40 } = value;
  if (!["fill", "fit", "none"].includes(scale)) invalid("Invalid background.scale");
  if (!["top", "center", "bottom"].includes(align)) invalid("Invalid background.align");
  if (!Number.isInteger(dim) || dim < 0 || dim > 80) invalid("background.dim must be an integer from 0 to 80");
  return { image, scale, align, dim };
}
export function mergeUiBackground(existing = {}, patch = {}) {
  const value = { ...existing, ...patch };
  if (own(patch, "background")) {
    const background = normalizeUiBackground(patch.background);
    if (background) value.background = background;
    else delete value.background;
  }
  return value;
}
