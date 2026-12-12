/*BREP-START*/
/* Loose geometry, SketchUp style: a shared web of vertices, edges and faces.
   Faces are planar, with one outer loop (counter-clockwise about the normal) and any number of hole loops.
   Edges that close a coplanar loop make a face; an edge across a face splits it; deleting an edge removes
   the faces that use it (coplanar neighbours merge back into one face). */
const BT=1e-6;
const vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], vadd=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const vsc=(a,s)=>[a[0]*s,a[1]*s,a[2]*s], vdot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const vcross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const vlen=a=>Math.hypot(a[0],a[1],a[2]), vnorm=a=>{ const l=vlen(a)||1; return [a[0]/l,a[1]/l,a[2]/l]; };
const ekey=(a,b)=>a<b?a+','+b:b+','+a;
function newell(P){ let n=[0,0,0]; for(let i=0;i<P.length;i++){ const a=P[i],b=P[(i+1)%P.length]; n[0]+=(a[1]-b[1])*(a[2]+b[2]); n[1]+=(a[2]-b[2])*(a[0]+b[0]); n[2]+=(a[0]-b[0])*(a[1]+b[1]); } return n; }
function basisOf(n){ const a=Math.abs(n[0])<0.9?[1,0,0]:[0,1,0]; const u=vnorm(vcross(a,n)); return [u,vcross(n,u)]; }
function inPoly2(x,y,P){ let c=false; for(let i=0,j=P.length-1;i<P.length;j=i++){ const a=P[i],b=P[j]; if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) c=!c; } return c; }
function onSeg2(x,y,P,tol){ for(let i=0;i<P.length;i++){ const a=P[i],b=P[(i+1)%P.length], dx=b[0]-a[0],dy=b[1]-a[1], L=dx*dx+dy*dy; let t=L?((x-a[0])*dx+(y-a[1])*dy)/L:0; t=Math.max(0,Math.min(1,t)); if(Math.hypot(a[0]+t*dx-x,a[1]+t*dy-y)<tol) return true; } return false; }

class Brep{
  constructor(){ this.V=new Map(); this.E=new Map(); this.F=new Map(); this.K=new Map(); this.A=new Map(); this.H=new Map(); this.n=1; this.cv=1; }
  /* ---- storage ---- */
  toJSON(){ return {v:[...this.V].map(([i,p])=>[i,...p]), e:[...this.E].map(([i,e])=>[i,e.a,e.b,e.cv||0,e.soft?1:0,e.hid?1:0]), f:[...this.F].map(([i,f])=>({i,l:f.loops,n:f.n,c:f.c,m:f.m})), n:this.n, cv:this.cv}; }
  static from(d){ const b=new Brep(); if(!d) return b; for(const [i,x,y,z] of d.v) b._addV(i,[x,y,z]); for(const [i,a,bb,cv,s,h] of d.e) b._addE(i,a,bb,{cv:cv||0,soft:!!s,hid:!!h}); for(const f of d.f) b.F.set(f.i,{loops:f.l,n:f.n,c:f.c,m:f.m}); b.n=d.n; b.cv=d.cv||1; return b; }
  clone(){ return Brep.from(JSON.parse(JSON.stringify(this.toJSON()))); }
  _hk(p){ const s=1e-4; return [Math.floor(p[0]/s),Math.floor(p[1]/s),Math.floor(p[2]/s)]; }
  _addV(id,p){ this.V.set(id,p); this.A.set(id,new Set()); const k=this._hk(p).join(); let s=this.H.get(k); if(!s) this.H.set(k,s=new Set()); s.add(id); }
  _delV(id){ const p=this.V.get(id); if(!p) return; const s=this.H.get(this._hk(p).join()); s&&s.delete(id); this.V.delete(id); this.A.delete(id); }
  _addE(id,a,b,o={}){ const e={a,b,...o}; if(!e.cv) delete e.cv; if(!e.soft) delete e.soft; if(!e.hid) delete e.hid; this.E.set(id,e); this.K.set(ekey(a,b),id); this.A.get(a).add(id); this.A.get(b).add(id); return id; }
  _delE(id){ const e=this.E.get(id); if(!e) return; this.E.delete(id); this.K.delete(ekey(e.a,e.b)); this.A.get(e.a)?.delete(id); this.A.get(e.b)?.delete(id); }
  /* ---- queries ---- */
  P(id){ return this.V.get(id); }
  findV(p,tol=BT){ const [x,y,z]=this._hk(p); let best=null,bd=tol; for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){ const s=this.H.get([x+i,y+j,z+k].join()); if(s) for(const id of s){ const d=vlen(vsub(this.V.get(id),p)); if(d<=bd){bd=d;best=id;} } } return best; }
  vert(p){ const f=this.findV(p); if(f!=null) return f; const id=this.n++; this._addV(id,[p[0],p[1],p[2]]); return id; }
  edgeOf(a,b){ return this.K.get(ekey(a,b)); }
  facesOfEdge(eid){ const e=this.E.get(eid), out=[]; for(const [fid,f] of this.F) if(this._loopsHave(f.loops,e.a,e.b)) out.push(fid); return out; }
  facesOfVert(v){ const out=[]; for(const [fid,f] of this.F) if(f.loops.some(l=>l.includes(v))) out.push(fid); return out; }
  _loopsHave(loops,a,b){ for(const l of loops) for(let i=0;i<l.length;i++){ const p=l[i],q=l[(i+1)%l.length]; if((p===a&&q===b)||(p===b&&q===a)) return true; } return false; }
  faceEdges(fid){ const f=this.F.get(fid), out=[]; for(const l of f.loops) for(let i=0;i<l.length;i++){ const e=this.edgeOf(l[i],l[(i+1)%l.length]); if(e!=null) out.push(e); } return out; }
  /* plane of a face: unit normal n and offset d with n·p=d */
  plane(fid){ const f=this.F.get(fid), p=this.P(f.loops[0][0]); return {n:f.n,d:vdot(f.n,p),o:p}; }
  /* 2D coordinates of a face's loops in its own plane */
  face2D(fid){ const f=this.F.get(fid), [u,w]=basisOf(f.n); return {u,w,loops:f.loops.map(l=>l.map(v=>{ const p=this.P(v); return [vdot(p,u),vdot(p,w)]; }))}; }
  /* is point p strictly inside face fid (in its plane, inside the outer loop, outside the holes)? */
  inFace(fid,p,tol=BT*10){ const f=this.F.get(fid); const pl=this.plane(fid); if(Math.abs(vdot(pl.n,p)-pl.d)>tol) return false; const {u,w,loops}=this.face2D(fid), x=vdot(p,u), y=vdot(p,w); if(loops.some(L=>onSeg2(x,y,L,tol))) return false; if(!inPoly2(x,y,loops[0])) return false; for(let i=1;i<loops.length;i++) if(inPoly2(x,y,loops[i])) return false; return true; }
  /* a point well inside a face (for testing which region a face covers) */
  innerPoint(fid){ const t=this.triangulate(fid); let best=null,ba=-1; for(let i=0;i<t.length;i+=9){ const a=[t[i],t[i+1],t[i+2]],b=[t[i+3],t[i+4],t[i+5]],c=[t[i+6],t[i+7],t[i+8]], ar=vlen(vcross(vsub(b,a),vsub(c,a))); if(ar>ba){ ba=ar; best=vsc(vadd(vadd(a,b),c),1/3); } } return best; }
  triangulate(fid){
    const f=this.F.get(fid), {loops}=this.face2D(fid), pts=f.loops.map(l=>l.map(v=>this.P(v)));
    const V2=a=>a.map(q=>new THREE.Vector2(q[0],q[1]));
    let tris; try{ tris=THREE.ShapeUtils.triangulateShape(V2(loops[0]),loops.slice(1).map(V2)); }catch(e){ tris=[]; }
    const flat=pts.flat(), out=[];
    for(const [a,b,c] of tris){ let A=flat[a],B=flat[b],C=flat[c]; if(vdot(vcross(vsub(B,A),vsub(C,A)),f.n)<0) [B,C]=[C,B]; out.push(...A,...B,...C); }
    return out;
  }
  /* ---- editing ---- */
  /* split edge eid at existing vertex v; faces that use the edge get v in their loops */
  splitEdge(eid,v){
    const e=this.E.get(eid); if(!e||v===e.a||v===e.b) return;
    for(const f of this.F.values()) for(const l of f.loops) for(let i=0;i<l.length;i++){ const p=l[i],q=l[(i+1)%l.length]; if((p===e.a&&q===e.b)||(p===e.b&&q===e.a)){ l.splice(i+1,0,v); break; } }
    const o={cv:e.cv,soft:e.soft,hid:e.hid}; this._delE(eid);
    if(this.edgeOf(e.a,v)==null) this._addE(this.n++,e.a,v,o); if(this.edgeOf(v,e.b)==null) this._addE(this.n++,v,e.b,o);
  }
  /* split any edge whose interior holds vertex v */
  _splitAt(v){ const p=this.P(v); for(const [eid,e] of [...this.E]){ if(e.a===v||e.b===v) continue; const a=this.P(e.a),b=this.P(e.b),d=vsub(b,a),L=vdot(d,d); if(!L) continue; const t=vdot(vsub(p,a),d)/L; if(t<=0||t>=1) continue; if(vlen(vsub(vadd(a,vsc(d,t)),p))<BT) this.splitEdge(eid,v); } }
  /* add a straight edge from p to q (points), splitting and joining existing geometry; returns ids of the edges along p→q */
  addEdge(p,q,o={}){ const ids=this._addEdgeRaw(p,q,o); this.heal(ids); return ids; }
  _addEdgeRaw(p,q,o={}){
    const va=this.vert(p), vb=this.vert(q); if(va===vb) return [];
    this._splitAt(va); this._splitAt(vb);
    const A=this.P(va),B=this.P(vb),d=vsub(B,A),L=vdot(d,d), on=[[0,va],[1,vb]];
    // crossings with existing edges
    for(const [eid,e] of [...this.E]){
      if(!this.E.has(eid)) continue;
      const c=this.P(e.a),f=vsub(this.P(e.b),c), w=vsub(A,c), a=L,b=vdot(d,f),cc=vdot(f,f),dd=vdot(d,w),ee=vdot(f,w), den=a*cc-b*b;
      if(den<=1e-18*a*cc) continue; // parallel: overlaps are handled through shared vertices
      const s=(b*ee-cc*dd)/den, t=(a*ee-b*dd)/den; if(s<=0||s>=1||t<0||t>1) continue;
      const P1=vadd(A,vsc(d,s)), P2=vadd(c,vsc(f,t)); if(vlen(vsub(P1,P2))>BT) continue;
      const v=this.vert(P1); this._splitAt(v); if(v!==va&&v!==vb) on.push([s,v]);
    }
    // existing vertices lying on the new segment
    for(const [v,p2] of this.V){ if(v===va||v===vb) continue; const t=vdot(vsub(p2,A),d)/L; if(t<=0||t>=1) continue; if(vlen(vsub(vadd(A,vsc(d,t)),p2))<BT) on.push([t,v]); }
    on.sort((x,y)=>x[0]-y[0]);
    const ids=[];
    for(let i=0;i+1<on.length;i++){ const a=on[i][1],b=on[i+1][1]; if(a===b) continue; let e=this.edgeOf(a,b); if(e==null) e=this._addE(this.n++,a,b,o); ids.push(e); }
    return ids;
  }
  /* add a closed loop of points (rectangles, circles, polygons); curve edges share an id */
  addLoop(pts,o={}){ const ids=[]; for(let i=0;i<pts.length;i++) ids.push(...this._addEdgeRaw(pts[i],pts[(i+1)%pts.length],o)); this.heal(ids); return ids; }
  addPath(pts,o={}){ const ids=[]; for(let i=0;i+1<pts.length;i++) ids.push(...this._addEdgeRaw(pts[i],pts[i+1],o)); this.heal(ids); return ids; }

  /* in-plane edges reachable from v0, with dangling ends pruned away */
  _planeGraph(v0,n,dpl){
    const onP=v=>Math.abs(vdot(n,this.P(v))-dpl)<BT*10, adj=new Map(), seen=new Set([v0]), st=[v0];
    while(st.length&&seen.size<20000){ const v=st.pop(), s=new Set(); adj.set(v,s); for(const e of this.A.get(v)){ const E=this.E.get(e), w=E.a===v?E.b:E.a; if(!onP(w)) continue; s.add(w); if(!seen.has(w)){ seen.add(w); st.push(w); } } }
    let ch=true; while(ch){ ch=false; for(const [v,s] of adj) if(s.size<2){ for(const w of s) adj.get(w)?.delete(v); adj.delete(v); ch=true; } }
    return adj;
  }
  /* walk with the face on the left, turning as far left as possible; returns the loop or null */
  _walk(a,b,n,adj){
    const loop=[a]; let u=a,v=b; const lim=adj.size+2;
    for(let k=0;k<lim;k++){
      if(v===a&&loop.length>2) return loop;
      loop.push(v); const s=adj.get(v); if(!s) return null;
      const din=vsub(this.P(v),this.P(u)); let best=null,ba=-Infinity;
      for(const w of s){ if(w===u&&s.size>1) continue; const dout=vsub(this.P(w),this.P(v)); const ang=Math.atan2(vdot(n,vcross(din,dout)),vdot(din,dout)); if(ang>ba){ ba=ang; best=w; } }
      if(best==null) return null; u=v; v=best;
      if(u===a&&v===b) return null;
    }
    return null;
  }
  /* candidate planes through edge eid: existing face planes plus planes spanned with neighbouring edges */
  _planesOf(eid){
    const e=this.E.get(eid), A=this.P(e.a), d=vnorm(vsub(this.P(e.b),A)), ns=[];
    const add=n=>{ if(vlen(n)<1e-9) return; n=vnorm(n); if(!ns.some(m=>Math.abs(vdot(m,n))>1-1e-9)) ns.push(n); };
    for(const v of [e.a,e.b]) for(const x of this.A.get(v)){ if(x===eid) continue; const E=this.E.get(x), w=E.a===v?E.b:E.a; add(vcross(d,vsub(this.P(w),this.P(v)))); }
    return ns;
  }
  _loopKey(l){ return [...l].sort((x,y)=>x-y).join(','); }
  /* a face's region frozen in 2D, so it can be tested after the face's edges change */
  _region(fid){ const f=this.F.get(fid), {u,w,loops}=this.face2D(fid); return {fid,n:f.n,d:this.plane(fid).d,c:f.c,m:f.m,u,w,L:loops,loops:f.loops.map(l=>l.slice())}; }
  /* rebuild faces around the given edges: split faces they cross, make faces for closed loops, attach holes */
  heal(eids,keep=null){
    eids=eids.filter(e=>this.E.has(e)); if(!eids.length) return [];
    // faces that a new edge runs across get split: remove them and re-make their pieces
    const gone=[], oldHoles=[];
    for(const eid of eids){ const e=this.E.get(eid), mid=vsc(vadd(this.P(e.a),this.P(e.b)),0.5);
      for(const [fid,f] of [...this.F]) if(!this._loopsHave(f.loops,e.a,e.b)&&this.inFace(fid,mid)){ gone.push(this._region(fid)); this.F.delete(fid); } }
    const seeds=new Set(eids);
    for(const g of gone){ for(let i=1;i<g.loops.length;i++) oldHoles.push(g.loops[i]); for(const l of g.loops) for(let i=0;i<l.length;i++){ const e=this.edgeOf(l[i],l[(i+1)%l.length]); if(e!=null) seeds.add(e); } }
    const made=this._makeFaces([...seeds],gone,keep);
    this._attachHoles(made,oldHoles);
    return made;
  }
  _makeFaces(seeds,regions,keep){
    const have=new Set([...this.F.values()].map(f=>this._loopKey(f.loops[0]))), made=[];
    for(const eid of seeds){ const e=this.E.get(eid); if(!e) continue;
      for(const n of this._planesOf(eid)){ const dpl=vdot(n,this.P(e.a)), adj=this._planeGraph(e.a,n,dpl); if(!adj.has(e.a)||!adj.get(e.a).has(e.b)) continue;
        for(const [a,b] of [[e.a,e.b],[e.b,e.a]]){
          const loop=this._walk(a,b,n,adj); if(!loop||loop.length<3) continue;
          const nw=newell(loop.map(v=>this.P(v))); if(vlen(nw)<1e-12) continue; if(vdot(nw,n)<=0) continue;
          const key=this._loopKey(loop); if(have.has(key)) continue;
          const f={loops:[loop],n:vnorm(nw)}; const fid=this.n++; this.F.set(fid,f);
          const ip=this.innerPoint(fid);
          // a face inside a face that was split inherits its paint; when re-making after a delete, keep only faces inside old regions
          const src=ip&&regions.find(r=>Math.abs(vdot(r.n,ip)-r.d)<BT*10&&this._ptInLoops(r,ip));
          if(keep&&!src){ this.F.delete(fid); continue; }
          if(src){ if(src.c) f.c=src.c; if(src.m) f.m=src.m; if(vdot(src.n,f.n)<0){ f.loops=[loop.slice().reverse()]; f.n=vsc(f.n,-1); } }
          have.add(key); made.push(fid);
        }
      }
    }
    return made;
  }
  _ptInLoops(r,p){ const x=vdot(p,r.u), y=vdot(p,r.w), L=r.L; if(!inPoly2(x,y,L[0])) return false; for(let i=1;i<L.length;i++) if(inPoly2(x,y,L[i])&&r.holeOK?.[i]!==false) return false; return true; }
  /* give faces their holes: coplanar faces (or old hole loops) sitting inside another face's outer loop */
  _attachHoles(made,oldHoles){
    const all=[...this.F.keys()], cand=new Set(made);
    for(const fid of made) for(const g of all) if(g!==fid) cand.add(g);
    const c2=new Map(), f2=fid=>{ let r=c2.get(fid); if(!r) c2.set(fid,r=this.face2D(fid)); return r; };
    const outerIn=(inner,outerFid)=>{ const f=this.F.get(outerFid); if(!f) return false; const pl=this.plane(outerFid);
      for(const v of inner){ const p=this.P(v); if(Math.abs(vdot(pl.n,p)-pl.d)>BT*10) return false; }
      if(inner.some(v=>f.loops[0].includes(v))) return false;
      const {u,w,loops}=f2(outerFid);
      return inner.every(v=>{ const p=this.P(v); return inPoly2(vdot(p,u),vdot(p,w),loops[0]); }); };
    const loopsToPlace=[];
    for(const g of all){ const f=this.F.get(g); if(f) loopsToPlace.push({loop:f.loops[0],fid:g}); }
    for(const l of oldHoles) if(l.every(v=>this.V.has(v))&&this._loopClosed(l)) loopsToPlace.push({loop:l,fid:null});
    for(const fid of cand){ const F=this.F.get(fid); if(!F) continue;
      const inside=loopsToPlace.filter(x=>x.fid!==fid&&outerIn(x.loop,fid));
      // keep only the outermost ones
      const top=inside.filter(x=>!inside.some(y=>y!==x&&y.fid!=null&&outerIn(x.loop,y.fid)));
      const keys=new Set(F.loops.slice(1).map(l=>this._loopKey(l)));
      for(const x of top){ const k=this._loopKey(x.loop); if(keys.has(k)) continue; keys.add(k);
        let l=x.loop.slice(); if(vdot(newell(l.map(v=>this.P(v))),F.n)>0) l.reverse(); F.loops.push(l); }
    }
  }
  _loopClosed(l){ for(let i=0;i<l.length;i++) if(this.edgeOf(l[i],l[(i+1)%l.length])==null) return false; return true; }
  /* ---- deleting ---- */
  deleteFaces(fids){ for(const f of fids) this.F.delete(f); }
  deleteEdges(eids){
    eids=eids.filter(e=>this.E.has(e)); if(!eids.length) return;
    const fs=new Set(); for(const e of eids) for(const f of this.facesOfEdge(e)) fs.add(f);
    const regions=[...fs].map(fid=>this._region(fid));
    const seeds=new Set();
    for(const r of regions) for(const l of r.loops) for(let i=0;i<l.length;i++){ const e=this.edgeOf(l[i],l[(i+1)%l.length]); if(e!=null&&!eids.includes(e)) seeds.add(e); }
    for(const f of fs) this.F.delete(f);
    const vs=new Set(); for(const e of eids){ const E=this.E.get(e); vs.add(E.a); vs.add(E.b); this._delE(e); }
    for(const v of vs) if(!this.A.get(v)?.size) this._delV(v);
    // regions whose hole loops no longer close lose those holes: re-make them as whole faces
    for(const r of regions){ r.holeOK=r.loops.map((l,i)=>i===0||this._loopClosed(l)); }
    const made=this._makeFaces([...seeds],regions,true);
    this._attachHoles(made,regions.flatMap(r=>r.loops.filter((l,i)=>i>0&&r.holeOK[i])));
    for(const v of vs) if(this.V.has(v)) this.mergeAt(v);
  }
  /* a vertex left between two straight-in-line edges goes away (the edges become one) */
  mergeAt(v){
    const es=[...(this.A.get(v)||[])]; if(es.length!==2) return false;
    const [e1,e2]=es.map(e=>this.E.get(e)), a=e1.a===v?e1.b:e1.a, b=e2.a===v?e2.b:e2.a;
    if((e1.cv||0)!==(e2.cv||0)||!!e1.soft!==!!e2.soft) return false;
    const d1=vnorm(vsub(this.P(v),this.P(a))), d2=vnorm(vsub(this.P(b),this.P(v))); if(vdot(d1,d2)<1-1e-9) return false;
    if(this.edgeOf(a,b)!=null) return false;
    const o={cv:e1.cv,soft:e1.soft,hid:e1.hid}; this._delE(es[0]); this._delE(es[1]); this._delV(v); this._addE(this.n++,a,b,o);
    for(const f of this.F.values()) f.loops=f.loops.map(l=>l.filter(x=>x!==v));
    return true;
  }
  /* drop vertices with no edges, and faces whose edges are gone */
  tidy(){ for(const [fid,f] of [...this.F]) if(!f.loops.every(l=>this._loopClosed(l))) this.F.delete(fid); for(const v of [...this.V.keys()]) if(!this.A.get(v).size) this._delV(v); }
}
/*BREP-END*/
