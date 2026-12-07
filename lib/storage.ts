import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
const root = path.resolve(process.env.FILE_STORAGE_DIR || path.join(process.cwd(), ".data", "files"));
export async function saveFile(file: File, key?: string) {
  const storageKey = key || `${crypto.randomUUID()}${path.extname(file.name).toLowerCase()}`;
  if (!/^[\w.-]+$/.test(storageKey)) throw new Error("Storage key tidak valid");
  await fs.mkdir(root, { recursive: true });
  await fs.writeFile(path.join(root, storageKey), Buffer.from(await file.arrayBuffer()), { flag: "wx" });
  return storageKey;
}
export async function saveBuffer(data: Buffer, filename: string) {
  const storageKey = `${crypto.randomUUID()}${path.extname(filename).toLowerCase()}`;
  await fs.mkdir(root, { recursive: true });
  await fs.writeFile(path.join(root, storageKey), data, { flag: "wx" });
  return storageKey;
}
export function getFile(key: string) {
  if (!/^[\w.-]+$/.test(key)) throw new Error("Storage key tidak valid");
  return fs.readFile(path.join(root, key));
}
export function deleteFile(key: string) {
  if (!/^[\w.-]+$/.test(key)) throw new Error("Storage key tidak valid");
  return fs.rm(path.join(root, key), { force: true });
}
export function hasExpectedSignature(bytes: Uint8Array, mime: string) {
  const ascii = (start: number, end: number) => Buffer.from(bytes.slice(start, end)).toString("ascii");
  const hex = (start: number, end: number) => Buffer.from(bytes.slice(start, end)).toString("hex").toLowerCase();
  if (mime === "application/pdf") return ascii(0, 5) === "%PDF-";
  if (mime === "application/vnd.openxmlformats-officedocument.presentationml.presentation") return hex(0, 2) === "504b";
  if (mime === "image/jpeg") return hex(0, 3) === "ffd8ff";
  if (mime === "image/png") return hex(0, 8) === "89504e470d0a1a0a";
  if (mime === "image/webp") return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
  if (mime === "audio/wav" || mime === "audio/x-wav") return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE";
  if (mime === "audio/webm" || mime === "video/webm") return hex(0, 4) === "1a45dfa3";
  if (mime === "audio/ogg") return ascii(0, 4) === "OggS";
  if (["audio/mp4", "video/mp4", "video/quicktime"].includes(mime)) return ascii(4, 8) === "ftyp";
  if (mime === "audio/mpeg" || mime === "audio/mp3") return ascii(0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (mime === "audio/aac") return bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0;
  return false;
}
