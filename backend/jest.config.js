module.exports = {
  testEnvironment: "node",

  testMatch: [
    "**/tests/**/*.test.js",
  ],

  collectCoverageFrom: [
    "controllers/**/*.js",
    "middleware/**/*.js",
    "utils/**/*.js",
    "!**/node_modules/**",
  ],

  coverageDirectory: "coverage",

  clearMocks: true,

  restoreMocks: true,
};