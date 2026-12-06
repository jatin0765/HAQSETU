# Phase 2: speech confidence routing (thresholds are PROVISIONAL until measured: high 0.85, low 0.5).
#  high   -> accepted and read back, no extra confirm
#  medium -> read back + "Sahi hai to 1, badalna ho to *"; "1" accepts, "*" asks again
#  low x2 -> the call moves to the numbered keypad
#  per-answer metadata is saved on the case and shown to the officer.
# Run from the repo root: python3 tests/e2e/confidence_flow.py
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
        scr = lambda: pg.evaluate("document.querySelector('.hq-callscreen .hq-sys')?.textContent || ''")
        async def key(n): await pg.locator(f'.hq-flip [aria-label="{n}"]').click(); await pg.wait_for_timeout(350)
        async def say(text, conf, wait=1300):
            r = await pg.evaluate(f"window.__say({text!r},{{interim:[],finalDelay:500,confidence:{conf}}})"); await pg.wait_for_timeout(wait); return r
        for d in '18000004247': await pg.locator(f'.hq-flip [data-phone-key="{d}"]').click()
        await key('Call / answer (green key)'); await pg.wait_for_timeout(4300)
        # high confidence -> no confirm
        r = await say('hindi', 0.95)
        ok('CONSENT' in (await scr()).upper(), f'high confidence (0.95) "hindi" is accepted at once, no confirm ({r})')
        await pg.wait_for_timeout(900)
        await say('haan', 0.95)
        await say('ek', 0.95)
        ok('WHAT HAPPENED' in (await scr()).upper(), 'consent and menu 1 by voice -> cause question')
        # medium confidence -> confirm; * asks again
        n0 = len(await pg.evaluate('window.__spoken'))
        r = await say('ole', 0.7)
        sp = ' '.join((await pg.evaluate('window.__spoken.map(s=>s.text)'))[n0:])
        ok('WHAT HAPPENED' in (await scr()).upper() and ('दबाइए' in sp or 'star' in sp.lower()) , f'medium confidence (0.70) "ole": read back + "press 1 if right, * to change", still on the cause question ({r})')
        await pg.locator('.hq-flip [data-phone-key="*"]').click(); await pg.wait_for_timeout(1200)
        ok('WHAT HAPPENED' in (await scr()).upper(), '"*" at the confirm prompt asks the cause question again')
        # medium again, then "1" accepts
        await say('ole', 0.7)
        await pg.locator('.hq-flip [data-phone-key="1"]').click(); await pg.wait_for_timeout(1200)
        s = await scr()
        ok('WHEN' in s.upper() or 'KAB' in s.upper(), f'"1" at the confirm prompt accepts "ole" and moves on -> {s}')
        # low confidence twice -> keypad
        await say('kal', 0.3); await pg.wait_for_timeout(1200)
        await say('kal', 0.3); await pg.wait_for_timeout(800)
        hud = await pg.locator('section[aria-label="Voice and input"]').inner_text()
        mic = await pg.locator('.hq-rail button').first.get_attribute('aria-pressed')
        ok('use the phone keys' in hud and ('WHEN' in (await scr()).upper() or 'KAB' in (await scr()).upper()), 'two low-confidence answers (0.30) -> nothing guessed, the call moves to the keypad')
        # finish by keypad, open the case
        for d in ['2', '1']: await pg.locator(f'.hq-flip [data-phone-key="{d}"]').click(); await pg.wait_for_timeout(500)
        await key('OK'); await pg.wait_for_timeout(1300)
        cs = await pg.evaluate("Object.keys(localStorage).filter(k=>k.includes('haqsetu-cases-v')).map(k=>JSON.parse(JSON.parse(localStorage.getItem(k)).value)).filter(c=>c.farmerMaskedPhone==='****3210')")
        meta = cs[0].get('answersMeta', []) if cs else []
        voice = [m for m in meta if m['source'] == 'voice']
        ok(len(meta) >= 5 and any(m['source'] == 'key' for m in meta) and any(abs((m.get('confidence') or 0) - 0.7) < 1e-6 and m['confirmed'] for m in voice) and any((m.get('confidence') or 0) >= 0.95 and not m['confirmed'] for m in voice), f'answersMeta saved on the case: {[(m["question"][:18], m["source"], m.get("confidence"), m["confirmed"]) for m in meta]}')
        # The farmer agrees to share the dossier (scope B): without it the officer desk hides the case (review fix R8).
        await pg.locator('.hq-phone button', has_text=re.compile('Next: sharing')).first.click(); await pg.wait_for_timeout(600)
        await pg.locator('.hq-flip [data-phone-key="1"]').click(); await pg.wait_for_timeout(900)
        await key('End call (red key)'); await pg.wait_for_timeout(300)
        # officer sees source + confidence per answer
        await pg.get_by_role('button', name='CSC & Officer').click(); await pg.wait_for_timeout(300)
        await pg.get_by_role('button', name=re.compile('Officer dashboard')).first.click(); await pg.wait_for_timeout(500)
        body = await pg.inner_text('main')
        if await pg.locator('input[type=password]').count():
            await pg.locator('input[type=password]').fill('haqsetu'); await pg.get_by_role('button', name='Continue').click(); await pg.wait_for_timeout(500)
            code = re.search(r'\b(\d{6})\b', await pg.inner_text('main'))
            await pg.locator('main input').last.fill(code.group(1) if code else '')
            await pg.get_by_role('button', name=re.compile('Verify')).click(); await pg.wait_for_timeout(800)
        row = pg.locator('main').get_by_text(cs[0]['caseId'], exact=True).locator('visible=true').first
        await row.click(); await pg.wait_for_timeout(600)
        card = pg.locator('section[aria-label="How the farmer answered"]')
        txt = await card.inner_text() if await card.count() else ''
        ok('voice' in txt and '0.70' in txt and 'key' in txt, 'officer dashboard shows source and confidence per answer')
        ok(await pg.locator('[data-testid="low-conf-chip"]').count() == 1, 'officer dashboard shows a "low-confidence answer" chip')
        print(('PASS ' if not errs else 'FAIL ') + 'no page errors and no console errors'); print('ERRORS', errs[:5]); await b.close()
asyncio.run(main())
