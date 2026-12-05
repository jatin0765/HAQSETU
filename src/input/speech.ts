// One "say this" entry point for the call: each part plays the recorded human clip if the voice pack has one,
// otherwise the speech engine speaks it. Parts keep a read-back ("Theek hai, ole.") separate from the prompt
// so each can come from a recording.
import { speak, stopSpeaking } from './tts';
import { playClip, stopClip, hasClip } from './voicePack';

let seq = 0;
export let lastSource: 'clip' | 'tts' | 'mixed' | null = null;

export function stopAllSpeech() { seq++; stopClip(); stopSpeaking(); }

export async function speakParts(parts: string[], lang: 'hi' | 'or'): Promise<'done' | 'cancelled'> {
    const mine = ++seq;
    const list = parts.map((x) => x.trim()).filter(Boolean);
    const used = new Set<'clip' | 'tts'>();
    for (const part of list) {
        if (mine !== seq) return 'cancelled';
        if (lang === 'hi' && hasClip(part)) {
            used.add('clip');
            const r = await playClip(part);
            if (r === 'cancelled' || mine !== seq) return 'cancelled';
            if (r === 'done') continue;
        }
        used.add('tts');
        const r = await speak(part, lang);
        if (r === 'cancelled' || mine !== seq) return 'cancelled';
    }
    lastSource = used.size === 2 ? 'mixed' : used.has('clip') ? 'clip' : used.has('tts') ? 'tts' : null;
    return 'done';
}
