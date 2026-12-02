"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");
const { chromium } = require("playwright");

test("student settings keep registered identity read-only and allow year, semester, and phone edits", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(fs.readFileSync("pages/settings.html", "utf8")
      + '<div id="portal-notice" hidden></div><div class="suggested-questions"></div>');
    await page.evaluate(() => {
      const snapshot = {
        account: { role: "student", accountNumber: "TEST-100" },
        values: {
          fullName: "Registered Student", studentNumber: "TEST-100", program: "BSIT",
          email: "registered@example.com", phoneNumber: "09171234567",
          yearLevel: "2nd Year", semester: "1st Semester",
        }, message: "Auto-save ready", error: false,
      };
      window.savedSettings = [];
      window.PortalProfile = {
        snapshot: () => snapshot,
        update(values) {
          window.savedSettings.push(values);
          Object.assign(snapshot.values, values);
          return { valid: true, message: "Saved" };
        },
      };
      window.PortalAccounts = { preferencesKey: () => "test-preferences" };
      window.PortalMotion = { swap() {} };
      document.querySelector('[data-view="settings"]').hidden = false;
    });
    await page.addScriptTag({ path: "js/script.js" });
    await page.addScriptTag({ path: "js/settings.js" });
    await page.evaluate(() => window.initializePortalSettings());
    assert.equal(await page.locator("#settings-phone").evaluate(input => input.readOnly), true);
    assert.equal(await page.locator("#settings-phone-edit use").getAttribute("href"), "#icon-pencil");
    await page.getByRole("button", { name: "Edit phone number", exact: true }).click();
    assert.equal(await page.locator("#settings-phone").evaluate(input => document.activeElement === input), true);
    assert.equal(await page.locator("#settings-phone-edit use").getAttribute("href"), "#icon-check");
    const phone = page.locator("#settings-phone");
    await phone.fill("");
    await phone.pressSequentially("abc");
    assert.equal(await phone.inputValue(), "");
    assert.match(await page.locator("#settings-save-message").textContent(), /numbers only/);
    await phone.pressSequentially("1");
    assert.equal(await phone.inputValue(), "");
    assert.match(await page.locator("#settings-save-message").textContent(), /start with 09/);
    await phone.pressSequentially("09981234567");
    assert.equal(await phone.inputValue(), "09981234567");
    await phone.evaluate(input => {
      input.value = "09abc981234567";
      input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }));
    });
    assert.equal(await phone.inputValue(), "09981234567");
    for (const name of ["fullName", "studentNumber", "program", "email"]) {
      assert.equal(await page.locator(`#settings-account-form [name="${name}"]`).evaluate(input => input.readOnly), true);
    }
    assert.equal(await page.locator('[name="address"]').count(), 0);
    assert.equal(await page.locator("#settings-phone").evaluate(input => input.readOnly), false);
    assert.deepEqual(await page.locator("#settings-year option:not([value=''])").allTextContents(), ["1st", "2nd", "3rd", "4th", "5th"]);
    assert.deepEqual(await page.locator("#settings-semester option:not([value=''])").allTextContents(), ["1st Semester", "2nd Semester"]);
    assert.equal(await page.locator("#settings-full-name").inputValue(), "Registered Student");
    await page.locator("#settings-year").selectOption("3rd Year");
    await page.locator("#settings-semester").selectOption("2nd Semester");
    await page.locator("#settings-phone").fill("09981234567");
    await page.getByRole("button", { name: "Save phone number", exact: true }).click();
    const saved = await page.evaluate(() => window.savedSettings);
    assert.ok(saved.length > 0);
    assert.deepEqual(saved.at(-1), { yearLevel: "3rd Year", semester: "2nd Semester", phoneNumber: "09981234567" });
    assert.equal(await page.locator("#settings-year").isDisabled(), true);
    assert.equal(await page.locator("#settings-semester").isDisabled(), true);
    assert.equal(await page.locator("#settings-phone").evaluate(input => input.readOnly), true);
    assert.equal(await page.locator("#settings-phone-edit use").getAttribute("href"), "#icon-pencil");
  } finally {
    await browser.close();
  }
});

test("registration passes the registered phone number to the account profile metadata", async () => {
  let signup;
  const window = {
    location: { origin: "https://portal.example", pathname: "/" },
    PortalSupabase: { configured: true, client: { auth: {
      async signUp(input) { signup = input; return { data: { session: null, user: { id: "student" } }, error: null }; },
    } } },
  };
  vm.runInNewContext(fs.readFileSync("js/portal-supabase-api.js", "utf8"), { window });
  const input = {
    email: "student@example.com", password: "test-password", accountNumber: "2024-200507",
    fullName: "Registered Student", college: "ICS", program: "BSIT", phoneNumber: "09171234567",
  };
  await window.PortalSupabaseApi.signUpStudent(input);
  assert.equal(signup.options.data.phone_number, input.phoneNumber);
  assert.equal(signup.options.data.full_name, input.fullName);
  assert.equal(signup.options.data.program, input.program);
  await assert.rejects(() => window.PortalSupabaseApi.signUpStudent({ ...input, accountNumber: "2024-ABC" }), /numbers and hyphens/);
  await assert.rejects(() => window.PortalSupabaseApi.signUpStudent({ ...input, phoneNumber: "invalid" }), /valid phone number/);
  for (const phoneNumber of ["08171234567", "0917123456", "+639171234567", "09abcdefghi"]) {
    await assert.rejects(() => window.PortalSupabaseApi.signUpStudent({ ...input, phoneNumber }), /11 digits starting with 09/);
  }
});
