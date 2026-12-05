// Voice pack: recorded HUMAN audio for the fixed IVR lines. When a line has a clip, the call plays it
// (natural voice, no synthesis delay); otherwise the speech engine speaks it. Clips live in this browser's
// IndexedDB, can be exported/imported as one JSON file, and are never uploaded anywhere by HAQSETU.
import { cleanForSpeech } from './tts';

const DB = 'haqsetu-voicepack';
const STORE = 'clips';
const urls = new Map<string, string>();
let loaded: Promise<void> | null = null;
export const VOICEPACK_CHANGED = 'haqsetu:voicepack-changed';

export function clipKey(text: string): string {
    return cleanForSpeech(text).toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await open();
    return new Promise((resolve, reject) => {
        const r = fn(db.transaction(STORE, mode).objectStore(STORE));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
    });
}

export function loadVoicePack(): Promise<void> {
    if (loaded) return loaded;
    loaded = (async () => {
        try {
            const db = await open();
            await new Promise<void>((resolve) => {
                const req = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
                req.onsuccess = () => {
                    const c = req.result;
                    if (!c) return resolve();
                    urls.set(String(c.key), URL.createObjectURL(c.value as Blob));
                    c.continue();
                };
                req.onerror = () => resolve();
            });
        } catch { /* no IndexedDB: the speech engine is used for everything */ }
    })();
    return loaded;
}

export function hasClip(text: string): boolean { return urls.has(clipKey(text)); }
export function clipCount(): number { return urls.size; }

export async function saveClip(text: string, blob: Blob): Promise<void> {
    const k = clipKey(text);
    await tx('readwrite', (s) => s.put(blob, k));
    const old = urls.get(k); if (old) URL.revokeObjectURL(old);
    urls.set(k, URL.createObjectURL(blob));
    window.dispatchEvent(new Event(VOICEPACK_CHANGED));
}

export async function deleteClip(text: string): Promise<void> {
    const k = clipKey(text);
    await tx('readwrite', (s) => s.delete(k));
    const old = urls.get(k); if (old) URL.revokeObjectURL(old);
    urls.delete(k);
    window.dispatchEvent(new Event(VOICEPACK_CHANGED));
}

let current: HTMLAudioElement | null = null;
export function stopClip() { if (current) { current.pause(); current = null; } }

/** Plays the recorded clip for this line. 'missing' = no clip, the caller should synthesise instead. */
export function playClip(text: string): Promise<'done' | 'cancelled' | 'missing'> {
    const url = urls.get(clipKey(text));
    if (!url) return Promise.resolve('missing');
    stopClip();
    const a = new Audio(url);
    current = a;
    return new Promise((resolve) => {
        a.onended = () => { if (current === a) current = null; resolve('done'); };
        a.onpause = () => { if (!a.ended) resolve('cancelled'); };
        a.onerror = () => resolve('missing');
        void a.play().catch(() => resolve('missing'));
    });
}

const toB64 = (b: Blob) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(b); });

function dataUrlToBlob(dataUrl: string): Blob {
    const [head, b64] = dataUrl.split(',');
    const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'audio/webm';
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
}

export async function exportPack(): Promise<string> {
    const db = await open();
    const entries: [string, Blob][] = await new Promise((resolve) => {
        const acc: [string, Blob][] = [];
        const req = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
        req.onsuccess = () => { const c = req.result; if (!c) return resolve(acc); acc.push([String(c.key), c.value as Blob]); c.continue(); };
        req.onerror = () => resolve(acc);
    });
    const clips: Record<string, string> = {};
    for (const [k, b] of entries) clips[k] = await toB64(b);
    return JSON.stringify({ format: 'haqsetu-voicepack-v1', clips });
}

export async function importPack(json: string): Promise<number> {
    const data = JSON.parse(json);
    if (data?.format !== 'haqsetu-voicepack-v1') throw new Error('Not a HAQSETU voice pack file');
    let n = 0;
    for (const [k, dataUrl] of Object.entries<string>(data.clips)) {
        const blob = dataUrlToBlob(dataUrl);
        await tx('readwrite', (s) => s.put(blob, k));
        const old = urls.get(k); if (old) URL.revokeObjectURL(old);
        urls.set(k, URL.createObjectURL(blob));
        n++;
    }
    window.dispatchEvent(new Event(VOICEPACK_CHANGED));
    return n;
}

if (typeof indexedDB !== 'undefined') void loadVoicePack();
