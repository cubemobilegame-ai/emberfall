// Audit of the unmodified JavaScript from projekt.zip v12.
// DOM, audio and Canvas are stubs: timings cover JavaScript only, never GPU/FPS.
const fs = require('node:fs');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');
const fixed = process.argv.includes('--fixed');
const html = fs.readFileSync(fixed ? __dirname + '/../project/assets/web/index.html' : __dirname + '/source-v12/assets/web/index.html', 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).join('\n');
const noop = () => {};
const classes = () => { const s = new Set(); return { add: (...a) => a.forEach(x=>s.add(x)), remove: (...a)=>a.forEach(x=>s.delete(x)), contains: x=>s.has(x), toggle: (x,b)=> { if(b===undefined)b=!s.has(x); b?s.add(x):s.delete(x); return b; } }; };
const counters = {};
const canvas = new Proxy({}, { get: (o,k) => o[k] || (o[k] = (...args) => { counters[k]=(counters[k]||0)+1; if(k.startsWith('create') && k.endsWith('Gradient')) return { addColorStop:noop }; if(k==='measureText')return {width:50}; }), set:(o,k,v)=>(o[k]=v,true) });
const nodes = new Map();
function node(key) { if(!nodes.has(key))nodes.set(key,{style:{setProperty:noop},classList:classes(),dataset:{},children:[],addEventListener:noop,querySelector:()=>node('child'),querySelectorAll:()=>[],getContext:()=>canvas,appendChild:noop,width:220,height:220});return nodes.get(key); }
const document = { querySelector:node, querySelectorAll:()=>[], createElement:()=>node('created'), addEventListener:noop, body:node('body'),documentElement:node('html'),hidden:false };
const env = {console,performance,document,navigator:{language:'pl',vibrate:noop},localStorage:{getItem:()=>null,setItem:noop},innerWidth:1280,innerHeight:720,devicePixelRatio:2,addEventListener:noop,requestAnimationFrame:noop,setTimeout:()=>1,clearTimeout:noop,setInterval:()=>1,clearInterval:noop};
env.window=env;
vm.createContext(env);
vm.runInContext(scripts.replace(/^boot\(\);/m, '// boot skipped by audit'), env);
vm.runInContext('Snd.sfx=()=>{};Snd.ride=()=>{};Snd.quiet=()=>{};Snd.setTrack=()=>{};Snd.duck=()=>{};layout();',env);
const run = s => vm.runInContext(s,env);
const results = {scope:(fixed?'Fixed v13':'Unmodified v12')+'; Node.js VM; mock DOM/Canvas/audio; no Android or GPU measurements',node:process.version,screen:{width:1280,height:720,dpr:2},checks:{}};
results.checks.allLevels = run(`(()=>{const times=[],bad=[];for(let n=0;n<TOTAL;n++){const t=performance.now(),C=newCourse(n,false);buildCourse(C);times.push(performance.now()-t);if(!Number.isFinite(gy(C,200))||C.relics.length!==3||C.finish<=0||C.ys.slice(C.first).some(y=>!Number.isFinite(y)))bad.push(n);}times.sort((a,b)=>a-b);return {count:TOTAL,invalid:bad,generationMs:{median:times[200],p95:times[380],max:times[399]}};})()`);
results.checks.demoSavePollution = run(`(()=>{save=defSave();startLevel(0,{demo:1,bot:1});game.r.a=0;game.r.rot=TAU;game.r.vx=900;game.r.vy=0;game.r.airT=1;land(0,'g');const flips=save.totalFlips;const rl=game.C.relics[0];game.r.x=rl.x;game.r.y=rl.y+40;pickups();return {totalFlips:flips,totalRelics:save.totalRelics};})()`);
results.checks.adPauseResume = run(`(()=>{startLevel(0,{bot:1});window.appPause();window.appResume();const before=game.t;updateGame(1/60);return {paused:game.paused,simulationAdvance:game.t-before};})()`);
results.checks.pauseRendering = run(`(()=>{startLevel(19,{bot:1});game.paused=true;game.chase.bombs=[{x:0,y:0,vx:10,vy:0,t:0,tr:[]}];const before={gameTime:game.t,bombTime:0,trail:game.trail.length};updateGame(1/60);drawGame(1/60);return {before,after:{gameTime:game.t,bombTime:game.chase.bombs[0].t,trail:game.trail.length}};})()`);
results.checks.keyboardDuringPause = run(`(()=>{startLevel(0,{bot:1});pauseGame(true);return {jumpAccepted:jump(),paused:game.paused,onGround:game.r.on};})()`);
results.checks.respawnState = run(`(()=>{startLevel(0,{bot:1});game.r.assist=1;game.r.fromJump=true;game.r.jhT=.1;game.r.landT=game.t;game.r.lastJumpLand=true;respawn();return {assist:game.r.assist,fromJump:game.r.fromJump,jhT:game.r.jhT,lastJumpLand:game.r.lastJumpLand};})()`);
results.checks.endlessGrowth = run(`(()=>{const C=newCourse(-1,true);C.seed=12345;C.R=mulberry32(C.seed);const out=[];let until=9000;for(const target of [9000,100000,400000,1000000]){let max=0,sum=0,n=0;while(C.built<target){const t=performance.now();buildCourse(C,until);const d=performance.now()-t;max=Math.max(max,d);sum+=d;n++;until=C.built+4100;}out.push({worldUnits:C.built,metres:Math.floor(C.built/M_PER),samples:C.ys.length,controlPoints:C.cp.length,embers:C.embers.length,gaps:(C.gaps||[]).length,decor:C.decor.length,spikes:C.spikes.length,extensionMs:{mean:sum/n,max},serializedBytes:JSON.stringify(C).length});}return out;})()`);
results.checks.jsFrameCost = run(`(()=>{const out=[];for(const n of [0,19,199,399]){startLevel(n,{bot:1});game.paused=true;for(let i=0;i<50;i++){updateGame(1/60);drawGame(1/60);}const times=[];for(let i=0;i<300;i++){const t=performance.now();updateGame(1/60);drawGame(1/60);times.push(performance.now()-t);}times.sort((a,b)=>a-b);out.push({level:n+1,medianMs:times[150],p95Ms:times[285]});}return out;})()`);
results.checks.catalogSize = run('({masks:MASKS.length,sleds:SLEDS.length})');
results.checks.emberTraversal = run(`(()=>{const C=newCourse(-1,true);C.seed=12345;C.R=mulberry32(C.seed);buildCourse(C,1000000);const x=C.built-5000,x0=x-2000,x1=x+2000;let fullChecks=0,oldIndices=[];C.embers.forEach((e,i)=>{fullChecks++;if(!e.got&&e.x>x0-30&&e.x<x1+30)oldIndices.push(i);});let lo=0,hi=C.embers.length,searchChecks=0;while(lo<hi){searchChecks++;const mid=(lo+hi)>>>1;if(C.embers[mid].x<=x0-30)lo=mid+1;else hi=mid;}let rangeChecks=0,newIndices=[];for(let i=lo;i<C.embers.length;i++){rangeChecks++;const e=C.embers[i];if(e.x>=x1+30)break;if(!e.got)newIndices.push(i);}return {embers:C.embers.length,fullChecks,searchChecks,rangeChecks,visible:oldIndices.length,sameIndices:JSON.stringify(oldIndices)===JSON.stringify(newIndices)};})()`);
results.canvasStubCalls = counters;
if (fixed) {
  const assert = require('node:assert/strict');
  assert.equal(results.checks.allLevels.invalid.length, 0);
  assert.equal(results.checks.demoSavePollution.totalFlips, 0);
  assert.equal(results.checks.demoSavePollution.totalRelics, 0);
  assert.equal(results.checks.adPauseResume.paused, false);
  assert.ok(results.checks.adPauseResume.simulationAdvance > 0);
  assert.equal(results.checks.pauseRendering.after.bombTime, 0);
  assert.equal(results.checks.pauseRendering.after.trail, 0);
  assert.equal(results.checks.keyboardDuringPause.jumpAccepted, false);
  assert.ok(Object.values(results.checks.respawnState).every(x=>x===undefined));
  assert.equal(results.checks.emberTraversal.sameIndices,true);
}
fs.writeFileSync(__dirname+(fixed?'/results-fixed.json':'/results.json'),JSON.stringify(results,null,2));
console.log(JSON.stringify(results,null,2));
module.exports={run,env,canvas,nodes,document,results};
