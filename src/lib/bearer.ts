import "server-only";
import { timingSafeEqual } from "node:crypto";

/**
 * True when the request carries "Authorization: Bearer <secret>" and the secret in
 * `envName` is set and at least `minLength` characters long. Constant-time comparison.
 */
export function bearerAuthorized(request: Request, envName: string, minLength: number) {
  const secret = process.env[envName];
  if (!secret || secret.length < minLength) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
