import { rockSpans } from './clearance.js';

// World coordinates are X east, Z south, Y up, metres. The graph remains the
// survey's original 1 m grid. A local offset up to 25 cm from a cell centre
// allows the camera to skirt an obstruction within a supported floor cell.
const SIZE = 3200, STRIDE = 400, OFFSET = 48;
const steps = [STRIDE, -STRIDE, 1, -1];
const offsetX = [0, 0, 0, 1, -1, 1, -1, 1, -1];
const offsetZ = [0, 1, -1, 0, 0, 1, -1, -1, 1];
const slot = (x,z) => (x+OFFSET)*STRIDE + z+OFFSET;
const pixel = (x,z) => Math.round((x+OFFSET)*8)*SIZE + Math.round((z+OFFSET)*8);
const validStep = (a,b) => !!b && (a.zone==='africa')===(b.zone==='africa') && Math.abs(a.y-b.y)<=.45001;

function loadMask(){
  const spans=atob(rockSpans), bits=new Uint8Array(280*SIZE);
  let n=0,shift=0,start=0,on=false;
  for(let k=0;k<spans.length;k++){
    const byte=spans.charCodeAt(k);
    n|=(byte&127)<<shift;
    if(byte&128){ shift+=7; continue; }
    if(on)for(let i=start;i<start+n;i++)bits[i>>3]|=1<<(i&7);
    start+=n; on=!on; n=shift=0;
  }
  return i=>!!(bits[i>>3]&(1<<(i&7)));
}
const obstacle=loadMask();
const blocked=(x,z)=>obstacle(pixel(x,z));

// Test the whole segment, even at the largest manual frame step.
function clear(x,z,u,v){
  const n=Math.max(1,Math.ceil(Math.hypot(x-u,z-v)*24));
  for(let i=0;i<=n;i++)if(blocked(x+(u-x)*i/n,z+(v-z)*i/n))return false;
  return true;
}
export function createNavigation(data){
  const list=[], cells=new Array(280*STRIDE);
  for(const [id,zone] of Object.entries(data.zones)){
    for(const [x,z,h] of zone.rows){
      const c={x,z,y:h/100,zone:id,index:list.length,key:slot(x,z)};
      list.push(c);cells[c.key]=c;
    }
  }
  const count=list.length*9;
  // Within-cell edges and across-cell edges are always cardinal. No diagonals,
  // no edge bypassing a missing survey cell and no Africa-to-Asia crossings.
  const edges=new Uint8Array(count),open=new Uint8Array(count);
  const link=new Int32Array(count*4);
  for(const c of list){
    const p=pixel(c.x,c.z);
    for(let m=0;m<9;m++){
      const j=c.index*9+m;
      const px=p+2*offsetX[m]*SIZE+2*offsetZ[m];
      if(obstacle(px)) continue;
      open[j]=1;
      for(let d=0;d<4;d++){
        const dx=d===0?1:d===1?-1:0,dz=d===2?1:d===3?-1:0;
        let x=offsetX[m]+dx,z=offsetZ[m]+dz,other=c,len=2;
        if(Math.abs(x)>1||Math.abs(z)>1){
          other=cells[c.key+steps[d]];
          if(!validStep(c,other))continue;
          x-=3*dx;z-=3*dz;len=4;
        }
        let ok=true;
        for(let t=1;t<=len;t++)if(obstacle(px+t*(dx*SIZE+dz))){ok=false;break;}
        if(!ok)continue;
        const m2=offsetX.findIndex((a,i)=>a===x&&offsetZ[i]===z);
        link[j*4+edges[j]++]=other.index*9+m2;
      }
    }
  }
  const queue=new Int32Array(count),component=new Int32Array(count);
  let group=0;
  for(let j=0;j<count;j++){
    if(component[j]||!open[j])continue;
    let end=1;queue[0]=j;component[j]=++group;
    for(let head=0;head<end;head++){
      const p=queue[head];
      for(let t=0;t<edges[p];t++){
        const q=link[p*4+t];
        if(!component[q]){component[q]=group;queue[end++]=q;}
      }
    }
  }
  function spawn(id){
    const [x,,z]=data.zones[id].spawn;
    return cells[slot(x,z)].index*9;
  }
  for(const [id,targets] of Object.entries(data.reachable)){
    const area=component[spawn(id)];
    data.reachable[id]=targets.filter(t=>area&&component[spawn(t)]===area);
  }
  const surfaces=Object.entries(data.zones).map(([id,zone])=>({
    ...zone,id,rows:zone.rows.filter(([x,z])=>!blocked(x,z))
  }));
  function closest(x,z,y,zone){
    let best,dist=.79;
    for(const dx of [0,1])for(const dz of [0,1]){
      const p=cells[slot(Math.floor(x)+dx,Math.floor(z)+dz)];
      if(!validStep({zone,y},p))continue;
      const d=Math.hypot(x-p.x,z-p.z);
      if(d<dist){best=p;dist=d;}
    }
    return best;
  }
  function floor(x,z,person){
    if(!clear(person.x,person.z,x,z))return null;
    let previous=closest(person.x,person.z,person.y,person.zone);
    if(!previous)return null;
    const n=Math.max(1,Math.ceil(Math.hypot(x-person.x,z-person.z)*8));
    for(let i=1;i<=n;i++){
      const p=closest(person.x+(x-person.x)*i/n,person.z+(z-person.z)*i/n,previous.y,previous.zone);
      if(!p)return null;
      if(p.x!==previous.x&&p.z!==previous.z){
        const a=cells[slot(p.x,previous.z)],b=cells[slot(previous.x,p.z)];
        if(![a,b].some(mid=>validStep(p,mid)&&validStep(previous,mid)))return null;
      }
      previous=p;
    }
    if(!validStep(person,previous))return null;
    return {zone:previous.zone,y:previous.y};
  }
  function point(n){
    const c=list[Math.floor(n/9)];
    return {x:c.x+offsetX[n%9]*.25,z:c.z+offsetZ[n%9]*.25,y:c.y,zone:c.zone};
  }
  function route(from,destination){
    const c=closest(from.x,from.z,from.y,from.zone);
    if(!c||!data.reachable[from.zone].includes(destination))return null;
    const goal=spawn(destination);
    if(!component[goal])return null;
    let start=-1,best=Infinity;
    for(let i=c.index*9;i<c.index*9+9;i++){
      if(component[i]!==component[goal])continue;
      const p=point(i);const dist=Math.hypot(p.x-from.x,p.z-from.z);
      if(dist<best&&clear(from.x,from.z,p.x,p.z)){best=dist;start=i;}
    }
    if(start<0)return null;
    const prev=new Int32Array(count).fill(-1);
    prev[start]=start;queue[0]=start;
    let end=1;
    for(let head=0;head<end;head++){
      const p=queue[head];
      if(p===goal){
        const path=[];
        for(let q=p;;q=prev[q]){
          const a=point(q),b=path.at(-1),c=path.at(-2);
          if(c&&a.zone===b.zone&&a.zone===c.zone&&a.y===b.y&&a.y===c.y&&
            ((a.x===b.x&&a.x===c.x)||(a.z===b.z&&a.z===c.z)))path.pop();
          path.push(a);
          if(q===start)break;
        }
        return path.reverse();
      }
      for(let t=0;t<edges[p];t++){
        const q=link[p*4+t];if(prev[q]!==-1)continue;
        prev[q]=p;queue[end++]=q;
      }
    }
    return null;
  }
  return {surfaces,route,floor,blocked};
}
