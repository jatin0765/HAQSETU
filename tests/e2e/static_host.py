# Static-host check: serve this folder the way GitHub Pages does (plain HTTP, no backend) and confirm that
# the root URL opens the app, a full report journey works, and no request fails and nothing reaches the console.
import asyncio, os, re, socket, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.async_api import async_playwright

ROOT = os.getcwd()

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

def start_server():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
    httpd = ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port

async def main():
    httpd, port = start_server()
    base = f'http://127.0.0.1:{port}'
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1400, 'height': 1000})
        await ctx.add_init_script(path=os.path.join(ROOT, 'tests/e2e/speech-mock.js'))
        pg = await ctx.new_page(); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('response', lambda r: bad.append(f'{r.status} {r.url}') if r.status >= 400 else None)
        pg.on('requestfailed', lambda r: bad.append(f'failed {r.url}'))

        await pg.goto(base + '/'); await pg.wait_for_timeout(1500)
        print(('PASS ' if pg.url.rstrip('/').endswith(str(port)) and await pg.locator('.hq-flip').count() > 0 else 'FAIL ') + f'root URL serves the app directly ({pg.url})')

        async def key(n): await pg.locator(f'.hq-flip [aria-label="{n}"]').click(); await pg.wait_for_timeout(80)
        async def pick(rx): await pg.locator('.hq-phone button', has_text=re.compile(rx)).first.click(); await pg.wait_for_timeout(400)
        for d in '18000004247': await key(f'Key {d}')
        await key('Call / answer (green key)')
        await pg.wait_for_function("() => /Hindi/i.test(document.querySelector('.hq-callscreen')?.innerText || '')", timeout=15000)
        await pick(r'^1\s*Hindi'); await pick(r'^1\s*(Yes|Haan)'); await pick(r'^1\s*Report crop loss')
        await pick(r'^2\s*Hail'); await pick(r'^2\s*Yesterday'); await pick(r'^1\s*Plot 1'); await pick('Open case now')
        screen = await pg.inner_text('.hq-phone')
        print(('PASS ' if re.search(r'NAHI|NOT filed|darj', screen, re.I) else 'FAIL ') + 'case opens with the insurance report NOT filed')
        # the farmer agrees to share the dossier (scope B), so the officer may see the case
        await pick('Next: sharing'); await pick(r'^1')

        # officer dashboard (its weather column is where a backend would be asked)
        await pg.get_by_role('button', name='CSC & Officer').click(); await pg.wait_for_timeout(400)
        await pg.get_by_role('button', name=re.compile('Officer dashboard')).first.click(); await pg.wait_for_timeout(400)
        await pg.locator('main input[type=password]').fill('haqsetu'); await pg.get_by_role('button', name='Continue').click(); await pg.wait_for_timeout(300)
        code = re.search(r'\b(\d{6})\b', await pg.inner_text('main')).group(1)
        await pg.locator('main input').last.fill(code); await pg.get_by_role('button', name=re.compile('Verify')).click(); await pg.wait_for_timeout(2000)
        print(('PASS ' if 'HQ-1001' in await pg.inner_text('main') else 'FAIL ') + 'officer dashboard shows the new case')
        print(('PASS ' if not bad else 'FAIL ') + f'no failed or 4xx/5xx requests on a static host {bad[:3]}')
        print(('PASS ' if not errs else 'FAIL ') + 'no page errors and no console errors'); print('ERRORS', errs[:5])
        await b.close()
    httpd.shutdown()

asyncio.run(main())
