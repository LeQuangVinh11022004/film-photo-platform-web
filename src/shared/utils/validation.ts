/**
 * Shared client-side validation helpers for CRUD forms.
 * The backend remains the source of truth; these checks stop obviously
 * missing or malformed data before a request is sent.
 */

export type ValidationErrors = Record<string, string>;

export function isBlank(value: unknown): boolean {
  return value == null || String(value).trim() === "";
}

export function addError(
  errors: Record<string, string | undefined>,
  field: string,
  message: string,
): void {
  if (message && !errors[field]) errors[field] = message;
}

export function firstValidationError(errors: ValidationErrors): string {
  return Object.values(errors).find(Boolean) ?? "";
}

export function requiredText(
  value: unknown,
  label: string,
  options: { min?: number; max?: number } = {},
): string {
  const text = isBlank(value) ? "" : String(value).trim();
  if (!text) return `${label} is required.`;
  if (options.min != null && text.length < options.min) {
    return `${label} must be at least ${options.min} characters.`;
  }
  if (options.max != null && text.length > options.max) {
    return `${label} must be at most ${options.max} characters.`;
  }
  return "";
}

export function optionalText(
  value: unknown,
  label: string,
  max?: number,
): string {
  if (isBlank(value)) return "";
  return requiredText(value, label, max == null ? {} : { max });
}

export function emailError(value: unknown, options: { required?: boolean } = {}): string {
  if (isBlank(value)) {
    return options.required === false ? "" : "Email is required.";
  }
  const email = String(value).trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "Enter a valid email address.";
  }
  if (email.length > 255) return "Email must be at most 255 characters.";
  return "";
}

export function usernameError(value: unknown, options: { required?: boolean } = {}): string {
  if (isBlank(value)) {
    return options.required === false ? "" : "Username is required.";
  }
  const username = String(value).trim();
  if (!/^[A-Za-z0-9._-]{3,50}$/.test(username)) {
    return "Username must be 3–50 characters and contain only letters, numbers, dots, underscores or hyphens.";
  }
  return "";
}

export function passwordError(
  value: unknown,
  options: { required?: boolean; label?: string; max?: number } = {},
): string {
  const label = options.label ?? "Password";
  const max = options.max ?? 72;
  if (isBlank(value)) {
    return options.required === false ? "" : `${label} is required.`;
  }
  if (String(value).length < 8) return `${label} must be at least 8 characters.`;
  if (String(value).length > max) return `${label} must be at most ${max} characters.`;
  return "";
}

export function phoneError(value: unknown, options: { required?: boolean } = {}): string {
  if (isBlank(value)) {
    return options.required ? "Phone number is required." : "";
  }
  const phone = String(value).trim();
  if (!/^[0-9+\-\s()]{7,30}$/.test(phone)) {
    return "Enter a valid phone number (7–30 digits or phone characters).";
  }
  if ((phone.match(/\d/g) ?? []).length < 7) {
    return "Phone number must contain at least 7 digits.";
  }
  return "";
}

export function uuidError(value: unknown, label: string, options: { required?: boolean } = {}): string {
  if (isBlank(value)) {
    return options.required === false ? "" : `${label} is required.`;
  }
  if (!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(String(value).trim())) {
    return `${label} must be a valid identifier.`;
  }
  return "";
}

export type NumberRules = {
  required?: boolean;
  min?: number;
  max?: number;
  integer?: boolean;
};

export function numberError(
  value: unknown,
  label: string,
  rules: NumberRules = {},
): string {
  if (isBlank(value)) {
    return rules.required ? `${label} is required.` : "";
  }
  const parsed = Number(String(value).trim());
  if (!Number.isFinite(parsed)) return `${label} must be a valid number.`;
  if (rules.integer && !Number.isInteger(parsed)) {
    return `${label} must be a whole number.`;
  }
  if (rules.min != null && parsed < rules.min) {
    return `${label} must be at least ${rules.min}.`;
  }
  if (rules.max != null && parsed > rules.max) {
    return `${label} must be at most ${rules.max}.`;
  }
  return "";
}

function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export function dateError(
  value: unknown,
  label: string,
  options: { required?: boolean } = {},
): string {
  if (isBlank(value)) {
    return options.required ? `${label} is required.` : "";
  }
  if (!isValidDateString(String(value).trim())) return `${label} must be a valid date.`;
  return "";
}

export function dateTimeError(
  value: unknown,
  label: string,
  options: { required?: boolean } = {},
): string {
  if (isBlank(value)) {
    return options.required ? `${label} is required.` : "";
  }
  const text = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) {
    return `${label} must be a valid date and time.`;
  }
  if (!isValidDateString(text.slice(0, 10))) {
    return `${label} must be a valid date and time.`;
  }
  return "";
}

export function dateRangeError(
  startDate: unknown,
  endDate: unknown,
  labels: { start?: string; end?: string } = {},
): string {
  const startLabel = labels.start ?? "Start date";
  const endLabel = labels.end ?? "End date";
  const startMessage = dateError(startDate, startLabel, { required: true });
  if (startMessage) return startMessage;
  const endMessage = dateError(endDate, endLabel, { required: true });
  if (endMessage) return endMessage;
  if (String(startDate) > String(endDate)) {
    return `${endLabel} must be on or after ${startLabel.toLowerCase()}.`;
  }
  return "";
}

function normalizeTime(value: unknown): string {
  return String(value ?? "").trim().slice(0, 5);
}

export function timeError(
  value: unknown,
  label: string,
  options: { required?: boolean } = {},
): string {
  if (isBlank(value)) {
    return options.required ? `${label} is required.` : "";
  }
  const time = normalizeTime(value);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return `${label} must be a valid time (HH:MM).`;
  }
  return "";
}

export function timeRangeError(
  startTime: unknown,
  endTime: unknown,
): string {
  const startMessage = timeError(startTime, "Start time", { required: true });
  if (startMessage) return startMessage;
  const endMessage = timeError(endTime, "End time", { required: true });
  if (endMessage) return endMessage;
  if (normalizeTime(startTime) >= normalizeTime(endTime)) {
    return "Start time must be earlier than end time.";
  }
  return "";
}

export function httpUrlError(value: unknown, label = "Image URL"): string {
  if (isBlank(value)) return `${label} is required.`;
  try {
    const url = new URL(String(value).trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return `${label} must use HTTP or HTTPS.`;
    }
  } catch {
    return `${label} must be a valid URL.`;
  }
  return "";
}

export function jsonObjectError(value: unknown, label: string): string {
  if (isBlank(value)) return "";
  try {
    const parsed: unknown = JSON.parse(String(value).trim());
    if (parsed == null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return `${label} must be a JSON object.`;
    }
  } catch {
    return `${label} must be valid JSON.`;
  }
  return "";
}

/** Builds a single user-facing message from a validation error map. */
export function validationMessage(errors: ValidationErrors): string {
  const messages = Object.values(errors).filter(Boolean);
  if (messages.length === 0) return "";
  return messages.length === 1 ? messages[0] : messages.join(" ");
}
