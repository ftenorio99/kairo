import { defineConfig } from "@playwright/test";

import { AUTH_FILE } from "./e2e/test-user";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testDir: "./e2e",
  testIgnore: [],
  reporter: "list",
  projects: [
    { name: "setup", testMatch: /db\.setup\.ts/ },
    { name: "auth", testMatch: /auth\.setup\.ts/, dependencies: ["setup"] },
    {
      name: "celular",
      testMatch: /telas\/.*\.spec\.ts/,
      dependencies: ["auth"],
      use: {
        ...base.use,
        storageState: AUTH_FILE,
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "computador",
      testMatch: /telas\/.*\.spec\.ts/,
      dependencies: ["auth"],
      use: {
        ...base.use,
        storageState: AUTH_FILE,
        browserName: "chromium",
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
      },
    },
  ],
});
