const DELTAS=[[1,0],[-1,0],[0,1],[0,-1]];
const key=(x,z)=>x+","+z;

export function createNavigation(data) {
  const surfaces = Object.entries(data.zones).map(([id,zone]) => ({
    id, cells:new Map(zone.rows.map(([x,z,h])=>[key(x,z),h/100])),...zone
  }));
  const byId=new Map(surfaces.map(zone=>[zone.id,zone]));
  const portals=new Map();
  for(const link of data.links){
    const [a,b]=link.points;
    portals.set(link.a+"/"+key(a[0],a[2]),[link.b,b]);
    portals.set(link.b+"/"+key(b[0],b[2]),[link.a,a]);
  }
  function floor(x,z,height) {
    const candidates=[];
    for(const zone of surfaces){
      const x0=Math.floor(x), z0=Math.floor(z);
      let total=0, weight=0, minDistance=Infinity;
      for(let i=0;i<2;i++) for(let j=0;j<2;j++){
        const y=zone.cells.get(key(x0+i,z0+j));
        if(y===undefined || Math.abs(y-height)>.7) continue;
        const d=Math.hypot(x-x0-i,z-z0-j);
        minDistance=Math.min(minDistance,d);
        const w=1/Math.max(.05,d);
        total+=w*y; weight+=w;
      }
      if(weight && minDistance<.9) candidates.push({y:total/weight,zone:zone.id});
    }
    for(const link of data.links){
      if(!link.virtual) continue;
      const [a,b]=link.points;
      const dx=b[0]-a[0],dz=b[2]-a[2];
      const t=((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz);
      if(t<0 || t>1) continue;
      const y=a[1]+t*(b[1]-a[1]);
      const distance=Math.hypot(x-a[0]-t*dx,z-a[2]-t*dz);
      if(distance<=1.25 && Math.abs(y-height)<.75) candidates.push({y,bridge:true,zone:t<.5?link.a:link.b});
    }
    return candidates.sort((a,b)=>Math.abs(a.y-height)-Math.abs(b.y-height))[0];
  }
  function route(from, destination) {
    const start=[from.zone,Math.round(from.x),Math.round(from.z)];
    const field=byId.get(start[0]);
    if(!field.cells.has(key(start[1],start[2]))) return null;
    const goal=byId.get(destination).spawn;
    const nodeKey=([id,x,z])=>id+"/"+key(x,z);
    const queue=[start], previous=new Map([[nodeKey(start),null]]);
    for(let i=0;i<queue.length;i++){
      const current=queue[i], [id,x,z]=current;
      const cells=byId.get(id).cells, currentKey=nodeKey(current);
      if(id===destination&&x===goal[0]&&z===goal[2]){
        const path=[];
        for(let step=current;step;step=previous.get(nodeKey(step))){
          const [zone,sx,sz]=step;
          path.push({x:sx,z:sz,y:byId.get(zone).cells.get(key(sx,sz)),zone});
        }
        return path.reverse();
      }
      const next=DELTAS.map(([dx,dz])=>[id,x+dx,z+dz]).filter(([,nx,nz])=>
        Math.abs(cells.get(key(nx,nz))-cells.get(key(x,z)))<=.45);
      const exit=portals.get(currentKey);
      if(exit) next.push([exit[0],exit[1][0],exit[1][2]]);
      for(const node of next){
        const k=nodeKey(node);
        if(previous.has(k)) continue;
        previous.set(k,current); queue.push(node);
      }
    }
    return null;
  }
  return {floor,route,surfaces};
}
