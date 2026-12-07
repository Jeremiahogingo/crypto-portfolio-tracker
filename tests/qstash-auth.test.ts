import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import test from "node:test";

import { verifyQStashSignature } from "../src/lib/alerts/qstash-auth";

const currentSigningKey = "current-test-signing-key-with-sufficient-entropy";
const nextSigningKey = "next-test-signing-key-with-sufficient-entropy";
const requestUrl = "https://staging.example.com/api/cron/alerts";
const requestBody = "";

function createSignature(input: {
  key?: string;
  body?: string;
  url?: string;
  claims?: Record<string, unknown>;
  nowSeconds?: number;
  includeTyp?: boolean;
} = {}): string {
  const nowSeconds = input.nowSeconds ?? Math.floor(Date.now() / 1_000);
  const body = input.body ?? requestBody;
  const headerValue: Record<string, string> = { alg: "HS256" };
  if (input.includeTyp !== false) headerValue.typ = "JWT";

  const header = Buffer.from(JSON.stringify(headerValue)).toString("base64url");
  const claims = Buffer.from(JSON.stringify({
    iss: "Upstash",
    sub: input.url ?? requestUrl,
    exp: nowSeconds + 300,
    nbf: nowSeconds - 1,
    iat: nowSeconds,
    jti: "jwt_test_delivery_1",
    body: createHash("sha256").update(body).digest("base64url"),
    ...input.claims,
  })).toString("base64url");

  const signingInput = `${header}.${claims}`;
  const signature = createHmac("sha256", input.key ?? currentSigningKey)
    .update(signingInput)
    .digest("base64url");

  return `${signingInput}.${signature}`;
}

function verify(signature: string | null, overrides: {
  body?: string;
  url?: string;
  nowMs?: number;
  currentSigningKey?: string;
  nextSigningKey?: string;
} = {}) {
  return verifyQStashSignature({
    signature,
    body: overrides.body ?? requestBody,
    url: overrides.url ?? requestUrl,
    currentSigningKey: Object.prototype.hasOwnProperty.call(overrides, "currentSigningKey")
      ? overrides.currentSigningKey
      : currentSigningKey,
    nextSigningKey: Object.prototype.hasOwnProperty.call(overrides, "nextSigningKey")
      ? overrides.nextSigningKey
      : nextSigningKey,
    nowMs: overrides.nowMs ?? Date.now(),
  });
}

test("accepts a valid QStash request signed by the current key", async () => {
  assert.deepEqual(await verify(createSignature()), { valid: true });
});

test("accepts a valid QStash JWT without an optional typ header", async () => {
  assert.deepEqual(
    await verify(createSignature({ includeTyp: false })),
    { valid: true }
  );
});

test("accepts a valid QStash request signed by the next key during rotation", async () => {
  assert.deepEqual(
    await verify(createSignature({ key: nextSigningKey })),
    { valid: true }
  );
});

test("rejects missing, malformed, or oversized signatures with explicit reasons", async () => {
  assert.deepEqual(await verify(null), {
    valid: false,
    reason: "missing-signature",
  });
  assert.deepEqual(await verify("not-a-jwt"), {
    valid: false,
    reason: "malformed-jwt",
  });
  assert.deepEqual(await verify("a".repeat(8_193)), {
    valid: false,
    reason: "signature-too-large",
  });
});

test("rejects an invalid signature", async () => {
  const signature = createSignature();
  const [header, payload, encodedSignature] = signature.split(".");
  const changedFirstCharacter = encodedSignature[0] === "A" ? "B" : "A";
  const tampered = `${header}.${payload}.${changedFirstCharacter}${encodedSignature.slice(1)}`;

  assert.deepEqual(await verify(tampered), {
    valid: false,
    reason: "invalid-signature",
  });
});

test("rejects a request whose body has been changed", async () => {
  assert.deepEqual(
    await verify(createSignature(), { body: "tampered" }),
    { valid: false, reason: "body-hash-mismatch" }
  );
});

test("rejects a request sent to a different endpoint URL", async () => {
  assert.deepEqual(
    await verify(createSignature(), {
      url: "https://attacker.example/api/cron/alerts",
    }),
    { valid: false, reason: "destination-mismatch" }
  );
});

test("rejects an expired signature", async () => {
  const nowSeconds = Math.floor(Date.now() / 1_000);
  const signature = createSignature({
    nowSeconds: nowSeconds - 301,
    claims: { exp: nowSeconds - 1 },
  });

  assert.deepEqual(
    await verify(signature, { nowMs: nowSeconds * 1_000 }),
    { valid: false, reason: "expired" }
  );
});

test("rejects a signature that is not yet valid", async () => {
  const nowSeconds = Math.floor(Date.now() / 1_000);
  const signature = createSignature({
    nowSeconds,
    claims: { nbf: nowSeconds + 30 },
  });

  assert.deepEqual(
    await verify(signature, { nowMs: nowSeconds * 1_000 }),
    { valid: false, reason: "not-yet-valid" }
  );
});

test("does not require optional iat and jti claims", async () => {
  const signature = createSignature({
    claims: { iat: undefined, jti: undefined },
  });

  assert.deepEqual(await verify(signature), { valid: true });
});

test("accepts a QStash token without an optional delivery identifier claim", async () => {
  assert.deepEqual(
    await verify(createSignature({ claims: { jti: "" } })),
    { valid: true }
  );
});

test("rejects an invalid QStash issuer", async () => {
  assert.deepEqual(
    await verify(createSignature({ claims: { iss: "not-upstash" } })),
    { valid: false, reason: "invalid-issuer" }
  );
});

test("rejects a token with an unsupported signing algorithm", async () => {
  const signature = createSignature();
  const [header, payload, signed] = signature.split(".");
  const unsupportedHeader = Buffer.from(JSON.stringify({
    alg: "none",
    typ: "JWT",
  })).toString("base64url");

  assert.deepEqual(
    await verify(`${unsupportedHeader}.${payload}.${signed}`),
    { valid: false, reason: "unsupported-algorithm" }
  );
});

test("rejects when signing keys are not configured as a pair", async () => {
  assert.deepEqual(
    await verify(createSignature(), { nextSigningKey: undefined }),
    { valid: false, reason: "missing-configuration" }
  );
});

test("rejects missing exp, nbf, or body claims", async () => {
  const signature = createSignature({
    claims: { exp: undefined, nbf: undefined, body: undefined },
  });

  assert.deepEqual(
    await verify(signature),
    { valid: false, reason: "missing-required-claims" }
  );
});
