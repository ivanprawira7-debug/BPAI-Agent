import { finishSheetsConsent } from "@/lib/server/sheets-consent";
import { NextRequest, NextResponse } from "next/server";
import { flowCookie, googleClient } from "@/lib/server/google";
import { cookieOptions, origin, sessionName, signInGoogle } from "@/lib/server/session";

function finish(path: string) {
  const response = NextResponse.redirect(origin + path, 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.cookies.set(flowCookie, "", { ...cookieOptions, path: "/api/auth/callback/google", maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  if (query.get("state")?.startsWith("sheets.")) return finishSheetsConsent(request);
  const flow = request.cookies.get(flowCookie)?.value;
  const state = query.get("state");
  if (!flow || !state) return finish("/login?error=expired");

  try {
    const saved = JSON.parse(flow);
    if (saved?.state !== state || !saved.nonce || !saved.codeVerifier) return finish("/login?error=expired");
    if (query.get("error") === "access_denied") return finish("/login?error=cancelled");
    const code = query.get("code");
    if (!code || query.has("error")) return finish("/login?error=google");

    const google = googleClient();
    const { tokens } = await google.getToken({ code, codeVerifier: saved.codeVerifier });
    if (!tokens.id_token) return finish("/login?error=google");
    const ticket = await google.verifyIdToken({ idToken: tokens.id_token, audience: process.env.GOOGLE_CLIENT_ID!.trim() });
    const claims = ticket.getPayload();
    if (!claims?.sub || !claims.email || claims.email.length > 254 ||
        claims.email_verified !== true || !("nonce" in claims) || claims.nonce !== saved.nonce) {
      return finish("/login?error=unverified");
    }
    const session = await signInGoogle({
      subject: claims.sub,
      email: claims.email.trim().toLowerCase(),
      name: (claims.name?.trim() || claims.email.split("@")[0]).slice(0, 150),
    });
    if (session.destination === "blocked") return finish("/login?error=blocked");
    const response = finish(session.destination);
    response.cookies.set(sessionName, session.token, { ...cookieOptions, expires: session.expires });
    return response;
  } catch (error) {
    // OAuth errors can contain the authorization code and client secret.
    const code = (error as { code?: string })?.code;
    console.error("Google login failed", typeof code === "string" && /^P\d{4}$/.test(code) ? code : "identity");
    return finish(code === "P2002" ? "/login?error=conflict" : "/login?error=failed");
  }
}
