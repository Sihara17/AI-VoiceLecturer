import JSZip from "jszip";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { XMLParser } from "fast-xml-parser";
export type ParsedSlide = { position: number; title: string; body: string; notes: string; narration: string };
const list = <T,>(x: T | T[] | undefined): T[] => x === undefined ? [] : Array.isArray(x) ? x : [x];
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });
function paragraphText(p: any) {
  return [...list(p?.["a:r"]), ...list(p?.["a:fld"])].map((r: any) => r?.["a:t"] || "").join("") || list(p?.["a:br"]).map(() => " ").join("");
}
function slideTexts(doc: any) {
  const shapes = list(doc?.["p:sld"]?.["p:cSld"]?.["p:spTree"]?.["p:sp"]);
  return shapes.flatMap((shape: any) => list(shape?.["p:txBody"]?.["a:p"]).map(paragraphText)).map(x => x.trim()).filter(Boolean);
}
function noteTexts(doc: any) {
  const shapes = list(doc?.["p:notes"]?.["p:cSld"]?.["p:spTree"]?.["p:sp"]);
  return shapes.flatMap((shape: any) => {
    const placeholder = shape?.["p:nvSpPr"]?.["p:nvPr"]?.["p:ph"]?.["@_type"];
    if (["sldNum", "dt", "hdr", "ftr", "sldImg"].includes(placeholder)) return [];
    return list(shape?.["p:txBody"]?.["a:p"]).map(paragraphText);
  }).map(x => x.trim()).filter(Boolean).join("\n");
}
export async function parsePptx(data: ArrayBuffer): Promise<ParsedSlide[]> {
  const zip = await JSZip.loadAsync(data);
  const slideFiles = Object.keys(zip.files).filter(p => /^ppt\/slides\/slide\d+\.xml$/.test(p));
  const presentationEntry = zip.file("ppt/presentation.xml"); const presentationRelsEntry = zip.file("ppt/_rels/presentation.xml.rels");
  let slidePaths = slideFiles.sort((a, b) => Number(a.match(/slide(\d+)/)?.[1]) - Number(b.match(/slide(\d+)/)?.[1]));
  if (presentationEntry && presentationRelsEntry) {
    const presentation = parser.parse(await presentationEntry.async("string")); const relations = parser.parse(await presentationRelsEntry.async("string"));
    const relationList = list<{ [key: string]: string }>(relations?.Relationships?.Relationship); const targets = new Map(relationList.map(relation => [relation["@_Id"], path.posix.normalize(path.posix.join("ppt", relation["@_Target"]))]));
    const ordered = list<{ [key: string]: string }>(presentation?.["p:presentation"]?.["p:sldIdLst"]?.["p:sldId"]).map(item => targets.get(item["@_r:id"])).filter((item): item is string => Boolean(item && slideFiles.includes(item)));
    if (ordered.length) slidePaths = ordered;
  }
  const notePaths = Object.keys(zip.files).filter(p => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(p));
  const notesBySlide = new Map<number, string>();
  const notesByPath = new Map<string, string>();
  for (const p of notePaths) {
    const n = Number(p.match(/notesSlide(\d+)/)?.[1]);
    const doc = parser.parse(await zip.file(p)!.async("string"));
    notesBySlide.set(n, noteTexts(doc));
    const relsPath = p.replace("notesSlides/", "notesSlides/_rels/").replace(".xml", ".xml.rels"); const relsFile = zip.file(relsPath);
    if (relsFile) { const rels = parser.parse(await relsFile.async("string")); const slideRelation = list<{ [key: string]: string }>(rels?.Relationships?.Relationship).find(relation => relation["@_Type"]?.endsWith("/slide")); if (slideRelation?.["@_Target"]) notesByPath.set(path.posix.normalize(path.posix.join("ppt/notesSlides", slideRelation["@_Target"])), noteTexts(doc)); }
  }
  const result: ParsedSlide[] = [];
  for (let i = 0; i < slidePaths.length; i++) {
    const p = slidePaths[i]; const n = Number(p.match(/slide(\d+)/)?.[1]); const slideNotes = notesByPath.get(p) || notesBySlide.get(n) || "";
    const doc = parser.parse(await zip.file(p)!.async("string")); const texts = slideTexts(doc);
    result.push({ position: i, title: texts[0] || `Slide ${i + 1}`, body: texts.slice(1).join("\n"), notes: slideNotes, narration: slideNotes || texts.slice(1).join("\n") || texts[0] || "" });
  }
  return result;
}
export async function parsePdf(data: ArrayBuffer): Promise<ParsedSlide[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(process.cwd(), "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs")).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(data), useSystemFonts: true });
  const pdf = await task.promise; const result: ParsedSlide[] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum); const content = await page.getTextContent();
    const lines: string[] = []; let current = ""; let lastY: number | undefined;
    for (const item of content.items as Array<any>) {
      if (!item.str) continue; const y = item.transform?.[5];
      if (lastY !== undefined && y !== undefined && Math.abs(y - lastY) > 3 && current.trim()) { lines.push(current.trim()); current = ""; }
      current += `${item.str}${item.hasEOL ? "\n" : " "}`; lastY = y;
    }
    if (current.trim()) lines.push(current.trim());
    const text = lines.join("\n").replace(/[ \t]+/g, " ").trim();
    result.push({ position: pageNum - 1, title: text.split("\n")[0]?.slice(0, 140) || "", body: text.split("\n").slice(1).join("\n"), notes: "", narration: text, });
    await page.cleanup();
  }
  await task.destroy(); return result;
}
