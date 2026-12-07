import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export async function DELETE(_: Request, { params }: { params: Promise<{ voiceId: string }> }) {
  const { voiceId } = await params; const voice = db.prepare("SELECT * FROM voices WHERE id=?").get(voiceId) as any;
  if (!voice) return NextResponse.json({ error: "Profil suara tidak ditemukan." }, { status: 404 });
  if (voice.provider === "elevenlabs") {
    if (!process.env.ELEVENLABS_API_KEY) return NextResponse.json({ error: "ELEVENLABS_API_KEY belum dikonfigurasi. Profil tetap tersimpan." }, { status: 503 });
    const r = await fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voice.provider_voice_id)}`, { method: "DELETE", headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY } });
    if (!r.ok) return NextResponse.json({ error: "ElevenLabs gagal menghapus profil; data lokal dipertahankan." }, { status: r.status });
  }
  db.prepare("DELETE FROM voices WHERE id=?").run(voiceId); return NextResponse.json({ deleted: true });
}
