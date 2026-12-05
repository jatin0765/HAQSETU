// Minimal vitest-compatible shim (describe/it/it.each/expect) so `npm test` needs no test framework.
let pass=0, fail=0; const fails=[];
const fmt=(s,a)=>{let i=0;return s.replace(/%s/g,()=>JSON.stringify(a[i++]));};
export function describe(n,f){f();}
export function it(n,f){ try{f(); pass++;}catch(e){fail++;fails.push(n+': '+e.message);} }
it.each=(rows)=>(n,f)=>rows.forEach(r=>{const a=Array.isArray(r)?r:[r]; it(fmt(n,a),()=>f(...a));});
export const test=it;
export function expect(a){ const o={toBe:(b)=>{if(a!==b) throw new Error(`expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`);},toEqual:(b)=>{if(JSON.stringify(a)!==JSON.stringify(b)) throw new Error(`expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`);},toBeNull:()=>{if(a!==null) throw new Error('expected null got '+JSON.stringify(a));},toBeGreaterThan:(b)=>{if(!(a>b)) throw new Error(a+'<= '+b)},toBeLessThan:(b)=>{if(!(a<b)) throw new Error(a+'>= '+b)},toBeTruthy:()=>{if(!a) throw new Error('falsy')},toBeFalsy:()=>{if(a) throw new Error('truthy')}}; o.not={toBe:(b)=>{if(a===b) throw new Error('equal '+b)},toBeNull:()=>{if(a===null) throw new Error('null')}}; return o; }
globalThis.__report=()=>{console.log(`PASS ${pass} FAIL ${fail}`); fails.forEach(f=>console.log(' x '+f));};
globalThis.__results=()=>({pass,fail,fails});
