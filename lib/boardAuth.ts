import crypto from "crypto";
import { cookies } from "next/headers";

export const BOARD_COOKIE_NAME = "board_session";

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value).digest();
}

export function isBoardConfigured(): boolean {
  return Boolean(process.env.ADMIN_DASHBOARD_KEY?.trim());
}

export function verifyDashboardKey(candidate: string): boolean {
  const expected = process.env.ADMIN_DASHBOARD_KEY?.trim();
  if (!expected || !candidate) return false;
  return crypto.timingSafeEqual(sha256(candidate.trim()), sha256(expected));
}

export function createBoardToken(): string | null {
  const secret = process.env.ADMIN_DASHBOARD_KEY?.trim();
  if (!secret) return null;
  const payload = "board-admin-v1";
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function verifyBoardToken(token: string | undefined): boolean {
  const expected = createBoardToken();
  if (!expected || !token) return false;
  return crypto.timingSafeEqual(sha256(token), sha256(expected));
}

export async function isBoardAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(BOARD_COOKIE_NAME)?.value;
  return verifyBoardToken(token);
}
