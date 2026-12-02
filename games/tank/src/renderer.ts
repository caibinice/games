import {drawBrick,drawSteel,drawRiver,drawForest,drawSnow,drawEagleInitial,drawEagleBroken} from './vendor/render/sprites/terrain';
import {drawTank} from './vendor/render/sprites/tank';
import {drawHelmet} from './vendor/render/sprites/helmet';
import {drawFlicker} from './vendor/render/sprites/flicker';
import {drawPowerUp} from './vendor/render/sprites/powerup';
import {drawExplosion,explosionSize} from './vendor/render/sprites/explosion';
import {tankColor} from './vendor/render/tankColor';
const reducedMotion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
const directions:Record<string, readonly [number,number]>={up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]};
function drawDust(c:CanvasRenderingContext2D,e:any){
 const t=e.age,duration=e.kind==='big'?400:145;
 if(!Number.isFinite(t)||t<0||t>=duration||reducedMotion?.matches)return;
 const life=t/duration,big=e.kind==='big',x=e.cx,y=e.cy;
 c.save();
 if(big&&life<.58){
  c.globalAlpha=.68*(1-life/.58);c.strokeStyle='#ffcb74';c.lineWidth=1.3;
  c.beginPath();c.arc(x,y,6+life*27,0,Math.PI*2);c.stroke();
 }
 c.globalAlpha=.95-life*.95;
 for(let i=0;i<(big?11:5);i++){
  const a=i*2.4+(x+y)%13*.34,r=3+life*((big?19:7)+(i%4)*3);
  c.fillStyle=life>.57?'#ac7360':i%3?'#ff9b43':'#fff2a9';
  c.fillRect(Math.round(x+Math.cos(a)*r),Math.round(y+Math.sin(a)*r+life*life*9),big&&i%5===0?3:2,2);
 }
 c.restore();
}
const spriteCache=new Map<string,HTMLCanvasElement>();
function sprite(ctx:CanvasRenderingContext2D,key:string,w:number,h:number,x:number,y:number,paint:(c:CanvasRenderingContext2D)=>void){
  let canvas=spriteCache.get(key);if(!canvas){canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;paint(canvas.getContext('2d')!);spriteCache.set(key,canvas);}
  ctx.drawImage(canvas,Math.round(x),Math.round(y));
}
// Store native-resolution terrain per canvas. A guest receives fresh map objects, so verify
// their cells before sharing the layer; a terrain version alone can collide across rooms/stages.
const maps=new WeakMap<HTMLCanvasElement,any>();
const terrainKeys=['bricks','steels','snows','rivers','forests'] as const;
function terrain(canvas:HTMLCanvasElement,m:any){
 let v=maps.get(canvas);
 if(v&&v.map===m&&v.version===m.version)return v;
 if(v&&v.map!==m&&v.version===m.version&&terrainKeys.every(k=>v.map[k].length===m[k].length&&v.map[k].every((x:boolean,i:number)=>x===m[k][i]))){v.map=m;return v;}
 const layer=()=>{const a=document.createElement('canvas');a.width=a.height=208;return a;};
 const floor=v?.floor??layer(),canopy=v?.canopy??layer(),water=v?.water??[layer(),layer()];
 const c=floor.getContext('2d')!,f=canopy.getContext('2d')!;
 c.fillStyle='#101413';c.fillRect(0,0,208,208);
 c.fillStyle='#171b18';for(let y=0;y<13;y++)for(let x=0;x<13;x++)if((x+y)%2)c.fillRect(x*16,y*16,16,16);
 m.forEachBrick((x:number,y:number)=>sprite(c,'brick'+((x+y)/4%2),4,4,x,y,a=>drawBrick(a,((x+y)/4)%2===0)));
 m.forEachSteel((x:number,y:number)=>sprite(c,'steel',8,8,x,y,drawSteel));
 m.forEachSnow((x:number,y:number)=>sprite(c,'snow',16,16,x,y,drawSnow));
 f.clearRect(0,0,208,208);m.forEachForest((x:number,y:number)=>sprite(f,'forest',16,16,x,y,drawForest));
 for(const i of [0,1] as const){const w=water[i].getContext('2d')!;w.clearRect(0,0,208,208);
   m.forEachRiver((x:number,y:number)=>sprite(w,'river'+i,16,16,x,y,a=>drawRiver(a,i)));
 }
 v={map:m,version:m.version,floor,canopy,water};maps.set(canvas,v);return v;
}
function baseAlert(c:CanvasRenderingContext2D,e:any,bullets:any[]){
 const t=bullets.some(b=>{
  if(b.side!=='bot')return false;
  const [dx,dy]=directions[b.direction]||[0,0],x=e.x+8-b.x,y=e.y+8-b.y,d=x*dx+y*dy;
  return d>=0&&d<53&&Math.abs(x*dy-y*dx)<9;
 });
 if(t){c.strokeStyle='#ff9a60';c.lineWidth=1;c.strokeRect(e.x-.5,e.y-.5,17,17);c.fillStyle='#ffe0a0';c.fillRect(e.x+7,e.y-9,2,4);c.fillRect(e.x+7,e.y-4,2,1);}
}
export async function loadAssets(){return{};}
export function draw(canvas:HTMLCanvasElement,g:any){
 const c=canvas.getContext('2d')!;c.imageSmoothingEnabled=false;c.fillStyle='#636363';c.fillRect(0,0,256,240);
 c.save();c.translate(8,16);c.fillStyle='#000';c.fillRect(0,0,208,208);
 const s=g.session,scene=s.scene;
 if(scene){const m=scene.map,time=scene.time;
  c.save();c.beginPath();c.rect(0,0,208,208);c.clip();
  const layers=terrain(canvas,m),water=Math.floor(time/600)%2 as 0|1;
  c.drawImage(layers.floor,0,0);c.drawImage(layers.water[water],0,0);
  if(m.eagle){sprite(c,'eagle'+m.eagleBroken,16,16,m.eagle.x,m.eagle.y,m.eagleBroken?drawEagleBroken:drawEagleInitial);if(!m.eagleBroken)baseAlert(c,m.eagle,scene.bullets);}
  for(const p of scene.powerUps)if(p.visible)sprite(c,'item'+p.name,16,16,p.x,p.y,a=>drawPowerUp(a,p.name));
  for(const t of scene.tanks){if(!t.alive||!t.visible)continue;
   const color=tankColor(t,time),shape=t.moving?Math.floor(time/80)%2:0;
   c.save();c.translate(Math.round(t.x)+8,Math.round(t.y)+8);c.rotate(({up:0,right:1,down:2,left:3}as any)[t.direction]*Math.PI/2);
   sprite(c,`tank/${t.side}/${t.level}/${color}/${shape}`,16,16,-8,-8,a=>drawTank(a,t.side,t.level,color,shape as 0|1));c.restore();
   if(t.helmetDuration>0){const h=(reducedMotion?.matches?0:Math.floor(time/130)%2) as 0|1;sprite(c,'helmet'+h,16,16,t.x,t.y,a=>drawHelmet(a,h));}
  }
  for(const b of scene.bullets){
   const x=Math.round(b.x),y=Math.round(b.y),[dx,dy]=directions[b.direction]||[0,0];
   const hostile=b.side==='bot',color=hostile?'#ed658c':'#ffc469';
   c.fillStyle=color;
   if(!reducedMotion?.matches)for(let i=3;i<7;i++)c.fillRect(x+1-dx*i,y+1-dy*i,1+(dy!==0?1:0),1+(dx!==0?1:0));
   if(hostile){
    // A bright diamond with a dark border reads against both brick and snow.
    c.fillStyle='#472333';c.fillRect(x-1,y,5,3);c.fillRect(x,y-1,3,5);
    c.fillStyle=color;c.fillRect(x,y,3,3);c.fillStyle='#fff0f1';c.fillRect(x+1,y,1,3);c.fillRect(x,y+1,3,1);
   }else{c.fillRect(x,y,3,3);c.fillStyle='#fff5ca';c.fillRect(x+1,y+1,2,2);}
  }
  for(const f of scene.flickers){const shape=f.shape();sprite(c,'spawn'+shape,16,16,f.x,f.y,a=>drawFlicker(a,shape));}
  c.drawImage(layers.canopy,0,0);
  for(const e of scene.explosions){drawDust(c,e);const shape=e.shape(),size=explosionSize(shape);sprite(c,'explosion'+shape,size,size,e.cx-size/2,e.cy-size/2,a=>drawExplosion(a,shape));}
  c.font='7px monospace';c.fillStyle='#fff';for(const p of scene.scorePopups)if(p.visible)c.fillText(String(p.score),p.x,p.y+6);
  c.restore();
 }
 c.restore();c.font='bold 9px monospace';c.fillStyle='#000';c.fillText('IP',225,150);c.fillText(g.cheats?.infiniteLives?'∞':String(Math.max(0,g.lives-1)),g.cheats?.infiniteLives?229:237,161);
 const remaining=scene?.remainingBotCount??20;for(let i=0;i<remaining;i++){const x=225+i%2*9,y=18+Math.floor(i/2)*10;c.fillStyle='#000';c.fillRect(x,y,6,7);c.fillRect(x+2,y-2,2,4);c.fillStyle='#636363';c.fillRect(x+2,y+3,2,2);}
 c.fillStyle='#000';c.fillRect(226,184,2,17);c.fillStyle='#000';c.fillRect(228,184,12,8);c.fillStyle='#636363';c.fillRect(231,186,7,4);c.fillStyle='#000';c.fillText(String(g.level).padStart(2,'0'),229,213);
 if(s.phase==='enter'){const h=s.curtain*104;c.fillStyle='#636363';c.fillRect(8,16,208,h);c.fillRect(8,224-h,208,h);if(s.curtain>.95){c.fillStyle='#000';c.font='bold 12px monospace';c.textAlign='center';c.fillText(`STAGE ${g.level}`,112,124);c.textAlign='left';}}
 if(s.phase==='statistics'){c.fillStyle='#000';c.fillRect(0,0,256,240);c.textAlign='center';c.font='bold 12px monospace';c.fillStyle='#e79c21';c.fillText('STAGE '+g.level,128,35);c.fillStyle='#fff';c.fillText('BATTLE REPORT',128,60);c.fillStyle='#e79c21';c.fillText(String(g.score).padStart(6,'0'),128,85);
  const kills=scene?.killInfo[0]||{};['basic','fast','power','armor'].forEach((type,i)=>{sprite(c,'report'+type,16,16,65,105+i*24,a=>drawTank(a,'bot',type as any,'silver',0));c.fillStyle='#fff';c.fillText(String(kills[type]||0).padStart(2,'0')+'  HITS',151,118+i*24);});c.textAlign='left';}
 if(s.phase==='gameover'){c.fillStyle='#d64b36';c.textAlign='center';c.font='bold 14px monospace';c.fillText('GAME',112,218-s.gameoverProgress*96);c.fillText('OVER',112,234-s.gameoverProgress*96);c.textAlign='left';}
}
