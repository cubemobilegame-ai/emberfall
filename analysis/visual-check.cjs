const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('C:/Users/Pawel/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const out=path.join(__dirname,'visual');fs.mkdirSync(out,{recursive:true});
  const snapshots=[];
  for(const [name,file] of [['original','source-v12/assets/web/index.html'],['fixed','../project/assets/web/index.html']]){
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:2});
    const errors=[];page.on('pageerror',e=>errors.push(String(e)));
    await page.setContent(fs.readFileSync(path.join(__dirname,file),'utf8').replace(/^boot\(\);/m,'// boot disabled for deterministic image comparison'));
    await page.evaluate(async()=>{await document.fonts.ready;layout();Snd.sfx=()=>{};Snd.ride=()=>{};Snd.quiet=()=>{};Snd.setTrack=()=>{};let seed=12345;Math.random=mulberry32(seed);});
    for(const level of [0,19,199,399]){
      const data=await page.evaluate(n=>{Math.random=()=>.5;startLevel(n,{bot:1});time=2;parts=[];pops=[];ash.length=0;amb.length=0;game.paused=false;cam.x=game.r.x+300;ctx.setTransform(DPR,0,0,DPR,0,0);drawGame(1/60);return cv.toDataURL();},level);
      fs.writeFileSync(path.join(out,`${name}-level-${level+1}.png`),Buffer.from(data.split(',')[1],'base64'));
      snapshots.push({name,level:level+1,data});
    }
    await page.evaluate(()=>{game=null;time=2;mode='skins';show('skins');renderSkins();renderSkinPreviews();});
    await page.screenshot({path:path.join(out,`${name}-skins.png`),animations:'disabled'});
    const previews=await page.evaluate(()=>[...document.querySelectorAll('#skGrid .skc')].filter(el=>{const r=el.getBoundingClientRect();return r.left<innerWidth&&r.right>0&&r.top<innerHeight&&r.bottom>0;}).map(el=>({id:el.dataset.i,data:el.querySelector('canvas').toDataURL()})));
    snapshots.push({name,level:'skins',data:JSON.stringify(previews)});
    for(const tab of ['m','s']){
      const count=await page.evaluate(tab=>{skTab=tab;renderSkins();return document.querySelectorAll('#skGrid .skc').length;},tab);
      for(let i=0;i<count;i++){
        const data=await page.evaluate(i=>{const el=document.querySelectorAll('#skGrid .skc')[i];el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});renderSkinPreviews();return el.querySelector('canvas').toDataURL();},i);
        snapshots.push({name,level:`skin-${tab}-${i}`,data});
      }
    }
    if(errors.length)throw Error(JSON.stringify(errors));
    await page.close();
  }
  const result=snapshots.filter(x=>x.name==='original').map(x=>({level:x.level,identicalPNG:x.data===snapshots.find(y=>y.name==='fixed'&&y.level===x.level).data}));
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
  await browser.close();
  if(result.some(x=>!x.identicalPNG))process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
