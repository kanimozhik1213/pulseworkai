
const PASSWORD_HINT =
  "Use at least 6 characters with a capital letter, a small letter, a number and a symbol.";

const validatePassword = (password) => {
  const value = String(password || "");

  if (value.length < 6) {
    return "Password must contain at least 6 characters.";
  }

  if (value.length > 64) {
    return "Password must be 64 characters or fewer.";
  }

  if (!/[A-Z]/.test(value)) {
    return "Password needs at least one capital letter.";
  }

  if (!/[a-z]/.test(value)) {
    return "Password needs at least one small letter.";
  }

  if (!/[0-9]/.test(value)) {
    return "Password needs at least one number.";
  }

  if (!/[^A-Za-z0-9]/.test(value)) {
    return "Password needs at least one symbol (for example @ # $ !).";
  }

  return null;
};

module.exports = { validatePassword, PASSWORD_HINT };