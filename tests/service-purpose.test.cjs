"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const { chromium } = require("playwright");

for (const service of [
  { page: "grade-slip", prefix: "grade-slip", initialize: "initializeGradeSlip", review: "grade" },
  { page: "registration-form", prefix: "registration", initialize: "initializeRegistrationForm", review: "registration" },
]) {
  test(`${service.page}: Other requires a specified purpose and saves it in the request`, async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.setContent('<div id="dashboard-screen"></div>'
        + fs.readFileSync(`pages/${service.page}.html`, "utf8")
        + fs.readFileSync(`pages/${service.page}-complete.html`, "utf8")
        + fs.readFileSync("components/dialogs.html", "utf8"));
      await page.evaluate(({ name }) => {
        document.querySelector("#dashboard-screen").dataset.currentPage = name;
        document.querySelector(`[data-view="${name}"]`).hidden = false;
        const snapshot = {
          account: { accountNumber: "TEST-100", role: "student" },
          values: { fullName: "Test Student", program: "BSIT", yearLevel: "3rd Year", semester: "1st Semester" },
        };
        window.PortalProfile = { snapshot: () => snapshot };
        window.PortalMotion = { swap(panels, active) { panels.forEach(panel => { panel.hidden = panel !== active; }); } };
        window.PortalRequests = { async create(request) {
          window.submittedRequest = request;
          return { id: "TEST-REQUEST", details: request.details };
        } };
      }, { name: service.page });
      await page.addScriptTag({ path: `js/${service.page}.js` });
      await page.evaluate(name => window[name](), service.initialize);
      const prefix = `#${service.prefix}`;
      await page.locator(`${prefix}-next`).click();
      await page.locator(`${prefix}-academic-year`).selectOption({ index: 1 });
      await page.locator(`${prefix}-appointment-date`).fill("2030-01-07");
      await page.locator(`${prefix}-start-time`).fill("09:00");
      await page.locator(".grade-slip-request-options summary").click();
      const custom = page.locator(`${prefix}-other-purpose`);
      assert.equal(await custom.isHidden(), true);
      await page.locator(`${prefix}-purpose`).selectOption("Other");
      assert.equal(await custom.isVisible(), true);
      assert.equal(await custom.evaluate(input => input.required), true);
      await custom.fill("   ");
      await page.locator(`${prefix}-next`).click();
      assert.equal(await page.locator(`${prefix}-error`).isVisible(), true);
      assert.equal(await page.locator(`${prefix}-submit`).isHidden(), true);
      await custom.fill("Professional certification application");
      await page.locator(`${prefix}-purpose`).selectOption("Enrollment");
      assert.equal(await custom.isHidden(), true);
      assert.equal(await custom.isDisabled(), true);
      await page.locator(`${prefix}-purpose`).selectOption("Other");
      await page.locator(`${prefix}-next`).click();
      assert.equal(await page.locator(`[data-${service.review}-review="purpose"]`).textContent(), "Professional certification application");
      await page.locator(`${prefix}-confirm-information`).check();
      await page.locator(`${prefix}-submit`).click();
      await page.locator(`${prefix}-confirm-yes`).click();
      const request = await page.evaluate(() => window.submittedRequest);
      assert.equal(request.purpose, "Professional certification application");
      assert.equal(request.details.purpose, request.purpose);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
