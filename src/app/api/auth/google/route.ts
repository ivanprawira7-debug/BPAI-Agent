import { NextRequest, NextResponse } from "next/server";
import { CodeChallengeMethod } from "google-auth-library";
import { flowCookie, googleClient } from "@/lib/server/google";
import { cookieOptions, currentOwner, origin, randomToken } from "@/lib/server/session";

export async function GET(request: NextRequest) {
  // Di balik reverse proxy, nextUrl.origin dapat berisi alamat HTTP internal.
  // Host request tetap menunjukkan domain publik yang dipakai browser.
  if (request.headers.get("host") !== new URL(origin).host)
    return NextResponse.redirect(origin + "/api/auth/google");
  try {
    const owner = await currentOwner();
    if (owner) {
      const response = NextResponse.redirect(origin + (owner.workspace ? "/dashboard" : "/onboarding/business"), 303);
      response.headers.set("Cache-Control", "no-store");
      return response;
    }
    const google = googleClient();
    const { codeVerifier, codeChallenge } = await google.generateCodeVerifierAsync();
    const state = randomToken();
    const nonce = randomToken();
    const url = google.generateAuthUrl({
      scope: ["openid", "email", "profile"],
      state, nonce, prompt: "select_account",
      code_challenge: codeChallenge, code_challenge_method: CodeChallengeMethod.S256,
    });
    const response = NextResponse.redirect(url, 303);
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(flowCookie, JSON.stringify({ state, nonce, codeVerifier }), {
      ...cookieOptions, path: "/api/auth/callback/google", maxAge: 600,
    });
    return response;
  } catch {
    return NextResponse.redirect(origin + "/?error=config", 303);
  }
}
