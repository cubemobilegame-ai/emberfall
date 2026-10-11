// Tests the isolated release APK on the explicitly selected physical device.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require('C:/Users/Pawel/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const adb='C:/Users/Pawel/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const serial=process.argv[2],pkg='com.cubemobilegames.emberfall.devtest';
if(!serial)throw Error('Pass the ADB device serial as the first argument');
const out=path.join(__dirname,'device-results');fs.mkdirSync(out,{recursive:true});
const call=(...args)=>execFileSync(adb,['-s',serial,...args],{timeout:30000,maxBuffer:16*1024*1024,encoding:'utf8',windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const result={package:pkg,device:{serial,android:call('shell','getprop','ro.build.version.release').trim(),soc:call('shell','getprop','ro.soc.model').trim()},checks:[],performance:[],errors:[]};
function save(){fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));}
const screenshot=name=>fs.writeFileSync(path.join(out,name+'.png'),execFileSync(adb,['-s',serial,'exec-out','screencap','-p'],{timeout:30000,maxBuffer:16*1024*1024,windowsHide:true}));
(async()=>{
  let pid='';for(let attempt=0;attempt<20&&!pid;attempt++){try{pid=call('shell','pidof',pkg).trim();}catch{}if(!pid)await sleep(500);}if(!pid)throw Error('Test app is not running');
  result.pid=pid;
  call('forward','tcp:9223','localabstract:webview_devtools_remote_'+pid);
  let browser;for(let attempt=0;attempt<20&&!browser;attempt++){try{browser=await chromium.connectOverCDP('http://127.0.0.1:9223',{timeout:2000});}catch{await sleep(500);}}if(!browser)throw Error('WebView debugger unavailable');
  const pages=browser.contexts().flatMap(c=>c.pages());
  const page=pages.find(p=>p.url().includes('assets/web/index.html'));if(!page)throw Error('Game WebView not found: '+pages.map(p=>p.url()).join(','));
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Runtime.enable');cdp.on('Runtime.exceptionThrown',e=>{result.errors.push(e.exceptionDetails.text+': '+JSON.stringify(e.exceptionDetails.exception||{}));save();});
  const evaluate=async expression=>{const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const check=async(name,expression)=>{const value=await evaluate(expression);result.checks.push({name,value});console.log(JSON.stringify({check:name,value}));save();};
  const memory=()=>call('shell','dumpsys','meminfo',pkg);
  let state;for(let attempt=0;attempt<20;attempt++){try{state=await evaluate('layout();({mode,hidden:document.hidden,width:W,height:H})');if(!state.hidden&&state.width>100&&state.height>100&&state.mode==='menu')break;}catch{}await sleep(500);}
  if(state.hidden||state.width<100||state.height<100)throw Error('Screen/WebView is not visible: '+JSON.stringify(state));
  result.layout=await evaluate('({width:W,height:H,dpr:DPR,deviceDpr:devicePixelRatio,userAgent:navigator.userAgent})');
  fs.writeFileSync(path.join(out,'memory-start.txt'),memory());
  screenshot('menu');
  await check('menu demo does not alter player stats',`new Promise(resolve=>{const before={flips:save.totalFlips,relics:save.totalRelics};setTimeout(()=>resolve({before,after:{flips:save.totalFlips,relics:save.totalRelics},pass:before.flips===save.totalFlips&&before.relics===save.totalRelics}),3000);})`);
  await evaluate("save.tut=Object.fromEntries(Object.keys(FEAT).map(k=>['t_'+k,1]));save.tut.t_jump=1;save.tut.t_relic=1;save.tut.t_endless=1;");
  await check('manual pause freezes rider and rejects jump',`(()=>{startLevel(0);pauseGame(true);const before={x:game.r.x,t:game.t};const jumpAccepted=jump();return new Promise(resolve=>setTimeout(()=>resolve({before,after:{x:game.r.x,t:game.t},jumpAccepted,pass:game.r.x===before.x&&game.t===before.t&&!jumpAccepted}),1000));})()`);
  await check('ad reason preserves manual pause',`(()=>{appPause('ad');appResume('ad');const kept=game.paused;pauseGame(false);return {pass:kept&&!game.paused,manualKept:kept};})()`);
  await evaluate('startLevel(0);');
  call('shell','input','tap','1200','650');await sleep(150);
  await check('Android touch dispatch triggers jump','({pass:!game.r.on&&game.r.jumped,on:game.r.on,jumped:game.r.jumped,airTime:game.r.airT})');
  await evaluate('pauseGame(false);');
  const before=await evaluate('({x:game.r.x,t:game.t})');
  call('shell','input','keyevent','KEYCODE_HOME');await sleep(1500);
  const hidden=await evaluate('({x:game.r.x,t:game.t,paused:game.paused,reasons:[...appPauses]})');
  call('shell','am','start','-n',pkg+'/com.cubemobilegames.emberfall.MainActivity');await sleep(1500);
  const resumed=await evaluate('({x:game.r.x,t:game.t,paused:game.paused,reasons:[...appPauses]})');
  result.checks.push({name:'physical HOME/resume',value:{before,hidden,resumed,pass:hidden.paused&&!resumed.paused&&resumed.t>hidden.t}});save();console.log('Completed physical HOME/resume');
  await check('respawn clears flight state',`(()=>{pauseGame(true);Object.assign(game.r,{assist:1,fromJump:true,jhT:.1,landT:4,lastJumpLand:true});respawn();const ok=game.r.assist===undefined&&game.r.fromJump===undefined&&game.r.lastJumpLand===undefined;return {pass:ok,x:game.r.x};})()`);
  await check('endless countdown starts play',`(()=>{startLevel(-1);const atStart=game.paused;return new Promise(resolve=>setTimeout(()=>resolve({initiallyPaused:atStart,countdown:game.countdown,paused:game.paused,t:game.t,pass:atStart&&!game.countdown&&!game.paused&&game.t>0}),5000));})()`);
  async function measure(name,setup,duration=15000){
    await evaluate(setup);await sleep(1500);
    const data=await evaluate(`new Promise(resolve=>{const samples=[],start=performance.now();let prev=0;function sample(ts){if(prev)samples.push(ts-prev);prev=ts;if(performance.now()-start<${duration})requestAnimationFrame(sample);else{const end=performance.now();samples.sort((a,b)=>a-b);resolve({durationMs:end-start,frames:samples.length,fps:samples.length*1000/(end-start),p50:samples[Math.floor(samples.length*.5)],p95:samples[Math.floor(samples.length*.95)],p99:samples[Math.floor(samples.length*.99)],max:samples[samples.length-1],over20ms:samples.filter(x=>x>20).length,over34ms:samples.filter(x=>x>34).length,position:game&&game.r.x,heapBytes:performance.memory&&performance.memory.usedJSHeapSize});}}requestAnimationFrame(sample);})`);
    result.performance.push({name,...data});console.log(JSON.stringify({performance:name,...data}));save();screenshot(name.replace(/[^a-z0-9-]/gi,'-'));
  }
  await measure('menu','goMenu();');
  for(const n of [0,19,199,399])await measure('level-'+(n+1),`startLevel(${n},{bot:1});`);
  await measure('skins',"goMenu();goSkins();");
  await measure('endless','startLevel(-1,{bot:1});',30000);
  fs.writeFileSync(path.join(out,'memory-end.txt'),memory());
  fs.writeFileSync(path.join(out,'app-log.txt'),call('logcat','-d','--pid='+pid,'-v','threadtime'));
  result.checks.push({name:'runtime JavaScript exceptions',value:{pass:result.errors.length===0,count:result.errors.length}});
  await evaluate('goMenu();');save();await browser.close();call('forward','--remove','tcp:9223');
  console.log('DEVICE TESTS COMPLETED');
})().catch(error=>{result.fatal=String(error);save();console.error(error);process.exitCode=1;});
