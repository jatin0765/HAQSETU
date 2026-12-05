// Fake Web Speech API: tests drive it with window.__say(text, {interim:[...], finalDelay})
(() => {
  const spoken = []; window.__spoken = spoken; window.__recs = [];
  class FakeUtt { constructor(t){ this.text=t; this.lang=''; this.voice=null; } }
  const synth = {
    speaking:false, _q:[],
    getVoices(){ return [{name:'Google हिन्दी',lang:'hi-IN',localService:false},{name:'Microsoft Swara Online (Natural) - Hindi (India)',lang:'hi-IN',localService:false},{name:'Microsoft Heera',lang:'en-IN',localService:true}]; },
    speak(u){ spoken.push({text:u.text, voice:u.voice&&u.voice.name}); this.speaking=true; setTimeout(()=>{ u.onstart&&u.onstart(); setTimeout(()=>{ this.speaking=false; u.onend&&u.onend(); }, 30); }, 5); },
    cancel(){ this.speaking=false; }, pause(){}, resume(){},
    addEventListener(){},
  };
  Object.defineProperty(window,'speechSynthesis',{value:synth});
  window.SpeechSynthesisUtterance = FakeUtt;
  class FakeRec { constructor(){ window.__recs.push(this); this.started=false; }
    start(){ this.started=true; window.__active=this; }
    stop(){ this.abort(); } abort(){ this.started=false; if(window.__active===this) window.__active=null; }
  }
  window.SpeechRecognition = FakeRec; window.webkitSpeechRecognition = FakeRec;
  // opt.confidence sets the recogniser's confidence on the FINAL result (default 0.9 = high).
  const res = (t,isFinal,conf)=>({resultIndex:0,results:{length:1,0:Object.assign([{transcript:t,confidence:(conf==null?0.9:conf)}],{isFinal,length:1})}});
  window.__say = (text, opt={}) => new Promise(resolve=>{
    const r = window.__active; if(!r) return resolve('no-listener');
    const t0 = performance.now();
    r.onspeechstart && r.onspeechstart();
    const interim = opt.interim || [];
    let i=0;
    const step=()=>{
      if(!r.started) return resolve('aborted-after-'+i+'-interims @'+Math.round(performance.now()-t0)+'ms');
      if(i<interim.length){ r.onresult&&r.onresult(res(interim[i++],false)); setTimeout(step, opt.gap||60); return; }
      setTimeout(()=>{ if(!r.started) return resolve('aborted-before-final @'+Math.round(performance.now()-t0)+'ms'); r.onresult&&r.onresult(res(text,true,opt.confidence)); r.started=false; r.onend&&r.onend(); resolve('final'); }, opt.finalDelay||700);
    };
    setTimeout(step, 20);
  });
  navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('no mic in test'));
})();
