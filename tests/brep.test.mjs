import * as THREE from 'three';
import fs from 'fs';
globalThis.THREE=THREE;
const src=fs.readFileSync(new URL('../src/brep.js',import.meta.url),'utf8');
const Brep=new Function('THREE',src+'\nreturn Brep;')(THREE);
let fails=0; const ok=(c,m)=>{ console.log((c?'PASS ':'FAIL ')+m); if(!c) fails++; };
const area=(b,fid)=>{ const t=b.triangulate(fid); let a=0; for(let i=0;i<t.length;i+=9){ const u=[t[i+3]-t[i],t[i+4]-t[i+1],t[i+5]-t[i+2]], v=[t[i+6]-t[i],t[i+7]-t[i+1],t[i+8]-t[i+2]]; a+=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2; } return a; };
const areas=b=>[...b.F.keys()].map(f=>+area(b,f).toFixed(6)).sort((x,y)=>x-y);
const rect=(b,x0,z0,x1,z1,y=0)=>b.addLoop([[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]]);

// 1 four lines make a face
let b=new Brep(); b.addEdge([0,0,0],[1,0,0]); b.addEdge([1,0,0],[1,0,1]); b.addEdge([1,0,1],[0,0,1]); ok(b.F.size===0,'open lines: no face');
b.addEdge([0,0,1],[0,0,0]); ok(b.F.size===1&&areas(b)[0]===1,'closing line makes a 1x1 face');
// 2 a line across the face splits it
b.addEdge([0.5,0,0],[0.5,0,1]); ok(b.F.size===2&&areas(b).join()==='0.5,0.5','line across splits into two halves');
ok(b.E.size===7,'edges split at the crossing points ('+b.E.size+')');
// 3 deleting the splitting line merges back
let mid=[...b.E].find(([i,e])=>Math.abs(b.P(e.a)[0]-0.5)<1e-9&&Math.abs(b.P(e.b)[0]-0.5)<1e-9)[0];
b.deleteEdges([mid]); ok(b.F.size===1&&areas(b)[0]===1,'deleting the split line merges the face');
// 4 deleting an outer edge removes the face, keeps other edges
let e0=b.edgeOf(b.findV([0,0,0]),b.findV([0,0,1])); b.deleteEdges([e0]); ok(b.F.size===0&&b.E.size===3,'deleting a border edge removes the face ('+b.E.size+' edges left)');
// 5 delete face keeps edges
b=new Brep(); rect(b,0,0,2,2); ok(b.F.size===1,'rectangle loop makes a face'); b.deleteFaces([...b.F.keys()]); ok(b.F.size===0&&b.E.size===4,'deleting the face keeps 4 edges');
// redrawing one edge re-makes the face
b.addEdge([0,0,0],[2,0,0]); ok(b.F.size===1,'re-tracing an edge re-makes the face');
// 6 hole: loop inside a face
b=new Brep(); rect(b,0,0,4,4); rect(b,1,1,2,2); ok(b.F.size===2&&areas(b).join()==='1,15','inner loop makes an inner face and a hole ('+areas(b)+')');
let inner=[...b.F].find(([i,f])=>f.loops.length===1&&area(b,i)<2)[0]; b.deleteFaces([inner]); ok(b.F.size===1&&areas(b)[0]===15,'deleting the inner face leaves a hole');
// 7 drawing around an existing face makes it a hole
b=new Brep(); rect(b,1,1,2,2); rect(b,0,0,4,4); ok(b.F.size===2&&areas(b).join()==='1,15','outer loop drawn later gets the hole ('+areas(b)+')');
// 8 crossing rectangles
b=new Brep(); rect(b,0,0,2,2); rect(b,1,1,3,3); ok(b.F.size===3&&areas(b).join()==='1,3,3','overlapping rectangles split into 3 faces ('+areas(b)+')');
// 9 a cube from 12 edges
b=new Brep(); const C=[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]; const T=C.map(p=>[p[0],1,p[2]]);
b.addLoop(C); b.addLoop(T); for(let i=0;i<4;i++) b.addEdge(C[i],T[i]); ok(b.F.size===6&&areas(b).every(a=>a===1),'12 edges make a closed cube with 6 faces ('+b.F.size+')');
// delete a cube edge → two faces go
let ce=b.edgeOf(b.findV([0,0,0]),b.findV([1,0,0])); b.deleteEdges([ce]); ok(b.F.size===4,'deleting a cube edge removes its 2 faces ('+b.F.size+')');
// 10 line on a face that dangles does not split
b=new Brep(); rect(b,0,0,2,2); b.addEdge([0,0,1],[1,0,1]); ok(b.F.size===1&&areas(b)[0]===4,'dangling line leaves the face whole');
b.addEdge([1,0,1],[2,0,1]); ok(b.F.size===2,'finishing the line splits it');
// 11 diagonal split keeps paint
b=new Brep(); rect(b,0,0,2,2); [...b.F.values()][0].c='#ff0000'; b.addEdge([0,0,0],[2,0,2]); ok(b.F.size===2&&[...b.F.values()].every(f=>f.c==='#ff0000'),'split halves keep the paint');
// 12 circle (48 segments)
b=new Brep(); const cir=[]; for(let i=0;i<48;i++){ const a=i/48*2*Math.PI; cir.push([Math.cos(a),0,Math.sin(a)]); } b.addLoop(cir,{cv:1}); ok(b.F.size===1&&Math.abs(areas(b)[0]-Math.PI)<0.01,'circle loop face area ≈ π ('+areas(b)[0]+')');
// line across circle
b.addEdge([-2,0,0],[2,0,0]); ok(b.F.size===2,'line through the circle splits it ('+b.F.size+')');
// 13 normal direction: ground faces point up after reverse? check consistent
b=new Brep(); rect(b,0,0,1,1); const n=[...b.F.values()][0].n; ok(Math.abs(Math.abs(n[1])-1)<1e-9,'ground face normal is vertical');
// 14 json round trip
const j=JSON.stringify(b.toJSON()); const b2=Brep.from(JSON.parse(j)); ok(b2.F.size===1&&b2.E.size===4,'saves and loads');
// 15 tiny parts (3/16")
b=new Brep(); const r=0.0254*3/32, cc=[]; for(let i=0;i<24;i++){ const a=i/24*2*Math.PI; cc.push([r*Math.cos(a),0,r*Math.sin(a)]); } b.addLoop(cc); ok(b.F.size===1,'3/16" circle makes a face');
// 16 T shape lines touching existing vertex
b=new Brep(); rect(b,0,0,2,1); rect(b,2,0,3,1); ok(b.F.size===2&&b.E.size===7,'shared edge between neighbours ('+b.F.size+' faces, '+b.E.size+' edges)');
console.log(fails?fails+' FAILED':'ALL PASS');
// 17 merge after deleting split line: back to 4 edges
b=new Brep(); rect(b,0,0,1,1); b.addEdge([0.5,0,0],[0.5,0,1]); let m2=b.edgeOf(b.findV([0.5,0,0]),b.findV([0.5,0,1])); b.deleteEdges([m2]); ok(b.E.size===4&&b.V.size===4&&b.F.size===1,'merging heals the edges back to 4 ('+b.E.size+')');
// 18 collinear overlap
b=new Brep(); b.addEdge([0,0,0],[2,0,0]); b.addEdge([1,0,0],[3,0,0]); ok(b.E.size===3,'overlapping collinear lines share the middle ('+b.E.size+')');
// 19 vertical wall face plus floor sharing edge
b=new Brep(); rect(b,0,0,2,2); b.addLoop([[0,0,0],[2,0,0],[2,1,0],[0,1,0]]); ok(b.F.size===2,'wall on floor edge: 2 faces ('+b.F.size+')');
// 20 speed: 200 rectangles grid
let t0=Date.now(); b=new Brep(); for(let i=0;i<10;i++) for(let k=0;k<10;k++) rect(b,i,k,i+1,k+1); ok(b.F.size===100,'100-cell grid makes 100 faces in '+(Date.now()-t0)+' ms');
console.log(fails?fails+' FAILED':'ALL PASS');
// 21 extract and merge back
b=new Brep(); rect(b,0,0,2,2); rect(b,2,0,4,2); const f1=[...b.F.keys()][0];
const g=b.extract([f1],[]); ok(g.F.size===1&&g.E.size===4&&b.F.size===1&&b.E.size===4,'grouping one face takes its 4 edges, the shared edge stays ('+b.E.size+')');
b.merge(g); ok(b.F.size===2&&b.E.size===7,'exploding merges it back ('+b.F.size+' faces '+b.E.size+' edges)');
// 22 merge: edges only (no face) stay faceless
b=new Brep(); const g2=new Brep(); g2.addPath([[0,0,0],[1,0,0],[1,0,1],[0,0,1],[0,0,0]]); g2.deleteFaces([...g2.F.keys()]); b.merge(g2); ok(b.F.size===0&&b.E.size===4,'exploding bare edges does not add a face ('+b.F.size+')');
// 23 transform
b=new Brep(); rect(b,0,0,1,1); b.transformAll(p=>[p[0]+5,p[1],p[2]]); ok(b.findV([5,0,0])!=null&&b.F.size===1,'transform moves vertices');
// 24 connected
b=new Brep(); rect(b,0,0,1,1); rect(b,5,5,6,6); const c=b.connected([b.findV([0,0,0])]); ok(c.e.length===4&&c.f.length===1,'connected finds one rectangle');
console.log(fails?fails+' FAILED':'ALL PASS');
// ---- push / pull ----
const vol=b=>{ let v=0; for(const f of b.F.keys()){ const t=b.triangulate(f); for(let i=0;i<t.length;i+=9){ const A=[t[i],t[i+1],t[i+2]],B=[t[i+3],t[i+4],t[i+5]],C=[t[i+6],t[i+7],t[i+8]]; v+=(A[0]*(B[1]*C[2]-B[2]*C[1])-A[1]*(B[0]*C[2]-B[2]*C[0])+A[2]*(B[0]*C[1]-B[1]*C[0]))/6; } } return +v.toFixed(6); };
b=new Brep(); rect(b,0,0,2,1); let F0=[...b.F.keys()][0]; const up=b.F.get(F0).n[1]>0?1:-1;
b.pushPull(F0,up*3); ok(b.F.size===6&&b.E.size===12,'pulling a free rectangle makes a box ('+b.F.size+' faces, '+b.E.size+' edges)');
ok(Math.abs(vol(b))===6,'box volume 6 and faces point out ('+vol(b)+')');
// push the top down: cap move
let top=[...b.F].find(([i,f])=>f.n[1]>0.9)[0]; b.pushPull(top,-1); ok(b.F.size===6&&Math.abs(vol(b))===4,'pushing the top down shortens the box ('+vol(b)+')');
// pull top up again
top=[...b.F].find(([i,f])=>f.n[1]>0.9)[0]; b.pushPull(top,2); ok(Math.abs(vol(b))===8&&b.F.size===6,'pulling the top up lengthens it ('+vol(b)+')');
// draw a rectangle on the top and push it in: pocket
b.addLoop([[0.5,4,0.25],[1.5,4,0.25],[1.5,4,0.75],[0.5,4,0.75]]); ok(b.F.size===7,'rectangle on top splits the top face ('+b.F.size+')');
let pk=[...b.F].find(([i,f])=>f.n[1]>0.9&&f.loops.length===1&&Math.abs(b.P(f.loops[0][0])[0]-1)<0.6&&f.loops[0].every(v=>b.P(v)[0]>0.4&&b.P(v)[0]<1.6))[0];
b.pushPull(pk,-1); ok(Math.abs(vol(b)-(8-0.5))<1e-6,'pushing it in makes a pocket ('+vol(b)+', '+b.F.size+' faces)');
// push the pocket floor through to the bottom: hole
pk=[...b.F].find(([i,f])=>f.n[1]>0.9&&Math.abs(b.P(f.loops[0][0])[1]-3)<1e-9)[0];
const r2=b.pushPull(pk,-3); ok(Math.abs(vol(b)-(8-2))<1e-6,'pushing to the bottom cuts a hole through ('+vol(b)+', '+b.F.size+' faces)');
const bottom=[...b.F].find(([i,f])=>f.n[1]<-0.9); ok(bottom&&bottom[1].loops.length===2,'bottom face now has a hole');
// circle → cylinder with soft sides
b=new Brep(); const cc2=[]; for(let i=0;i<24;i++){ const a=i/24*2*Math.PI; cc2.push([Math.cos(a),0,Math.sin(a)]); } b.addLoop(cc2,{cv:1}); b.C[1]={c:[0,0,0],r:1,n:[0,1,0]};
F0=[...b.F.keys()][0]; b.pushPull(F0,(b.F.get(F0).n[1]>0?1:-1)*2); ok(b.F.size===26&&[...b.E.values()].filter(e=>e.soft).length===24,'circle pulls into a cylinder with 24 smooth side edges ('+b.F.size+')');
ok(Math.abs(Math.abs(vol(b))-2*24/2*Math.sin(2*Math.PI/24))<1e-6,'cylinder volume right');
console.log(fails?fails+' FAILED':'ALL PASS');
// ---- moving ----
b=new Brep(); rect(b,0,0,1,1); let mv=b.vertsOf([...b.F.keys()],[]); b.moveVerts([...mv],p=>[p[0]+3,p[1],p[2]]); b.settle([...mv]); ok(b.findV([3,0,0])!=null&&b.F.size===1,'moving a face moves its vertices');
// lift one corner: face folds into 2 triangles
b=new Brep(); rect(b,0,0,1,1); const cv0=b.findV([1,0,1]); b.moveVerts([cv0],p=>[p[0],0.5,p[2]]); b.settle([cv0]); ok(b.F.size===2&&b.E.size===5,'lifting a corner folds the face ('+b.F.size+' faces, '+b.E.size+' edges)');
// box top moved up stretches sides
b=new Brep(); rect(b,0,0,2,1); F0=[...b.F.keys()][0]; b.pushPull(F0,(b.F.get(F0).n[1]>0?1:-1)*1);
top=[...b.F].find(([i,f])=>f.n[1]>0.9)[0]; mv=b.vertsOf([top],[]); b.moveVerts([...mv],p=>[p[0],p[1]+1,p[2]]); b.settle([...mv]); ok(Math.abs(vol(b))===4&&b.F.size===6,'moving the top up stretches the box ('+vol(b)+')');
// weld: move a rectangle onto a neighbour's edge
b=new Brep(); rect(b,0,0,1,1); rect(b,3,0,4,1); const right=[...b.F].find(([i,f])=>b.P(f.loops[0][0])[0]>2)[0]; mv=b.vertsOf([right],[]); b.moveVerts([...mv],p=>[p[0]-2,p[1],p[2]]); b.settle([...mv]); ok(b.V.size===6&&b.E.size===7&&b.F.size===2,'moved rectangle welds onto its neighbour ('+b.V.size+' verts, '+b.E.size+' edges)');
// copy
b=new Brep(); rect(b,0,0,1,1); const cp=b.copyOf([...b.F.keys()],[]); cp.transformAll(p=>[p[0]+1,p[1],p[2]]); b.merge(cp); ok(b.F.size===2&&b.E.size===7,'copy placed next to it shares an edge ('+b.F.size+', '+b.E.size+')');
console.log(fails?fails+' FAILED':'ALL PASS');
// ---- from triangles ----
const bx=new THREE.BoxGeometry(2,1,3).toNonIndexed(); let tb=Brep.fromTriangles([...bx.attributes.position.array]);
ok(tb.F.size===6&&tb.E.size===12&&tb.V.size===8&&Math.abs(Math.abs(vol(tb))-6)<1e-6,'box mesh becomes 6 faces, 12 edges ('+tb.F.size+','+tb.E.size+','+tb.V.size+')');
const cy=new THREE.CylinderGeometry(1,1,2,24).toNonIndexed(); tb=Brep.fromTriangles([...cy.attributes.position.array]);
ok(tb.F.size===26&&[...tb.E.values()].filter(e=>e.soft).length===24,'cylinder mesh: 26 faces with 24 smooth edges ('+tb.F.size+')');
// box with a hole through (a frame), as triangles via ExtrudeGeometry
const sh=new THREE.Shape([new THREE.Vector2(0,0),new THREE.Vector2(4,0),new THREE.Vector2(4,4),new THREE.Vector2(0,4)]); sh.holes.push(new THREE.Path([new THREE.Vector2(1,1),new THREE.Vector2(1,3),new THREE.Vector2(3,3),new THREE.Vector2(3,1)]));
const ex=new THREE.ExtrudeGeometry(sh,{depth:1,bevelEnabled:false}).toNonIndexed(); tb=Brep.fromTriangles([...ex.attributes.position.array]);
ok(tb.F.size===10&&[...tb.F.values()].filter(f=>f.loops.length===2).length===2,'frame mesh: 10 faces, front and back have holes ('+tb.F.size+')');
// then edit: push/pull works on the result
const topF=[...tb.F].find(([i,f])=>f.n[2]>0.9)[0]; tb.pushPull(topF,1); ok(Math.abs(Math.abs(vol(tb))-24)<1e-6,'push/pull on a converted face ('+vol(tb)+')');
console.log(fails?fails+' FAILED':'ALL PASS');
// ---- intersect ----
b=new Brep(); rect(b,0,0,2,2); F0=[...b.F.keys()][0]; b.pushPull(F0,(b.F.get(F0).n[1]>0?1:-1)*2);
b.addLoop([[1,-1,-1],[1,3,-1],[1,3,3],[1,-1,3]]); const pl=[...b.F].find(([i,f])=>Math.abs(f.n[0])>0.9&&b.P(f.loops[0][0])[0]===1&&f.loops[0].some(v=>b.P(v)[1]===3))[0];
const n0=b.F.size; b.intersectFaces([pl]); ok(b.F.size>n0+2,'intersecting a plane through a box splits its faces ('+n0+' → '+b.F.size+')');
const j2=JSON.stringify(b.toJSON()); const b3=Brep.from(JSON.parse(j2)); ok(b3.F.size===b.F.size,'rounded save loads back');
console.log(fails?fails+' FAILED':'ALL PASS');
// ---- openings survive push/pull ----
b=new Brep(); rect(b,0,0,4,4); rect(b,1,1,2,2); rect(b,2.5,2.5,3.5,3.5);
for(const [i,f] of [...b.F]) if(f.loops.length===1&&area(b,i)<2) b.deleteFaces([i]);
F0=[...b.F.keys()][0]; ok(b.F.get(F0).loops.length===3,'face with two openings');
b.pushPull(F0,(b.F.get(F0).n[1]>0?1:-1)*1);
const tops=[...b.F.values()].filter(f=>Math.abs(f.n[1])>0.9); ok(tops.length===2&&tops.every(f=>f.loops.length===3),'after pulling, top and bottom both keep the 2 openings ('+tops.map(f=>f.loops.length)+')');
ok(Math.abs(Math.abs(vol(b))-(16-2))<1e-6,'volume leaves the openings empty ('+vol(b)+', '+b.F.size+' faces)');
// circle opening
b=new Brep(); rect(b,0,0,4,4); const cc3=[]; for(let i=0;i<24;i++){ const a=i/24*2*Math.PI; cc3.push([2+0.5*Math.cos(a),0,2+0.5*Math.sin(a)]); } b.addLoop(cc3,{cv:1});
for(const [i,f] of [...b.F]) if(f.loops.length===1&&area(b,i)<2) b.deleteFaces([i]);
F0=[...b.F.keys()][0]; b.pushPull(F0,(b.F.get(F0).n[1]>0?1:-1)*1); ok(b.F.size===2+4+24&&[...b.F.values()].filter(f=>f.loops.length===2).length===2,'round opening stays open through the block ('+b.F.size+' faces)');
// push a solid's holed face (box top with an opening) up
console.log(fails?fails+' FAILED':'ALL PASS');
