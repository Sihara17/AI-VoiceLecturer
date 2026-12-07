import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { createLocalBackup, restoreLocalBackup } from "../lib/local-backup";
import { clearLocalData, deleteMaterial, getAllMaterials, getAllRecordings, getSlides, getSetting, putMaterial, putRecording, putSetting, putSlides } from "../lib/local-store";

const materialId = "test-ukc";
const source = new Blob(["original pptx bytes"], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
const material = { id: materialId, title: "UKC test", course: "Navigasi", originalName: "ukc.pptx", mimeType: source.type, file: source, demo: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
const slides = [
  { id: "slide-b", materialId, position: 1, title: "Slide B", body: "Isi", notes: "Catatan", narration: "Naskah dua" },
  { id: "slide-a", materialId, position: 0, title: "Slide A", body: "Awal", notes: "", narration: "Pembukaan" },
];
async function main() {
try {
  await putMaterial(material); await putSlides(slides);
  const saved = await getAllMaterials(); assert.equal(saved.length, 1); assert.deepEqual(await saved[0].file?.text(), "original pptx bytes");
  const reloaded = await getSlides(materialId); reloaded.sort((a, b) => a.position - b.position); assert.deepEqual(reloaded.map(item => item.title), ["Slide A", "Slide B"]);
  reloaded[0].narration = "Naskah yang diedit"; await putSlides([reloaded[0]]); assert.equal((await getSlides(materialId)).find(item => item.position === 0)?.narration, "Naskah yang diedit");
  const recordingBlob = new Blob([new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3])], { type: "audio/webm" });
  await putRecording({ id: "recording-a", materialId, slideId: "slide-a", name: "Penjelasan UKC", mimeType: recordingBlob.type, size: recordingBlob.size, blob: recordingBlob, createdAt: new Date().toISOString(), duration: 8 });
  await putSetting("ttsSpeed", 1.1); assert.equal(await getSetting("ttsSpeed", 1), 1.1);
  const backup = await createLocalBackup(); await clearLocalData(); assert.equal((await getAllMaterials()).length, 0);
  const restored = await restoreLocalBackup(backup); assert.deepEqual(restored, { materials: 1, slides: 2, recordings: 1 });
  const afterRestore = await getAllMaterials(); assert.deepEqual(await afterRestore[0].file?.text(), "original pptx bytes");
  assert.equal((await getSlides(materialId)).find(item => item.position === 0)?.narration, "Naskah yang diedit");
  const restoredRecording = (await getAllRecordings())[0]; assert.equal(restoredRecording.name, "Penjelasan UKC"); assert.equal(await restoredRecording.blob.text(), await recordingBlob.text());
  assert.equal(await getSetting("ttsSpeed", 1), 1.1);
  await deleteMaterial(materialId); assert.equal((await getAllMaterials()).length, 0); assert.equal((await getSlides(materialId)).length, 0); assert.equal((await getAllRecordings()).length, 0);
  await clearLocalData(); console.log("IndexedDB smoke tests passed: document Blob, slide order, edited script, recording Blob, settings, ZIP backup restore, and cascading delete.");
} catch (error) { await clearLocalData(); throw error; }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
