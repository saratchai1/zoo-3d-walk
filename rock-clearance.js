import grid from "./rock-grid.js";

// Sparse half-metre rock columns. Test roots, braces and canopy separately.
const heights = new Uint8Array(220 * 248);
const bytes = atob(grid);
for (let i = 0; i < bytes.length; i += 3)
  heights[bytes.charCodeAt(i) + 256 * bytes.charCodeAt(i+1)] = bytes.charCodeAt(i+2);

export function touchesRock(x,y,z,radius,lowerCrown,baseRadius = .42) {
  const reach = Math.max(radius,baseRadius) + .39;
  const u = (x-120)*2, v = (z-20)*2;
  for (let i=Math.max(0, Math.floor(u-2*reach)); i<=Math.min(219,u+2*reach); i++)
    for (let j=Math.max(0, Math.floor(v-2*reach)); j<=Math.min(247,v+2*reach); j++) {
      const h = heights[i*248+j];
      if (!h) continue;
      const d = Math.hypot(i+.5-u,j+.5-v)*.5;
      if (d<=baseRadius+.36 && h/10>y-.18) return true;
      if (d<=radius+.39 && h/10>y+lowerCrown-.18) return true;
    }
  return false;
}
