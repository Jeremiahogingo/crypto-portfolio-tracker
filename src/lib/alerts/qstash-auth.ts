import { createHash, createHmac, timingSafeEqual } from "node:crypto";

interface QStashClaims {
  iss?: unknown;
  sub?: unknown;
  exp?: unknown;
  nbf?: unknown;
  iat?: unknown;
  jti?: unknown;
  body?: unknown;
}

export interface QStashSignatureInput {
  signature: string | null;
  body: string;
  url: string;
  currentSigningKey?: string;
  nextSigningKey?: string;
  nowMs?: number;
}

function decodeBase64Url(value: string): Buffer | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;

  const decoded = Buffer.from(value, "base64url");
  return decoded.toString("base64url") === value ? decoded : null;
}

function timingSafeTextEqual(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left, "utf8");
  const rightBytes = Buffer.from(right, "utf8");

  return leftBytes.length === rightBytes.length
    && timingSafeEqual(leftBytes, rightBytes);
}

function hasValidSignature(
  signingInput: string,
  encodedSignature: string,
  signingKey: string
): boolean {
  const received = decodeBase64Url(encodedSignature);
  if (!received) return false;

  const expected = createHmac("sha256", signingKey)
    .update(signingInput, "utf8")
    .digest();

  return received.length === expected.length
    && timingSafeEqual(received, expected);
}

/**
 * Validate a QStash JWT without forwarding a reusable application bearer
 * secret to the scheduler. The request body and destination URL are bound
 * into the signed claims, and both active signing keys are accepted during
 * key rotation.
 */
export function isValidQStashSignature(
  input: QStashSignatureInput
): boolean {
  const currentKey = input.currentSigningKey?.trim();
  const nextKey = input.nextSigningKey?.trim();
  const signature = input.signature;

  if (!currentKey || !nextKey || !signature || signature.length > 8_192) {
    return false;
  }

  const parts = signature.split(".");
  if (parts.length !== 3) return false;

  const [encodedHeader, encodedClaims, encodedSignature] = parts;
  const headerBytes = decodeBase64Url(encodedHeader);
  const claimsBytes = decodeBase64Url(encodedClaims);
  if (!headerBytes || !claimsBytes) return false;

  let header: { alg?: unknown; typ?: unknown };
  let claims: QStashClaims;

  try {
    header = JSON.parse(headerBytes.toString("utf8")) as typeof header;
    claims = JSON.parse(claimsBytes.toString("utf8")) as QStashClaims;
  } catch {
    return false;
  }

  if (header.alg !== "HS256" || header.typ !== "JWT") return false;
  if (
    claims.iss !== "Upstash"
    || claims.sub !== input.url
    || typeof claims.exp !== "number"
    || typeof claims.nbf !== "number"
    || typeof claims.iat !== "number"
    || typeof claims.jti !== "string"
    || claims.jti.length === 0
    || typeof claims.body !== "string"
  ) {
    return false;
  }

  const nowSeconds = Math.floor((input.nowMs ?? Date.now()) / 1_000);
  if (
    claims.exp <= nowSeconds
    || claims.nbf > nowSeconds
    || claims.iat > nowSeconds + 60
  ) {
    return false;
  }

  const expectedBodyHash = createHash("sha256")
    .update(input.body, "utf8")
    .digest("base64url");

  // QStash's SDK compares Base64URL hashes after stripping optional padding.
  if (!timingSafeTextEqual(claims.body.replace(/=+$/, ""), expectedBodyHash)) {
    return false;
  }

  const signingInput = `${encodedHeader}.${encodedClaims}`;
  return hasValidSignature(signingInput, encodedSignature, currentKey)
    || hasValidSignature(signingInput, encodedSignature, nextKey);
}
