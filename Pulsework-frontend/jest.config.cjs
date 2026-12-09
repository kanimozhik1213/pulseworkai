
module.exports = {
  testEnvironment: "jsdom",

  transform: {
    "^.+\\.[jt]sx?$": "babel-jest",
  },

  moduleNameMapper: {
    "\\.(css|less|scss)$": "<rootDir>/tests/mocks/styleMock.cjs",
    "\\.(png|jpe?g|gif|svg|webp)$": "<rootDir>/tests/mocks/fileMock.cjs",
    "^@/(.*)$": "<rootDir>/src/$1",
  },

  setupFilesAfterEnv: ["<rootDir>/tests/setupTests.js"],

  testMatch: ["**/tests/**/*.test.[jt]s?(x)"],

  collectCoverageFrom: [
    "src/components/dashboard/data.js",
    "src/components/dashboard/ui.jsx",
  ],

  coverageDirectory: "coverage",
};
