"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

test("login dialogs validate, switch both roles, cancel, and route valid sessions", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 700 } });
    const login = fs.readFileSync("pages/login.html", "utf8");
    const dialogs = fs.readFileSync("components/dialogs.html", "utf8");
    await page.setContent(login + dialogs);
    await page.addStyleTag({ path: "css/style.css" });
    await page.evaluate(() => {
      window.PortalMotion = { enter() {} };
      window.calls = [];
      window.logins = [];
      window.outcome = "invalid";
      window.PortalAccounts = {
        async authenticate(email, password, role) {
          window.calls.push({ email, role });
          if (window.outcome === "success") return { role };
          if (["student", "staff"].includes(window.outcome)) throw Object.assign(new Error("wrong role"), { code: "portal_role_mismatch", actualRole: window.outcome });
          const errors = { invalid: { code: "invalid_credentials" }, verification: { code: "email_not_confirmed" }, rate: { status: 429 }, connection: { name: "AuthRetryableFetchError" }, inactive: { code: "portal_inactive" }, cleanup: { code: "portal_signout_failed" } };
          throw Object.assign(new Error("provider error"), errors[window.outcome]);
        },
        isSessionValid() { return true; }
      };
      document.addEventListener("portal:login", e => window.logins.push(e.detail.role));
    });
    await page.addScriptTag({ path: "js/script.js" });
    await page.evaluate(() => window.initializePortalLogin());
    const submit = () => page.locator("#login-form button[type=submit]").click();
    const dialog = page.locator("#login-feedback-dialog");
    const expectTitle = async title => {
      await page.waitForFunction(t => document.querySelector("#login-feedback-dialog").open && document.querySelector("#login-feedback-title").textContent === t, title);
      const bounds = await dialog.boundingBox();
      const size = page.viewportSize();
      assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= size.width + 1 && bounds.y + bounds.height <= size.height + 1);
    };
    const close = async () => { await page.locator("#login-feedback-primary").click(); await page.waitForFunction(() => !document.querySelector("#login-feedback-dialog").open); };
    const fill = async () => {
      await page.locator("#account-number").fill("person@example.com");
      await page.locator("#password").fill("example-password");
      await page.locator("#privacy-consent").check();
    };
    await submit(); await expectTitle("Email Required"); await close();
    await page.locator("#account-number").fill("adadadad");
    await submit(); await expectTitle("Invalid Email"); await close();
    await page.locator("#account-number").fill("person@example.com");
    await submit(); await expectTitle("Password Required"); await close();
    await page.locator("#password").fill("example-password");
    await submit(); await expectTitle("Consent Required"); await close();
    assert.equal(await page.evaluate(() => window.calls.length), 0);
    await fill();
    for (const [outcome, title] of [["invalid", "Login Failed"], ["verification", "Email Not Verified"], ["rate", "Too Many Attempts"], ["connection", "Connection Error"], ["inactive", "Access Unavailable"], ["cleanup", "Session Error"]]) {
      await page.evaluate(o => window.outcome = o, outcome);
      await fill(); await submit(); await expectTitle(title); await close();
      assert.equal(await page.locator("#password").inputValue(), "");
      assert.equal(await page.evaluate(() => window.logins.length), 0);
    }
    await page.locator('[data-role="staff"]').click();
    await page.evaluate(() => window.outcome = "student");
    await fill(); await submit(); await expectTitle("Student Account Detected");
    await page.locator("#login-feedback-cancel").click();
    await page.waitForFunction(() => !document.querySelector("#login-feedback-dialog").open);
    assert.equal(await page.locator("#login-title").textContent(), "Staff Login");
    await fill(); await submit(); await expectTitle("Student Account Detected"); await close();
    await page.waitForFunction(() => document.querySelector("#login-title").textContent === "Student Login");
    assert.equal(await page.locator("#account-number").inputValue(), "person@example.com");
    assert.equal(await page.locator("#password").inputValue(), "");
    assert.equal(await page.locator("#privacy-consent").isChecked(), false);
    await page.evaluate(() => window.outcome = "staff");
    await fill(); await submit(); await expectTitle("Staff Account Detected"); await close();
    await page.waitForFunction(() => document.querySelector("#login-title").textContent === "Staff Login");
    assert.equal(await page.evaluate(() => window.logins.length), 0);
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.evaluate(() => window.outcome = "success");
    await fill(); await submit(); await expectTitle("Login Successful");
    await page.waitForFunction(() => window.logins.length === 1);
    assert.deepEqual(await page.evaluate(() => window.logins), ["staff"]);
    await page.evaluate(() => window.PortalLoginSessionNotice("You were signed out after 10 minutes of inactivity."));
    await expectTitle("Session Expired");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#login-feedback-dialog").open);
  } finally { await browser.close(); }
});
