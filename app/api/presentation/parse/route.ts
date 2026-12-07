import { NextResponse } from "next/server";
import { parsePdf, parsePptx } from "@/lib/presentation";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const form = await request.formData(); const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Pilih file PPTX atau PDF." }, { status: 400 });
    const isPptx = file.name.toLowerCase().endsWith(".pptx"); const isPdf = file.name.toLowerCase().endsWith(".pdf");
    if (!isPptx && !isPdf) return NextResponse.json({ error: "Format yang didukung hanya PPTX dan PDF." }, { status: 415 });
    if (file.size > 60 * 1024 * 1024) return NextResponse.json({ error: "Ukuran maksimum dokumen adalah 60 MB." }, { status: 413 });
    const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const valid = isPdf ? Buffer.from(bytes).toString("ascii", 0, 5) === "%PDF-" : bytes[0] === 0x50 && bytes[1] === 0x4b;
    if (!valid) return NextResponse.json({ error: "Signature file tidak sesuai dengan format yang dipilih." }, { status: 415 });
    const slides = isPptx ? await parsePptx(await file.arrayBuffer()) : await parsePdf(await file.arrayBuffer());
    if (!slides.length) return NextResponse.json({ error: "Tidak ditemukan slide atau halaman untuk dibaca." }, { status: 422 });
    return NextResponse.json({ slides, needsOcr: isPdf && slides.every(slide => !slide.title && !slide.body && !slide.narration), source: isPptx ? "PPTX" : "PDF" });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? `Dokumen tidak dapat diproses: ${error.message}` : "Dokumen tidak dapat diproses." }, { status: 422 });
  }
}
