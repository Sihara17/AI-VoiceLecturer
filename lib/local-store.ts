export type LocalSlide = { id: string; materialId: string; position: number; title: string; body: string; notes: string; narration: string };
export type LocalMaterial = { id: string; title: string; course: string; originalName: string; mimeType: string; file?: Blob; demo: boolean; createdAt: string; updatedAt: string; lastOpenedAt?: string };
export type LocalRecording = { id: string; materialId: string; slideId: string; name: string; mimeType: string; size: number; blob: Blob; createdAt: string; duration: number };
export type LocalSetting = { key: string; value: unknown };
const DB_NAME = "ai-voice-lecturer-local";
const DB_VERSION = 1;
let connection: Promise<IDBDatabase> | undefined;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("Browser ini tidak menyediakan IndexedDB."));
  if (!connection) connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("materials")) db.createObjectStore("materials", { keyPath: "id" });
      if (!db.objectStoreNames.contains("slides")) { const store = db.createObjectStore("slides", { keyPath: "id" }); store.createIndex("materialId", "materialId", { unique: false }); }
      if (!db.objectStoreNames.contains("recordings")) { const store = db.createObjectStore("recordings", { keyPath: "id" }); store.createIndex("materialId", "materialId", { unique: false }); }
      if (!db.objectStoreNames.contains("settings")) db.createObjectStore("settings", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB tidak dapat dibuka."));
    request.onblocked = () => reject(new Error("Tutup tab AI Voice Lecturer lain untuk memperbarui penyimpanan lokal."));
  });
  return connection;
}
function requestResult<T>(request: IDBRequest<T>) { return new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }); }
async function storeRequest<T>(store: string, mode: IDBTransactionMode, action: (objectStore: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDb(); const tx = db.transaction(store, mode); const result = await requestResult(action(tx.objectStore(store)));
  await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error("Penyimpanan lokal dibatalkan.")); }); return result;
}
export const getAllMaterials = () => storeRequest<LocalMaterial[]>("materials", "readonly", s => s.getAll());
export const putMaterial = (material: LocalMaterial) => storeRequest<IDBValidKey>("materials", "readwrite", s => s.put(material));
export const deleteMaterial = async (id: string) => { const db = await openDb(); const tx = db.transaction(["materials", "slides", "recordings"], "readwrite"); tx.objectStore("materials").delete(id); for (const storeName of ["slides", "recordings"]) { const store = tx.objectStore(storeName); const index = store.index("materialId"); const keys = await requestResult(index.getAllKeys(IDBKeyRange.only(id))); keys.forEach(key => store.delete(key)); } await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); };
export const getSlides = (materialId: string) => storeRequest<LocalSlide[]>("slides", "readonly", s => s.index("materialId").getAll(IDBKeyRange.only(materialId)));
export const putSlides = async (slides: LocalSlide[]) => { if (!slides.length) return; const db = await openDb(); const tx = db.transaction("slides", "readwrite"); slides.forEach(slide => tx.objectStore("slides").put(slide)); await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); };
export const getAllRecordings = () => storeRequest<LocalRecording[]>("recordings", "readonly", s => s.getAll());
export const putRecording = (recording: LocalRecording) => storeRequest<IDBValidKey>("recordings", "readwrite", s => s.put(recording));
export const deleteRecording = (id: string) => storeRequest<undefined>("recordings", "readwrite", s => s.delete(id));
export const getSetting = async <T,>(key: string, fallback: T): Promise<T> => (await storeRequest<LocalSetting | undefined>("settings", "readonly", s => s.get(key)))?.value as T ?? fallback;
export const putSetting = (key: string, value: unknown) => storeRequest<IDBValidKey>("settings", "readwrite", s => s.put({ key, value }));
export async function clearLocalData() { const db = await openDb(); const tx = db.transaction(["materials", "slides", "recordings", "settings"], "readwrite"); for (const name of ["materials", "slides", "recordings", "settings"]) tx.objectStore(name).clear(); await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); }
export async function importLocalRecords(data: { materials: LocalMaterial[]; slides: LocalSlide[]; recordings: LocalRecording[]; settings: LocalSetting[] }) { const db = await openDb(); const tx = db.transaction(["materials", "slides", "recordings", "settings"], "readwrite"); for (const record of data.materials) tx.objectStore("materials").put(record); for (const record of data.slides) tx.objectStore("slides").put(record); for (const record of data.recordings) tx.objectStore("recordings").put(record); for (const record of data.settings) tx.objectStore("settings").put(record); await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); }
export const getAllSettings = () => storeRequest<LocalSetting[]>("settings", "readonly", s => s.getAll());
