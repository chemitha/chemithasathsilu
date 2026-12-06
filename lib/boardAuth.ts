import crypto from "crypto";
import { cookies } from "next/headers";

export const BOARD_COOKIE_NAME = "board_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

// In-memory brute-force protection per IP (protects warm serverless/node instances)
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value).digest();
}

function getSigningSecret(): string | null {
  return (
    process.env.ADMIN_DASHBOARD_KEY_HASH?.trim() ||
    process.env.ADMIN_DASHBOARD_KEY?.trim() ||
    null
  );
}

export function isBoardConfigured(): boolean {
  return Boolean(getSigningSecret());
}

export function checkRateLimit(ip: string): {
  allowed: boolean;
  retryAfterSec?: number;
} {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry) return { allowed: true };

  if (now >= entry.resetAt) {
    failedAttempts.delete(ip);
    return { allowed: true };
  }

  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((entry.resetAt - now) / 1000),
    };
  }

  return { allowed: true };
}

export function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = failedAttempts.get(ip);
  if (!entry || now >= entry.resetAt) {
    failedAttempts.set(ip, { count: 1, resetAt: now + LOCKOUT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearFailedAttempts(ip: string): void {
  failedAttempts.delete(ip);
}

export function verifyDashboardKey(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;

  const expectedHash = process.env.ADMIN_DASHBOARD_KEY_HASH?.trim().toLowerCase();
  if (expectedHash && /^[a-f0-9]{64}$/.test(expectedHash)) {
    const candidateHash = sha256(trimmed).toString("hex");
    return crypto.timingSafeEqual(
      Buffer.from(candidateHash, "utf8"),
      Buffer.from(expectedHash, "utf8")
    );
  }

  const expected = process.env.ADMIN_DASHBOARD_KEY?.trim();
  if (!expected) return false;
  return crypto.timingSafeEqual(sha256(trimmed), sha256(expected));
}

export function createBoardToken(): string | null {
  const secret = getSigningSecret();
  if (!secret) return null;

  const exp = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = `v2.${exp}.${nonce}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function verifyBoardToken(token: string | undefined): boolean {
  const secret = getSigningSecret();
  if (!secret || !token) return false;

  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v2") return false;

  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const payload = `${parts[0]}.${parts[1]}.${parts[2]}`;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");

  const providedSig = parts[3];
  if (providedSig.length !== expectedSig.length) return false;

  return crypto.timingSafeEqual(
    Buffer.from(providedSig, "utf8"),
    Buffer.from(expectedSig, "utf8")
  );
}

export async function isBoardAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(BOARD_COOKIE_NAME)?.value;
  return verifyBoardToken(token);
}
