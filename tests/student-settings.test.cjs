"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const { chromium } = require("playwright");

test("student Settings edits and saves only phone number and student number", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setContent(fs.readFileSync("pages/settings.html", "utf8")
      + '<div id="portal-notice" hidden></div><div class="suggested-questions"></div>');
    await page.evaluate(() => {
      document.querySelector('[data-view="settings"]').hidden = false;
      const snapshot = {
        account: { accountNumber: "2023-100001", role: "student" },
        values: { fullName: "Test Student", yearLevel: "3rd Year", program: "BSIT", semester: "1st Semester", email: "student@example.com", phoneNumber: "09991234567", studentNumber: "2023-100001" },
        message: "Auto-save ready",
      };
      window.savedEdits = [];
      window.PortalProfile = {
        snapshot: () => snapshot,
        update(values) {
          window.savedEdits.push(values);
          Object.assign(snapshot.values, values);
          return { valid: true, ...snapshot };
        },
      };
      window.PortalAccounts = { preferencesKey: () => "test-preferences" };
      window.PortalMotion = { swap(panels, active) { panels.forEach(panel => { panel.hidden = panel !== active; }); } };
    });
    await page.addScriptTag({ path: "js/settings.js" });
    await page.evaluate(() => window.initializePortalSettings());
    await page.locator("#settings-edit-button").click();
    const editable = await page.locator("#settings-account-form input, #settings-account-form textarea").evaluateAll(
      inputs => inputs.filter(input => !input.readOnly).map(input => input.name).sort());
    assert.deepEqual(editable, ["phoneNumber", "studentNumber"]);
    await page.locator("#settings-phone").fill("09997654321");
    await page.locator("#settings-student-number").fill("2023-100002");
    await page.locator("#settings-edit-button").click();
    const saved = await page.evaluate(() => window.savedEdits.at(-1));
    assert.deepEqual(saved, { studentNumber: "2023-100002", phoneNumber: "09997654321" });
    assert.equal(await page.locator("#settings-full-name").inputValue(), "Test Student");
    assert.equal(await page.locator("#settings-email").inputValue(), "student@example.com");
    assert.equal(await page.locator("#settings-account-form input:not([readonly])").count(), 0);
    await page.locator("#settings-edit-button").click();
    assert.equal(await page.locator("#settings-student-number").inputValue(), "2023-100002");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
