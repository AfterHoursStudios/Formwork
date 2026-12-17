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
  /* loose geometry from a triangle soup [x,y,z, x,y,z, x,y,z, ...]: flat neighbours merge into faces,
     edges between gently curving faces turn smooth */
  static fromTriangles(tri,softDeg=20){
    const b=new Brep(), key=(x,y,z)=>Math.round(x*2e6)+','+Math.round(y*2e6)+','+Math.round(z*2e6), vid=new Map(), pos=[];
    const V=(x,y,z)=>{ const k=key(x,y,z); let i=vid.get(k); if(i==null){ i=pos.length; pos.push([x,y,z]); vid.set(k,i); } return i; };
    const T=[], N=[];
    for(let i=0;i+8<tri.length;i+=9){ const a=V(tri[i],tri[i+1],tri[i+2]), c=V(tri[i+3],tri[i+4],tri[i+5]), d=V(tri[i+6],tri[i+7],tri[i+8]); if(a===c||c===d||d===a) continue;
      const n=vcross(vsub(pos[c],pos[a]),vsub(pos[d],pos[a])); if(vlen(n)<1e-14) continue; T.push([a,c,d]); N.push(vnorm(n)); }
    // triangles sharing an edge, flat and in line, join one region
    const par=T.map((t,i)=>i), root=i=>{ while(par[i]!==i) i=par[i]=par[par[i]]; return i; }, dirE=new Map();
    T.forEach((t,i)=>{ for(let k=0;k<3;k++) dirE.set(t[k]+'>'+t[(k+1)%3],i); });
    T.forEach((t,i)=>{ for(let k=0;k<3;k++){ const j=dirE.get(t[(k+1)%3]+'>'+t[k]); if(j==null||j<i) continue; { const x=root(i),y=root(j); if(x!==y){ const tx=T[x]; if(vdot(N[x],N[y])>1-1e-6&&T[y].every(v=>Math.abs(vdot(N[x],vsub(pos[v],pos[tx[0]])))<1e-6)&&T[x].every(v=>Math.abs(vdot(N[y],vsub(pos[v],pos[T[y][0]])))<1e-6)) par[y]=x; } } } });
    const reg=new Map(); T.forEach((t,i)=>{ const r=root(i); (reg.get(r)||reg.set(r,[]).get(r)).push(i); });
    // boundary of each region, as directed edges chained into loops
    const used=new Set(), faces=[];
    for(const [r,ts] of reg){ const inR=new Set(ts), nxt=new Map();
      for(const i of ts){ const t=T[i]; for(let k=0;k<3;k++){ const a=t[k],c=t[(k+1)%3], j=dirE.get(c+'>'+a); if(j!=null&&inR.has(j)) continue; nxt.set(a,(nxt.get(a)||[]).concat([c])); } }
      const loops=[];
      for(const [s0] of nxt){ while(nxt.get(s0)?.length){ const l=[s0]; let v=nxt.get(s0).pop(), guard=0; while(v!==s0&&guard++<100000){ l.push(v); const q=nxt.get(v); if(!q||!q.length) break; v=q.pop(); } if(v===s0&&l.length>=3) loops.push(l); } }
      if(!loops.length) continue;
      const n=N[ts[0]], area=l=>vdot(newell(l.map(v=>pos[v])),n);
      loops.sort((x,y)=>Math.abs(area(y))-Math.abs(area(x)));
      const outer=loops.filter(l=>area(l)>0); if(!outer.length) continue;
      // a region can hold several outer loops (rare); each becomes its own face with the holes inside it
      const [u,w]=basisOf(n), p2=v=>[vdot(pos[v],u),vdot(pos[v],w)];
      const holes=loops.filter(l=>area(l)<0);
      for(const o of outer){ const o2=o.map(p2), mine=holes.filter(h=>{ const q=p2(h[0]); return inPoly2(q[0],q[1],o2); }); faces.push({loops:[o,...mine],n}); }
      loops.forEach(l=>l.forEach(v=>used.add(v)));
    }
    // vertices sitting along another face's boundary (T-junctions) are put into that boundary too
    let el=0, ec=0; for(const f of faces) for(const l of f.loops) for(let k=0;k<l.length;k++){ el+=vlen(vsub(pos[l[k]],pos[l[(k+1)%l.length]])); ec++; }
    const cs=Math.max(1e-9,ec?el/ec:1e-3), H=new Map(), cell=p=>p.map(x=>Math.floor(x/cs)), hk=c=>c.join();
    for(const v of used){ const k=hk(cell(pos[v])); (H.get(k)||H.set(k,[]).get(k)).push(v); }
    // vertices in the cells along a segment (stepping one cell at a time)
    const near=(a,c)=>{ const A=pos[a], d=vsub(pos[c],A), L=vlen(d), n=Math.min(100000,Math.ceil(L/cs)+1), seen=new Set(), out=[];
      for(let k=0;k<=n;k++){ const q=cell(vadd(A,vsc(d,k/n))); for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){ const key=(q[0]+x)+','+(q[1]+y)+','+(q[2]+z); if(seen.has(key)) continue; seen.add(key); const s=H.get(key); if(s) out.push(...s); } }
      return out; };
    for(const f of faces) f.loops=f.loops.map(l=>{ const out=[]; for(let i=0;i<l.length;i++){ const a=l[i],c=l[(i+1)%l.length], A=pos[a], d=vsub(pos[c],A), L2=vdot(d,d); out.push(a);
        const mids=[]; for(const v of near(a,c)){ if(v===a||v===c) continue; const t=vdot(vsub(pos[v],A),d)/L2; if(t<=1e-9||t>=1-1e-9) continue; if(vlen(vsub(vadd(A,vsc(d,t)),pos[v]))<1e-7) mids.push([t,v]); }
        mids.sort((x,y)=>x[0]-y[0]).forEach(m=>out.push(m[1])); } return out; });
    // build it
    const id=new Map(), VID=v=>{ if(!id.has(v)){ const i=b.n++; b._addV(i,pos[v].slice()); id.set(v,i); } return id.get(v); };
    const fe=new Map();
    for(const f of faces){ const loops=f.loops.map(l=>l.map(VID)); const fid=b.n++; b.F.set(fid,{loops,n:f.n});
      for(const l of loops) for(let i=0;i<l.length;i++){ const a=l[i],c=l[(i+1)%l.length]; if(a===c) continue; if(b.edgeOf(a,c)==null) b._addE(b.n++,a,c,{}); const k=ekey(a,c); (fe.get(k)||fe.set(k,[]).get(k)).push(fid); } }
    const cosS=Math.cos(softDeg*Math.PI/180);
    for(const [eid,e] of b.E){ const fs=fe.get(ekey(e.a,e.b))||[]; if(fs.length===2){ const d=vdot(b.F.get(fs[0]).n,b.F.get(fs[1]).n); if(d>cosS&&d<1-1e-9) e.soft=true; } }
    // flat neighbours that only met at T-junctions now share edges: join them
    const flat=[]; for(const [eid,e] of b.E){ const fs=fe.get(ekey(e.a,e.b))||[]; if(fs.length===2&&fs[0]!==fs[1]){ const F1=b.F.get(fs[0]),F2=b.F.get(fs[1]); const o1=b.P(F1.loops[0][0]); if(vdot(F1.n,F2.n)>1-1e-9&&F2.loops[0].every(v=>Math.abs(vdot(F1.n,vsub(b.P(v),o1)))<1e-7)) flat.push(eid); } }
    if(flat.length) b.deleteEdges(flat);
    for(const v of [...b.V.keys()]) if(b.V.has(v)) b.mergeAt(v);
    b.rev++; return b;
  }
  constructor(){ this.V=new Map(); this.E=new Map(); this.F=new Map(); this.K=new Map(); this.A=new Map(); this.H=new Map(); this.C={}; this.n=1; this.cv=1; this.rev=0; this.uid=Brep.U=(Brep.U||0)+1; }
  /* ---- storage ---- */
  toJSON(){ const r7=x=>Math.round(x*1e7)/1e7, r9=x=>Math.round(x*1e9)/1e9; return {v:[...this.V].map(([i,p])=>[i,r7(p[0]),r7(p[1]),r7(p[2])]), e:[...this.E].map(([i,e])=>[i,e.a,e.b,e.cv||0,e.soft?1:0,e.hid?1:0]), f:[...this.F].map(([i,f])=>({i,l:f.loops,n:f.n.map(r9),c:f.c,m:f.m})), c:this.C, n:this.n, cv:this.cv}; }
  static from(d){ const b=new Brep(); if(!d) return b; for(const [i,x,y,z] of d.v) b._addV(i,[x,y,z]); for(const [i,a,bb,cv,s,h] of d.e) b._addE(i,a,bb,{cv:cv||0,soft:!!s,hid:!!h}); for(const f of d.f) b.F.set(f.i,{loops:f.l,n:f.n,c:f.c,m:f.m}); b.C=d.c&&typeof d.c==='object'?d.c:{}; b.n=d.n; b.cv=d.cv||1; return b; }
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
  /* all faces as one triangle list (for export, measuring and cutting) */
  triangles(){ const out=[]; for(const f of this.F.keys()){ const t=this.triangulate(f); for(let i=0;i<t.length;i++) out.push(t[i]); } return out; }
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
  addEdge(p,q,o={}){ const ids=this._addEdgeRaw(p,q,o); this.heal(ids); this.rev++; return ids; }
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
  addLoop(pts,o={}){ const ids=[]; for(let i=0;i<pts.length;i++) ids.push(...this._addEdgeRaw(pts[i],pts[(i+1)%pts.length],o)); this.heal(ids); this.rev++; return ids; }
  addPath(pts,o={}){ const ids=[]; for(let i=0;i+1<pts.length;i++) ids.push(...this._addEdgeRaw(pts[i],pts[i+1],o)); this.heal(ids); this.rev++; return ids; }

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
  _region(fid){ const f=this.F.get(fid), {u,w,loops}=this.face2D(fid); return {fid,n:f.n,d:this.plane(fid).d,c:f.c,m:f.m,u,w,L:loops,loops:f.loops.map(l=>l.slice()),P:f.loops.map(l=>l.map(v=>this.P(v).slice()))}; }
  /* rebuild faces around the given edges: split faces they cross, make faces for closed loops, attach holes */
  heal(eids,keep=null){
    eids=eids.filter(e=>this.E.has(e)); if(!eids.length) return []; this.rev++;
    // faces that a new edge runs across get split: remove them and re-make their pieces
    const gone=[], oldHoles=[];
    for(const eid of eids){ const e=this.E.get(eid), mid=vsc(vadd(this.P(e.a),this.P(e.b)),0.5);
      for(const [fid,f] of [...this.F]) if(!this._loopsHave(f.loops,e.a,e.b)&&this.inFace(fid,mid)){ gone.push(this._region(fid)); this.F.delete(fid); } }
    const seeds=new Set(eids);
    for(const g of gone){ for(let i=1;i<g.loops.length;i++) oldHoles.push(g.loops[i]); for(const l of g.loops) for(let i=0;i<l.length;i++){ const e=this.edgeOf(l[i],l[(i+1)%l.length]); if(e!=null) seeds.add(e); } }
    if(keep) for(const r of keep) if(r.P) for(let i=1;i<r.P.length;i++){ const ids=r.P[i].map(p=>this.findV(p)); if(ids.every(v=>v!=null)) oldHoles.push(ids); }
    const made=this._makeFaces([...seeds],keep?[...gone,...keep]:gone,!!keep);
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
  flipFace(fid){ const f=this.F.get(fid); if(!f) return; f.loops=f.loops.map(l=>l.slice().reverse()); f.n=vsc(f.n,-1); this.rev++; }
  /* ---- deleting ---- */
  deleteFaces(fids){ for(const f of fids) this.F.delete(f); this.rev++; }
  deleteEdges(eids){
    eids=eids.filter(e=>this.E.has(e)); if(!eids.length) return; this.rev++;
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
  /* ---- grouping ---- */
  /* every vertex, edge and face joined to the given ones */
  connected(vids){ const seen=new Set(vids), st=[...vids]; while(st.length){ const v=st.pop(); for(const e of this.A.get(v)||[]){ const E=this.E.get(e), w=E.a===v?E.b:E.a; if(!seen.has(w)){ seen.add(w); st.push(w); } } }
    const es=[...this.E].filter(([i,e])=>seen.has(e.a)).map(x=>x[0]), fs=[...this.F].filter(([i,f])=>seen.has(f.loops[0][0])).map(x=>x[0]); return {v:seen,e:es,f:fs}; }
  /* move the given faces (with their edges) and edges into a new Brep; edges still used by faces left behind stay here too */
  extract(fids,eids){
    const out=new Brep(), fs=new Set(fids.filter(f=>this.F.has(f))), es=new Set(eids.filter(e=>this.E.has(e)));
    for(const f of fs) for(const e of this.faceEdges(f)) es.add(e);
    const vmap=new Map(), V=v=>{ if(!vmap.has(v)){ const id=out.n++; out._addV(id,this.P(v).slice()); vmap.set(v,id); } return vmap.get(v); };
    for(const e of es){ const E=this.E.get(e); out._addE(out.n++,V(E.a),V(E.b),{cv:E.cv,soft:E.soft,hid:E.hid}); if(E.cv&&this.C[E.cv]) out.C[E.cv]=this.C[E.cv]; }
    for(const f of fs){ const F=this.F.get(f); out.F.set(out.n++,{loops:F.loops.map(l=>l.map(V)),n:F.n.slice(),c:F.c,m:F.m}); }
    out.cv=this.cv;
    for(const f of fs) this.F.delete(f);
    const used=new Set(); for(const fid of this.F.keys()) for(const e of this.faceEdges(fid)) used.add(e);
    const vs=new Set(); for(const e of es) if(!used.has(e)){ const E=this.E.get(e); vs.add(E.a); vs.add(E.b); this._delE(e); }
    for(const v of vs) if(!this.A.get(v)?.size) this._delV(v);
    this.rev++; out.rev++; return out;
  }
  /* move every vertex through fn([x,y,z]) → [x,y,z] */
  transformAll(fn){ const V=[...this.V]; this.V=new Map(); this.H=new Map(); for(const [id,p] of V){ const q=fn(p); this.V.set(id,q); const k=this._hk(q).join(); let s=this.H.get(k); if(!s) this.H.set(k,s=new Set()); s.add(id); }
    for(const f of this.F.values()) f.n=vnorm(newell(f.loops[0].map(v=>this.P(v))));
    for(const c of Object.values(this.C)){ if(c.c){ const o=fn(c.c), e=fn(vadd(c.c,c.n)); c.n=vnorm(vsub(e,o)); c.c=o; } }
    this.rev++; }
  /* add another Brep's geometry (already in this one's coordinates); its faces come back where they were, and it joins what it touches */
  merge(other){
    const regions=[...other.F.keys()].map(f=>other._region(f)), ids=[], cvMap=new Map();
    for(const e of other.E.values()){ let cv=e.cv; if(cv){ if(!cvMap.has(cv)){ const n=this.cv++; cvMap.set(cv,n); if(other.C[cv]) this.C[n]=JSON.parse(JSON.stringify(other.C[cv])); } cv=cvMap.get(cv); }
      ids.push(...this._addEdgeRaw(other.P(e.a),other.P(e.b),{cv,soft:e.soft,hid:e.hid})); }
    const made=this.heal(ids,regions); this.rev++; return made;
  }
  /* ---- moving ---- */
  _setP(v,p){ const old=this.V.get(v), s=this.H.get(this._hk(old).join()); s&&s.delete(v); this.V.set(v,p); const k=this._hk(p).join(); let t=this.H.get(k); if(!t) this.H.set(k,t=new Set()); t.add(v); }
  /* move vertices through fn; faces they touch get new normals (settle() tidies up afterwards) */
  moveVerts(vids,fn){ const vs=new Set(vids); for(const v of vs) if(this.V.has(v)) this._setP(v,fn(this.P(v)));
    for(const f of this.F.values()) if(f.loops.some(l=>l.some(v=>vs.has(v)))){ const nw=newell(f.loops[0].map(v=>this.P(v))); if(vlen(nw)>1e-15) f.n=vnorm(nw); }
    for(const c of Object.values(this.C)) if(c.c&&[...this.E.values()].some(e=>e.cv&&this.C[e.cv]===c&&vs.has(e.a))) c.c=fn(c.c);
    this.rev++; }
  /* after moving: join vertices that landed on others, fold faces that are no longer flat, drop faces that collapsed */
  settle(vids){
    const vs=new Set(vids);
    for(const v of vs){ if(!this.V.has(v)) continue; const p=this.P(v), [x,y,z]=this._hk(p);
      let w=null; for(let i=-1;i<=1&&w==null;i++)for(let j=-1;j<=1&&w==null;j++)for(let k=-1;k<=1&&w==null;k++){ const s=this.H.get([x+i,y+j,z+k].join()); if(s) for(const id of s) if(id!==v&&vlen(vsub(this.P(id),p))<BT){ w=id; break; } }
      if(w!=null) this._weld(v,w); }
    for(const [fid,f] of [...this.F]){
      const loops=f.loops.map(l=>l.filter((v,i)=>v!==l[(i+1)%l.length])); f.loops=loops;
      if(loops[0].length<3||vlen(newell(loops[0].map(v=>this.P(v))))<1e-15){ this.F.delete(fid); continue; }
      if(!f.loops.some(l=>l.some(v=>vs.has(v)))) continue;
      const n=vnorm(newell(loops[0].map(v=>this.P(v)))), d=vdot(n,this.P(loops[0][0]));
      if(loops.every(l=>l.every(v=>Math.abs(vdot(n,this.P(v))-d)<BT*10))){ f.n=n; continue; }
      // not flat any more: fold it into triangles along new edges
      const t=this._triIdx(fid); this.F.delete(fid);
      for(const [a,b,c] of t){ for(const [p,q] of [[a,b],[b,c],[c,a]]) if(this.edgeOf(p,q)==null) this._addE(this.n++,p,q,{}); this.F.set(this.n++,{loops:[[a,b,c]],n:vnorm(newell([a,b,c].map(v=>this.P(v)))),c:f.c,m:f.m}); }
    }
    for(const v of [...this.V.keys()]) if(!this.A.get(v).size&&vs.has(v)) this._delV(v);
    this.rev++;
  }
  /* triangles of a face as vertex ids */
  _triIdx(fid){ const f=this.F.get(fid), n=vnorm(newell(f.loops[0].map(v=>this.P(v)))), [u,w]=basisOf(vlen(n)>0?n:f.n), flat=f.loops.flat();
    const V2=l=>l.map(v=>{ const p=this.P(v); return new THREE.Vector2(vdot(p,u),vdot(p,w)); });
    let t=[]; try{ t=THREE.ShapeUtils.triangulateShape(V2(f.loops[0]),f.loops.slice(1).map(V2)); }catch(e){}
    return t.map(([a,b,c])=>{ let A=flat[a],B=flat[b],C=flat[c]; if(vdot(newell([A,B,C].map(v=>this.P(v))),f.n)<0) [B,C]=[C,B]; return [A,B,C]; }); }
  /* join vertex v into w */
  _weld(v,w){
    for(const e of [...this.A.get(v)]){ const E=this.E.get(e), o=E.a===v?E.b:E.a, opt={cv:E.cv,soft:E.soft,hid:E.hid}; this._delE(e); if(o!==w&&this.edgeOf(o,w)==null) this._addE(this.n++,o,w,opt); }
    const keys=new Set();
    for(const [fid,f] of [...this.F]){ f.loops=f.loops.map(l=>l.map(x=>x===v?w:x)); const k=this._loopKey(f.loops[0]); if(keys.has(k)) this.F.delete(fid); else keys.add(k); }
    this._delV(v);
  }
  /* a copy of the given faces and edges (as a new Brep, same coordinates) */
  copyOf(fids,eids){ const c=this.clone(); const keepF=new Set(fids), keepE=new Set(eids); for(const f of fids) for(const e of this.faceEdges(f)) keepE.add(e);
    for(const f of [...c.F.keys()]) if(!keepF.has(f)) c.F.delete(f);
    for(const e of [...c.E.keys()]) if(!keepE.has(e)) c._delE(e);
    for(const v of [...c.V.keys()]) if(!c.A.get(v).size) c._delV(v);
    return c; }
  /* the vertices of some faces and edges */
  vertsOf(fids,eids){ const vs=new Set(); for(const f of fids){ const F=this.F.get(f); if(F) F.loops.forEach(l=>l.forEach(v=>vs.add(v))); } for(const e of eids){ const E=this.E.get(e); if(E){ vs.add(E.a); vs.add(E.b); } } return vs; }
  /* ---- intersecting ---- */
  /* stretches of the line p0 + t·dir that lie inside a frozen face region */
  static _lineIn(R,p0,dir){ const q0=[vdot(p0,R.u),vdot(p0,R.w)], dd=[vdot(dir,R.u),vdot(dir,R.w)], L2=dd[0]*dd[0]+dd[1]*dd[1]; if(L2<1e-18) return []; const nn=[-dd[1],dd[0]], ts=[];
    R.L.forEach((l,li)=>{ if(R.holeOK&&R.holeOK[li]===false) return; for(let i=0;i<l.length;i++){ const a=l[i],b=l[(i+1)%l.length], sa=(a[0]-q0[0])*nn[0]+(a[1]-q0[1])*nn[1], sb=(b[0]-q0[0])*nn[0]+(b[1]-q0[1])*nn[1]; if((sa>0)===(sb>0)) continue;
      const k=sa/(sa-sb), x=a[0]+(b[0]-a[0])*k, y=a[1]+(b[1]-a[1])*k; ts.push(((x-q0[0])*dd[0]+(y-q0[1])*dd[1])/L2); } });
    ts.sort((x,y)=>x-y); const out=[]; for(let i=0;i+1<ts.length;i+=2) out.push([ts[i],ts[i+1]]); return out; }
  /* add edges where the given faces cut through other faces (here, or frozen regions from elsewhere) */
  intersectFaces(fids,extra=[],onlyExtra=false){
    const mine=fids.filter(f=>this.F.has(f)).map(f=>this._region(f)), others=onlyExtra?extra:[...[...this.F.keys()].map(f=>this._region(f)),...extra], segs=[];
    for(const A of mine) for(const B of others){ if(!B.ext&&B.fid===A.fid) continue; const dir=vcross(A.n,B.n), l2=vdot(dir,dir); if(l2<1e-12) continue;
      const p0=vsc(vadd(vsc(vcross(B.n,dir),A.d),vsc(vcross(dir,A.n),B.d)),1/l2), ia=Brep._lineIn(A,p0,dir), ib=Brep._lineIn(B,p0,dir);
      for(const [a0,a1] of ia) for(const [b0,b1] of ib){ const t0=Math.max(a0,b0), t1=Math.min(a1,b1); if((t1-t0)*Math.sqrt(l2)>BT) segs.push([vadd(p0,vsc(dir,t0)),vadd(p0,vsc(dir,t1))]); } }
    const ids=[]; for(const [p,q] of segs) ids.push(...this._addEdgeRaw(p,q,{}));
    this.heal(ids); this.rev++; return segs.length;
  }
  /* ---- push / pull ---- */
  /* a region (like _region) for a planned polygon of points */
  _polyRegion(loops,n,attrs={}){ const [u,w]=basisOf(n); return {n,d:vdot(n,loops[0][0]),u,w,L:loops.map(l=>l.map(p=>[vdot(p,u),vdot(p,w)])),P:loops,...attrs}; }
  /* push or pull face fid by distance d along its normal (SketchUp rules):
     a cap whose neighbours all run along the push direction just moves; otherwise new sides are made.
     A free face stays behind as the far side; a face on a solid is replaced. Pushing onto a face on the far side cuts through. */
  pushPull(fid,d,opt={}){
    const F=this.F.get(fid); if(!F||Math.abs(d)<1e-12) return null; this.rev++;
    const n=F.n.slice(), off=vsc(n,d), loops=F.loops.map(l=>l.slice());
    const edges=this.faceEdges(fid), nb=edges.map(e=>this.facesOfEdge(e).filter(f=>f!==fid));
    const free=nb.every(x=>x.length===0);
    const capMove=!opt.copy&&!free&&nb.every(x=>x.length===1&&Math.abs(vdot(this.F.get(x[0]).n,n))<1e-6);
    if(capMove){
      // move the cap: its neighbours stretch. Refuse to flip through the far side.
      const vs=new Set(loops.flat()); let thru=null;
      if(d<0){ for(const [g,G] of this.F){ if(g===fid||Math.abs(vdot(G.n,n)+1)>1e-9) continue; const dist=vdot(n,this.P(loops[0][0]))-vdot(n,this.P(G.loops[0][0])); if(dist>1e-9&&-d>=dist-1e-9){ const ip=vsub(this.innerPoint(fid),vsc(n,dist)); if(this.inFace(g,ip)&&loops[0].every(v=>this.inFace(g,vsub(this.P(v),vsc(n,dist))))){ thru={g,dist}; off[0]=-n[0]*dist; off[1]=-n[1]*dist; off[2]=-n[2]*dist; break; } } } }
      const moved=[...vs].map(v=>[v,vadd(this.P(v),off)]);
      for(const [v,p] of moved){ const s=this.H.get(this._hk(this.P(v)).join()); s&&s.delete(v); this.V.set(v,p); const k=this._hk(p).join(); let t=this.H.get(k); if(!t) this.H.set(k,t=new Set()); t.add(v); }
      for(const c of Object.values(this.C)) if(c.c&&loops[0].some(v=>{ const E=[...this.A.get(v)].map(e=>this.E.get(e)).find(e=>e.cv); return E&&this.C[E.cv]===c; })) c.c=vadd(c.c,off);
      if(thru){ // the floor lands on the far face: both open up into a hole
        this.F.delete(fid); const G=this.F.get(thru.g);
        for(const l of loops){ let h=l.slice(); if(vdot(newell(h.map(v=>this.P(v))),G.n)>0) h.reverse(); G.loops.push(h); }
        return {through:true}; }
      return {moved:true,fid};
    }
    const P0=loops.map(l=>l.map(v=>this.P(v))), P1=P0.map(l=>l.map(p=>vadd(p,off)));
    // a far face exactly where the cap lands (pushing through)
    let back=null; if(d<0){ const ip=vadd(this.innerPoint(fid),off); for(const [g,G] of this.F){ if(g!==fid&&Math.abs(vdot(G.n,n)+1)<1e-9&&Math.abs(vdot(G.n,ip)-vdot(G.n,this.P(G.loops[0][0])))<BT*10&&this.inFace(g,ip)){ back=g; break; } } }
    const attrs={c:F.c,m:F.m}, regions=[];
    const capN=free&&d<0?vsc(n,-1):n;
    regions.push(this._polyRegion(capN===n?P1:P1.map(l=>l.slice().reverse()),capN,attrs));
    const sideEdges=[], ids=[], softSide=new Set();
    for(let li=0;li<loops.length;li++){ const l=loops[li];
      for(let i=0;i<l.length;i++){ const j=(i+1)%l.length, a=P0[li][i],b=P0[li][j],a2=P1[li][i],b2=P1[li][j];
        regions.push(this._polyRegion([[a,b,b2,a2]],vsc(vnorm(newell([a,b,b2,a2])),free&&d<0?-1:1),attrs));
        const e=this.E.get(this.edgeOf(l[i],l[j])), ep=this.E.get(this.edgeOf(l[(i+l.length-1)%l.length],l[i]));
        // side edges between two curve segments are smooth
        if(e?.cv&&ep?.cv&&e.cv===ep.cv&&!this.C[e.cv]?.poly) softSide.add(i+':'+li);
      } }
    if(!free&&!opt.copy) this.F.delete(fid);
    else if(d>0){ F.loops=F.loops.map(l=>l.slice().reverse()); F.n=vsc(n,-1); }
    const cvMap=new Map();
    for(let li=0;li<loops.length;li++){ const l=loops[li];
      for(let i=0;i<l.length;i++){ const j=(i+1)%l.length, e=this.E.get(this.edgeOf(l[i],l[j]));
        let cv=0; if(e?.cv){ if(!cvMap.has(e.cv)){ const nc=this.cv++; cvMap.set(e.cv,nc); const c=this.C[e.cv]; if(c) this.C[nc]={...c,c:c.c?vadd(c.c,off):c.c}; } cv=cvMap.get(e.cv); }
        ids.push(...this._addEdgeRaw(P1[li][i],P1[li][j],{cv}));
        ids.push(...this._addEdgeRaw(P0[li][i],P1[li][i],{soft:softSide.has(i+':'+li)})); } }
    const made=this.heal(ids,regions);
    // sides that line up with a neighbouring face join it
    const join=[];
    for(let k=0;k<edges.length;k++){ const e=edges[k]; if(!this.E.has(e)) continue; const fs=this.facesOfEdge(e); if(fs.length===2){ const [f1,f2]=fs.map(f=>this.F.get(f)); if(vdot(f1.n,f2.n)>1-1e-9) join.push(e); } }
    if(join.length) this.deleteEdges(join);
    if(back!=null){ const key=this._loopKey(loops[0].map(v=>this.findV(vadd(this.P(v),off)))); for(const [g,G] of [...this.F]) if(this._loopKey(G.loops[0])===key&&Math.abs(vdot(G.n,n)-1)<1e-9) this.F.delete(g);
      // and the far face's matching piece goes too
      for(const [g,G] of [...this.F]) if(this._loopKey(G.loops[0])===key) this.F.delete(g); }
    return {made};
  }
  /* add another Brep as it is (fast): vertices at the same spot join, nothing is split or re-made */
  addRaw(other){
    const vm=new Map(), V=v=>{ let i=vm.get(v); if(i==null){ i=this.vert(other.P(v)); vm.set(v,i); } return i; }, cvMap=new Map(), out=[];
    for(const e of other.E.values()){ const a=V(e.a),c=V(e.b); if(a===c||this.edgeOf(a,c)!=null) continue; let cv=e.cv; if(cv){ if(!cvMap.has(cv)){ const n=this.cv++; cvMap.set(cv,n); if(other.C[cv]) this.C[n]=JSON.parse(JSON.stringify(other.C[cv])); } cv=cvMap.get(cv); } this._addE(this.n++,a,c,{cv,soft:e.soft,hid:e.hid}); }
    const keys=new Set([...this.F.values()].map(f=>this._loopKey(f.loops[0])));
    for(const f of other.F.values()){ const loops=f.loops.map(l=>l.map(V)); const k=this._loopKey(loops[0]); if(keys.has(k)) continue; keys.add(k); const id=this.n++; this.F.set(id,{loops,n:f.n.slice(),c:f.c,m:f.m}); out.push(id); }
    this.rev++; return out;
  }
  /* drop vertices with no edges, and faces whose edges are gone */
  tidy(){ for(const [fid,f] of [...this.F]) if(!f.loops.every(l=>this._loopClosed(l))) this.F.delete(fid); for(const v of [...this.V.keys()]) if(!this.A.get(v).size) this._delV(v); }
}
/*BREP-END*/
