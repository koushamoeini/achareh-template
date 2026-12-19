import { cookies } from "next/headers";
import { previewOrigins } from "../../../shared/preview-origins";

const { backend } = previewOrigins();
const accountCookieNames = ["khaneyar_account", "__Host-khaneyar_account"];

export async function getInitialAuth() {
  const requestCookies = await cookies();
  const sessionCookies = accountCookieNames
    .map((name) => requestCookies.get(name))
    .filter((cookie) => cookie && /^[a-f0-9]{64}$/.test(cookie.value))
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");

  try {
    const response = await fetch(new URL("/api/auth/me", backend), {
      headers: sessionCookies ? { Cookie: sessionCookies } : {},
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(2500),
    });
    if (response.ok) return await response.json();
  } catch {
    // Let the client retry if the account API is temporarily unavailable.
  }
  return undefined;
}
