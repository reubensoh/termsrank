import { NextResponse, type NextRequest } from "next/server";
import { stopByToken } from "@/lib/stop-emails";
import { serverClient } from "@/lib/supabase/server";

// A mail app's own stop button (List-Unsubscribe-Post, RFC 8058) posts here. It answers the same whatever happened,
// so the address tells no one whether a token is real.
export async function POST(request: NextRequest) {
  await stopByToken(serverClient(), request.nextUrl.searchParams.get("t"));
  return new NextResponse(null, { status: 200 });
}

// Opened in a browser: the stop page, which asks before it changes anything.
export async function GET(request: NextRequest) {
  const t = request.nextUrl.searchParams.get("t") ?? "";
  return NextResponse.redirect(new URL(`/email/stop?t=${encodeURIComponent(t)}`, request.nextUrl.origin));
}
