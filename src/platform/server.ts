// Is HAQSETU's small optional backend (server/server.mjs) running? Only a page served by that server carries
// <meta name="haqsetu-server">; the standalone page (file://) and a static host (GitHub Pages) never call
// /api/*, so no failed request ever reaches the console.
let cached: Promise<boolean> | null = null;
export function serverUp(): Promise<boolean> {
    if (typeof location === 'undefined' || location.protocol === 'file:') return Promise.resolve(false);
    if (typeof document !== 'undefined' && !document.querySelector('meta[name="haqsetu-server"]')) return Promise.resolve(false);
    if (!cached) {
        cached = (async () => {
            try {
                const ctl = new AbortController();
                const t = setTimeout(() => ctl.abort(), 2500);
                const r = await fetch('/api/health', { signal: ctl.signal });
                clearTimeout(t);
                return r.ok;
            } catch {
                return false;
            }
        })();
    }
    return cached;
}
