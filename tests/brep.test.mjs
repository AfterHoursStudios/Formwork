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
