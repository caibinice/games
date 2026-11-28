import type { RawStageConfig } from '../engine/types';

// Original expansion. 7 terrain families × 5 planned variations. No ROM data.
const themes = ['桥头火线','雪原会战','林地伏击','铁门封锁','岛链争夺','砖巷混战','要塞决胜'];
function authoredMap(chapter:number, variant:number) {
  const map = Array.from({length:13},() => Array(13).fill('X'));
  for(let y=1;y<12;y++) for(let x=0;x<13;x++){
    const side=Math.min(x,12-x), beat=(side+y*2+variant)%5;
    switch(chapter){
      case 0: if(y===3+variant%3||y===8)map[y][x]=side%3===1?'Bf':'R'; else if(beat===0)map[y][x]='Bc'; break;
      case 1: if((y+side+variant)%6<3)map[y][x]='S';else if(beat===0)map[y][x]=y%3?'Bf':'Tf';break;
      case 2: if((y+2*side+variant)%7<3)map[y][x]='F';else if(beat===2)map[y][x]='Bf';break;
      case 3: if((side+variant)%4===0&&(y+variant)%5<3)map[y][x]='Tf';else if(beat<2)map[y][x]='Bf';break;
      case 4: if((side+variant)%4<2&&(y+side)%6<3)map[y][x]='R';else if(beat===2)map[y][x]='F';else if(beat===0)map[y][x]='Bf';break;
      case 5: if((y+variant)%3!==0&&side%3!==2)map[y][x]=beat===0?'B3':beat!==1?'Bf':'X';break;
      default: if((y+variant)%4===0&&side%3!==2)map[y][x]=y<8?'Tf':'Bf';else if(beat===0)map[y][x]='F';else if(beat===2)map[y][x]='Bf';
    }
  }
  const walk = (x:number,y:number) => {if(!['X','S','F'].includes(map[y][x]))map[y][x]='X';};
  // Leave connected full-width corridors between both player and all enemy spawns.
  const north=2+variant%2, cross=5+(variant+chapter)%3, lanes=[2+(variant%3),10-(variant%3)];
  for(const y of [north,cross,10])for(let x=0;x<13;x++)walk(x,y);
  for(const x of [0,6,12])for(let y=0;y<=north;y++)walk(x,y);
  for(const x of lanes)for(let y=north;y<=10;y++)walk(x,y);
  for(const x of [4,8])for(let y=10;y<=12;y++)walk(x,y);
  map[11][5]='Bf';map[11][6]='Bc';map[11][7]='Bf';
  map[12][5]='Ba';map[12][6]='E';map[12][7]='B5';
  return map.map(row=>row.join(' '));
}
export const extraStages: RawStageConfig[] = Array.from({length:35},(_,i)=>{
  const chapter=Math.floor(i/5),variant=i%5,fast=4+(chapter+variant)%5,power=3+(chapter%4),armor=2+Math.floor(chapter/2);
  return {name:themes[chapter]+' '+(variant+1),difficulty:(chapter<2?2:chapter<5?3:4),map:authoredMap(chapter,variant),
    bots:[(20-fast-power-armor)+'*basic',fast+'*fast',power+'*power',armor+'*armor']};
});
