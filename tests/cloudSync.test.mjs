import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  toCloudUser,
  validateCloudPlanPayload,
} from "../src/cloudSync.ts";
import { initial } from "../src/planner.ts";

describe("cloudSync", () => {
  it("uses a public publishable key rather than a service_role key", () => {
    assert.ok(SUPABASE_URL.startsWith("https://"));
    assert.ok(SUPABASE_PUBLISHABLE_KEY.startsWith("sb_publishable_"));
    assert.equal(SUPABASE_PUBLISHABLE_KEY.includes("service_role"), false);
  });

  it("maps Supabase user objects safely to CloudUser", () => {
    assert.equal(toCloudUser(null), null);
    assert.deepEqual(
      toCloudUser({ id: "user-123", email: "student@example.com" }),
      { id: "user-123", email: "student@example.com" },
    );
  });

  it("validates cloud plan payloads via backup schema and rejects malformed payloads", () => {
    const valid = validateCloudPlanPayload(structuredClone(initial));
    assert.equal(valid.exam, initial.exam);
    assert.equal(valid.goal, initial.goal);

    assert.throws(() => validateCloudPlanPayload({ bad: "payload" }));
    assert.throws(() =>
      validateCloudPlanPayload({
        ...structuredClone(initial),
        goal: 80,
        stretch: 50,
      }),
    );
  });
});
