import { playbackSession, resumeAudio } from './audio-compat.mjs';
const $=id=>document.getElementById(id), media=new Audio('./audio-check.mp3');
media.preload='none';let ctx,active=[],attempt=0;
function stop(){attempt++;media.pause();for(const o of active)try{o.stop();}catch{}active=[];}
function error(out,e){out.textContent='未能播放：'+(e.name||'播放失败')+'。请再点一次，或用 Safari 对照。';}
$('media').onclick=()=>{const out=$('media-out');stop();playbackSession();media.currentTime=0;out.textContent='正在请求播放…';const n=attempt;setTimeout(()=>{if(n===attempt&&media.paused&&out.textContent==='正在请求播放…')out.textContent='尚未开始，浏览器可能在等待资源或播放权限。';},3000);media.play().then(()=>{if(n===attempt)out.textContent='浏览器已开始播放音乐。';},e=>{if(n===attempt)error(out,e);});};
media.onended=()=>{$('media-out').textContent='音乐已播完。你应当听到三声。';};
$('synth').onclick=async()=>{const out=$('synth-out');stop();playbackSession();try{
  const C=window.AudioContext||window.webkitAudioContext;if(!C){out.textContent='这个浏览器没有合成音效接口。游戏会尝试使用普通播放器。';return;}ctx||=new C();out.textContent='正在启用音效…';
  const n=attempt;setTimeout(()=>{if(n===attempt&&ctx?.state!=='running')out.textContent='音效尚未恢复（'+(ctx?.state||'未知')+'）。返回前台再点一次。';},1800);
  if(!await resumeAudio(ctx))throw Error('声音未启用');
  if(document.hidden||n!==attempt)return;
  const now=ctx.currentTime;
  [392,523,659].forEach((hz,i)=>{const o=ctx.createOscillator(),g=ctx.createGain(),t=now+i*.31;o.frequency.value=hz;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.22,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.26);o.connect(g).connect(ctx.destination);o.onended=()=>{o.disconnect();g.disconnect();};o.start(t);o.stop(t+.27);active.push(o);});
  out.textContent='音效已启动（'+ctx.state+'）。你应当听到三声。';
}catch(e){error(out,e);}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',()=>{stop();void ctx?.close();ctx=null;});
