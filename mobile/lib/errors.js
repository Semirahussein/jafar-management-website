import { ApiError } from "./api";

const STATUS_FALLBACKS = {
  400: "That request wasn't valid. Check the form and try again.",
  403: "You don't have access to do this.",
  404: "That record could not be found.",
  409: "That conflicts with an existing record.",
  422: "That value is already in use.",
};

// `context` lets a call site override a status's generic text with something
// specific to the action just attempted (e.g. 422 on student save -> "That
// student number is already in use.").
export function describeApiError(error, context = {}) {
  if (!(error instanceof ApiError)) return error?.message || "Something went wrong.";
  return context[error.status] || STATUS_FALLBACKS[error.status] || error.message || `Request failed (${error.status}).`;
}
