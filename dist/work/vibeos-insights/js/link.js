/* VIBE Hub — hub ↔ room screen link.
   The hub owns all state; a screen only renders what it is sent.
   Transport: postMessage to windows the hub opened or embedded (works from file://),
   plus BroadcastChannel so a screen opened by URL on the same origin also connects.
   In production this becomes a server channel keyed by room. */
(function(){
const V = window.Vibe;

V.createLink = function(){
  let bc = null; try{ if('BroadcastChannel' in window) bc = new BroadcastChannel('vibe-room-a'); }catch(e){}   // a sandboxed frame can refuse the channel; the hub still runs
  const live = new Set();       // room screens
  let preview = null;           // embedded frame showing the staged scene
  let mirror = null;            // embedded frame showing what is live
  let state = {program:null, staged:null, data:null, theme:'dark', bg:'ambient'};

  const send = (w, msg)=>{ try{ w.postMessage(Object.assign({src:'vibe-hub'}, msg), '*'); return true; }catch(e){ return false; } };
  const toLive = msg => { live.forEach(w=>{ if(w.closed || !send(w,msg)) live.delete(w); }); if(bc) bc.postMessage(Object.assign({src:'vibe-hub'}, msg)); };
  const toPreview = msg => { if(preview && preview.contentWindow) send(preview.contentWindow, msg); };
  const toMirror = msg => { if(mirror && mirror.contentWindow) send(mirror.contentWindow, msg); };

  function hello(role, w){
    const scene = role==='preview' ? (state.staged||state.program) : state.program;
    const msg = {kind:'program', scene, theme:state.theme, bg:state.bg};
    w ? send(w, msg) : bc && bc.postMessage(Object.assign({src:'vibe-hub'}, msg));
    if(state.data){ const d = {kind:'data', data:state.data}; w ? send(w, d) : bc && bc.postMessage(Object.assign({src:'vibe-hub'}, d)); }
  }
  window.addEventListener('message', e=>{
    const m = e.data; if(!m || m.src!=='vibe-screen' || m.kind!=='hello') return;
    if(m.role==='live' && e.source) live.add(e.source);
    hello(m.role==='mirror' ? 'live' : m.role, e.source);
  });
  if(bc) bc.onmessage = e=>{ const m=e.data; if(m && m.src==='vibe-screen' && m.kind==='hello' && m.role==='live') hello('live', null); };

  return {
    attachPreview(frame){ preview = frame; },
    attachMirror(frame){ mirror = frame; },
    open(){
      const w = window.open('screen.html?role=live', 'vibe-room-screen', 'popup,width=1280,height=720');
      if(w){ live.add(w); }
      return !!w;
    },
    liveCount(){ live.forEach(w=>{ if(w.closed) live.delete(w); }); return live.size; },
    setProgram(scene){ state.program = scene; toLive({kind:'program', scene, theme:state.theme}); toMirror({kind:'program', scene, theme:state.theme}); if(!state.staged || same(state.staged, scene)) toPreview({kind:'program', scene, theme:state.theme}); },
    setStaged(scene){ state.staged = scene; toPreview({kind:'program', scene, theme:state.theme}); },
    setTheme(t){ state.theme = t; toLive({kind:'theme', theme:t}); toPreview({kind:'theme', theme:t}); toMirror({kind:'theme', theme:t}); },
    setBg(bg){ state.bg = bg; const msg = {kind:'bg', bg}; toLive(msg); toPreview(msg); toMirror(msg); },
    setData(d){ state.data = d; const msg = {kind:'data', data:d}; toLive(msg); toPreview(msg); toMirror(msg); },
  };
};

const same = V.sameScene = (a,b)=> !!a && !!b && a.scene===b.scene && JSON.stringify(a.ids||[])===JSON.stringify(b.ids||[]);
})();
