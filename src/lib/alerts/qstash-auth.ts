import { createHash, timingSafeEqual } from "node:crypto";
import { jwtVerify, type JWTPayload } from "jose";

export interface QStashSignatureInput {
  signature: string | null;
  body: string;
  url: string;
  currentSigningKey?: string;
  nextSigningKey?: string;
  nowMs?: number;
}

export type QStashSignatureFailure =
  | "missing-configuration"
  | "missing-signature"
  | "signature-too-large"
  | "malformed-jwt"
  | "unsupported-algorithm"
  | "invalid-signature"
  | "expired"
  | "not-yet-valid"
  | "invalid-issuer"
  | "missing-required-claims"
  | "destination-mismatch"
  | "body-hash-mismatch";

export type QStashSignatureVerification =
  | { valid: true }
  | { valid: false; reason: QStashSignatureFailure };

function decodeBase64Url(value: string): Buffer | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;

  const decoded = Buffer.from(value, "base64url");
  return decoded.toString("base64url") === value ? decoded : null;
}

function mapJwtFailure(errors: unknown[]): QStashSignatureFailure {
  for (const error of errors) {
    if (!error || typeof error !== "object") continue;

    const candidate = error as {
      name?: unknown;
      claim?: unknown;
    };

    if (candidate.name === "JWTExpired" || candidate.claim === "exp") {
      return "expired";
    }

    if (candidate.claim === "nbf") {
      return "not-yet-valid";
    }

    if (candidate.claim === "iss") {
      return "invalid-issuer";
    }
  }

  return "invalid-signature";
}

function timingSafeTextEqual(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left, "utf8");
  const rightBytes = Buffer.from(right, "utf8");

  return leftBytes.length === rightBytes.length
    && timingSafeEqual(leftBytes, rightBytes);
}

/**
 * Verify a QStash JWT using JOSE's standards-based JWT implementation.
 *
 * The receiver accepts either signing key during rotation, validates the
 * Upstash issuer and HS256 signature, checks standard exp/nbf claims, binds
 * the signed subject to the configured public endpoint, and compares the
 * signed SHA-256 body hash against the raw request body.
 *
 * Optional JWT typ, iat, and jti claims are intentionally not required.
 */
export async function verifyQStashSignature(
  input: QStashSignatureInput
): Promise<QStashSignatureVerification> {
  const currentKey = input.currentSigningKey?.trim();
  const nextKey = input.nextSigningKey?.trim();

  if (!currentKey || !nextKey || !input.url) {
    return { valid: false, reason: "missing-configuration" };
  }

  const signature = input.signature;
  if (!signature) {
    return { valid: false, reason: "missing-signature" };
  }

  if (signature.length > 8_192) {
    return { valid: false, reason: "signature-too-large" };
  }

  const parts = signature.split(".");
  if (parts.length !== 3) {
    return { valid: false, reason: "malformed-jwt" };
  }

  const [encodedHeader] = parts;
  const headerBytes = decodeBase64Url(encodedHeader);
  if (!headerBytes) {
    return { valid: false, reason: "malformed-jwt" };
  }

  let header: { alg?: unknown };
  try {
    header = JSON.parse(headerBytes.toString("utf8")) as typeof header;
  } catch {
    return { valid: false, reason: "malformed-jwt" };
  }

  if (header.alg !== "HS256") {
    return { valid: false, reason: "unsupported-algorithm" };
  }

  const verificationErrors: unknown[] = [];
  let payload: JWTPayload | undefined;

  for (const signingKey of [currentKey, nextKey]) {
    try {
      const verified = await jwtVerify(
        signature,
        new TextEncoder().encode(signingKey),
        {
          algorithms: ["HS256"],
          issuer: "Upstash",
          currentDate: new Date(input.nowMs ?? Date.now()),
        }
      );

      payload = verified.payload;
      break;
    } catch (error) {
      verificationErrors.push(error);
    }
  }

  if (!payload) {
    return {
      valid: false,
      reason: mapJwtFailure(verificationErrors),
    };
  }

  if (payload.iss !== "Upstash") {
    return { valid: false, reason: "invalid-issuer" };
  }

  if (typeof payload.exp !== "number" || typeof payload.nbf !== "number"
      || typeof payload.body !== "string") {
    return { valid: false, reason: "missing-required-claims" };
  }

  if (payload.sub !== input.url) {
    return { valid: false, reason: "destination-mismatch" };
  }

  const expectedBodyHash = createHash("sha256")
    .update(input.body, "utf8")
    .digest("base64url")
    .replace(/=+$/, "");

  const actualBodyHash = payload.body.replace(/=+$/, "");
  if (!timingSafeTextEqual(actualBodyHash, expectedBodyHash)) {
    return { valid: false, reason: "body-hash-mismatch" };
  }

  return { valid: true };
}
