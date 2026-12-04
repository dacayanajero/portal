"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = name => fs.readFileSync(path.join(__dirname, "..", name), "utf8");

test("Services is a direct navigation link without a dropdown", () => {
  const shell = read("components/dashboard-shell.html");
  assert.match(shell, /<a[^>]*id="services-toggle"[^>]*href="#\/services"[^>]*data-page="services"/);
  assert.doesNotMatch(shell, /services-submenu|services-chevron|services-nav-group/);
  assert.match(shell, /id="student-assistant-launcher"/);
  const dashboard = read("js/dashboard.js");
  assert.doesNotMatch(dashboard, /servicesSubmenu|servicesGroup|setServicesExpanded/);
  assert.match(dashboard, /navigate\(button\.dataset\.page\)/);
  assert.match(dashboard, /servicePages\.has\(page\)/);
});

test("All five academic services remain accessible on the Services page", () => {
  const services = read("pages/services.html");
  for (const page of ["grade-slip", "registration-form", "id-printing"]) {
    assert.ok(services.includes('data-page="' + page + '"'), page);
  }
  for (const name of ["Transcript of Records", "Certificate of Enrollment"]) {
    assert.ok(services.includes('data-request="' + name + '"'), name);
  }
});
