"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("js/portal-supabase-api.js", "utf8");

function adapter({ role = "student", active = true, authError = null, signoutError = null, profileError = null } = {}) {
  const calls = [];
  let signedIn = false;
  const client = {
    auth: {
      async signInWithPassword() { calls.push("password"); signedIn = !authError; return { error: authError }; },
      async getUser() { calls.push("getUser"); assert.ok(signedIn); return { data: { user: { id: "uid" } } }; },
      async signOut({ scope }) { calls.push("signout:" + scope); if (!signoutError) signedIn = false; return { error: signoutError }; }
    },
    from(table) { assert.equal(table, "profiles"); return {
      select() { return this; },
      eq(column, id) { assert.equal(column, "id"); assert.equal(id, "uid"); return this; },
      async single() { calls.push("profile"); return { data: { id: "uid", role, is_active: active }, error: profileError }; }
    }; }
  };
  const window = { PortalSupabase: { configured: true, client } };
  vm.runInNewContext(source, { window });
  return { calls, signedIn: () => signedIn, login: expectedPortalRole => window.PortalSupabaseApi.signIn({ email: "person@example.com", password: "test-password", expectedPortalRole }) };
}

test("invalid credentials never perform a role lookup or reveal account role", async () => {
  const a = adapter({ authError: { code: "invalid_credentials", status: 400, message: "Invalid login credentials" } });
  await assert.rejects(a.login("staff"), e => e.code === "invalid_credentials" && !e.actualRole);
  assert.deepEqual(a.calls, ["password"]);
  assert.equal(a.signedIn(), false);
});

for (const [role, expected, actual] of [["student", "staff", "student"], ["staff", "student", "staff"], ["admin", "student", "staff"]]) {
  test(role + " in wrong portal clears session before revealing destination", async () => {
    const a = adapter({ role });
    await assert.rejects(a.login(expected), e => e.code === "portal_role_mismatch" && e.actualRole === actual);
    assert.deepEqual(a.calls, ["password", "getUser", "profile", "signout:local"]);
    assert.equal(a.signedIn(), false);
  });
}

for (const [role, expected] of [["student", "student"], ["staff", "staff"], ["admin", "staff"]]) {
  test(role + " in correct portal retains session", async () => {
    const a = adapter({ role });
    const profile = await a.login(expected);
    assert.equal(profile.uiRole, expected);
    assert.equal(a.signedIn(), true);
    assert.ok(!a.calls.includes("signout:local"));
  });
}

test("failed cleanup does not expose a role or allow a dashboard", async () => {
  const a = adapter({ signoutError: { message: "network error" } });
  await assert.rejects(a.login("staff"), e => e.code === "portal_signout_failed" && !e.actualRole);
});

test("inactive, unknown and unreadable profiles fail closed", async () => {
  for (const [config, code] of [[{ active: false }, "portal_inactive"], [{ role: "unknown" }, "portal_access_denied"], [{ profileError: { code: "PGRST116", message: "missing" } }, "PGRST116"]]) {
    const a = adapter(config);
    await assert.rejects(a.login("student"), e => e.code === code && !e.actualRole);
    assert.equal(a.signedIn(), false);
  }
});

test("provider codes survive for verification, rate limiting and connectivity", async () => {
  for (const error of [{ code: "email_not_confirmed", status: 400 }, { code: "over_request_rate_limit", status: 429 }, { name: "AuthRetryableFetchError", status: 0 }]) {
    const a = adapter({ authError: { ...error, message: "provider message" } });
    await assert.rejects(a.login("student"), e => e.code === error.code && e.status === error.status && !e.actualRole);
    assert.deepEqual(a.calls, ["password"]);
  }
});
