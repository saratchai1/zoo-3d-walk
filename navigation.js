const moves=[[1,0],[-1,0],[0,1],[0,-1]];
const key=(x,z)=>x+","+z;
export function createNavigation(data){
  const cells=new Map();
  const surfaces=Object.entries(data.zones).map(([id,zone])=>{
    for(const [x,z,h] of zone.rows){
      cells.set(key(x,z),{x,z,y:h/100,zone:id});
    }
    return {...zone,id};
  });
  const connected=(a,b)=>b && (a.zone==="africa")===(b.zone==="africa") && Math.abs(a.y-b.y)<=.45001;
  function closest(x,z,y,zone){
    let best,dist=Infinity;
    for(const dx of [0,1]) for(const dz of [0,1]){
      const p=cells.get(key(Math.floor(x)+dx,Math.floor(z)+dz));
      if(!connected({zone,y},p)) continue;
      const d=Math.hypot(x-p.x,z-p.z);
      if(d<dist){best=p;dist=d;}
    }
    return dist<.79?best:null;
  }
  function floor(x,z,person){
    const p=closest(x,z,person.y,person.zone);
    if(!p) return null;
    const previous=closest(person.x,person.z,person.y,person.zone);
    if(previous && p.x!==previous.x && p.z!==previous.z){
      const side=cells.get(key(p.x,previous.z)), other=cells.get(key(previous.x,p.z));
      if(![side,other].some(mid=>connected(p,mid)&&connected(previous,mid))) return null;
    }
    return {zone:p.zone,y:p.y};
  }
  function route(from,destination){
    const start=closest(from.x,from.z,from.y,from.zone);
    const [x,,z]=data.zones[destination].spawn;
    const end=cells.get(key(x,z));
    if(!start||!end) return null;
    const previous=new Map([[start,null]]),queue=[start];
    for(let i=0;i<queue.length;i++){
      const p=queue[i];
      if(p===end){
        const path=[];
        for(let q=p;q;q=previous.get(q)) path.push(q);
        return path.reverse();
      }
      for(const [dx,dz] of moves){
        const q=cells.get(key(p.x+dx,p.z+dz));
        if(!connected(p,q)||previous.has(q)) continue;
        previous.set(q,p);
        queue.push(q);
      }
    }
    return null;
  }
  return {surfaces,route,floor};
}

