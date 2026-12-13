const { defineConfig } = require("@playwright/test");
process.env.TEST_PASS ||= require("node:crypto")
  .randomBytes(20)
  .toString("hex");
module.exports = defineConfig({
  testDir: "./frontend",
  timeout: 155000,
  expect: { timeout: 8000 },
  use: {
    baseURL: "http://127.0.0.1:8237",
    channel: "chrome",
    headless: true,
    viewport: { width: 1400, height: 900 },
  },
  webServer: {
    command: "venv\\Scripts\\python.exe browser_server.py",
    url: "http://127.0.0.1:8237/",
    timeout: 45000,
    stdout: "ignore",
    stderr: "ignore",
  },
});
