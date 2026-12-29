import * as T from 'three';
import {finish} from '../landscape.js?rock24';

// The original mixed elephant/deer GLB remains intact. Show this mask only
// when the matching R83 layer is ready. mesh_35_3 is the former bridge deck.
export const deerMask={
 mesh_17:[256870,1048041,0],
 mesh_17_1:[11677,34887,43669],
 mesh_35_3:[358,1068,45123]
};
const finishes=[
 [1.05,1.00,.92], // fill and soil
 [1.16,1.03,.80], // sheltered roof
 [1.78,1.66,1.45], // columns and walls
 [1.36,1.34,1.32] // concrete
].map(rgb=>new T.MeshStandardMaterial({
 color:new T.Color(...rgb),vertexColors:true,side:T.DoubleSide,roughness:.94
}));
for(const material of finishes)finish(material,"stone");
export function deerMaterial(g,parts,stone){
 if(parts.length!==416)throw Error('Mismatched R83 deer tile');
 const ends=[345,383,392,404,416];
 let i=0,first=0;
 ends.forEach((end,materialIndex)=>{
  let count=0;
  while(i<end)count+=parts[i++].num;
  g.addGroup(first,count,materialIndex);
  first+=count;
 });
 return [stone,...finishes];
}
