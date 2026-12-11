// Background worker for solid cutting and joining (Union / Subtract / Intersect).
// Bundled into index.html by build-worker.sh so the page needs no extra files.
import {BufferGeometry, BufferAttribute, Float32BufferAttribute, Triangle, Vector3} from 'three';
const THREE = {BufferGeometry, BufferAttribute, Float32BufferAttribute, Triangle, Vector3};
const PI = Math.PI;
import {Brush, Evaluator, ADDITION, SUBTRACTION, INTERSECTION} from 'three-bvh-csg';

const OPS = {add: ADDITION, sub: SUBTRACTION, int: INTERSECTION};
const ev = new Evaluator();
ev.attributes = ['position', 'normal'];
ev.useGroups = false;

function geom(g) {
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(g.pos, 3));
  out.setAttribute('normal', new BufferAttribute(g.nrm, 3));
  if (g.idx) out.setIndex(new BufferAttribute(g.idx, 1));
  return out;
}

// Same edge finder as the page (keep the two in sync).
// visible edges of a triangle soup: hides lines inside flat regions (even with T-junctions) and across smooth bends
function meshEdges(tri,deg=25){
  const TOL=2.5e-9, cosT=Math.cos(deg*PI/180), K=v=>Math.round(v*1e4), pk=p=>K(p[0])+','+K(p[1])+','+K(p[2]);
  const groups=new Map(), T=[];
  for(let i=0;i<tri.length;i+=9){
    const a=[tri[i],tri[i+1],tri[i+2]],b=[tri[i+3],tri[i+4],tri[i+5]],c=[tri[i+6],tri[i+7],tri[i+8]];
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]; const L=Math.hypot(...n); if(L<1e-12) continue; n=n.map(x=>x/L);
    const e2=u[0]**2+u[1]**2+u[2]**2+v[0]**2+v[1]**2+v[2]**2+(c[0]-b[0])**2+(c[1]-b[1])**2+(c[2]-b[2])**2;
    T.push({a,b,c,n,area:L/2,q:3.4641*L/e2});
  }
  T.sort((x,y)=>y.area-x.area);
  const onPlane=(g,t)=>[t.a,t.b,t.c].every(p=>Math.abs(g.n[0]*p[0]+g.n[1]*p[1]+g.n[2]*p[2]-g.d)<2e-4);
  for(const t of T){
    const {a,b,c}=t; let g=null;
    if(t.q<0.3){ let best=-2; for(const h of groups.values()){ const dt=h.n[0]*t.n[0]+h.n[1]*t.n[1]+h.n[2]*t.n[2]; if(dt>best&&onPlane(h,t)){ best=dt; g=h; } } }
    if(!g){ const n=t.n, d=n[0]*a[0]+n[1]*a[1]+n[2]*a[2], key=n.map(x=>Math.round(x*500)).join(',')+'|'+Math.round(d*2000);
      g=groups.get(key); if(!g){ g={n,d,tris:[],verts:new Map()}; groups.set(key,g); } }
    g.tris.push([a,b,c]); for(const p of [a,b,c]) g.verts.set(pk(p),p);
  }
  const seg=new Map(), bnd=[];
  for(const g of groups.values()){
    const cnt=new Map(), vs=[...g.verts.values()];
    for(const t of g.tris) for(let e=0;e<3;e++){
      const p=t[e],q=t[(e+1)%3],dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],L2=dx*dx+dy*dy+dz*dz; if(L2<1e-14) continue;
      const cuts=[[0,p],[1,q]];
      if(vs.length>3) for(const v of vs){ const wx=v[0]-p[0],wy=v[1]-p[1],wz=v[2]-p[2],s=(wx*dx+wy*dy+wz*dz)/L2; if(s<=1e-6||s>=1-1e-6) continue; const ex=wx-s*dx,ey=wy-s*dy,ez=wz-s*dz; if(ex*ex+ey*ey+ez*ez<TOL) cuts.push([s,v]); }
      cuts.sort((x,y)=>x[0]-y[0]);
      for(let k=0;k<cuts.length-1;k++){ const A=cuts[k][1],B=cuts[k+1][1],ka=pk(A),kb=pk(B); if(ka===kb) continue; const key=ka<kb?ka+'|'+kb:kb+'|'+ka;
        const c=cnt.get(key); if(c) c.n++; else cnt.set(key,{n:1,A,B}); }
    }
    for(const c of cnt.values()) if(c.n===1) bnd.push({A:c.A,B:c.B,n:g.n});
  }
  // split boundary pieces where other pieces' endpoints touch them, so neighbours across a bend line up
  const P=new Map(); for(const s of bnd){ P.set(pk(s.A),s.A); P.set(pk(s.B),s.B); }
  const pts=[...P.values()]; let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const p of pts) for(let k=0;k<3;k++){ lo[k]=Math.min(lo[k],p[k]); hi[k]=Math.max(hi[k],p[k]); }
  const cs=Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2],1e-6)/32, ci=(v,k)=>Math.floor((v-lo[k])/cs), grid=new Map();
  for(const p of pts){ const key=ci(p[0],0)+','+ci(p[1],1)+','+ci(p[2],2); (grid.get(key)||grid.set(key,[]).get(key)).push(p); }
  for(const s of bnd){
    const p=s.A,q=s.B,dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],L2=dx*dx+dy*dy+dz*dz, cuts=[[0,p],[1,q]];
    const a=[0,1,2].map(k=>ci(Math.min(p[k],q[k]),k)), b=[0,1,2].map(k=>ci(Math.max(p[k],q[k]),k));
    const cand=(b[0]-a[0]+1)*(b[1]-a[1]+1)*(b[2]-a[2]+1)>3000?[pts]:(()=>{const r=[];for(let x=a[0];x<=b[0];x++)for(let y=a[1];y<=b[1];y++)for(let z=a[2];z<=b[2];z++){const c=grid.get(x+','+y+','+z);if(c)r.push(c);}return r;})();
    for(const list of cand) for(const v of list){ const wx=v[0]-p[0],wy=v[1]-p[1],wz=v[2]-p[2],t=(wx*dx+wy*dy+wz*dz)/L2; if(t<=1e-6||t>=1-1e-6) continue; const ex=wx-t*dx,ey=wy-t*dy,ez=wz-t*dz; if(ex*ex+ey*ey+ez*ez<TOL) cuts.push([t,v]); }
    cuts.sort((x,y)=>x[0]-y[0]);
    for(let k=0;k<cuts.length-1;k++){ const A=cuts[k][1],B=cuts[k+1][1],ka=pk(A),kb=pk(B); if(ka===kb) continue; const key=ka<kb?ka+'|'+kb:kb+'|'+ka;
      let e=seg.get(key); if(!e){ e={A,B,ns:[]}; seg.set(key,e); } e.ns.push(s.n); }
  }
  // unmatched pieces: look at nearby triangles across the line (the cutter sometimes leaves vertices slightly off a corner)
  const all=[]; let lo2=[Infinity,Infinity,Infinity],hi2=[-Infinity,-Infinity,-Infinity];
  for(const g of groups.values()) for(const t of g.tris){ const v=[t[0],t[1],t[2]]; const mn=[0,1,2].map(k=>Math.min(v[0][k],v[1][k],v[2][k])), mxv=[0,1,2].map(k=>Math.max(v[0][k],v[1][k],v[2][k])); all.push({n:g.n,mn,mx:mxv,tri:new THREE.Triangle(...v.map(p=>new THREE.Vector3(...p)))}); for(let k=0;k<3;k++){lo2[k]=Math.min(lo2[k],mn[k]);hi2[k]=Math.max(hi2[k],mxv[k]);} }
  const tol=Math.max(1e-5,5e-4*Math.hypot(hi2[0]-lo2[0],hi2[1]-lo2[1],hi2[2]-lo2[2])), cp=new THREE.Vector3(), Mv=new THREE.Vector3();
  for(const s of seg.values()){
    if(s.ns.length!==1) continue; const n0=s.ns[0]; Mv.set((s.A[0]+s.B[0])/2,(s.A[1]+s.B[1])/2,(s.A[2]+s.B[2])/2);
    for(const t of all){
      if(Mv.x<t.mn[0]-tol||Mv.x>t.mx[0]+tol||Mv.y<t.mn[1]-tol||Mv.y>t.mx[1]+tol||Mv.z<t.mn[2]-tol||Mv.z>t.mx[2]+tol) continue;
      const d=n0[0]*t.n[0]+n0[1]*t.n[1]+n0[2]*t.n[2]; if(d>0.99999) continue;
      if(t.tri.closestPointToPoint(Mv,cp).distanceTo(Mv)<tol) s.ns.push(t.n);
    }
  }
  const out=[];
  for(const s of seg.values()){
    let smooth=s.ns.length>=2; for(let i=1;i<s.ns.length&&smooth;i++){ const a=s.ns[0],b=s.ns[i]; if(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]<cosT) smooth=false; }
    if(!smooth) out.push(...s.A,...s.B);
  }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(out,3)); return g;
}

self.onmessage = ({data}) => {
  const {id, a, bs, op} = data;
  try {
    let r = new Brush(geom(a));
    r.updateMatrixWorld();
    for (const b of bs) {
      const B = new Brush(geom(b));
      B.updateMatrixWorld();
      r = ev.evaluate(r, B, OPS[op]);
    }
    let g = r.geometry;
    if (g.index) g = g.toNonIndexed();
    const pos = new Float32Array(g.attributes.position.array);
    const edges = pos.length / 9 <= 60000 ? new Float32Array(meshEdges(pos).attributes.position.array) : null;
    self.postMessage({id, pos, edges}, edges ? [pos.buffer, edges.buffer] : [pos.buffer]);
  } catch (err) {
    self.postMessage({id, error: String(err && err.message || err)});
  }
};
