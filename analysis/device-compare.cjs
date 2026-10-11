const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {chromium}=require('C:/Users/Pawel/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const adb='C:/Users/Pawel/AppData/Local/Android/Sdk/platform-tools/adb.exe',serial=process.argv[2],pkg='com.cubemobilegames.emberfall.devtest';
const call=(...args)=>execFileSync(adb,['-s',serial,...args],{encoding:'utf8',timeout:30000,maxBuffer:16*1024*1024,windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));const out=path.join(__dirname,'device-results'),results=[];
(async()=>{
 const pid=call('shell','pidof',pkg).trim();call('forward','tcp:9223','localabstract:webview_devtools_remote_'+pid);
 const browser=await chromium.connectOverCDP('http://127.0.0.1:9223');const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('assets/web/index.html'));
 const cdp=await page.context().newCDPSession(page);
 const ev=async expression=>{const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const initial=page.url();
 for(const [version,url] of [['v12',initial.replace('index.html','index-original.html')],['v13',initial]]){
  await cdp.send('Page.navigate',{url});await sleep(9000);
  await ev("save.tut=Object.fromEntries(Object.keys(FEAT).map(k=>['t_'+k,1]));save.tut.t_jump=1;save.tut.t_relic=1;save.tut.t_endless=1;Snd.setMusic(false);Snd.setSfx(false);");
  for(const [name,setup] of [['menu','goMenu();'],['level-1','startLevel(0,{bot:1});'],['level-400','startLevel(399,{bot:1});'],['skins','goMenu();goSkins();']]){
   await ev(setup);await sleep(1500);
   const measured=await ev(`new Promise(resolve=>{const times=[],start=performance.now();let prev=0;function tick(ts){if(prev)times.push(ts-prev);prev=ts;if(performance.now()-start<12000)requestAnimationFrame(tick);else{times.sort((a,b)=>a-b);resolve({fps:times.length*1000/(performance.now()-start),p50:times[Math.floor(times.length*.5)],p95:times[Math.floor(times.length*.95)],p99:times[Math.floor(times.length*.99)],over34ms:times.filter(x=>x>34).length,frames:times.length});}}requestAnimationFrame(tick);})`);
   results.push({version,name,...measured});fs.writeFileSync(path.join(out,'comparison.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results[results.length-1]));
  }
 }
 await ev('goMenu();');await browser.close();call('forward','--remove','tcp:9223');
})().catch(e=>{console.error(e);process.exit(1);});
