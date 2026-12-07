import { NextRequest, NextResponse } from "next/server";
async function tokenFor(secret: string) {
  const data = new TextEncoder().encode(`ai-voice-lecturer-session:${secret}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
export async function middleware(req: NextRequest) {
  const password = process.env.APP_ACCESS_PASSWORD;
  const host = req.headers.get("host")?.split(":")[0]?.replace(/^\[|\]$/g, "") || "";
  if (["localhost", "127.0.0.1", "::1"].includes(host)) return NextResponse.next();
  if (!password) {
    if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "APP_ACCESS_PASSWORD belum dikonfigurasi untuk akses jaringan." }, { status: 503 });
    return NextResponse.redirect(new URL("/login", req.url));
  }
  const expected = await tokenFor(password);
  if (req.cookies.get("avl_access")?.value === expected) return NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "Akses studio diperlukan." }, { status: 401 });
  return NextResponse.redirect(new URL("/login", req.url));
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|login|api/auth).*)"] };
