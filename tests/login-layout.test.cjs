"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const { chromium } = require("playwright");

test("desktop sign-in controls fit without scrolling and mobile retains its scrollable layout", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 600 } });
    await page.setContent(fs.readFileSync("pages/login.html", "utf8"));
    const stylesheets = [...fs.readFileSync("index.html", "utf8").matchAll(/href="(css\/[^\"]+\.css)"/g)];
    for (const [, path] of stylesheets) await page.addStyleTag({ path });
    await page.addScriptTag({ path: "js/script.js" });
    await page.evaluate(() => window.initializePortalLoginLayout());
    const positions = () => page.evaluate(() => Object.fromEntries([
      ".brand-backdrop", ".university-brand", ".assistant-intro", ".brand-footer", ".role-switch", ".login-heading", "#login-form",
    ].map(selector => [selector, document.querySelector(selector).getBoundingClientRect().top])));
    for (const viewport of [{ width: 1920, height: 880 }, { width: 1280, height: 600 }, { width: 1024, height: 500 }]) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.waitForFunction(() => {
        const content = document.querySelector(".login-content").getBoundingClientRect();
        return content.top >= 0 && content.bottom <= innerHeight;
      });
      const before = await positions();
      await page.mouse.move(viewport.width / 4, viewport.height / 2);
      await page.mouse.wheel(0, 300);
      await page.evaluate(() => {
        window.scrollTo(0, 250);
        document.querySelector("#login-screen").scrollTop = 250;
      });
      const after = await positions();
      for (const selector of Object.keys(before)) {
        assert.ok(Math.abs(after[selector] - before[selector]) < 1, `${selector} should remain fixed`);
      }
      assert.equal(await page.locator("#login-screen").evaluate(element => element.scrollTop), 0);
      const register = await page.locator("#register-prompt").boundingBox();
      assert.ok(register.y + register.height <= viewport.height, "registration should remain visible");
    }
    await page.setViewportSize({ width: 390, height: 700 });
    assert.equal(await page.locator(".brand-panel").evaluate(element => getComputedStyle(element).position), "relative");
    assert.equal(await page.locator("#login-screen").evaluate(element => getComputedStyle(element).overflowY), "auto");
  } finally {
    await browser.close();
  }
});
