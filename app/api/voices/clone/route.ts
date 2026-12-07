import { NextResponse } from "next/server";
import { db, id, now } from "@/lib/db";
import { hasExpectedSignature } from "@/lib/storage";
export const runtime = "nodejs";
const audioTypes = ["audio/mpeg","audio/mp3","audio/wav","audio/x-wav","audio/webm","audio/mp4","audio/aac","audio/ogg"];
export async function POST(req: Request) {
  if (!process.env.ELEVENLABS_API_KEY) return NextResponse.json({ error: "ELEVENLABS_API_KEY belum dikonfigurasi di server. Tambahkan di .env.local lalu restart aplikasi." }, { status: 503 });
  try {
    const form = await req.formData(); const name = String(form.get("name") || "").trim(); const file = form.get("file"); const consent = form.get("consent");
    if (!name || !(file instanceof File) || consent !== "true") return NextResponse.json({ error: "Nama, rekaman, dan persetujuan pemilik suara wajib diisi." }, { status: 400 });
    if (!audioTypes.includes(file.type)) return NextResponse.json({ error: "Format rekaman tidak didukung. Gunakan MP3, WAV, M4A, AAC, OGG, atau WebM." }, { status: 415 });
    if (file.size < 16_000 || file.size > 25 * 1024 * 1024) return NextResponse.json({ error: "Sampel harus berukuran lebih dari 16 KB dan maksimal 25 MB." }, { status: 413 });
    if (!hasExpectedSignature(new Uint8Array(await file.slice(0,16).arrayBuffer()),file.type)) return NextResponse.json({error:"Isi rekaman tidak sesuai tipe audio."},{status:415});
    const upstream = new FormData(); upstream.append("name", name); upstream.append("files[]", file, file.name || "voice-sample.mp3"); upstream.append("remove_background_noise", "false");
    const response = await fetch("https://api.elevenlabs.io/v1/voices/add", { method: "POST", headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY }, body: upstream });
    const data = await response.json();
    if (!response.ok) return NextResponse.json({ error: typeof data.detail === "string" ? data.detail : data.detail?.message || "ElevenLabs gagal membuat profil. Periksa format dan kualitas sampel." }, { status: response.status });
    const voiceId = id(); db.prepare("INSERT INTO voices(id,name,provider,provider_voice_id,consent,status,created_at) VALUES(?,?,?,?,?,?,?)").run(voiceId,name,"elevenlabs",data.voice_id,1,data.requires_verification?"verification_required":"ready",now());
    return NextResponse.json({ ...data, id: voiceId, name, status: data.requires_verification ? "verification_required" : "ready" }, { status: 201 });
  } catch { return NextResponse.json({ error: "Tidak dapat memproses sampel suara." }, { status: 400 }); }
}
