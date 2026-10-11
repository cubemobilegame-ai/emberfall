// Logic regression tests. Canvas/audio/DOM are stubs; this does not measure FPS.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {performance} = require('node:perf_hooks');
const path = require('node:path');

function session(file) {
  const noop = ()=>{};
  const classes = ()=>{const s=new Set();return {add:(...xs)=>xs.forEach(x=>s.add(x)),remove:(...xs)=>xs.forEach(x=>s.delete(x)),contains:x=>s.has(x),toggle:(x,b)=>{if(b===undefined)b=!s.has(x);b?s.add(x):s.delete(x);return b;}};};
  const canvas = new Proxy({}, {get:(o,k)=>o[k]||(o[k]=(...args)=>k==='measureText'?{width:50}:k==='getImageData'?{data:new Uint8ClampedArray(args[2]*args[3]*4)}:k.startsWith('create')&&k.endsWith('Gradient')?{addColorStop:noop}:undefined),set:(o,k,v)=>(o[k]=v,true)});
  const nodes=new Map(),events=new Map(),rafs=new Map();let rafSeq=0;
  function node(key){if(!nodes.has(key))nodes.set(key,{style:{setProperty:noop},classList:classes(),dataset:{},children:[],width:220,height:220,addEventListener:noop,appendChild:noop,querySelector:()=>node('child'),querySelectorAll:()=>[],getContext:()=>canvas,getBoundingClientRect:()=>({top:0,left:0,bottom:720,right:1280})});return nodes.get(key);}
  const document={querySelector:node,querySelectorAll:()=>[],createElement:()=>node('created'),addEventListener:(key,fn)=>events.set(key,fn),body:node('body'),documentElement:node('html'),hidden:false};
  const env={console,performance,document,navigator:{language:'pl',vibrate:noop},localStorage:{getItem:()=>null,setItem:noop},innerWidth:1280,innerHeight:720,devicePixelRatio:2,addEventListener:noop,requestAnimationFrame:fn=>{const id=++rafSeq;rafs.set(id,fn);return id;},setTimeout:()=>1,clearTimeout:noop,setInterval:()=>1,clearInterval:noop};env.window=env;
  vm.createContext(env);
  const scripts=[...fs.readFileSync(file,'utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).join('\n');
  vm.runInContext(scripts.replace(/^boot\(\);/m,'// boot disabled in logic test'),env);
  const run=s=>vm.runInContext(s,env);
  run('Snd.sfx=()=>{};Snd.ride=()=>{};Snd.quiet=()=>{};Snd.setTrack=()=>{};Snd.duck=()=>{};layout();');
  return {run,env,nodes,events,rafs};
}
const html=path.resolve(__dirname,'../assets/web/index.html');
const {run,env,events,rafs}=session(html);
let passed=0;
function test(name,fn){fn();passed++;console.log('PASS '+name);}
const reset=()=>run("appPauses.clear();save=defSave();startLevel(0,{bot:1});");

test('400 valid level structures',()=>assert.equal(run(`(()=>{for(let n=0;n<TOTAL;n++){const C=newCourse(n,false);buildCourse(C);if(C.relics.length!==3||!Number.isFinite(gy(C,200))||!C.finish||C.ys.slice(C.first).some(y=>!Number.isFinite(y)))return false;}return true;})()`),true));
test('menu demo cannot add player flips or relics',()=>{reset();run("game.demo=true;game.r.rot=TAU;game.r.a=0;game.r.vx=900;game.r.vy=0;game.r.airT=1;land(0,'g');var rl=game.C.relics[0];game.r.x=rl.x;game.r.y=rl.y+40;pickups();");assert.equal(run('save.totalFlips+save.totalRelics'),0);});
test('player flips and relics are still credited',()=>{reset();run("game.bot=false;game.r.rot=TAU;game.r.a=0;game.r.vx=900;game.r.vy=0;game.r.airT=1;land(0,'g');var rl=game.C.relics[0];game.r.x=rl.x;game.r.y=rl.y+40;pickups();");assert.equal(run('save.totalFlips'),1);assert.equal(run('save.totalRelics'),1);});
test('ads resume automatic play while preserving other pause owners',()=>{reset();run("appPause('ad');appResume('ad');");assert.equal(run('game.paused'),false);run("pauseGame(true);appPause('ad');appResume('ad');");assert.equal(run('game.paused'),true);run("pauseGame(false);appPause('ad');appPause('background');appResume('ad');");assert.equal(run('game.paused'),true);run("appResume('background');");assert.equal(run('game.paused'),false);});
test('pause and countdown reject Space',()=>{reset();run('pauseGame(true);');events.get('keydown')({code:'Space',repeat:false});assert.equal(run('game.r.on'),'g');assert.equal(run('jump()'),false);run('pauseGame(false);game.countdown=true;syncPause();');assert.equal(run('jump()'),false);});
test('respawn clears old flight fields and preserves rider identity',()=>{reset();assert.equal(run("(()=>{const r=game.r;Object.assign(r,{assist:1,fromJump:true,jhT:.1,landT:4,lastJumpLand:true,chkT:1,la:2,tl:1,look:true});respawn();return r===game.r&&r.x===200&&r.assist===undefined&&r.lastJumpLand===undefined&&r.look===undefined;})()"),true);});
test('drawing paused eruption and particles does not advance their state',()=>{reset();assert.equal(run("(()=>{startLevel(19,{bot:1});pauseGame(true);game.chase.bombs=[{x:0,y:0,vx:10,vy:0,t:0,tr:[]}];parts=[{x:0,y:0,vx:1,vy:1,life:0,max:1,col:'#fff',r:1}];pops=[{a:'TEST',life:0,max:1}];drawGame(1/60);stepVisuals(game,0);return game.trail.length===0&&game.chase.bombs[0].t===0&&parts[0].life===0&&pops[0].life===0;})()"),true);});
test('paused updates freeze camera, cloth and weather',()=>{reset();assert.equal(run("(()=>{pauseGame(true);const camera=JSON.stringify(cam),cloth=JSON.stringify(cloak);updateGame(.1);drawAsh(0,900);const weather=JSON.stringify(ash);drawAsh(0,900);return JSON.stringify(cam)===camera&&JSON.stringify(cloak)===cloth&&JSON.stringify(ash)===weather;})()"),true);});
test('visual simulation advances at 60 Hz and expires particles',()=>{reset();assert.equal(run("(()=>{parts=[{x:0,y:0,vx:1,vy:1,life:.99,max:1}];pops=[{life:.99,max:1}];stepVisuals(game,1/60);return parts.length===0&&pops.length===0&&game.trail.length===1;})()"),true);});
test('100 ms frame uses simulation substeps instead of losing half the time',()=>{reset();assert.equal(run("(()=>{const u=updateGame,d=drawGame,v=stepVisuals;let sum=0,max=0;try{updateGame=dt=>{sum+=dt;max=Math.max(max,dt);};drawGame=()=>{};stepVisuals=()=>{};last=100;frame(200);return Math.abs(sum-.1)<1e-9&&max<=1/60;}finally{updateGame=u;drawGame=d;stepVisuals=v;}})()"),true);});
test('native background blocks main rendering and resumes with fresh clock',()=>{reset();const before=rafs.size;run("appPause('background');frame(500);");assert.equal(rafs.size,before);run("appResume('background');");assert.equal(run('last'),0);assert.equal(rafs.size,before+1);});
test('countdown retains its own pause after an ad/background cycle',()=>{reset();run("startLevel(-1);appPause('ad');appResume('ad');appPause('background');appResume('background');");assert.equal(run('game.countdown && game.paused'),true);});

const compactionResults=[];
test('25 km endless trimming preserves terrain, gaps, objects and checkpoint',()=>{
  for(const seed of [12345,42,7717]){
    const result=run(`(()=>{const make=()=>{const C=newCourse(-1,true);C.seed=${seed};C.R=mulberry32(C.seed);buildCourse(C,9000);return C;};const a=make(),b=make();const g={C:b,r:{x:200}};let maxSamples=0,trims=0;
      for(let x=200;x<1000000;x+=4000){g.r.x=x;cam.x=x+300;cam.k=camK();if(a.built<x+5000){buildCourse(a,x+9000);buildCourse(b,x+9000);}for(const C of [a,b])for(const s of C.shrines)if(s.x<x)s.lit=1;
        const oldBase=b.base;compactCourse(g);if(b.base!==oldBase)trims++;maxSamples=Math.max(maxSamples,b.ys.length);
        if(a.built!==b.built)throw Error('Changed construction');
        for(let q=b.base+32;q<=b.built-32;q+=128)if(gy(a,q)!==gy(b,q)||isGap(a,q)!==isGap(b,q))throw Error('Changed terrain at '+q);
        const checkpoint=C=>C.shrines.reduce((v,s)=>s.lit?Math.max(v,s.x+30):v,200);
        if(checkpoint(a)!==checkpoint(b)||b.base>-600&&b.base>checkpoint(b)-1000)throw Error('Lost checkpoint');
        for(const key of ['embers','spikes','bombs','pads','ramps','decor','rocks']){const expected=(a[key]||[]).filter(q=>q.x>=b.base);if(JSON.stringify(expected)!==JSON.stringify(b[key]||[]))throw Error('Changed '+key);}
        const first=lowerX(a.embers,b.base);if(first!==(b.emberOffset||0))throw Error('Changed ember animation phase');
      }return {seed:${seed},distanceMetres:25000,samples:b.ys.length,untrimmedSamples:a.ys.length,maxSamples,trims,base:b.base};})()`);
    assert.ok(result.trims>20);assert.ok(result.maxSamples<10000);compactionResults.push(result);
  }
});
test('ember range lookup chooses identical objects at boundaries',()=>{reset();assert.equal(run(`(()=>{const C=game.C;for(let x=-1000;x<C.finish+1000;x+=117){const old=C.embers.map((e,i)=>({e,i})).filter(q=>!q.e.got&&q.e.x>x-30&&q.e.x<x+1030).map(q=>q.i);const next=[];for(let i=lowerX(C.embers,x-30);i<C.embers.length;i++){const e=C.embers[i];if(e.x>=x+1030)break;if(!e.got&&e.x>x-30)next.push(i);}if(JSON.stringify(old)!==JSON.stringify(next))return false;}return true;})()`),true);});

if(process.argv[2]){
  test('all 400 courses exactly match original v12 geometry and objects',()=>{
    const baseline=session(path.resolve(process.argv[2]));
    const digest=r=>{const h=crypto.createHash('sha256');for(let n=0;n<400;n++)h.update(r(`(()=>{const C=newCourse(${n},false);buildCourse(C);return JSON.stringify(C);})()`));return h.digest('hex');};
    assert.equal(digest(run),digest(baseline.run));
  });
}
console.log(JSON.stringify({passed,compactionResults},null,2));
