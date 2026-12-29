import * as T from "three";
import { touchesRock } from "./rock-clearance.js";

// December aerial review and 20 cm height bands from the tree meshes.
// Presentation-only horizontal scales and azimuth. Keep trunk origin and height.
// T081 crosses the measured R014 surface at its centre. Let the grid hide
// this proxy until verified, even when a narrower crown would fit.
const besideRock = new Map([
  ["DEER-T016", [1, 1, 0]],
  ["DEER-T038", [1, 1, 0]],
  ["DEER-T054", [0.48, 0.6, 115]],
  ["DEER-T073", [1, 1, 0]],
  ["DEER-T078", [0.58, 1, 95]],
  ["DEER-T086", [0.77, 1, 75]],
  ["DEER-T099", [1.0, 0.5, 165]],
  ["DEER-T107", [0.89, 1, 80]],
  ["DEER-T109", [1, 1, 0]],
  ["DEER-T112", [0.29, 0.9, 165]],
  ["DEER-T114", [0.77, 1, 60]],
  ["DEER-T116", [0.69, 1, 90]],
  ["DEER-T121", [1, 1, 0]],
  ["DEER-T122", [0.29, 1, 125]],
  ["DEER-T139", [0.42, 1, 50]],
  ["DEER-T167", [0.36, 0.5, 80]],
  ["DEER-T174", [0.3, 1, 85]],
]);
export function separateTrees(group, enabled) {
  // syncProxies restores original instance matrices before every change of mode.
  if (!enabled || group.name !== "africa") return;
  const hidden = new T.Matrix4().makeScale(0,0,0);
  group.traverse(m => {
    if (!m.userData.treeProfiles) return;
    const blocked = m.userData.blockedTrees ??= m.userData.treeOrigins.map(([x,z],i) => {
      const [y,r,base] = m.userData.treeProfiles[i];
      // Ignore low scan fragments at the planting bed, while preserving the crown test.
      return !besideRock.has(m.userData.treeIds[i]) && touchesRock(x,y+.52,z,r,base-.52,.18);
    });
    const matrix = new T.Matrix4();
    blocked.forEach((hit,i) => {
      if (hit) return m.setMatrixAt(i,hidden);
      const fit = besideRock.get(m.userData.treeIds[i]);
      if (!fit || (fit[0]===1 && fit[1]===1)) return;
      const [x,z] = m.userData.treeOrigins[i];
      const [a,b,deg] = fit;
      const c = Math.cos(deg*Math.PI/180), s = Math.sin(deg*Math.PI/180);
      const xx = a*c*c+b*s*s, zz = a*s*s+b*c*c, xz = (a-b)*s*c;
      const trim = new T.Matrix4().set(
        xx,0,xz,x-xx*x-xz*z, 0,1,0,0, xz,0,zz,z-xz*x-zz*z, 0,0,0,1
      );
      m.getMatrixAt(i,matrix);
      m.setMatrixAt(i,matrix.premultiply(trim));
    });
    m.instanceMatrix.needsUpdate = true;
  });
}
