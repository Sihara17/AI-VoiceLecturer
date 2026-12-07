import { NextResponse } from "next/server";
import { db, id, now } from "@/lib/db";
export const runtime = "nodejs";
export async function GET() {
  const projects = db.prepare(`SELECT p.*, (SELECT COUNT(*) FROM slides s WHERE s.project_id=p.id) AS slide_count FROM projects p ORDER BY updated_at DESC`).all();
  return NextResponse.json({ projects });
}
export async function POST(req: Request) {
  try {
    const body = await req.json(); const projectId = id(); const time = now();
    const name = String(body.name || "Proyek pembelajaran").slice(0, 180); const course = String(body.course || "").slice(0, 120);
    db.prepare(`INSERT INTO projects (id,name,course,kind,status,voice_id,avatar_id,aspect_ratio,script,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(projectId,name,course,body.kind||"video","draft",body.voiceId||null,body.avatarId||null,body.aspectRatio||"16:9",body.script||"",time,time);
    return NextResponse.json({ project: db.prepare("SELECT * FROM projects WHERE id=?").get(projectId) }, { status: 201 });
  } catch { return NextResponse.json({ error: "Tidak dapat menyimpan proyek." }, { status: 400 }); }
}
