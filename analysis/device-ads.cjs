const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {chromium}=require('C:/Users/Pawel/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const adb='C:/Users/Pawel/AppData/Local/Android/Sdk/platform-tools/adb.exe',pkg='com.cubemobilegames.emberfall.devtest',serial=process.argv[2];
const out=path.join(__dirname,'device-results'),results=[];
const call=(...args)=>execFileSync(adb,['-s',serial,...args],{encoding:'utf8',timeout:15000,maxBuffer:16*1024*1024,windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const pid=call('shell','pidof',pkg).trim();call('forward','tcp:9223','localabstract:webview_devtools_remote_'+pid);
 const browser=await chromium.connectOverCDP('http://127.0.0.1:9223');const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('assets/web/index.html'));
 const cdp=await page.context().newCDPSession(page);const ev=async expression=>{const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 await ev("Ads.post({type:'test_ads',on:true});");await sleep(10000);
 for(const type of ['interstitial','rewarded']){
  await ev(`startLevel(0);pauseGame(${type==='interstitial'});window.testAdResult=null;Ads.${type}(${type==='rewarded'?"'audit'":''}).then(v=>window.testAdResult=v);true;`);
  let adActivitySeen=false,closeClicks=0,answer=null;const start=Date.now();
  while(Date.now()-start<55000){
   await sleep(1500);
   const top=call('shell','dumpsys','activity','activities');
   const isAd=/mResumedActivity:.*emberfall\.devtest.*AdActivity/.test(top);adActivitySeen=adActivitySeen||isAd;
   if(isAd){
    if(closeClicks===0)fs.writeFileSync(path.join(out,'ad-'+type+'.png'),execFileSync(adb,['-s',serial,'exec-out','screencap','-p'],{timeout:15000,maxBuffer:16*1024*1024,windowsHide:true}));
    try{
     call('shell','uiautomator','dump','/sdcard/emberfall-test-ui.xml');const xml=call('shell','cat','/sdcard/emberfall-test-ui.xml');fs.writeFileSync(path.join(out,'ad-'+type+'-ui.xml'),xml);
     const candidates=[...xml.matchAll(/<node\b[^>]*>/g)].map(m=>m[0]).filter(n=>/enabled="true"/.test(n)&&/content-desc="(?:Close ad|Close|Dismiss|Zamknij)[^"]*"|text="(?:Close|Zamknij)"|resource-id="[^"]*(?:close_button|closeButton)[^"]*"/i.test(n));
     if(candidates.length){const b=candidates[0].match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);if(b){call('shell','input','tap',String(Math.round((+b[1]+ +b[3])/2)),String(Math.round((+b[2]+ +b[4])/2)));closeClicks++;}}
    }catch(error){console.log('UI close unavailable: '+error.message.split('\n')[0]);}
   }
   answer=await ev('window.testAdResult');if(answer!==null)break;
  }
  const state=await ev('({paused:game.paused,manual:!!game.manualPaused,reasons:[...appPauses],pending:Object.keys(Ads.pend).length})');
  const row={type,adActivitySeen,closeClicks,result:answer,state,callbackCompleted:answer!==null,pass:adActivitySeen&&answer!==null&&state.pending===0&&!state.reasons.includes('ad')&&(type==='interstitial'?state.paused:!state.paused)};
  results.push(row);fs.writeFileSync(path.join(out,'ads.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(row));
  if(answer===null)break;
 }
 await ev('goMenu();');await browser.close();call('forward','--remove','tcp:9223');
 call('shell','rm','-f','/sdcard/emberfall-test-ui.xml');
})().catch(error=>{console.error(error);process.exit(1);});
