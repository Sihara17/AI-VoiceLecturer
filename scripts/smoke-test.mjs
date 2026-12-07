import assert from "node:assert/strict";
import JSZip from "jszip";

const base = process.env.BASE_URL || "http://127.0.0.1:3000";
const createdProjects = [];
const check = async (path, init) => {
  const response = await fetch(`${base}${path}`, init);
  return { response, data: response.headers.get("content-type")?.includes("json") ? await response.json() : null };
};
const upload = async (filename, mime, bytes) => {
  const body = new FormData(); body.append("file", new Blob([bytes], { type: mime }), filename);
  return check("/api/presentation", { method: "POST", body });
};
const parse = async (filename, mime, bytes) => {
  const body = new FormData(); body.append("file", new Blob([bytes], { type: mime }), filename);
  return check("/api/presentation/parse", { method: "POST", body });
};
function makePdf(lines) {
  const stream = `BT /F1 12 Tf 50 250 Td ${lines.map((x, i) => `${i ? "0 -20 Td " : ""}(${x}) Tj`).join(" ")} ET\n`;
  const streamData = Buffer.from(stream, "ascii");
  const objects = [
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>"),
    Buffer.from("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    Buffer.from("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>"),
    Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
    Buffer.concat([Buffer.from(`<< /Length ${streamData.length} >>\nstream\n`), streamData, Buffer.from("endstream")]),
  ];
  const chunks = [Buffer.from("%PDF-1.4\n")], offsets = [0]; let length = chunks[0].length;
  objects.forEach((obj, i) => { offsets.push(length); const part = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), obj, Buffer.from("\nendobj\n")]); chunks.push(part); length += part.length; });
  const xref = length; let tail = `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const off of offsets.slice(1)) tail += `${String(off).padStart(10, "0")} 00000 n \n`;
  tail += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  chunks.push(Buffer.from(tail)); return Buffer.concat(chunks);
}
try {
  const homeResponse = await fetch(base);
  assert.equal(homeResponse.status, 200); assert.match(await homeResponse.text(), /AI Voice Lecturer/);
  const { response: statusResponse, data: status } = await check("/api/status");
  assert.equal(statusResponse.status, 200); assert.equal(status.services.database, true);

  let result = await check("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Smoke project", course: "Navigasi", script: "Draft", kind: "video" }) });
  assert.equal(result.response.status, 201); const projectId = result.data.project.id; createdProjects.push(projectId);
  result = await check(`/api/projects/${projectId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ script: "Persisted script" }) });
  assert.equal(result.response.status, 200); assert.equal(result.data.project.script, "Persisted script");
  result = await check(`/api/projects/${projectId}`); assert.equal(result.data.project.script, "Persisted script");

  const zip = new JSZip();
  zip.file("ppt/slides/slide1.xml", `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Safety at Sea</a:t></a:r></a:p><a:p><a:r><a:t>Watchkeeping</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`);
  zip.file("ppt/slides/slide2.xml", `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Navigation Planning</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`);
  zip.file("ppt/presentation.xml", `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst><p:sldId id="2" r:id="rId2"/><p:sldId id="1" r:id="rId1"/></p:sldIdLst></p:presentation>`);
  zip.file("ppt/_rels/presentation.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/></Relationships>`);
  zip.file("ppt/notesSlides/notesSlide1.xml", `<p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Lookout duties under COLREG.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:notes>`);
  result = await upload("smoke.pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation", await zip.generateAsync({ type: "uint8array" }));
  assert.equal(result.response.status, 201); createdProjects.push(result.data.project.id); assert.equal(result.data.slides.length, 2); assert.equal(result.data.slides[0].title, "Navigation Planning"); assert.equal(result.data.slides[1].title, "Safety at Sea"); assert.match(result.data.slides[1].speaker_notes, /Lookout duties/);
  result = await parse("local-smoke.pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation", await zip.generateAsync({ type: "uint8array" }));
  assert.equal(result.response.status, 200); assert.deepEqual(result.data.slides.map(slide => slide.title), ["Navigation Planning", "Safety at Sea"]); assert.match(result.data.slides[1].notes, /Lookout duties/);

  result = await upload("smoke.pdf", "application/pdf", makePdf(["Maritime Safety", "Bridge watch procedures"]));
  assert.equal(result.response.status, 201); createdProjects.push(result.data.project.id); assert.equal(result.data.needsOcr, false); assert.match(result.data.slides[0].body, /Bridge watch/);
  result = await parse("local-smoke.pdf", "application/pdf", makePdf(["Maritime Safety", "Bridge watch procedures"]));
  assert.equal(result.response.status, 200); assert.equal(result.data.needsOcr, false); assert.match(result.data.slides[0].body, /Bridge watch/);
  result = await upload("scan.pdf", "application/pdf", makePdf([]));
  assert.equal(result.response.status, 201); createdProjects.push(result.data.project.id); assert.equal(result.data.needsOcr, true);
  result = await parse("local-scan.pdf", "application/pdf", makePdf([]));
  assert.equal(result.response.status, 200); assert.equal(result.data.needsOcr, true);
  result = await parse("invalid.pdf", "application/pdf", Buffer.from("not a pdf")); assert.equal(result.response.status, 415);

  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==", "base64");
  const assetForm = new FormData(); assetForm.append("kind", "image"); assetForm.append("projectId", projectId); assetForm.append("file", new Blob([png], { type: "image/png" }), "smoke.png");
  result = await check("/api/assets", { method: "POST", body: assetForm }); assert.equal(result.response.status, 201);
  const assetId = result.data.asset.id; const downloaded = Buffer.from(await (await fetch(`${base}/api/assets/${assetId}`)).arrayBuffer()); assert.deepEqual(downloaded, png);
  const badForm = new FormData(); badForm.append("kind", "image"); badForm.append("file", new Blob(["not an image"], { type: "image/png" }), "bad.png");
  result = await check("/api/assets", { method: "POST", body: badForm }); assert.equal(result.response.status, 415);
  result = await check(`/api/assets/${assetId}`, { method: "DELETE" }); assert.equal(result.response.status, 200);

  if (!status.services.openai) { result = await check("/api/script", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: "Naskah uji" }) }); assert.equal(result.response.status, 503); }
  if (!status.services.elevenlabs) {
    result = await check("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ voiceId: "", text: "narasi" }) }); assert.equal(result.response.status, 503);
    result = await check("/api/voices/clone", { method: "POST", body: new FormData() }); assert.equal(result.response.status, 503);
  }
  if (!status.services.heygen) { result = await check("/api/heygen/avatars"); assert.equal(result.response.status, 503); result = await check("/api/heygen/videos", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); assert.equal(result.response.status, 503); }
  console.log("Smoke tests passed: SQLite CRUD, PPTX + notes import and slide parse route, text PDF parse, scanned PDF OCR warning, asset upload/download/signature validation, and configured-provider status handling.");
} finally {
  for (const id of createdProjects) await fetch(`${base}/api/projects/${id}`, { method: "DELETE" }).catch(() => {});
}
