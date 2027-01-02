import "server-only";
import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { CodeChallengeMethod } from "google-auth-library";
import { googleClient } from "./google";
import { cookieOptions, origin, randomToken, sessionName } from "./session";
import { connect, fileScope, sheetOwner, verifyOrigin } from "./sheets-account";
import { SheetError } from "./sheets-data";
import { vaultKey } from "./google-vault";

const callback = "/api/auth/callback/google";
const flowName = "bpai_sheets_flow";
const page = "/integrations/sheets";

function sessionBinding(request: NextRequest) {
  return createHash("sha256").update(request.cookies.get(sessionName)?.value ?? "").digest("base64url");
}

function finish(reason?: string) {
  const url = new URL(page, origin);
  if (reason) url.searchParams.set("error", reason);
  else url.searchParams.set("connected", "1");
  const response = NextResponse.redirect(url, 303);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("Pragma", "no-cache");
  response.cookies.set(flowName, "", { ...cookieOptions, path: callback, maxAge: 0 });
  return response;
}

export async function beginSheetsConsent(request: NextRequest) {
  try {
    verifyOrigin(request);
    const owner = await sheetOwner();
    await vaultKey();
    const google = googleClient();
    const { codeVerifier, codeChallenge } = await google.generateCodeVerifierAsync();
    const state = "sheets." + randomToken();
    const nonce = randomToken();
    const url = google.generateAuthUrl({
      scope: ["openid", "email", fileScope], login_hint: owner.googleSubject,
      access_type: "offline", prompt: "consent", state, nonce,
      code_challenge: codeChallenge, code_challenge_method: CodeChallengeMethod.S256,
    });
    const response = NextResponse.redirect(url, 303);
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(flowName, JSON.stringify({
      state, nonce, codeVerifier, session: sessionBinding(request), workspace: String(owner.workspaceId),
    }), { ...cookieOptions, path: callback, maxAge: 600 });
    return response;
  } catch (error) {
    if (error instanceof SheetError) return finish(error.kind);
    if (error instanceof Error && ["Missing vault key", "Invalid vault key", "Invalid local vault"].includes(error.message))
      return finish("vault_key");
    if (error instanceof Error && error.message === "Google OAuth belum dikonfigurasi.")
      return finish("google_credentials");
    return finish("config");
  }
}

export async function finishSheetsConsent(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const flow = request.cookies.get(flowName)?.value;
  if (!flow) return finish("expired");
  try {
    const saved = JSON.parse(flow);
    if (!saved?.nonce || !saved.codeVerifier || saved.state !== query.get("state") ||
        saved.session !== sessionBinding(request)) return finish("expired");
    const owner = await sheetOwner();
    if (saved.workspace !== String(owner.workspaceId)) return finish("expired");
    if (query.get("error") === "access_denied") return finish("cancelled");
    const code = query.get("code");
    if (!code || query.has("error")) return finish("permission");

    const google = googleClient();
    const { tokens } = await google.getToken({ code, codeVerifier: saved.codeVerifier });
    if (!tokens.id_token || !tokens.access_token) return finish("permission");
    const ticket = await google.verifyIdToken({ idToken: tokens.id_token, audience: process.env.GOOGLE_CLIENT_ID!.trim() });
    const claims = ticket.getPayload();
    if (!claims || !("nonce" in claims) || claims.nonce !== saved.nonce ||
        !claims.email_verified || claims.sub !== owner.googleSubject) return finish("account");
    const scopes = (tokens.scope ?? "").split(" ").filter(Boolean);
    if (!scopes.includes(fileScope)) return finish("permission");
    await connect(owner, scopes, tokens.refresh_token);
    return finish();
  } catch (error) {
    return finish(error instanceof SheetError ? error.kind : "failed");
  }
}
