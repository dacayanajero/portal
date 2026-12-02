"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const { chromium } = require("playwright");

test("the complete desktop sign-in layout stays fixed and all controls fit the screen", async () => {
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

test("registration student numbers accept only digits and hyphens when typing or pasting", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(fs.readFileSync("pages/login.html", "utf8") + fs.readFileSync("components/dialogs.html", "utf8"));
    await page.addScriptTag({ path: "js/script.js" });
    await page.evaluate(() => {
      window.initializePortalLogin();
      document.querySelector("#register-dialog").showModal();
    });
    const number = page.locator("#register-number");
    await number.pressSequentially("2024-AbC200507!@");
    assert.equal(await number.inputValue(), "2024-200507");
    assert.equal(await page.locator("#register-number-warning").isVisible(), true);
    assert.match(await page.locator("#register-number-warning").textContent(), /Letters/);
    await number.evaluate(input => {
      input.value = " 2025-AB123456! ";
      input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
    });
    assert.equal(await number.inputValue(), "2025-123456");
    assert.equal(await page.locator("#register-number-warning").isVisible(), true);
    assert.equal(await number.evaluate(input => input.checkValidity()), true);
    assert.equal(await number.evaluate(input => { input.value = "2025-ABC"; return input.checkValidity(); }), false);
  } finally {
    await browser.close();
  }
});

test("registration phone numbers require 09 and digits, with inline warnings for invalid input", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(fs.readFileSync("pages/login.html", "utf8") + fs.readFileSync("components/dialogs.html", "utf8"));
    await page.addScriptTag({ path: "js/script.js" });
    await page.evaluate(() => {
      window.initializePortalLogin();
      document.querySelector("#register-dialog").showModal();
    });
    const phone = page.locator("#register-phone");
    const warning = page.locator("#register-phone-warning");
    await phone.pressSequentially("abc");
    assert.equal(await phone.inputValue(), "");
    assert.equal(await warning.isVisible(), true);
    assert.match(await warning.textContent(), /numbers only/);
    await phone.pressSequentially("1");
    assert.equal(await phone.inputValue(), "");
    assert.match(await warning.textContent(), /start with 09/);
    await phone.pressSequentially("09171234567");
    assert.equal(await phone.inputValue(), "09171234567");
    assert.equal(await phone.evaluate(input => input.checkValidity()), true);
    assert.equal(await warning.isHidden(), true);
    await phone.pressSequentially("8");
    assert.equal(await phone.inputValue(), "09171234567");
    await phone.evaluate(input => {
      input.value = "09abc171234567";
      input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
    });
    assert.equal(await phone.inputValue(), "09171234567");
    assert.equal(await warning.isVisible(), true);
    await phone.fill("09");
    await phone.blur();
    assert.match(await warning.textContent(), /11-digit/);
    await page.evaluate(() => document.querySelector("#register-form").reset());
    assert.equal(await warning.isHidden(), true);
    assert.equal(await phone.evaluate(input => input.checkValidity()), true);
  } finally {
    await browser.close();
  }
});
