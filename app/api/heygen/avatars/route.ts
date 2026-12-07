import { NextResponse } from "next/server";

export async function GET() {
  if (!process.env.HEYGEN_API_KEY) return NextResponse.json({ error: "HEYGEN_API_KEY belum dikonfigurasi." }, { status: 503 });
  try {
    const avatars: unknown[] = [];
    let token = "";
    for (let page = 0; page < 20; page++) {
      const url = new URL("https://api.heygen.com/v3/avatars/looks");
      url.searchParams.set("limit", "50");
      if (token) url.searchParams.set("token", token);
      const response = await fetch(url, { headers: { "X-Api-Key": process.env.HEYGEN_API_KEY }, cache: "no-store" });
      const data = await response.json();
      if (!response.ok) return NextResponse.json({ error: data.error?.message || data.message || "Gagal memuat avatar HeyGen." }, { status: response.status });
      avatars.push(...(Array.isArray(data.data) ? data.data : []));
      token = typeof data.next_token === "string" ? data.next_token : "";
      if (!token) break;
    }
    return NextResponse.json({ avatars });
  } catch {
    return NextResponse.json({ error: "Tidak dapat menghubungi HeyGen." }, { status: 502 });
  }
}
