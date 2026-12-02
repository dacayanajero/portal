"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { test } = require("node:test");
const { chromium } = require("playwright");

for (const service of [
  { page: "grade-slip", prefix: "grade-slip", initialize: "initializeGradeSlip", step: "grade" },
  { page: "registration-form", prefix: "registration", initialize: "initializeRegistrationForm", step: "registration" },
  { page: "id-printing", prefix: "id-printing", initialize: "initializeIdPrinting", step: "id" },
]) {
  test(`${service.page}: full slots disable Next and block review navigation`, async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.setContent('<div id="dashboard-screen"></div>'
        + fs.readFileSync(`pages/${service.page}.html`, "utf8")
        + fs.readFileSync(`pages/${service.page}-complete.html`, "utf8")
        + fs.readFileSync("components/dialogs.html", "utf8"));
      await page.evaluate(name => {
        document.querySelector("#dashboard-screen").dataset.currentPage = name;
        document.querySelector(`[data-view="${name}"]`).hidden = false;
        const snapshot = {
          account: { accountNumber: "TEST-100", role: "student" },
          values: { fullName: "Test Student", program: "BSIT", yearLevel: "3rd Year", semester: "1st Semester" },
        };
        window.PortalProfile = { snapshot: () => snapshot };
        window.PortalMotion = { swap(panels, active) { panels.forEach(panel => { panel.hidden = panel !== active; }); } };
        window.PortalAppointmentService = {
          availability(date, start) { return { remaining: start === "13:00" ? 0 : 1 }; },
          overlapsLunch() { return false; },
          startOverlapsLunch() { return false; },
        };
      }, service.page);
      await page.addScriptTag({ path: `js/${service.page}.js` });
      await page.evaluate(name => window[name](), service.initialize);
      const prefix = `#${service.prefix}`;
      for (const name of ["studentNumber", "fullName", "program"]) {
        assert.equal(await page.locator(`[data-view="${service.page}"] [name="${name}"]`).evaluate(input => input.readOnly), true);
      }
      assert.equal(await page.locator(`${prefix}-full-name`).inputValue(), "Test Student");
      assert.equal(await page.locator(`${prefix}-program`).inputValue(), "BSIT");
      await page.locator(`${prefix}-year`).selectOption("4th Year");
      await page.locator(`${prefix}-semester`).selectOption("2nd Semester");
      const next = page.locator(`${prefix}-next`);
      await next.click();
      const academicYear = page.locator(`${prefix}-academic-year`);
      if (await academicYear.count()) await academicYear.selectOption({ index: 1 });
      await page.locator(`${prefix}-appointment-date`).fill("2030-01-07");
      await page.locator(`${prefix}-start-time`).fill("13:00");
      assert.equal(await next.isDisabled(), true);
      assert.equal(await page.locator(`${prefix}-error`).isVisible(), true);
      await page.locator(`[data-${service.step}-step="3"]`).click();
      assert.equal(await page.locator(`${prefix}-submit`).isHidden(), true);
      await page.locator(`${prefix}-back`).click();
      assert.equal(await next.isEnabled(), true);
      await next.click();
      assert.equal(await next.isDisabled(), true);
      await page.locator(`${prefix}-start-time`).fill("14:00");
      assert.equal(await next.isEnabled(), true);
      assert.equal(await page.locator(`${prefix}-error`).isHidden(), true);
      await next.click();
      assert.equal(await page.locator(`${prefix}-submit`).isVisible(), true);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
