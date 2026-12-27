import { NextResponse } from "next/server";
import { cookieOptions, endSession, origin, sessionName } from "@/lib/server/session";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== origin) return new Response(null, { status: 403 });
  await endSession();
  const response = NextResponse.redirect(origin + "/login", 303);
  response.cookies.set(sessionName, "", { ...cookieOptions, maxAge: 0 });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
