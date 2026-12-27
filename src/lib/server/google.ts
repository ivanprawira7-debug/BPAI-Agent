import "server-only";
import { OAuth2Client } from "google-auth-library";
import { origin } from "./session";

export const flowCookie = "bpai_google_flow";

export function googleClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new Error("Google OAuth belum dikonfigurasi.");
  if (!origin.startsWith("https:") && !["localhost", "127.0.0.1"].includes(new URL(origin).hostname)) {
    throw new Error("Gunakan HTTPS atau localhost.");
  }
  return new OAuth2Client({ clientId, clientSecret, redirectUri: origin + "/api/auth/callback/google" });
}
