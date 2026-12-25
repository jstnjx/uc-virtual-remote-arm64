// Core-API error responses: `code`, `message` and optional field `errors`
// (REST `ValidationErrorResponse`, WS `msg_data`).

export function apiError(message, { status = 400, code = "BAD_REQUEST", errors } = {}) {
  return Object.assign(new Error(message), { status, code, errorCode: code, ...(errors ? { errors } : {}) });
}

// Validation error of a single field, e.g. `items[2].toggle.entity_id`.
export function fieldError(field, code, message, params) {
  return apiError(`${field}: ${message}`, {
    code: "VALIDATION_ERROR",
    errors: [{ field, field_errors: [{ code, message, ...(params ? { params } : {}) }] }]
  });
}

export function limitReached(message) {
  return apiError(message, { code: "LIMIT_REACHED" });
}
