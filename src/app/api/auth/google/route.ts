import { NextRequest, NextResponse } from "next/server";
import { CodeChallengeMethod } from "google-auth-library";
import { flowCookie, googleClient } from "@/lib/server/google";
import { cookieOptions, origin, randomToken } from "@/lib/server/session";

export async function GET(request: NextRequest) {
  if (request.nextUrl.origin !== origin) return NextResponse.redirect(origin + "/api/auth/google");
  try {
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
    return NextResponse.redirect(origin + "/login?error=config", 303);
  }
}
