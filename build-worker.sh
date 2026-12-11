#!/bin/sh
# Rebuilds the background cutting worker and embeds it in index.html.
# Needs: npm i three@0.160.0 three-bvh-csg@0.0.16 three-mesh-bvh@0.7.3 esbuild
set -e
npx esbuild src/csg-worker.js --bundle --minify --format=esm --outfile=/tmp/csg-worker.min.js
python3 - <<'PY'
import re
w=open('/tmp/csg-worker.min.js').read().replace('</script','<\\/script')
s=open('index.html').read()
s=re.sub(r'(<script id="csgw" type="text/plain">).*?(</script>)',lambda m:m.group(1)+w+m.group(2),s,flags=re.S)
open('index.html','w').write(s)
print('worker embedded:',len(w),'bytes')
PY
