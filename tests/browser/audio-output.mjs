// playwright-cli run-code --filename tests/browser/audio-output.mjs; run in a clean context.
async page => {
  const ctx=await page.context().browser().newContext(), p=await ctx.newPage(),base=new URL(page.url()).origin, results={};
  try {
    await p.addInitScript(()=>{
      const log=window.probe={peak:0,media:[],pass:()=>log.peak>0.001||log.media.some(a=>a.currentTime>.009)};
      if(window.AudioNode){
        const orig=AudioNode.prototype.connect,ins=new Map();
        AudioNode.prototype.connect=function(dest,...args){
          if(dest===this.context.destination && window.AnalyserNode && !(this instanceof AnalyserNode)){
            let a=ins.get(this.context);if(!a){a=this.context.createAnalyser();a.fftSize=512;ins.set(this.context,a);orig.call(a,dest);}
            orig.call(this,a,...args);return dest;
          }
          return orig.call(this,dest,...args);
        };
        const buf=new Uint8Array(512);setInterval(()=>{for(const a of ins.values()){a.getByteTimeDomainData(buf);for(const v of buf)log.peak=Math.max(log.peak,Math.abs(v-128)/128);}},8);
      }
      const start=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(!log.media.includes(this))log.media.push(this);return start.call(this);};
    });
    for(const id of ['lianliankan','paopaotang','tank','contra','racer','goose','pindou','pvz','zombie']){
      if(id==='lianliankan'||id==='paopaotang'){
        await p.goto(base+'/games/'+id+'/mobile.html',{waitUntil:'domcontentloaded'});
        await p.locator('[data-action=start]').click();
        if(id==='lianliankan')await p.locator('#board .tile:enabled').first().click();
      }else{
        await p.goto(base+'/games/audio-check.html',{waitUntil:'domcontentloaded'});
        await p.evaluate(async id=>{
          history.replaceState(null,'','/games/'+id+'/mobile.html');
          const m=await import('/games/'+id+'/'+(['goose','pindou'].includes(id)?'music':'audio')+'.mjs'), b=document.createElement('button');b.id='play-driver';b.textContent='Start';document.body.prepend(b);
          if(['goose','pindou'].includes(id)){
            const tune=new m.LoopMusic('./assets/audio/music-loop.mp3',{getContext:()=>new (window.AudioContext||window.webkitAudioContext)()});
            b.onclick=()=>tune.setPlaying(true);
          }else{
            const a=m.createAudio({music:true,sound:true});if(a.load)await a.load();
            b.onclick=()=>{
              a.unlock?.();
              if(id==='pvz'||id==='zombie'){a.setActive(true);a.sound(id==='pvz'?'plant':'shot');}
              else{a.setRunning(true);setTimeout(()=>a.play(id==='tank'?'bullet_shot':id==='racer'?'jet':'shot'),80);}
            };
          }
        },id);
        await p.locator('#play-driver').click();
      }
      await p.waitForFunction(()=>window.probe.pass(),undefined,{timeout:15000});
      results[id]=await p.evaluate(()=>({peak:+probe.peak.toFixed(3),playing:probe.media.filter(a=>a.currentTime>.009).map(a=>a.currentSrc.split('/').pop())}));
    }
    return results;
  }finally{await ctx.close();}
}
