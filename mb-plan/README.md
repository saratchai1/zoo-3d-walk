# Wild Atlas • Master plan and HAE04 R83

Open [the plan](../master-r83.html), [the habitat](../master-r83.html?view=Z0), [the bank](../master-r83.html?view=buffalo-walk) or [six image comparisons](../master-r83-compare.html). Serve the repository root via HTTP(S). This entry point uses the existing survey tiles, site layers, navigation dataset, registered imagery and Three.js vendor files. It leaves the default site and previous viewers in place.

## Display layers

- As-Built restores the original survey geometry, materials and water surface. Use the approved survey and drawing deliverables for measurements.
- In the rendered view HAE04 uses three new rock LODs and the existing masked source tiles. The bank uses an independent position attribute. A coordinate check gates the nine adjusted vertices. Maximum vertical display offset is 0.8643 m. The original positions and normals stay intact.
- Two projected fragments SH-S40-01 and SH-S40-02 have a horizontal adjustment of up to 1.458 m in the presentation copies. X, elevation, indices and points within 12 cm of the reference scan were retained. The near mesh moved 529 vertices across both fragments. These surface estimates do not resolve the unknown geometry beneath the cliff.
- The entry building uses a lightweight overview with 134,715 original triangles and simplified colours. The detailed view loads PB1_BUILDING_R18_Web.glb in its place. The R18_ASIA_RAW parent and (100,0,-50) web translation are applied once. No additional vertical datum correction was assumed.
- Nearby higher-resolution meshes are requested on demand and released after eight seconds away. The mobile profile uses the middle LOD. Use the comparison page when WebGL 2 is unavailable.

## Navigation and testing

The measured 1 m walk grid and 0.45 m maximum height step are retained. The derived 0.125 m raster checks rock clearance and allows offsets of up to 0.25 m per axis inside supported cells. Crane and Africa require point selection from the buffalo area. Automatic walks use only the connected buffalo, deer and elephant area. This screen is for virtual exploration only.

Checks covered desktop Chrome and an emulated 390 x 844 touch viewport, mode switching, rock clearance along the six directed routes, rendered comparisons and the WebGL 2 fallback. Physical iOS devices and native Safari remain unverified.
