import { NextResponse } from "next/server";
import { db, id, now } from "@/lib/db";
import { saveBuffer } from "@/lib/storage";
export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!process.env.HEYGEN_API_KEY) return NextResponse.json({ error: "HEYGEN_API_KEY belum dikonfigurasi." }, { status: 503 });
  const { id: videoId } = await params;
  try {
    const r = await fetch(`https://api.heygen.com/v3/videos/${encodeURIComponent(videoId)}`, { headers: { "X-Api-Key": process.env.HEYGEN_API_KEY }, cache: "no-store" });
    const data = await r.json();
    if (!r.ok) return NextResponse.json({ error: data.message || data.error || "Gagal memeriksa video HeyGen." }, { status: r.status });
    const video = data.data || data;
    let localUrl: string | null = null;
    if (video.status === "completed" && video.video_url) {
      const project = db.prepare("SELECT * FROM projects WHERE provider_video_id=?").get(videoId) as any;
      const existing = project && db.prepare("SELECT id FROM assets WHERE project_id=? AND kind='video' AND filename=?").get(project.id, `${videoId}.mp4`) as any;
      if (project && !existing) {
        const media = await fetch(video.video_url);
        if (media.ok) {
          const size = Number(media.headers.get("content-length") || 0);
          if (!size || size <= 500 * 1024 * 1024) {
            const bytes = Buffer.from(await media.arrayBuffer());
            const key = await saveBuffer(bytes, `${videoId}.mp4`); const assetId = id();
            db.prepare("INSERT INTO assets(id,project_id,kind,filename,mime_type,size_bytes,storage_key,created_at) VALUES(?,?,?,?,?,?,?,?)").run(assetId, project.id, "video", `${videoId}.mp4`, "video/mp4", bytes.length, key, now());
            localUrl = `/api/assets/${assetId}`;
          }
        }
      } else if (existing) localUrl = `/api/assets/${existing.id}`;
    }
    const project = db.prepare("SELECT * FROM projects WHERE provider_video_id=?").get(videoId) as any;
    if (project) db.prepare("UPDATE projects SET provider_status=?,status=?,video_url=COALESCE(?,video_url),updated_at=? WHERE id=?").run(video.status, video.status, localUrl || video.video_url, now(), project.id);
    db.prepare("UPDATE jobs SET status=?,error=?,updated_at=? WHERE provider='heygen' AND provider_id=?").run(video.status, video.failure_message || null, now(), videoId);
    return NextResponse.json({ videoId, status: video.status, videoUrl: localUrl || video.video_url || null, thumbnailUrl: video.thumbnail_url || null, failure: video.failure_message || null, duration: video.duration || null });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Status render tidak dapat diperiksa." }, { status: 502 });
  }
}
