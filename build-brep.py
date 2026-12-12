#!/usr/bin/env python3
"""Copy src/brep.js into index.html between the BREP markers (inside the GEO block)."""
import re, pathlib
root=pathlib.Path(__file__).parent
src=(root/'src/brep.js').read_text().strip()
html=(root/'index.html').read_text()
if '/*BREP-START*/' in html:
    html=re.sub(r'/\*BREP-START\*/.*?/\*BREP-END\*/',lambda m:src,html,count=1,flags=re.S)
else:
    assert html.count('/*GEO-END*/')==1
    html=html.replace('/*GEO-END*/',src+'\n/*GEO-END*/')
(root/'index.html').write_text(html)
print('brep embedded')
