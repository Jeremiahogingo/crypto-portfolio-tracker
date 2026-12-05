import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import test from "node:test";

import { isValidQStashSignature } from "../src/lib/alerts/qstash-auth";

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
  const nowSeconds = input.nowSeconds ?? 1_800_000_000;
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
} = {}): boolean {
  return isValidQStashSignature({
    signature,
    body: overrides.body ?? requestBody,
    url: overrides.url ?? requestUrl,
    currentSigningKey,
    nextSigningKey,
    nowMs: overrides.nowMs ?? 1_800_000_000_000,
  });
}

test("accepts a valid QStash request signed by the current key", () => {
  assert.equal(verify(createSignature()), true);
});

test("accepts a valid QStash JWT without an optional typ header", () => {
  assert.equal(verify(createSignature({ includeTyp: false })), true);
});

test("accepts a valid QStash request signed by the next key during rotation", () => {
  assert.equal(verify(createSignature({ key: nextSigningKey })), true);
});

test("rejects missing, malformed, or oversized signatures", () => {
  assert.equal(verify(null), false);
  assert.equal(verify("not-a-jwt"), false);
  assert.equal(verify("a".repeat(8_193)), false);
});

test("rejects a request whose body has been changed", () => {
  assert.equal(
    verify(createSignature(), { body: "tampered" }),
    false
  );
});

test("rejects a request sent to a different endpoint URL", () => {
  assert.equal(
    verify(createSignature(), { url: "https://attacker.example/api/cron/alerts" }),
    false
  );
});

test("rejects an expired signature", () => {
  const nowSeconds = 1_800_000_000;
  const signature = createSignature({
    nowSeconds: nowSeconds - 301,
    claims: { exp: nowSeconds - 1 },
  });

  assert.equal(verify(signature, { nowMs: nowSeconds * 1_000 }), false);
});

test("rejects a signature that is not yet valid", () => {
  const nowSeconds = 1_800_000_000;
  const signature = createSignature({
    nowSeconds,
    claims: { nbf: nowSeconds + 30 },
  });

  assert.equal(verify(signature, { nowMs: nowSeconds * 1_000 }), false);
});

test("does not require optional iat and jti claims beyond QStash receiver checks", () => {
  const signature = createSignature({
    claims: { iat: undefined, jti: undefined },
  });
  assert.equal(verify(signature), true);
});

test("accepts a QStash token without an optional delivery identifier claim", () => {
  assert.equal(
    verify(createSignature({ claims: { jti: "" } })),
    true
  );
});

test("rejects an invalid QStash issuer", () => {
  assert.equal(
    verify(createSignature({ claims: { iss: "not-upstash" } })),
    false
  );
});

test("rejects a token with an unsupported signing algorithm", () => {
  const signature = createSignature();
  const [header, payload, signed] = signature.split(".");
  const unsupportedHeader = Buffer.from(JSON.stringify({
    alg: "none",
    typ: "JWT",
  })).toString("base64url");

  assert.equal(verify(`${unsupportedHeader}.${payload}.${signed}`), false);
});

test("rejects when signing keys are not configured as a pair", () => {
  const signature = createSignature();
  assert.equal(isValidQStashSignature({
    signature,
    body: requestBody,
    url: requestUrl,
    currentSigningKey,
  }), false);
});
