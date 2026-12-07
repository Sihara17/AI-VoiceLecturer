import { NextResponse } from "next/server";
import { db, id, now } from "@/lib/db";
import { getFile } from "@/lib/storage";

export const runtime = "nodejs";

async function uploadAudioAsset(bytes: Buffer, filename: string, mime: string) {
  if (bytes.length > 50 * 1024 * 1024) throw new Error("Audio per slide melebihi batas unggah HeyGen 50 MB.");
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(bytes)], { type: mime }), filename);
  const response = await fetch("https://api.heygen.com/v3/assets", {
    method: "POST",
    headers: { "X-Api-Key": process.env.HEYGEN_API_KEY! },
    body: form,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || data.message || "HeyGen gagal menerima file audio.");
  const assetId = data.data?.asset_id || data.asset_id;
  if (typeof assetId !== "string" || !assetId) throw new Error("HeyGen tidak mengembalikan asset_id.");
  return assetId;
}

async function findAvatar(avatarId: string) {
  let token = "";
  for (let page = 0; page < 20; page++) {
    const url = new URL("https://api.heygen.com/v3/avatars/looks");
    url.searchParams.set("limit", "50");
    if (token) url.searchParams.set("token", token);
    const response = await fetch(url, { headers: { "X-Api-Key": process.env.HEYGEN_API_KEY! }, cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || data.message || "Tidak dapat memvalidasi avatar HeyGen.");
    const look = (data.data || []).find((item: any) => item.id === avatarId);
    if (look) return look;
    token = typeof data.next_token === "string" ? data.next_token : "";
    if (!token) break;
  }
  return null;
}

export async function POST(request: Request) {
  if (!process.env.HEYGEN_API_KEY) return NextResponse.json({ error: "HEYGEN_API_KEY belum dikonfigurasi." }, { status: 503 });
  let jobId = "";
  try {
    const body = await request.json();
    const { projectId, avatarId, aspectRatio = "16:9" } = body;
    const suppliedAssetIds: unknown = body.audioAssetIds;
    if (typeof projectId !== "string" || typeof avatarId !== "string" || !projectId || !avatarId) {
      return NextResponse.json({ error: "Pilih proyek dan avatar HeyGen." }, { status: 400 });
    }
    if (!["16:9", "9:16"].includes(aspectRatio)) return NextResponse.json({ error: "Rasio video harus 16:9 atau 9:16." }, { status: 400 });
    const project = db.prepare("SELECT * FROM projects WHERE id=?").get(projectId) as any;
    if (!project) return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });

    const avatar = await findAvatar(avatarId);
    if (!avatar) return NextResponse.json({ error: "Avatar tidak ditemukan di akun HeyGen yang terhubung." }, { status: 404 });

    let audioRows: any[];
    if (Array.isArray(suppliedAssetIds) && suppliedAssetIds.length) {
      if (suppliedAssetIds.length > 50 || suppliedAssetIds.some(item => typeof item !== "string" || !item)) {
        return NextResponse.json({ error: "Pilih antara 1 dan 50 audio slide yang valid." }, { status: 400 });
      }
      audioRows = suppliedAssetIds.map(assetId => db.prepare("SELECT a.*,s.position FROM assets a LEFT JOIN slides s ON s.id=a.slide_id WHERE a.id=? AND a.kind='audio'").get(assetId) as any);
      if (audioRows.some(asset => !asset || asset.project_id !== projectId || !asset.slide_id)) {
        return NextResponse.json({ error: "Setiap audio harus terhubung ke slide dalam proyek yang sama." }, { status: 400 });
      }
      if (new Set(suppliedAssetIds).size !== suppliedAssetIds.length) return NextResponse.json({ error: "Audio slide tidak boleh duplikat." }, { status: 400 });
    } else {
      audioRows = db.prepare("SELECT a.*,s.position FROM slides s JOIN assets a ON a.id=s.audio_asset_id WHERE s.project_id=? AND a.kind='audio' ORDER BY s.position").all(projectId) as any[];
    }
    if (!audioRows.length) return NextResponse.json({ error: "Buat audio ElevenLabs per slide sebelum mengirim presentasi ke HeyGen." }, { status: 400 });
    if (audioRows.length > 50) return NextResponse.json({ error: "HeyGen Studio menerima maksimal 50 scene per render." }, { status: 413 });

    const scenes = [];
    for (const audio of audioRows) {
      let providerAssetId = audio.provider_asset_id;
      if (!providerAssetId) {
        providerAssetId = await uploadAudioAsset(await getFile(audio.storage_key), audio.filename, audio.mime_type);
        db.prepare("UPDATE assets SET provider_asset_id=? WHERE id=?").run(providerAssetId, audio.id);
      }
      scenes.push({
        type: "avatar_video",
        input: { type: "avatar", avatar_id: avatarId, audio_asset_id: providerAssetId },
      });
    }

    jobId = id();
    const time = now();
    db.prepare("INSERT INTO jobs(id,project_id,provider,kind,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)")
      .run(jobId, projectId, "heygen", "video", "submitting", time, time);
    const response = await fetch("https://api.heygen.com/v3/videos", {
      method: "POST",
      headers: { "X-Api-Key": process.env.HEYGEN_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "studio", title: project.name, aspect_ratio: aspectRatio, resolution: "1080p", scenes }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || data.message || "HeyGen menolak render.");
    const videoId = data.data?.video_id || data.video_id;
    if (typeof videoId !== "string" || !videoId) throw new Error("HeyGen tidak mengembalikan video_id.");
    const providerStatus = data.data?.status || "pending";
    db.prepare("UPDATE jobs SET status='processing',provider_id=?,updated_at=? WHERE id=?").run(videoId, now(), jobId);
    db.prepare("UPDATE projects SET provider_video_id=?,provider_status=?,aspect_ratio=?,status='processing',updated_at=? WHERE id=?")
      .run(videoId, providerStatus, aspectRatio, now(), projectId);
    return NextResponse.json({ jobId, videoId, status: providerStatus, sceneCount: scenes.length }, { status: 202 });
  } catch (error) {
    if (jobId) db.prepare("UPDATE jobs SET status='failed',error=?,updated_at=? WHERE id=?")
      .run(error instanceof Error ? error.message : "HeyGen gagal", now(), jobId);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Video tidak dapat dikirim." }, { status: 502 });
  }
}
