// node unweb.mjs files…   points of a garment's trunk that had taken the arm's bones (or the other way) given back; what still joins sleeve to side is cut
import {NodeIO} from '@gltf-transform/core'; import {ALL_EXTENSIONS} from '@gltf-transform/extensions'; import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer'; import fs from 'node:fs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready; const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
for(const f of process.argv.slice(2)){const d=await io.read(f),sk=d.getRoot().listSkins()[0]; if(!sk)continue; const J=sk.listJoints().map(j=>j.getName()),arm=J.map(n=>/forearm|hand|upper_arm/.test(n)?(/L$/.test(n)?1:2):0);let ch=0;
 for(const n of d.getRoot().listNodes()){const m=n.getMesh();if(!m||!n.getSkin()||!/_(coat|bodice|jacket|gown|shirt|vest|linen|linen2|body|dress)(_|$)/.test(n.getName()))continue;
  for(const p of m.listPrimitives()){const P=p.getAttribute('POSITION'),W=p.getAttribute('WEIGHTS_0'),S=p.getAttribute('JOINTS_0'),I=p.getIndices(),N=P.getCount(),mt=n.getWorldMatrix();
   const id=new Int32Array(N),map=new Map(),pos=[];for(let i=0;i<N;i++){const v=P.getElement(i,[]),k=v.join();if(!map.has(k)){map.set(k,pos.length);pos.push(v.map((x,q)=>x*mt[q*5]+mt[12+q]));}id[i]=map.get(k);}
   const U=pos.length,w=new Float32Array(U),rep=new Int32Array(U).fill(-1);for(let i=0;i<N;i++){if(rep[id[i]]<0)rep[id[i]]=i;const a=W.getElement(i,[]),s=S.getElement(i,[]);let t=0;for(let k=0;k<4;k++)if(arm[s[k]])t+=a[k];w[id[i]]=t;}
   const nb=Array.from({length:U},()=>new Set()),T=[];for(let t=0;t<I.getCount();t+=3){const a=[0,1,2].map(k=>id[I.getScalar(t+k)]);T.push(a);for(const[x,y]of[[0,1],[1,2],[2,0]]){nb[a[x]].add(a[y]);nb[a[y]].add(a[x]);}}
   const TOP=1.3,cut=(a,b)=>Math.max(pos[a][1],pos[b][1])<TOP&&Math.abs(w[a]-w[b])>.35;
   // parts, below the arm pit, that hold together
   const comp=new Int32Array(U).fill(-1),size=[],kind=[];for(let i=0;i<U;i++){if(comp[i]>=0)continue;const c=size.length,q=[i];comp[i]=c;let s=0,ww=0;while(q.length){const a=q.pop();s++;ww+=w[a];for(const b of nb[a])if(comp[b]<0&&!cut(a,b)){comp[b]=c;q.push(b);}}size.push(s);kind.push(ww/s);}
   const before=T.filter(a=>cut(a[0],a[1])||cut(a[1],a[2])||cut(a[2],a[0])).length;if(!before)continue;
   // little islands take the bones of what is round them, nearest first
   const big=size.map(s=>s>Math.max(40,U*.03)),take=new Int32Array(U).fill(-1);let fr=[];for(let i=0;i<U;i++)if(big[comp[i]])take[i]=i;
   for(let it=0;it<60;it++){const nw=[];for(let i=0;i<U;i++)if(take[i]<0){let best=-1,bd=9;for(const b of nb[i])if(take[b]>=0){const q=Math.hypot(pos[i][0]-pos[b][0],pos[i][1]-pos[b][1],pos[i][2]-pos[b][2]);if(q<bd){bd=q;best=take[b];}}if(best>=0)nw.push([i,best]);}if(!nw.length)break;for(const[i,b]of nw)take[i]=b;}
   const W0=W.getArray().slice(),S0=S.getArray().slice();let moved=0;for(let i=0;i<N;i++){const r=take[id[i]];if(r>=0&&r!==id[i]){const j=rep[r];for(let k=0;k<4;k++){W.getArray()[i*4+k]=W0[j*4+k];S.getArray()[i*4+k]=S0[j*4+k];}moved++;}}
   for(let i=0;i<U;i++)if(take[i]>=0)w[i]=w[i]; const w2=w.map((x,i)=>take[i]>=0?w[take[i]]:x);
   const cut2=(a,b)=>Math.max(pos[a][1],pos[b][1])<TOP-.03&&Math.abs(w2[a]-w2[b])>.5;const keep=[];let gone=0;const IA=I.getArray();for(let t=0;t<T.length;t++){const a=T[t];if(cut2(a[0],a[1])||cut2(a[1],a[2])||cut2(a[2],a[0])){gone++;continue;}keep.push(IA[t*3],IA[t*3+1],IA[t*3+2]);}
   // each piece that joined the two is kept twice, once going with the side and once with the sleeve, so neither has a hole
   const extra=[],ex=new Map(),from=[];for(let t=0;t<T.length;t++){const a=T[t];if(!(cut2(a[0],a[1])||cut2(a[1],a[2])||cut2(a[2],a[0])))continue;const ws=a.map(i=>w2[i]),mid=(Math.max(...ws)+Math.min(...ws))/2;
    for(const side of[0,1]){const own=[0,1,2].filter(k=>(w2[a[k]]>mid?1:0)===side);extra.push(...[0,1,2].map(k=>{const vi=IA[t*3+k];if(own.includes(k))return vi;const key=vi+'/'+side;if(!ex.has(key)){let best=own[0],bd=9;for(const o of own){const q=Math.hypot(...[0,1,2].map(z=>pos[a[k]][z]-pos[a[o]][z]));if(q<bd){bd=q;best=o;}}ex.set(key,N+from.length);from.push([vi,IA[t*3+best]]);}return ex.get(key);}));}}
   if(from.length){const wa=W.getArray().slice(),sa=S.getArray().slice();for(const nm of p.listSemantics()){const A=p.getAttribute(nm),e=A.getElementSize(),o=A.getArray(),q=new o.constructor(o.length+from.length*e);q.set(o);from.forEach(([v,u],i)=>{const s0=nm==='WEIGHTS_0'||nm==='JOINTS_0'?u:v;for(let k=0;k<e;k++)q[(N+i)*e+k]=o[s0*e+k];});A.setArray(q);}
    for(const tg of p.listTargets())for(const nm of tg.listSemantics()){const A=tg.getAttribute(nm),e=A.getElementSize(),o=A.getArray(),q=new o.constructor(o.length+from.length*e);q.set(o);from.forEach(([v],i)=>{for(let k=0;k<e;k++)q[(N+i)*e+k]=o[v*e+k];});A.setArray(q);}
    keep.push(...extra);}
   const sewn=from.length;const IC=N+from.length>65535?Uint32Array:IA.constructor;
   if(gone)I.setArray(new IC(keep));
   console.log(f.split('/').pop(),n.getName(),'joined',before,'given back',moved,'cut',gone,'sewn',sewn,'parts',size.filter((s,i)=>big[i]).join('/'));ch++;}}
 if(ch&&!process.env.DRY)await io.write(f,d);}
