// Keep this file identical in logic to the frontend passwordPolicy.js
const MAX_PASSWORD_BYTES = 72; // bcrypt only uses the first 72 bytes

const RULES = [
  { key: "length", label: "At least 6 characters", test: (p) => p.length >= 6 },
  { key: "upper", label: "One uppercase letter (A-Z)", test: (p) => /\p{Lu}/u.test(p) },
  { key: "lower", label: "One lowercase letter (a-z)", test: (p) => /\p{Ll}/u.test(p) },
  { key: "number", label: "One number (0-9)", test: (p) => /\p{Nd}/u.test(p) },
  { key: "special", label: "One special character (@ # $ !)", test: (p) => /[^\p{L}\p{N}\s]/u.test(p) },
];

// Only real strings are accepted, so objects or numbers can never pass as a password
const toText = (password) => (typeof password === "string" ? password : "");

const validatePassword = (password) => {
  const value = toText(password);
  const failed = RULES.filter((rule) => !rule.test(value)).map((rule) => rule.label);

  if (Buffer.byteLength(value, "utf8") > MAX_PASSWORD_BYTES) {
    return { valid: false, failed, message: "Password is too long. Use 72 characters or fewer." };
  }

  return {
    valid: failed.length === 0,
    failed,
    message: failed.length ? `Password must include: ${failed.join(", ")}.` : "",
  };
};

module.exports = { MAX_PASSWORD_BYTES, RULES, validatePassword };