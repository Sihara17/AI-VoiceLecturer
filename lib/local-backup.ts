import JSZip from "jszip";
import { getAllMaterials, getAllRecordings, getAllSettings, getSlides, importLocalRecords, LocalMaterial, LocalRecording, LocalSlide } from "@/lib/local-store";

type BackupManifest = {
  version: 1;
  createdAt: string;
  materials: (Omit<LocalMaterial, "file"> & { filePath?: string })[];
  slides: LocalSlide[];
  recordings: (Omit<LocalRecording, "blob"> & { filePath: string })[];
  settings: { key: string; value: unknown }[];
};

export async function createLocalBackup(): Promise<Blob> {
  const zip = new JSZip(); const materials = await getAllMaterials();
  const [slideGroups, recordings, settings] = await Promise.all([Promise.all(materials.map(item => getSlides(item.id))), getAllRecordings(), getAllSettings()]);
  const manifest: BackupManifest = { version: 1, createdAt: new Date().toISOString(), materials: [], slides: slideGroups.flat(), recordings: [], settings };
  for (const [index, item] of materials.entries()) { const { file, ...metadata } = item; const extension = item.originalName.match(/\.[a-z0-9]{1,8}$/i)?.[0] || ".bin"; const filePath = file ? `materials/source-${index}${extension}` : undefined; if (file && filePath) zip.file(filePath, file); manifest.materials.push({ ...metadata, filePath }); }
  for (const [index, item] of recordings.entries()) { const { blob, ...metadata } = item; const filePath = `recordings/audio-${index}.${item.mimeType.includes("mp4") ? "m4a" : "webm"}`; zip.file(filePath, blob); manifest.recordings.push({ ...metadata, filePath }); }
  zip.file("backup.json", JSON.stringify(manifest)); return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}

export async function restoreLocalBackup(backup: Blob): Promise<{ materials: number; slides: number; recordings: number }> {
  const zip = await JSZip.loadAsync(backup); const entry = zip.file("backup.json"); if (!entry) throw new Error("File cadangan tidak memiliki backup.json.");
  const manifest = JSON.parse(await entry.async("string")) as BackupManifest;
  if (manifest.version !== 1 || !Array.isArray(manifest.materials) || !Array.isArray(manifest.slides) || !Array.isArray(manifest.recordings) || !Array.isArray(manifest.settings)) throw new Error("Versi atau struktur file cadangan tidak didukung.");
  const validPath = (filePath: string | undefined, folder: string) => typeof filePath === "string" && filePath.startsWith(`${folder}/`) && !filePath.includes("\\") && !filePath.split("/").some(part => part === ".." || part === ".");
  const materials: LocalMaterial[] = [];
  for (const item of manifest.materials) { const { filePath, ...metadata } = item; if (filePath && !validPath(filePath, "materials")) throw new Error("Lokasi file materi di cadangan tidak valid."); const file = filePath ? await zip.file(filePath)?.async("blob") : undefined; if (filePath && !file) throw new Error(`File materi ${item.title} tidak lengkap dalam cadangan.`); materials.push({ ...metadata, file }); }
  const recordings: LocalRecording[] = [];
  for (const item of manifest.recordings) { const { filePath, ...metadata } = item; if (!validPath(filePath, "recordings")) throw new Error("Lokasi file rekaman di cadangan tidak valid."); const blob = await zip.file(filePath)?.async("blob"); if (!blob) throw new Error(`File rekaman ${item.name} tidak ditemukan dalam cadangan.`); recordings.push({ ...metadata, blob }); }
  await importLocalRecords({ materials, slides: manifest.slides, recordings, settings: manifest.settings });
  return { materials: materials.length, slides: manifest.slides.length, recordings: recordings.length };
}
