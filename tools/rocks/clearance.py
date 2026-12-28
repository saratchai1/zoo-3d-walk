"""Build a half-metre plant clearance grid from scans and both derived binaries."""
from pathlib import Path
import struct
import numpy as np
import base64
grid = np.zeros((220,248),dtype=np.uint8)
def stamp(v):
    x,z = np.floor((v[:,::2]-[120,20])*2).astype(int).T
    assert x.min()>=0 and x.max()<220 and z.min()>=0 and z.max()<248
    np.maximum.at(grid,(x,z),np.ceil(v[:,1]*10).clip(0,255).astype('u1'))
for name in ['rock-vertices.bin','africa-rocks.bin','africa-lining.bin']:
    data=Path(name).read_bytes()
    offset=0
    while offset<len(data):
        n,size,count=struct.unpack_from('<III',data,offset)
        offset+=12
        if name=='rock-vertices.bin':
            stamp(np.frombuffer(data,'<f4',size,offset).reshape(-1,3))
            offset+=size*8+count*4
        else:
            stamp(np.frombuffer(data,'<i2',size*3,offset).reshape(-1,3)*.01)
            offset+=size*12+count*2
cells=np.flatnonzero(grid)
pairs=np.column_stack([cells%256,cells//256,grid.ravel()[cells]]).astype('u1')
Path('rock-grid.js').write_text('// Derived max heights in decimetres. Regenerate with tools/rocks/clearance.py.\nexport default "'+base64.b64encode(pairs.tobytes()).decode()+'";\n')
