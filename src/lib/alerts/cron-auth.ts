import { timingSafeEqual } from "node:crypto";

/**
 * Accept only an explicitly formatted Bearer token. Compare bytes in constant
 * time after the required equal-length check for timingSafeEqual.
 */
export function isValidCronAuthorization(
  authorization: string | null,
  secret: string | undefined
): boolean {
  if (!secret || !authorization) return false;

  const match = /^Bearer ([^\s]+)$/i.exec(authorization);
  const supplied = match?.[1];
  if (!supplied) return false;

  const expectedBytes = Buffer.from(secret, "utf8");
  const suppliedBytes = Buffer.from(supplied, "utf8");
  if (expectedBytes.length !== suppliedBytes.length) return false;

  return timingSafeEqual(suppliedBytes, expectedBytes);
}
