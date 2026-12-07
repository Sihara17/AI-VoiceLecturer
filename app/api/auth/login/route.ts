import { NextResponse } from "next/server";
async function tokenFor(secret: string) {
  const data = new TextEncoder().encode(`ai-voice-lecturer-session:${secret}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
export async function POST(req: Request) {
  const password = process.env.APP_ACCESS_PASSWORD;
  if (!password) return NextResponse.json({ error: "Atur APP_ACCESS_PASSWORD di .env.local terlebih dahulu." }, { status: 503 });
  const { password: supplied } = await req.json().catch(() => ({ password: "" }));
  if (supplied !== password) return NextResponse.json({ error: "Password tidak sesuai." }, { status: 401 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set("avl_access", await tokenFor(password), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return response;
}
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set("avl_access", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 });
  return response;
}
