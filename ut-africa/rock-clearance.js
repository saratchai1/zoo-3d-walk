import grid from "../rock-grid.js";
import revFGrid from "./rock-grid.js";

// Half-metre rock columns. The original tile ends at Z 144 m, while
// the Rev F rock arches extend south to Z 162.9 m in the web frame.
const width = 220, depth = 288;
const heights = new Uint8Array(width * depth);

function mergeGrid(encoded, stride) {
  const bytes = atob(encoded);
  for (let i = 0; i < bytes.length; i += 3) {
    const id = bytes.charCodeAt(i) + 256 * bytes.charCodeAt(i + 1);
    const cell = Math.floor(id / stride) * depth + id % stride;
    heights[cell] = Math.max(heights[cell], bytes.charCodeAt(i + 2));
  }
}
mergeGrid(grid, 248);

// Combine the source tile and Rev F before the first tree placement.
// The unified page maps ./rock-clearance.js here for landscape and gardens.
mergeGrid(revFGrid, depth);

export function touchesRock(x,y,z,radius,lowerCrown,baseRadius = .42) {
  const reach = Math.max(radius,baseRadius) + .39;
  const u = (x-120)*2, v = (z-20)*2;
  for (let i=Math.max(0, Math.floor(u-2*reach)); i<=Math.min(width-1,u+2*reach); i++)
    for (let j=Math.max(0, Math.floor(v-2*reach)); j<=Math.min(depth-1,v+2*reach); j++) {
      const h = heights[i*depth+j];
      if (!h) continue;
      const d = Math.hypot(i+.5-u,j+.5-v)*.5;
      if (d<=baseRadius+.36 && h/10>y-.18) return true;
      if (d<=radius+.39 && h/10>y+lowerCrown-.18) return true;
    }
  return false;
}
