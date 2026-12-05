import asyncio, re
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width':1400,'height':1000})
        await ctx.add_init_script(path='tests/e2e/speech-mock.js'); pg = await ctx.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console error: ' + m.text) if m.type == 'error' else None)
        await pg.goto('file://' + __import__('os').path.abspath('index.html') + ''); await pg.wait_for_timeout(1000)
        ph = pg.locator('.hq-phone')
        async def click(rx): await ph.locator('button', has_text=re.compile(rx)).first.click(); await pg.wait_for_timeout(350)
        # Sound and mic are on by default now. This journey is the keypad-only farmer, so mute the mic first.
        await pg.locator('.hq-rail button').first.click()
        # the real path: alert SMS -> Messages -> read -> green key calls the toll-free number
        await pg.get_by_role('button', name=re.compile('Send area alert SMS')).click(); await pg.wait_for_timeout(700)
        print('sms notification banner:', 'PASS' if await pg.locator('.hq-banner').count() == 1 else 'FAIL')
        await pg.locator('.hq-banner').click(); await pg.wait_for_timeout(400)
        t = await pg.locator('.hq-os').inner_text()
        print('sms in Hindi with toll-free number:', 'PASS' if 'muft call karein: 1800-000-4247' in t else 'FAIL')
        await pg.locator('.hq-flip [aria-label="Call / answer (green key)"]').click(); await pg.wait_for_timeout(4000)
        await click(r'^1\s*Hindi'); await click(r'^1\s*(Yes|Haan)')
        n = len(await pg.evaluate('window.__spoken')); await pg.wait_for_timeout(9000)
        sp = await pg.evaluate('window.__spoken.map(s=>s.text)')
        print('silence re-prompt:', 'PASS' if any('फसल के नुकसान' in x for x in sp[n:]) else 'FAIL', len(sp)-n)
        await ph.locator('[data-hq-lang-switch]').click(); await pg.wait_for_timeout(500)
        t = await ph.inner_text(); print('language switch:', 'PASS' if 'Fasal kshati report pain 1' in t else 'FAIL')
        await pg.locator('.hq-rail button').first.click(); await pg.wait_for_timeout(1500)  # mic back on
        await pg.evaluate("window.__say('dheere boliye',{interim:['dheere'],finalDelay:600})"); await pg.wait_for_timeout(800)
        hud = await pg.locator('section[aria-label="Voice and input"]').inner_text()
        pressed = await pg.get_by_role('button', name=re.compile('Slower')).get_attribute('aria-pressed')
        print('slower by voice:', 'PASS' if pressed == 'true' else 'FAIL')
        print(('PASS ' if not errs else 'FAIL ') + 'no page errors and no console errors'); print('ERR', errs[:3]); await b.close()
asyncio.run(main())
