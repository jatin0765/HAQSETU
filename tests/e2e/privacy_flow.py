# P0-1 / P0-2 / P1-5 end-to-end checks (written before the fixes):
#  - an unregistered caller hears no policy/coverage status and his case is not filed under the demo farmer;
#  - after consent withdrawal the Deadline Guardian sends the farmer nothing (officer steps still run);
#  - a registered farmer whose (mock) policy is inactive hears "not confirmed, an officer will check".
# Run from the repo root: python3 tests/e2e/privacy_flow.py
import asyncio, re, os, json
from playwright.async_api import async_playwright
URL = 'file://' + os.path.abspath('index.html')
STATUS_WORDS = re.compile(r'policy (is )?active|policy ki jaankari: active|पॉलिसी चालू|चालू है|\bactive\b|\bcovered\b|dayre mein|दायरे', re.I)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 1400, 'height': 1000})
        await ctx.add_init_script(path='tests/e2e/speech-mock.js'); pg = await ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        await pg.goto(URL); await pg.wait_for_timeout(1000)
        ok = lambda c, m: print(('PASS ' if c else 'FAIL ') + m)
        async def key(n): await pg.locator(f'.hq-flip [aria-label="{n}"]').click(); await pg.wait_for_timeout(300)
        async def k(d): await key(f'Key {d}')
        async def dial():
            for d in '18000004247': await pg.locator(f'.hq-flip [data-phone-key="{d}"]').click()
            await key('Call / answer (green key)'); await pg.wait_for_timeout(4000)
        async def cases():
            return await pg.evaluate("Object.keys(localStorage).filter(k=>k.includes('haqsetu-cases-v')).map(k=>{try{return JSON.parse(JSON.parse(localStorage.getItem(k)).value)}catch(e){return null}}).filter(Boolean)")
        async def sms_count(phone):
            return await pg.evaluate(f"Object.keys(localStorage).filter(k=>k.includes('haqsetu-farmer-sms-v1')).map(k=>JSON.parse(JSON.parse(localStorage.getItem(k)).value)).filter(s=>s.farmerMaskedPhone==='{phone}').length")
        async def contact_count(phone):
            return await pg.evaluate(f"Object.keys(localStorage).filter(k=>k.includes('haqsetu-contacts-v1')).map(k=>JSON.parse(JSON.parse(localStorage.getItem(k)).value)).filter(s=>s.maskedPhone==='{phone}').length")
        # P0-1: unregistered caller
        await pg.locator('.hq-demo-controls input[type=checkbox]').check()
        n0 = len(await pg.evaluate('window.__spoken'))
        await dial(); await k('1'); await k('1'); await k('1'); await k('2'); await k('1'); await k('1')
        await pg.wait_for_timeout(1500)
        phone_text = await pg.locator('.hq-callscreen').inner_text()
        spoken = ' '.join(await pg.evaluate('window.__spoken.map(s=>s.text)'))
        ok('COVERAGE' in (await pg.evaluate("document.querySelector('.hq-callscreen .hq-sys')?.textContent||''")), 'unregistered report reaches the coverage step')
        ok(not STATUS_WORDS.search(phone_text) and not STATUS_WORDS.search(spoken), f'unregistered caller hears/sees no policy or coverage status')
        ok('pehchaan ke baad CSC par milegi' in phone_text, 'unregistered caller is told policy details come after identity check at the CSC')
        await key('OK'); await pg.wait_for_timeout(1200)
        cs = await cases()
        mine = [c for c in cs if c.get('farmerMaskedPhone') == '****9090']
        ok(bool(mine) and all(c['farmerId'].startswith('UNVERIFIED-') for c in mine) and all(c.get('policyRef', 'x') == '' for c in mine), "unregistered case is filed as UNVERIFIED-…, not under the demo farmer's policy")
        await key('End call (red key)'); await pg.wait_for_timeout(400)
        await pg.locator('.hq-demo-controls input[type=checkbox]').uncheck()
        # P0-2: withdrawal stops the Guardian's farmer contact
        await pg.get_by_role('button', name='Reset demo data').first.click(); await pg.get_by_role('button', name='Yes, reset').click(); await pg.wait_for_timeout(1300)
        await dial(); await k('1'); await k('1'); await k('1'); await k('2'); await k('1'); await k('1')
        await key('OK'); await pg.wait_for_timeout(1200)
        before_sms = await sms_count('****3210'); before_ct = await contact_count('****3210')
        await pg.locator('.hq-flip [data-phone-key="0"]').click(); await pg.wait_for_timeout(300)
        await pg.locator('.hq-callscreen button', has_text=re.compile('1 — Confirm withdrawal')).click(); await pg.wait_for_timeout(800)
        t = await pg.locator('.hq-callscreen').inner_text()
        ok('call ya SMS nahi karega' in t and '1800-000-4247' in t, 'withdrawal message is truthful: no more calls/SMS, case stays with the officer, how to call back')
        await key('End call (red key)'); await pg.wait_for_timeout(300)
        after_withdraw_sms = await sms_count('****3210'); after_withdraw_ct = await contact_count('****3210')
        for _ in range(3): await pg.get_by_role('button', name='+24 h').click(); await pg.wait_for_timeout(2500)
        sms_after = await sms_count('****3210'); ct_after = await contact_count('****3210')
        ok(sms_after == after_withdraw_sms and ct_after == after_withdraw_ct, f'after withdrawal, +72 h sends no farmer SMS/calls (sms {after_withdraw_sms}->{sms_after}, contacts {after_withdraw_ct}->{ct_after})')
        cs = await cases(); c = [x for x in cs if x.get('farmerMaskedPhone') == '****3210'][0]
        acts = [t['action'] for t in c['timeline']]
        ok('GUARDIAN_FLAG_36H' in acts and 'GUARDIAN_SENIOR_60H' in acts, 'officer-side Guardian steps still run (36 h flag, 60 h senior alert)')
        ok(acts.count('GUARDIAN_FARMER_CONTACT_SUPPRESSED') == 1, 'one GUARDIAN_FARMER_CONTACT_SUPPRESSED entry explains why')
        # P1-5: registered farmer with an inactive (mock) policy
        await pg.get_by_role('button', name='Reset clock').click()
        await pg.locator('select[aria-label="Registered caller"]').select_option('SYN-F-005')
        n1 = len(await pg.evaluate('window.__spoken'))
        await dial(); await k('1'); await k('1'); await k('1'); await k('2'); await k('1'); await k('1')
        await pg.wait_for_timeout(1500)
        t = await pg.locator('.hq-callscreen').inner_text()
        sp = ' '.join((await pg.evaluate('window.__spoken.map(s=>s.text)'))[n1:])
        reason = await pg.evaluate("document.querySelector('.hq-callscreen .hq-sys')?.textContent||''")
        ok('PENDING REVIEW' in reason and 'pakki nahi' in t and 'not covered' not in (t + sp).lower(), 'inactive policy: "not confirmed, an officer will check" — never "not covered"')
        # Phase 1 (fail-closed): withdraw -> reload -> +24 h x3 -> still zero farmer contact
        await key('End call (red key)'); await pg.wait_for_timeout(300)
        await pg.locator('select[aria-label="Registered caller"]').select_option('FARMER-DEMO-RAMESH')
        await pg.get_by_role('button', name='Reset demo data').first.click(); await pg.get_by_role('button', name='Yes, reset').click(); await pg.wait_for_timeout(1300)
        await dial(); await k('1'); await k('1'); await k('1'); await k('2'); await k('1'); await k('1')
        await key('OK'); await pg.wait_for_timeout(1200)
        await pg.locator('.hq-flip [data-phone-key="0"]').click(); await pg.wait_for_timeout(300)
        await pg.locator('.hq-callscreen button', has_text=re.compile('1 — Confirm withdrawal')).click(); await pg.wait_for_timeout(800)
        await key('End call (red key)'); await pg.wait_for_timeout(300)
        s0 = await sms_count('****3210'); c0 = await contact_count('****3210')
        await pg.reload(); await pg.wait_for_timeout(1500)
        for _ in range(3): await pg.get_by_role('button', name='+24 h').click(); await pg.wait_for_timeout(2500)
        cs = await cases(); c = [x for x in cs if x.get('farmerMaskedPhone') == '****3210'][0]
        acts = [t['action'] for t in c['timeline']]
        ok(await sms_count('****3210') == s0 and await contact_count('****3210') == c0 and acts.count('GUARDIAN_FARMER_CONTACT_SUPPRESSED') == 1, 'after withdrawal + page reload, +72 h: zero farmer SMS, zero contact rows, one CONTACT_SUPPRESSED entry')
        # Phase 1: a withdrawal that cannot be saved shows the failure screen, never "withdrawn"
        await pg.get_by_role('button', name='Reset clock').click()
        await pg.get_by_role('button', name='Reset demo data').first.click(); await pg.get_by_role('button', name='Yes, reset').click(); await pg.wait_for_timeout(1300)
        await dial(); await k('1'); await k('1')
        await pg.evaluate("window.__haqsetuFaults.failWrites.add('haqsetu-consent-v1')")
        await pg.locator('.hq-flip [data-phone-key="0"]').click(); await pg.wait_for_timeout(300)
        await pg.locator('.hq-callscreen button', has_text=re.compile('1 — Confirm withdrawal')).click(); await pg.wait_for_timeout(800)
        t = await pg.locator('.hq-callscreen').inner_text()
        ok('save nahi ho payi' in t and 'wapas le li gayi' not in t, 'withdrawal write failure -> failure screen ("save nahi ho payi"), no "withdrawn" text')
        await key('End call (red key)'); await pg.wait_for_timeout(300)
        # Phase 1: a consent grant that cannot be saved -> ledger-unavailable screen, nothing looked up
        n_cases = len(await cases())
        await dial(); await k('1'); await k('1'); await pg.wait_for_timeout(500)
        t = await pg.locator('.hq-callscreen').inner_text()
        sysl = await pg.evaluate("document.querySelector('.hq-callscreen .hq-sys')?.textContent||''")
        ok('padhi nahi ja saki' in t and 'NOTHING LOOKED UP' in sysl and len(await cases()) == n_cases, 'consent grant write failure -> "Anumati ki jaankari abhi padhi nahi ja saki. Insaan se baat: 9", no lookup, no case')
        await pg.evaluate("window.__haqsetuFaults.failWrites.clear()")
        print(('PASS ' if not errs else 'FAIL ') + 'no page errors and no console errors'); print('ERRORS', errs[:6]); await b.close()
asyncio.run(main())
