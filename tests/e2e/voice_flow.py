import asyncio, re, json, sys
from playwright.async_api import async_playwright
import os
URL='file://' + os.path.abspath('index.html')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width':1400,'height':1000})
        await ctx.add_init_script(path='tests/e2e/speech-mock.js')
        pg = await ctx.new_page()
        errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto(URL); await pg.wait_for_timeout(1500)
        async def scr():
            return await pg.evaluate("(document.querySelector('.hq-callscreen .hq-sys')?.textContent) || (document.querySelector('.hq-callscreen')?.innerText || '').slice(0, 80)")
        async def spoken_since(n): return (await pg.evaluate('window.__spoken.map(s=>s.text+" ["+s.voice+"]")'))[n:]
        ok=lambda c,m: print(('PASS ' if c else 'FAIL ')+m)
        # the phone rings until the farmer answers
        await pg.get_by_role('button', name=re.compile('HAQSETU calls Ramesh')).click(); await pg.wait_for_timeout(300)
        ok(await pg.locator('.hq-ringing').count() == 1, 'phone is ringing (Answer / Decline shown)')
        # No Speak button any more: the mic switches on by itself when the call connects.
        await pg.wait_for_timeout(300)
        n=len(await pg.evaluate('window.__spoken'))
        ok(n == 0 or all(not s['text'].strip() for s in (await pg.evaluate('window.__spoken'))), 'nothing is spoken while it rings')
        await pg.get_by_role('button', name='Answer call').click(force=True); await pg.wait_for_timeout(1300)
        hdr = await pg.locator('.hq-phone').inner_text()
        ok('LANGUAGE' in await scr() and re.search(r'● 00:0\d', hdr) is not None, 'answering stops the ring, starts the call timer and opens with the language menu')
        r = await pg.evaluate("window.__say('हिंदी',{interim:['हिंदी'],finalDelay:900})"); await pg.wait_for_timeout(500)
        ok('CONSENT' in await scr(), f'language by word "हिंदी" ({r})')
        sp = await spoken_since(n); print('   spoken:', sp[-1][:120])
        ok(any('ओटीपी' in s for s in sp) and any('नहीं मांगते' in s for s in sp), 'consent prompt (OTP warning first) spoken in Devanagari Hindi')
        ok(all('Swara' in s for s in sp if s.strip(' []')), 'neural Hindi voice picked: '+ (sp[-1].split('[')[-1]))
        # The consent prompt is longer now (it adds "hang up and call 1800-000-4247 yourself"): wait until it has been spoken.
        await pg.wait_for_timeout(900)
        r = await pg.evaluate("window.__say('haan',{interim:['haan'],finalDelay:900})"); await pg.wait_for_timeout(500)
        ok('ALERT QUESTION' in await scr(), f'consent haan -> the alert question comes after the OTP warning ({r})')
        r = await pg.evaluate("window.__say('ek',{interim:['ek'],finalDelay:800})"); await pg.wait_for_timeout(500)
        ok('Q1' in await scr(), f'alert: "ek" -> crop damaged ({r})')
        n=len(await pg.evaluate('window.__spoken'))
        r = await pg.evaluate("window.__say('ole',{interim:['ole'],finalDelay:1200})"); await pg.wait_for_timeout(600)
        ok('Q2' in await scr(), f'cause "ole" via stability window ({r})')
        sp = await spoken_since(n); print('   spoken:', sp[:2])
        ok(any(s.startswith('ठीक है, ओले') for s in sp), 'D2 read-back "ठीक है, ओले" before next prompt')
        hud = await pg.locator('section[aria-label="Voice and input"]').inner_text()
        m = re.search(r'Key \d in (\d+) ms', hud); print('   HUD:', m.group(0) if m else 'none')
        # back with galat
        r = await pg.evaluate("window.__say('galat',{interim:['galat'],finalDelay:900})"); await pg.wait_for_timeout(500)
        ok('Q1' in await scr(), f'"galat" -> * back to Q1 ({r})')
        r = await pg.evaluate("window.__say('ole',{interim:['ole'],finalDelay:1200})"); await pg.wait_for_timeout(600)
        # date: "do din pehle" must not fire on "do"
        r = await pg.evaluate("window.__say('do din pehle',{interim:['do','do din','do din pehle'],gap:120,finalDelay:900})"); await pg.wait_for_timeout(600)
        s = await scr(); ok('Q4' in s, f'"do din pehle" -> 2 days ago, skipped harvest Q for hail ({r}) now: {s}')
        await pg.locator('.hq-rail button[aria-expanded]').click(); hist = await pg.locator('ol[aria-label="Recent inputs"]').inner_text(); await pg.locator('.hq-pop [aria-label="Close"]').click(); ok('2 days ago' in hist, 'history shows key 3 "2 days ago": '+hist.split('\n')[0:3].__str__())
        # plot fast path digit
        r = await pg.evaluate("window.__say('एक',{interim:['एक'],finalDelay:1500})"); await pg.wait_for_timeout(500)
        ok('aborted' in r, f'"एक" acted on first partial word, final never needed ({r})')
        s=await scr(); ok('COVERAGE' in s, s)
        # continue by voice
        r = await pg.evaluate("window.__say('haan',{interim:['haan'],finalDelay:900})"); await pg.wait_for_timeout(1200)
        s=await scr(); ok('CASE OPENED' in s, f'"haan" on continue screen opens case ({r}) -> {s}')
        txt = await pg.locator('.hq-phone').inner_text(); print('   ', re.search(r'Case: HQ-\d+', txt).group(0) if re.search(r'Case: HQ-\d+', txt) else 'no case')
        # double press guard: two quick clicks on consent-share step after continue
        await pg.evaluate("window.__say('aage',{interim:['aage'],finalDelay:900})"); await pg.wait_for_timeout(600)
        ok('SHARING' in (await scr()).upper() or 'CONSENT' in (await scr()), 'share consent screen: '+await scr())
        await pg.locator('.hq-rail button').first.click()  # mute the mic for the double-press keypad check
        await pg.wait_for_timeout(200)
        btn = pg.locator('.hq-phone button', has_text=re.compile(r'^1'))
        await btn.first.dblclick(); await pg.wait_for_timeout(600)
        s = await scr(); ok('SAATHI' in s.upper() and 'DOSSIER' not in s.upper(), f'double click answered only one question -> {s}')
        print(('PASS ' if not errs else 'FAIL ') + 'no page errors and no console errors'); print('ERRORS', errs[:5])
        await b.close()
asyncio.run(main())
