# PM-KISAN path driven only by the flip phone's keys (no taps on the screen), in Hindi and Odia.
# Run from the repo root: python3 tests/e2e/pmkisan_flow.py
import asyncio, re, os
from playwright.async_api import async_playwright
URL = 'file://' + os.path.abspath('index.html')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1400, 'height': 1000})
        await ctx.add_init_script(path='tests/e2e/speech-mock.js'); pg = await ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console error: ' + m.text) if m.type == 'error' else None)
        await pg.goto(URL); await pg.wait_for_timeout(1000)
        ok = lambda c, m: print(('PASS ' if c else 'FAIL ') + m)
        async def key(n): await pg.locator(f'.hq-flip [aria-label="{n}"]').click(); await pg.wait_for_timeout(350)
        async def k(d): await key(f'Key {d}')
        sysl = lambda: pg.evaluate("document.querySelector('.hq-callscreen .hq-sys')?.textContent || ''")
        say = lambda: pg.evaluate("Array.from(document.querySelectorAll('.hq-callscreen [data-hq-speech]')).map(n=>n.textContent).join(' ')")
        async def call_in(lang_key):
            for d in '18000004247': await pg.locator(f'.hq-flip [data-phone-key="{d}"]').click()
            await key('Call / answer (green key)'); await pg.wait_for_timeout(4000)
            await k(lang_key); await k('1'); await k('3')
        # Hindi, wrong reference once, then right
        await call_in('1')
        ok('IDENTITY' in await sysl() and 'aakhri 4 ank dabaiye' in await say(), 'menu 3 opens PM-KISAN and asks (in Hindi) for the last 4 digits on the keypad')
        for d in '1111': await k(d)
        await pg.wait_for_timeout(700)
        ok('mel nahi khata' in await say(), 'a wrong reference is refused once, with one more attempt')
        for d in '4821': await k(d)
        await pg.wait_for_timeout(2400)
        s = await say()
        ok('STATUS' in await sysl() and 'bank khata Aadhaar se nahi juda' in s, 'the status and next step are spoken in Hindi (bank seeding)')
        await k('2'); await pg.wait_for_timeout(900)
        ok('REGISTERED' in await sysl() and re.search(r'PK-\d+', await say()) is not None, 'key 2 registers a tracked PM-KISAN case')
        sms = await pg.locator('section, div').filter(has_text='PM-KISAN case PK-').count()
        ok(sms > 0, 'an SMS with the case number and next step reaches the farmer')
        # The newest SMS must be visible in the inbox, not cut off above a scrolled list (6 Dec 2026 bug).
        # A short inbox (CSS var) makes even two SMS overflow, as a long demo does at full height.
        await pg.evaluate("""()=>{const w=document.querySelector('[aria-label="Farmer phone SMS inbox"]'); w.style.minHeight='0'; w.style.maxHeight='230px'; w.style.height='230px';}"""); await pg.wait_for_timeout(300)
        vis = await pg.evaluate("""()=>{const box=document.querySelector('[aria-label="Farmer phone SMS inbox"]'); if(!box) return 'no inbox';
            const bubbles=[...box.querySelectorAll('button')].filter(b=>/PM-KISAN case PK-/.test(b.textContent)); if(!bubbles.length) return 'no bubble';
            const body=bubbles[0].parentElement; body.scrollTop=0; const r=bubbles[0].getBoundingClientRect(), v=body.getBoundingClientRect();
            const cs=getComputedStyle(body); const info=' [bubbles '+body.children.length+', body '+Math.round(v.height)+'/'+body.scrollHeight+', jc '+cs.justifyContent+', wrapH '+Math.round(box.getBoundingClientRect().height)+']';
            return (r.top >= v.top - 1 && r.top < v.bottom ? 'visible' : 'hidden ' + Math.round(r.top) + ' vs ' + Math.round(v.top)) + info;}""")
        ok(vis.startswith('visible'), 'the newest SMS (PM-KISAN case) is visible at the top of the inbox: ' + vis)
        await pg.evaluate("""()=>{const w=document.querySelector('[aria-label="Farmer phone SMS inbox"]'); w.style.minHeight=''; w.style.maxHeight=''; w.style.height='';}""")
        await k('*'); await pg.wait_for_timeout(400)
        ok('MAIN MENU' in await sysl(), '* returns to the main menu')
        await key('End call (red key)'); await pg.wait_for_timeout(500)
        # Odia + stale Tier 2 + name mismatch chosen by the presenter
        await pg.locator('select[aria-label="PM-KISAN status the demo source returns"]').select_option('name')
        await pg.locator('select[aria-label="Source tier"]').select_option('2')
        await call_in('2')
        ok('shesha 4 anka dabantu' in await say(), 'in Odia the identity prompt is Odia')
        for d in '4821': await k(d)
        await pg.wait_for_timeout(2400)
        s = await say()
        ok('naa Aadhaar o PM-KISAN record re alaga' in s and '28 November talika' in s, 'Odia status: name mismatch, with the Tier 2 "confirm first" warning')
        print(('PASS ' if not errs else 'FAIL ') + 'no page errors and no console errors'); print('ERRORS', errs[:5]); await b.close()
asyncio.run(main())
