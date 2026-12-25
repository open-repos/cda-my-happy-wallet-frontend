import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config.js";
import visual from "./playwright.visual.config.js";

export default defineConfig({
  ...base,
  testMatch: "**/amountCalculation.spec.js",
  webServer: visual.webServer,
  projects: [{ name: "webkit-iphone", use: { ...devices["iPhone 13"] } }],
});
