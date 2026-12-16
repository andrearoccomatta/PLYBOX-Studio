/* Construction Set viewer. Coordinates in millimetres: width X, depth Y, height Z. */
(() => {
  'use strict';
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const palette = {birch:'#dfc39b', edge:'#bc996d', ember:'#c54631', chalk:'#ebe6d9',
    ochre:'#d7a541', forest:'#465d4e', blue:'#385ba0', grey:'#575957',
    oxide:'#ab3c2b', socket:'#161b1b', plug:'#cdaf83', steel:'#898e8e', zinc:'#b6b9b7', graphite:'#464b49', brass:'#b99351', bore:'#4d3827', cutPly:'#96714d', rubber:'#383a38'};
  const scriptURL = document.currentScript?.src || location.href;
  const asset = name => new URL('../../' + name, scriptURL).href;
  const faceData = [
    {axis:0, sign:-1, corners:[0,4,6,2]}, {axis:0, sign:1, corners:[1,3,7,5]},
    {axis:1, sign:-1, corners:[0,1,5,4]}, {axis:1, sign:1, corners:[2,6,7,3]},
    {axis:2, sign:-1, corners:[0,2,3,1]}, {axis:2, sign:1, corners:[4,5,7,6]}
  ];
  const wire = [[0,1],[1,3],[3,2],[2,0],[4,5],[5,7],[7,6],[6,4],[0,4],[1,5],[2,6],[3,7]];
  const corners = (base, size) => Array.from({length:8}, (_, i) => size.map((n,k) => base[k] + ((i >> k) & 1) * n));
  const rotate = ([x,y,z], c, s) => [x*c-y*s, x*s+y*c, z];

  // Each face has its own normal and veneer coordinates. Shared positions keep the
  // mesh compact where a bored face meets its sidewalls or two bevels meet.
  function shapeBuilder() {
    const points=[],faces=[],idsByPoint=new Map();
    function face(vertices,normal,material,uv) {
      let orientation=0;
      const a=vertices[0];
      for(let i=2;i<vertices.length && Math.abs(orientation)<1e-9;i++){
        const b=vertices[i-1],c=vertices[i];
        orientation=(b[1]-a[1])*((c[2]-a[2])*normal[0]-(c[0]-a[0])*normal[2])+
          (b[2]-a[2])*((c[0]-a[0])*normal[1]-(c[1]-a[1])*normal[0])+
          (b[0]-a[0])*((c[1]-a[1])*normal[2]-(c[2]-a[2])*normal[1]);
      }
      if(Math.abs(orientation)<1e-9)return;
      if(orientation<0){vertices=vertices.slice().reverse();if(uv)uv=uv.slice().reverse();}
      const ids=vertices.map(vertex=>{
        const key=vertex.join('/');
        if(!idsByPoint.has(key)){idsByPoint.set(key,points.length);points.push(vertex);}
        return idsByPoint.get(key);
      });
      faces.push({ids,normal,material,uv});
    }
    return {points,faces,face};
  }

  function panelShape(panel,operations,cache) {
    const size=[panel.w,panel.d,panel.h], origin=[panel.x,panel.y,panel.z];
    const centre=size.map(v=>v/2), thin='xyz'.indexOf(panel.stockAxis),grain='xyz'.indexOf(panel.grain);
    // R02 touch edge preview. Keep the nominal board dimensions for the joint layout.
    const bevel=Math.min(.5,Math.min(...size)/6);
    const cuts=(operations||[]).map(op=>({...op,center:op.center.map((v,i)=>v-origin[i])}));
    const key=[...size,thin,grain,panel.finish,bevel,...cuts.map(o=>[o.kind,o.center,o.axis,o.sign,o.radius,o.depth,o.direction,o.through,o.exit,o.plainThrough].join(','))].join('|');
    if(cache.has(key))return cache.get(key);
    const shape=shapeBuilder();
    const corner=(i,axis)=>size.map((v,k)=>((i>>k)&1)?v-(axis===k?0:bevel):(axis===k?0:bevel));
    function surface(vertices,normal,axis){
      const broad=axis===thin,along=broad?grain:3-axis-thin,across=broad?3-axis-grain:thin;
      const uv=vertices.map(v=>[(v[along]-centre[along])/(broad?500:250),broad?(v[across]-centre[across])/500:v[across]/19.24]);
      shape.face(vertices,normal,broad?panel.finish:'edge',uv);
    }
    const workpiece={x:centre[0],y:centre[1],z:centre[2],sx:size[0],sy:size[1],sz:size[2]};
    const slots=cuts.filter(op=>op.kind==='catchSlot');
    const pockets=cuts.filter(op=>op.kind==='pocket');
    const inner=(vertices,normal,colour)=>shape.face(vertices,normal,typeof colour==='string'?colour:(colour?.[0]>.4?'cutPly':'bore'));
    for(const {axis,sign,corners:ids} of faceData){
      const normal=[0,0,0];normal[axis]=sign;
      const outline=ids.map(i=>corner(i,axis)), fill=vertices=>surface(vertices,normal,axis);
      const holes=cuts.filter(o=>o.kind==='hole'&&o.axis===axis&&o.sign===sign)
        .map(o=>({...o,offset:o.center.map((v,i)=>v-centre[i])}));
      if((slots.length||pockets.length||holes.some(h=>h.plainThrough)) && window.SetDetail?.machinePocketFace(workpiece,axis,sign,outline,holes,pockets,fill,inner,slots))continue;
      if(holes.length && window.PlyFabrication)window.PlyFabrication.machineFace(workpiece,axis,sign,outline,holes,fill,inner);
      else fill(outline);
    }
    // Same edge breaks as Furniture Studio. The narrow facets show the exposed plies.
    for(let a=0;a<3;a++)for(let b=a+1;b<3;b++)for(const sa of [0,1])for(const sb of [0,1]){
      const i=(sa<<a)|(sb<<b),j=i|(1<<(3-a-b)),normal=[0,0,0];
      normal[a]=(sa?1:-1)*Math.SQRT1_2;normal[b]=(sb?1:-1)*Math.SQRT1_2;
      const edge=[corner(i,a),corner(j,a),corner(j,b),corner(i,b)],axis=a===thin?b:a;
      const breakouts=a===0&&b===2?pockets.filter(p=>p.sign===(sa?1:-1)&&p.direction===(sb?-1:1)):[];
      if(a===1&&b===2&&sb&&slots.length){
        let start=bevel;
        const strip=end=>surface(edge.map(([x,y,z],k)=>[k===0||k===3?start:end,y,z]),normal,axis);
        for(const slot of slots){strip(slot.center[0]-slot.radius);start=slot.center[0]+slot.radius;}
        strip(size[0]-bevel);
      }else if(!breakouts.length)surface(edge,normal,axis);
      else{
        // A pocket open at the butt also interrupts the tiny bevel between its two mouths.
        const ends=[edge[0][1],edge[1][1]];
        const gaps=breakouts.map(p=>{
          const r=Math.sqrt(p.radius*p.radius-(3.6-bevel)**2);return [p.center[1]-r,p.center[1]+r];
        }).sort((u,v)=>u[0]-v[0]);
        let start=ends[0];
        const strip=(from,to)=>{if(to>from)surface(edge.map(([x,y,z],k)=>[x,k===0||k===3?from:to,z]),normal,axis);};
        for(const [lo,hi] of gaps){strip(start,lo);start=Math.max(start,hi);}
        strip(start,ends[1]);
      }
    }
    for(let i=0;i<8;i++)surface([corner(i,0),corner(i,1),corner(i,2)],size.map((_,k)=>((i>>k)&1?1:-1)/Math.sqrt(3)),(thin+1)%3);
    cache.set(key,shape);return shape;
  }

  const primitiveShapes=new Map();
  function primitiveShape(kind,axis,steps,boreRatio=0) {
    const key=[kind,axis,steps,boreRatio].join('|');if(primitiveShapes.has(key))return primitiveShapes.get(key);
    const shape=shapeBuilder();
    if(kind==='cylinder'){
      const a=(axis+1)%3,b=(axis+2)%3;
      const makeRings=diameter=>[-.5,.5].map(end=>Array.from({length:steps},(_,i)=>{
        const angle=i*Math.PI*2/steps,p=[0,0,0];p[a]=diameter*.5*Math.cos(angle);p[b]=diameter*.5*Math.sin(angle);p[axis]=end;return p;
      }));
      const rings=makeRings(1),inner=boreRatio?makeRings(boreRatio):null;
      for(let i=0;i<steps;i++){
        const j=(i+1)%steps,angle=(i+.5)*Math.PI*2/steps,n=[0,0,0];n[a]=Math.cos(angle);n[b]=Math.sin(angle);
        shape.face([rings[0][i],rings[0][j],rings[1][j],rings[1][i]],n);
        if(inner){
          shape.face([inner[0][i],inner[0][j],inner[1][j],inner[1][i]],n.map(v=>-v));
          for(let end=0;end<2;end++){const z=[0,0,0];z[axis]=end?1:-1;shape.face([rings[end][i],rings[end][j],inner[end][j],inner[end][i]],z);}
        }
      }
      if(!inner)for(let end=0;end<2;end++){const n=[0,0,0];n[axis]=end?1:-1;shape.face(rings[end],n);}
    }else{
      const v=corners([-.5,-.5,-.5],[1,1,1]);
      for(const f of faceData){const n=[0,0,0];n[f.axis]=f.sign;shape.face(f.corners.map(i=>v[i]),n);}
    }
    primitiveShapes.set(key,shape);return shape;
  }

  function panelPose(p, model, cellMap, opened, amount) {
    const size=[p.w,p.d,p.h], origin=[p.x,p.y,p.z], cell=cellMap.get(p.cellId);
    const outward=p.run===1 ? 1 : -1;
    const centre=size.map((d,i) => origin[i]+d/2);
    const extent=[model.size.w,model.size.d,model.size.h];
    for (let i=0;i<3;i++) origin[i]+=(centre[i]-extent[i]/2)*[.24,.37,.32][i]*amount;
    if (p.kind==='back') origin[1]-=outward*95*amount;
    if (p.kind==='door' || p.kind==='drawerFront') origin[1]+=outward*80*amount;
    const open=cell && opened.has(p.cellId);
    if (open && p.kind.startsWith('drawer')) origin[1]+=outward*cell.d*.73;
    // Handed as viewed from the accessible side of the run.
    const rightHand=cell?.hingeSide==='right';
    const angle=open && p.kind==='door' ? (rightHand?1:-1)*Math.PI/4 : 0;
    const pivot=angle ? [(outward>0)!==rightHand?p.w:0,outward>0?p.d:0,0] : [0,0,0];
    const c=Math.cos(angle), s=Math.sin(angle);
    const local=corners([0,0,0],size);
    const points=local.map(v => {
      const turned=rotate(v.map((n,i)=>n-pivot[i]),c,s);
      return turned.map((n,i)=>n+pivot[i]+origin[i]);
    });
    const shift=points[0],phase=Math.sin(p.x*.17+p.y*.11+p.z*.23)*240;
    return {p,origin,size,c,s,pivot,points,shift,phase};
  }

  function chooseStation(model,bayId){
    const cell=model.cells.find(c=>c.id===bayId);
    if(!cell||!window.SetDetail)return null;
    // Pick the nearest front service face with its opening facing into this bay.
    const stations=window.SetDetail.frameStations(model).filter(s=>s.run===cell.run&&s.tier===cell.tier&&
      (s.boundary===cell.col||s.boundary===cell.col+1));
    const score=s=>(s.serviceFace===(s.boundary===cell.col?'+x':'-x')?4000:0)+(s.side==='-z'?2000:0)+cell.outward*s.fromFront;
    return stations.sort((a,b)=>score(b)-score(a))[0]||null;
  }

  // C04 is an independent rear assembly. Its local coordinates measure across
  // and up from a frame corner, then out behind the ply. Build convex faces for
  // both renderers and the same hit test used by the other hardware.
  function cableParts(model) {
    const {w,d,h}=model.size, foot=model.feetHeight, rear=model.brace.run ? -1 : 1, datum=rear===1?d:0;
    const {eyeSpan:length,inset,wireCentres,cableDiameter,plateInset,plateThickness,rearAllowance}=model.brace;
    const ux=(w-2*inset)/length, uz=(h-foot-2*inset)/length;
    const parts=[],holes=[];
    const base=model.panels.find(p=>p.surface==='base'), top=model.panels.find(p=>p.surface==='top');
    const circle=(r,n=16)=>Array.from({length:n},(_,i)=>[r*Math.cos(2*Math.PI*i/n),r*Math.sin(2*Math.PI*i/n)]);
    const rounded=(x,z,rx,rz,r)=>[[1,1],[-1,1],[-1,-1],[1,-1]].flatMap(([u,v],i)=>
      Array.from({length:5},(_,j)=>[x+u*(rx-r)+r*Math.cos((4*i+j)*Math.PI/8),z+v*(rz-r)+r*Math.sin((4*i+j)*Math.PI/8)]));
    let shape;
    // Sweep a counter-clockwise section perpendicular to its face. A bore is
    // visible through the plate, even when the pivot and screws are removed.
    function sweep(map,profile,start,end,mat,bore) {
      const origin=map(0,0,0);
      const normal=(a,b,c)=>map(a,b,c).map((v,i)=>v-origin[i]);
      const face=(pts,n)=>shape.face(pts.map(p=>map(...p)),n,mat);
      const loop=bore ? profile.flatMap(([x,y],i)=>{
        const [a,b]=profile[(i+1)%profile.length],n=Math.ceil(Math.hypot(a-x,b-y)/5);
        return Array.from({length:n},(_,j)=>[x+(a-x)*j/n,y+(b-y)*j/n]);
      }):profile;
      const wall=(a,b)=>{
        const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
        face([[...a,start],[...b,start],[...b,end],[...a,end]],normal(dy/l,-dx/l,0));
      };
      const rim=([x,y])=>{
        const [u,v,r]=bore,t=r/Math.hypot(x-u,y-v);
        return [u+(x-u)*t,v+(y-v)*t];
      };
      for(let i=0;i<loop.length;i++){
        const a=loop[i],b=loop[(i+1)%loop.length];wall(a,b);
        if(!bore)continue;
        const p=rim(a),q=rim(b);wall(q,p);
        for(const t of [start,end])face([[...a,t],[...b,t],[...q,t],[...p,t]],normal(0,0,t===end?1:-1));
      }
      if(!bore)for(const t of [start,end])face(loop.map(p=>[...p,t]),normal(0,0,t===end?1:-1));
    }
    function button(map,L){
      sweep(map,circle(2.5),-L,0,'graphite');
      sweep(map,circle(4.7),0,1.7,'graphite');
      sweep(map,circle(4.0),1.7,2.75,'graphite',[0,0,1.72]);
      sweep(map,circle(1.73,6),1.71,1.8,'socket');
    }
    function part(name,key,owner,offset,attached,description,make){
      shape=shapeBuilder();make();
      const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
      for(const point of shape.points)for(let i=0;i<3;i++){
        lo[i]=Math.min(lo[i],point[i]);hi[i]=Math.max(hi[i],point[i]);
      }
      const centre=lo.map((n,i)=>(n+hi[i])/2),bounds=hi.map((n,i)=>n-lo[i]);
      for(const p of shape.points)for(let i=0;i<3;i++)p[i]-=centre[i];
      const component={name,id:['C04',name,key].join('|'),description};
      parts.push({shape,owner,offset,attached,component,centre,bounds,c:1,s:0,scale:[1,1,1]});
    }
    for(const sx of [1,-1]){
      const sideX=sx===1?0:w;
      const posts=model.panels.filter(p=>p.kind==='upright' && (p.tier===0||p.tier===model.tiers-1) && (sx===1?p.x===0:p.x+p.w===w));
      // Only the corner uprights are drilled at both ends for reuse when a tier is added.
      for(const p of posts)for(const dir of [1,-1]){
        const z=dir===1?p.z+50:p.z+p.h-50,x=sideX+sx*18,y=datum-rear*26;
        const spare=dir===1?p.tier>0:p.tier<model.tiers-1;
        holes.push({kind:'hole',panelId:p.id,center:[x,y,z],axis:0,sign:sx,radius:5.05,depth:11});
        part(spare?'Capped C04 insert':'C04 upright insert',p.id+'|'+dir,p,[0,0,0],true,'M5 · blind insert',()=>{
          const map=(a,b,t)=>[x+sx*t,y+a,z+b];
          sweep(map,circle(5),-10,0,'brass',[0,0,2.5]);
          if(spare)sweep(map,circle(5.04),0,.12,'plug');
        });
      }
      for(const sz of [1,-1]){
        const cap=sz===1?base:top,post=posts.find(p=>p.tier===(sz===1?0:model.tiers-1));
        const id=sx+'|'+sz,far=sx*sz===rear,plane=wireCentres[Number(far)];
        const corner=(x,z,t)=>[sideX+sx*x,datum+rear*t,(sz===1?foot:h)+sz*z];
        const shift=t=>[0,rear*t,0];
        const pivot=(x,z,t)=>corner(inset+x,inset+z,t);
        const cable=(u,v,t)=>corner(inset+u*ux-v*uz,inset+u*uz+v*ux,plane+t);
        const axis=(a,b,t)=>cable(t,a,b);
        const legs=[(x,t,z)=>corner(x,z,t),(x,t,z)=>corner(z,x,t)];
        part('C04 folded corner',id,cap,shift(68),false,'3 mm folded steel · 3 mm inset',()=>{
          sweep(corner,[[24,32],[28,32],[32,28],[32,24],[92,24],[92,29],[91,31],[31,91],[29,92],[24,92]],
            -plateInset-plateThickness,-plateInset,'oxide',[inset,inset,2.75]);
          for(const leg of legs){
            sweep(leg,[[32,-36],[33,-39],[36,-40],[88,-40],[91,-39],[92,-36],[92,-9],[32,-9]],18,21,'oxide',[68,-26,2.95]);
            // 3 mm inside radius, 6 outside. Stop each bend short of the relief.
            const arc=(r,i)=>[24-r*Math.cos(i*Math.PI/12),-9+r*Math.sin(i*Math.PI/12)];
            for(let i=0;i<6;i++)sweep((v,t,u)=>leg(u,t,v),[arc(6,i+1),arc(6,i),arc(3,i),arc(3,i+1)],32,92,'oxide');
          }
        });
        holes.push({kind:'hole',panelId:cap.id,center:corner(68,18,-26),axis:2,sign:sz,radius:5.05,depth:11});
        part('C04 cap insert',id,cap,[0,0,0],true,'M5 · blind insert',()=>
          sweep((a,b,t)=>legs[0](68+a,-26+b,t),circle(5),8,18,'brass',[0,0,2.5]));
        legs.forEach((leg,i)=>part('C04 fixing screw',id+'|'+i,i?post:cap,
          [i?sx*30:0,rear*68,i?0:sz*30],false,'M5 × 12 mm · button head',()=>button((a,b,t)=>leg(68+a,-26+b,21+t),12)));
        part('C04 wall stop',id,cap,shift(35),true,'32 × 14 mm · 18 mm projection',()=>{
          const pad=rounded(119,9,16,7,5);
          sweep(corner,pad,0,12,'rubber');sweep(corner,pad,12,rearAllowance,'chalk');
        });
        part('C04 pivot nut',id,cap,shift(45),false,'M5 · washer and locking nut',()=>{
          sweep(pivot,circle(5),-7,-6,'zinc',[0,0,2.65]);
          sweep(pivot,circle(8/Math.sqrt(3),6),-12,-7,'graphite',[0,0,2.5]);
        });
        // A collar runs from the recessed plate to the inside face of a 3 mm eye.
        const collarLength=plateInset+plane-1.5;
        part('C04 spacer',id,cap,shift(88),false,collarLength+' mm trial collar · cable axis +'+plane+' mm',()=>
          sweep(pivot,circle(4.85),-plateInset,plane-1.5,'zinc',[0,0,2.65]));
        part('C04 pivot screw',id,cap,shift(145),false,'M5 × '+(far?25:20)+' mm',()=>
          button((a,b,t)=>pivot(a,b,t+plane+1.5),far?25:20));
        part('C04 adjustable eye',id,cap,shift(112),false,'M5 · threaded eye and locknut',()=>{
          sweep(cable,circle(6,20),-1.5,1.5,'zinc',[0,0,2.75]);
          sweep(cable,[[4,-3],[10,-3],[10,3],[4,3]],-1.5,1.5,'zinc');
          sweep(axis,circle(2.5),10,16,'steel');
          sweep(axis,circle(8/Math.sqrt(3),6),16,20,'zinc');
          sweep(axis,circle(3.5),20,83,'zinc');
        });
        // One continuous run per pair of opposite eyes, including in exploded view.
        if(sz===1)part('C04 cable',id,cap,shift(112),false,'Ø3 mm · '+length.toFixed(1)+' mm eye centres',()=>
          sweep(axis,circle(cableDiameter/2,12),83,length-83,'graphite'));
      }
    }
    return {parts,holes};
  }

  function makeState(model,options,cache,station,braceFocus=false) {
    const cells=new Map(model.cells.map(c=>[c.id,c]));
    const opened=new Set(options.opened||[]), amount=clamp(Number(options.explode)||0,0,1);
    const panels=station?model.panels.filter(p=>p.id===station.panelId||p.id===station.uprightId):model.panels;
    const items=panels.map(p=>panelPose(p,model,cells,opened,amount));
    const owners=new Map(items.map(item=>[item.p.id,item])),operations=new Map(),hardware=[],labels=[];
    const stationKey=station?[station.nodeId,station.side,station.fromFront].join('|'):'';
    for(const part of window.SetDetail?.primitives(model,options)||[]){
      const item=owners.get(part.panelId);if(!item)continue;
      if(part.kind==='hole'||part.kind==='catchSlot'||part.kind==='pocket'){
        if(!operations.has(part.panelId))operations.set(part.panelId,[]);
        operations.get(part.panelId).push(part);continue;
      }
      const {p,c,s,shift}=item;
      const local=[part.center[0]-p.x,part.center[1]-p.y,part.center[2]-p.z];
      const pos=rotate(local,c,s).map((v,i)=>v+shift[i]+(part.offset?.[i]||0)*amount);
      if(station && part.stationKey===stationKey && part.stationFocus)labels.push({text:part.stationFocus,point:pos});
      const axis=part.axis??2;
      const scale=part.kind==='cylinder'?[0,1,2].map(i=>i===axis?part.length:part.radius*2):part.size;
      if(!scale)continue;
      const shape=part.shape||primitiveShape(part.kind,axis,part.segments||(part.radius>10?24:12),part.innerRadius?part.innerRadius/part.radius:0);
      hardware.push({component:part.component,owner:p,shape,material:part.material,c,s,shift:pos,scale});
    }
    if(model.brace && !station){
      if(!cache.has('C04'))cache.set('C04',cableParts(model));
      const {parts,holes}=cache.get('C04');
      for(const op of holes){
        if(!operations.has(op.panelId))operations.set(op.panelId,[]);
        operations.get(op.panelId).push(op);
      }
      for(const part of parts){
        const {owner,offset,centre,attached}=part,pose=owners.get(owner.id);
        const shift=centre.map((v,i)=>v+amount*offset[i]+(attached?pose.shift[i]-[owner.x,owner.y,owner.z][i]:0));
        hardware.push({...part,shift});
      }
    }
    for(const item of items)item.shape=panelShape(item.p,operations.get(item.p.id),cache);
    const low=[0,0,0], high=[model.size.w,model.size.d,model.size.h];
    for(const item of items) for(const pt of item.points) for(let k=0;k<3;k++){
      low[k]=Math.min(low[k],pt[k]); high[k]=Math.max(high[k],pt[k]);
    }
    for(const it of hardware){
      const extent=it.bounds||[Math.abs(it.c)*it.scale[0]+Math.abs(it.s)*it.scale[1],Math.abs(it.s)*it.scale[0]+Math.abs(it.c)*it.scale[1],it.scale[2]];
      for(let i=0;i<3;i++){low[i]=Math.min(low[i],it.shift[i]-extent[i]/2);high[i]=Math.max(high[i],it.shift[i]+extent[i]/2);}
    }
    let focus=null;
    if(station){
      const {position,serviceX,serviceFace,side}=station;
      const anchor=(id,point)=>{const it=owners.get(id);return point.map((v,i)=>v+it.shift[i]-[it.p.x,it.p.y,it.p.z][i]);};
      const a=anchor(station.panelId,position),b=anchor(station.uprightId,[serviceX,position[1],position[2]+(side==='+z'?15:-15)]);
      b[0]+=(serviceFace==='+x'?1:-1)*13*amount;
      focus={centre:a.map((v,i)=>(v+b[i])/2),span:155+Math.hypot(...a.map((v,i)=>v-b[i])),labels};
    }
    if(braceFocus && model.brace && !station){
      const rear=model.brace.run?-1:1;
      const centre=[rear===1?model.size.w-85:85,(rear===1?model.size.d:0)+rear*(-9+amount*66),model.feetHeight+73];
      focus={centre,span:230+amount*155,labels};
    }
    return {model,options,items,hardware,cells,low,high,amount,focus};
  }

  function projection(state, camera, width, height) {
    const ca=Math.cos(camera.az), sa=Math.sin(camera.az), ce=Math.cos(camera.el), se=Math.sin(camera.el);
    const right=[ca,sa,0], up=[-sa*se,ca*se,ce], eye=[sa*ce,-ca*ce,se];
    const span=state.high.map((n,i)=>n-state.low[i]), box=corners(state.low,span);
    const xs=box.map(p=>dot(p,right)), ys=box.map(p=>dot(p,up));
    const xr=Math.max(...xs)-Math.min(...xs), yr=Math.max(...ys)-Math.min(...ys);
    const measured=!!state.options.dimensions;
    const fit=(camera.scale || (state.focus?Math.min(width,height)*.9/state.focus.span:
      Math.min(width*(measured?.72:.82)/Math.max(1,xr),height*(measured?.67:.75)/Math.max(1,yr))))*camera.zoom;
    const centre=state.part?.centre||state.focus?.centre||span.map((n,i)=>state.low[i]+n/2);
    const onScreen=p=>[width/2+(dot(p,right)-dot(centre,right))*fit+camera.panX,
      height/2-(dot(p,up)-dot(centre,up))*fit+camera.panY,dot(p,eye)];
    const target=centre.map((n,i)=>n-camera.panX/fit*right[i]+camera.panY/fit*up[i]);
    const distance=Math.max(2000,Math.hypot(...span)*2);
    return {right,up,eye,centre,fit,target,distance,onScreen,width,height};
  }

  function rayDistance(origin,direction,lo,size) {
    let near=0,far=Infinity;
    for(let i=0;i<3;i++){
      const delta=origin[i]-lo[i];
      if(Math.abs(direction[i])<1e-8){if(delta<0 || delta>size[i]) return Infinity;continue;}
      const a=-delta/direction[i], b=(size[i]-delta)/direction[i];
      near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));
      if(near>far)return Infinity;
    }
    return near;
  }
  // Reject empty bounding boxes first, then intersect the same triangles as the
  // renderer. This lets a ray pass through bored faces and hollow fittings.
  function hitItem(item,origin,direction) {
    const scale=item.scale || [1,1,1];
    const local=v=>rotate(v,item.c,-item.s).map((n,i)=>n/scale[i]);
    const start=local(origin.map((v,i)=>v-item.shift[i])), ray=local(direction);
    const size=item.size||item.bounds||[1,1,1];
    const lo=item.p?[0,0,0]:size.map(n=>-n/2);
    if(rayDistance(start,ray,lo,size)===Infinity)return Infinity;
    const {points,faces}=item.shape;
    let nearest=Infinity;
    for(const {ids,normal} of faces){
      const cosine=dot(ray,normal);
      if(cosine>=-1e-10)continue;
      const a=points[ids[0]];
      const distance=(dot(a,normal)-dot(start,normal))/cosine;
      if(distance<0 || distance>=nearest)continue;
      const point=start.map((n,i)=>n+distance*ray[i]);
      // Each rendered face is convex. Test the inward half-plane of every edge.
      const inside=ids.every((id,j)=>{
        const from=points[id],to=points[ids[(j+1)%ids.length]];
        const [x,y,z]=to.map((v,i)=>v-from[i]);
        const [u,v,w]=point.map((n,i)=>n-from[i]);
        return dot([y*w-z*v,z*u-x*w,x*v-y*u],normal)>=-1e-6;
      });
      if(inside)nearest=distance;
    }
    return nearest;
  }

  function selectedPart(state,id){
    const item=state.items.find(it=>it.p.id===id);
    let points=item?.points;
    const parts=item?[]:state.hardware.filter(it=>it.component.id===id);
    if(!item && !parts.length)return null;
    const panel=item?.p||parts[0].owner;
    let size=item?.size,outline=points;
    if(!item){
      const low=[Infinity,Infinity,Infinity], high=[-Infinity,-Infinity,-Infinity];
      outline=[];
      for(const part of parts){
        const offset=rotate(part.shift,part.c,-part.s);
        for(const point of part.shape.points){
          const local=point.map((n,i)=>n*part.scale[i]+offset[i]);
          outline.push(rotate(local,part.c,part.s));
          local.forEach((v,i)=>{
            low[i]=Math.min(low[i],v);
            high[i]=Math.max(high[i],v);
          });
        }
      }
      size=high.map((n,i)=>n-low[i]);
      points=corners(low,size).map(pt=>rotate(pt,parts[0].c,parts[0].s));
    }
    const centre=points[0].map((v,i)=>(v+points[7][i])/2);
    return {id,panel,points,outline,centre,size,fitting:parts[0]?.component.name,description:parts[0]?.component.description};
  }

  function gpu(canvas, refresh) {
    const T=window.THREE;if(!T)return null;
    let r;
    try{r=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});}catch{return null;}
    const scene=new T.Scene(),camera=new T.OrthographicCamera();
    r.setPixelRatio(Math.min(devicePixelRatio||1,1.75));
    r.setClearColor(0xffffff,0);r.outputColorSpace=T.SRGBColorSpace;
    r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
    const hemi=new T.HemisphereLight(0xfffcf6,0xe1ded9,1.85);hemi.position.set(0,0,1);scene.add(hemi);
    const key=new T.DirectionalLight(0xfffaf0,1.8);key.castShadow=true;
    key.shadow.mapSize.set(1536,1536);key.shadow.bias=-.00018;key.shadow.normalBias=.45;
    scene.add(key,key.target);
    const fill=new T.DirectionalLight(0xe3eaf7,.45);fill.position.set(850,-500,350);scene.add(fill);
    const floor=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShadowMaterial({opacity:.045,color:0x716757,depthWrite:false}));
    floor.receiveShadow=true;scene.add(floor);
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=160;
    const sx=shadowCanvas.getContext('2d'),pixels=sx.createImageData(160,160);
    for(let y=0;y<160;y++)for(let x=0;x<160;x++){
      const dx=Math.max(0,Math.abs((x-80)/80)-.65),dy=Math.max(0,Math.abs((y-80)/80)-.60);
      const i=(x+160*y)*4;pixels.data[i]=56;pixels.data[i+1]=47;pixels.data[i+2]=37;
      pixels.data[i+3]=Math.round(55*Math.exp(-dx*dx/.011-dy*dy/.023));
    }
    sx.putImageData(pixels,0,0);
    const shadowMap=new T.CanvasTexture(shadowCanvas);
    const contact=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));
    contact.renderOrder=1;scene.add(contact);
    const group=new T.Group();scene.add(group);
    const materials=Object.fromEntries(Object.entries(palette).map(([id,color])=>{
      const metal=['steel','zinc','brass','graphite'].includes(id);
      const mat=new T.MeshStandardMaterial({color,roughness:metal?.41:id==='rubber'?.92:id==='birch'||id==='edge'?.8:.61,metalness:metal?.32:0});
      if(id==='edge'||id==='birch'){
        // Grain stays fixed to each blank as its instance moves.
        mat.onBeforeCompile=shader=>{
          shader.vertexShader='attribute float grainPhase;\n'+shader.vertexShader.replace('#include <uv_vertex>',
            '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv += grainPhase * '+(id==='edge'?'vec2(0.004, 0.0)':'vec2(0.002, 0.00074)')+';\n#endif');
        };
        mat.customProgramCacheKey=()=>id;
      }
      return [id,mat];
    }));
    const maps=[], loader=new T.TextureLoader();
    const path=(id,detail)=>asset(id==='edge'?'plywood-edge.webp':'plywood-face-'+detail+'.webp');
    let disposed=false;
    function bindImage(id,detail,upgrade=false) {
      loader.load(path(id,detail),tex=>{
        if(disposed){tex.dispose();return;}
        tex.colorSpace=T.SRGBColorSpace; tex.wrapS=tex.wrapT=T.RepeatWrapping;
        tex.anisotropy=Math.min(8,r.capabilities.getMaxAnisotropy());
        const m=materials[id], old=m.map;maps.push(tex);m.map=tex;
        m.color.setHex(0xffffff);m.needsUpdate=true;
        if(old)old.dispose();
        refresh();
        if(upgrade)bindImage(id,'4k');
      },undefined,()=>{});
    }
    bindImage('birch','1k',r.capabilities.maxTextureSize>=4096 && !navigator.connection?.saveData);bindImage('edge');
    const geometryCache=new Map(),matrix=new T.Matrix4();
    function buildGeometry(shape){
      const g=new T.BufferGeometry(),vertices=[],normals=[],uv=[],indices=[],materialIds=[];
      const byMaterial=new Map();
      for(const f of shape.faces){
        const id=f.material||'';
        if(!byMaterial.has(id))byMaterial.set(id,[]);
        byMaterial.get(id).push(f);
      }
      for(const [id,faces] of byMaterial){
        const start=indices.length;
        for(const f of faces){
          const first=vertices.length/3;
          f.ids.forEach((j,k)=>{vertices.push(...shape.points[j]);normals.push(...f.normal);uv.push(...(f.uv?.[k]||[0,0]));});
          for(let j=1;j<f.ids.length-1;j++)indices.push(first,first+j,first+j+1);
        }
        g.addGroup(start,indices.length-start,materialIds.length);materialIds.push(id);
      }
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
      return {g,materialIds,meshes:new Map()};
    }
    function set(state) {
      // Identical blanks and hardware share their geometry even across a 200-bay grid.
      const byShape=new Map();
      for(const it of [...state.items,...state.hardware]){
        if(!byShape.has(it.shape))byShape.set(it.shape,new Map());
        const slots=byShape.get(it.shape),key=it.material||'';
        if(!slots.has(key))slots.set(key,[]);
        slots.get(key).push(it);
      }
      for(const [shape,record] of geometryCache){
        for(const [key,mesh] of record.meshes)if(!byShape.get(shape)?.has(key)){
          group.remove(mesh);mesh.dispose();record.meshes.delete(key);
        }
        if(!byShape.has(shape)){record.g.dispose();geometryCache.delete(shape);}
      }
      for(const [shape,slots] of byShape){
        if(!geometryCache.has(shape))geometryCache.set(shape,buildGeometry(shape));
        const {g,materialIds,meshes}=geometryCache.get(shape);
        for(const [id,instances] of slots){
          let mesh=meshes.get(id);
          if(!mesh||mesh.count!==instances.length){
            if(mesh){group.remove(mesh);mesh.dispose();}
            const mat=id?materials[id]:materialIds.map(id=>materials[id]);
            mesh=new T.InstancedMesh(g,mat,instances.length);mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
            group.add(mesh);meshes.set(id,mesh);
          }
          if(!id && instances[0].p){
            const attr=g.getAttribute('grainPhase');
            if(!attr||attr.count!==instances.length)g.setAttribute('grainPhase',new T.InstancedBufferAttribute(Float32Array.from(instances,it=>it.phase),1));
            else {instances.forEach((it,i)=>attr.setX(i,it.phase));attr.needsUpdate=true;}
          }
          instances.forEach((it,index)=>{
            const [x,y,z]=it.shift,[w,d,h]=it.scale||[1,1,1];
            matrix.set(it.c*w,-it.s*d,0,x,it.s*w,it.c*d,0,y,0,0,h,z,0,0,0,1);
            mesh.setMatrixAt(index,matrix);
          });
          mesh.instanceMatrix.needsUpdate=true;
        }
      }
      const mid=state.low.map((v,i)=>(v+state.high[i])/2);
      const dia=Math.max(100,Math.hypot(...state.high.map((n,i)=>n-state.low[i])));
      key.position.set(mid[0]-dia*.77,mid[1]-dia*1.2,mid[2]+dia*1.85);key.target.position.set(...mid);
      const sc=key.shadow.camera;sc.left=sc.bottom=-dia*.85;sc.right=sc.top=dia*.85;sc.near=1;sc.far=dia*5;sc.updateProjectionMatrix();
      floor.position.set(mid[0],mid[1],state.low[2]-1);floor.scale.set(dia*3,dia*3,1);
      contact.position.set(state.model.size.w/2,state.model.size.d/2,-.55);
      contact.scale.set(state.model.size.w*1.36,state.model.size.d*1.50,1);
    }
    let width=0,height=0;
    function paint(state,setup){
      if(width!==setup.width||height!==setup.height){width=setup.width;height=setup.height;r.setSize(width,height,false);}
      const w=width/setup.fit/2,h=height/setup.fit/2;
      Object.assign(camera,{left:-w,right:w,top:h,bottom:-h,near:1,far:setup.distance*3});
      camera.up.set(...setup.up);camera.position.set(...setup.target.map((v,i)=>v+setup.eye[i]*setup.distance));
      camera.lookAt(...setup.target);camera.updateProjectionMatrix();
      floor.visible=setup.eye[2]>.005&&!state.amount&&!state.focus;
      contact.visible=floor.visible;
      r.render(scene,camera);
    }
    return {set,paint,dispose(){
      disposed=true;for(const child of group.children)child.dispose();
      for(const {g} of geometryCache.values())g.dispose();geometryCache.clear();
      floor.geometry.dispose();floor.material.dispose();contact.geometry.dispose();contact.material.dispose();shadowMap.dispose();key.shadow.dispose();
      Object.values(materials).forEach(m=>m.dispose());maps.forEach(t=>t.dispose());r.dispose();
    }};
  }

  function software(canvas,refresh) {
    const ctx=canvas.getContext('2d'), maps={}, rgb={};
    for(const [id,hex] of Object.entries(palette))rgb[id]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    for(const [id,file] of [['birch','plywood-face-1k.webp'],['edge','plywood-edge.webp']]){
      const im=new Image();
      im.onload=()=>{
        const tmp=document.createElement('canvas');tmp.width=Math.min(im.width,1024);tmp.height=Math.max(1,Math.round(im.height*tmp.width/im.width));
        const t=tmp.getContext('2d');t.drawImage(im,0,0,tmp.width,tmp.height);
        try{maps[id]=t.getImageData(0,0,tmp.width,tmp.height);}catch{/* Local file previews can restrict texture reads. */}
        refresh();
      };
      im.src=asset(file);
    }
    function triangle(pts,uv,shade,material,image,buffer,w,h) {
      const [a,b,c]=pts, [ta,tb,tc]=uv;
      const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],den=dx*ey-dy*ex;
      if(Math.abs(den)<.01)return;
      const minX=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),maxX=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
      const minY=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),maxY=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
      const source=maps[material],color=rgb[material];
      const packed=(r,g,b)=>(255<<24 | (Math.min(255,b*shade)<<16) | (Math.min(255,g*shade)<<8) | Math.min(255,r*shade))>>>0;
      const solid=packed(...color);
      for(let yy=minY;yy<=maxY;yy++)for(let xx=minX;xx<=maxX;xx++){
        const x=xx+.5-a[0],y=yy+.5-a[1],s=(x*ey-y*ex)/den,t=(dx*y-dy*x)/den;
        if(s<0||t<0||s+t>1)continue;
        const z=a[2]+s*(b[2]-a[2])+t*(c[2]-a[2]),idx=yy*w+xx;
        if(z<buffer[idx])continue;
        buffer[idx]=z;
        if(!source){image[idx]=solid;continue;}
        const u=ta[0]+s*(tb[0]-ta[0])+t*(tc[0]-ta[0]),v=ta[1]+s*(tb[1]-ta[1])+t*(tc[1]-ta[1]);
        const offset=4*(Math.floor((u-Math.floor(u))*source.width)+Math.floor((1-(v-Math.floor(v)))*source.height)%source.height*source.width);
        image[idx]=packed(source.data[offset],source.data[offset+1],source.data[offset+2]);
      }
    }
    function paint(state,setup) {
      const scale=Math.min(1,1150/setup.width,820/setup.height), w=Math.max(1,Math.round(setup.width*scale)),h=Math.max(1,Math.round(setup.height*scale));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      const surface=ctx.createImageData(w,h), image=new Uint32Array(surface.data.buffer), buffer=new Float32Array(w*h);
      buffer.fill(-Infinity);
      for(const it of [...state.items,...state.hardware]){
        const [sx,sy,sz]=it.scale||[1,1,1], [tx,ty,tz]=it.shift;
        const screen=it.shape.points.map(([px,py,pz])=>{
          const [x,y,z]=setup.onScreen([px*sx*it.c-py*sy*it.s+tx,px*sx*it.s+py*sy*it.c+ty,pz*sz+tz]);
          return [x*scale,y*scale,z];
        });
        for(const f of it.shape.faces){
          const normal=rotate(f.normal,it.c,it.s);if(dot(normal,setup.eye)<.00001)continue;
          const light=.81+.24*Math.max(0,dot(normal,[-.48,-.52,.71]));
          const mat=f.material||it.material,phase=it.phase||0;
          const pts=f.ids.map(i=>screen[i]);
          const uv=f.uv?.map(([u,v])=>[u+phase/(mat==='edge'?250:500),v+(mat==='edge'?0:phase*.37/500)]);
          for(let j=1;j<pts.length-1;j++)triangle([pts[0],pts[j],pts[j+1]],uv?[uv[0],uv[j],uv[j+1]]:[[0,0],[0,0],[0,0]],light,mat,image,buffer,w,h);
        }
      }
      ctx.putImageData(surface,0,0);
      if(setup.eye[2]>.02&&!state.amount&&!state.focus){
        ctx.save();ctx.scale(scale,scale);ctx.globalCompositeOperation='destination-over';
        ctx.fillStyle='rgba(65,55,43,.16)';ctx.filter='blur(5px)';
        for(const foot of state.model.feet||[]){
          const [x,y]=setup.onScreen([foot.x,foot.y,0]),r=foot.diameter*setup.fit*.65;
          ctx.beginPath();ctx.ellipse(x+1,y+1,r,Math.max(1,r*setup.eye[2]),0,0,2*Math.PI);ctx.fill();
        }
        ctx.fillStyle='rgba(65,55,43,.1)';ctx.filter='blur(12px)';
        for(const item of state.items.filter(it=>it.p.surface==='base')){
          const p=item.p;ctx.beginPath();
          for(const [x,y] of [[p.x,p.y],[p.x+p.w,p.y],[p.x+p.w,p.y+p.d],[p.x,p.y+p.d]]){
            const q=setup.onScreen([x,y,0]);ctx.lineTo(q[0],q[1]);
          }
          ctx.closePath();ctx.fill();
        }
        ctx.restore();
      }
    }
    return {set(){},paint,dispose(){}};
  }

  const svgNS='http://www.w3.org/2000/svg';
  function svgNode(name,props,parent){
    const node=document.createElementNS(svgNS,name);
    for(const [k,v] of Object.entries(props))node.setAttribute(k,v);
    parent.append(node);return node;
  }
  function jointLabels(overlay,state,setup){
    if(!state.focus||state.amount<.18)return;
    const anchors=state.focus.labels.map(label=>({...label,p:setup.onScreen(label.point)})).filter(({p})=>
      p[0]>6&&p[0]<setup.width-6&&p[1]>6&&p[1]<setup.height-6).sort((a,b)=>a.p[1]-b.p[1]);
    const compact=setup.width<560;
    anchors.forEach(({text,p},index)=>{
      const left=(p[0]<setup.width/2),w=text.length*(compact?5.1:5.8)+17,h=compact?19:22;
      const dir=left?-1:1;
      const x=clamp(p[0]+dir*(compact?38:64)-(left?w:0),8,setup.width-w-8);
      const y=clamp(p[1]+(index===0?-1:1)*(compact?31:44)-h/2,12,setup.height-h-12);
      const endX=left?x+w:x,endY=y+h/2;
      svgNode('path',{d:'M'+p[0]+' '+p[1]+' L'+(endX-dir*8)+' '+endY+' H'+endX,stroke:'#5e5d58','stroke-width':.95,fill:'none'},overlay);
      svgNode('circle',{cx:p[0],cy:p[1],r:2.4,fill:'#5e5d58',stroke:'#fff','stroke-width':.8},overlay);
      svgNode('rect',{x,y,width:w,height:h,rx:4,fill:'#fff','fill-opacity':.96,stroke:'#dedbd5','stroke-width':.7},overlay);
      svgNode('text',{x:x+w/2,y:endY,'text-anchor':'middle','dominant-baseline':'central',
        fill:'#41413d','font-size':compact?9:10.5,'font-family':'system-ui,sans-serif','font-weight':500},overlay).textContent=text;
    });
  }
  // Outline the projected perimeter without drawing hidden edges across the part.
  function perimeter(points){
    const sorted=points.map(([x,y])=>[x,y]).sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
    function chain(values){
      const result=[];
      for(const p of values){
        while(result.length>1){
          const a=result.at(-2),b=result.at(-1);
          if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
          result.pop();
        }
        result.push(p);
      }
      result.pop();
      return result;
    }
    return 'M'+chain(sorted).concat(chain(sorted.reverse())).join('L')+'Z';
  }
  function markSelection(overlay,state,setup) {
    if(state.part){
      const path=perimeter(state.part.outline.map(setup.onScreen));
      for(const [stroke,width] of [['white',3],['#a33e30',1.55]]){
        svgNode('path',{d:path,stroke,'stroke-width':width,'stroke-opacity':.88,fill:'none'},overlay);
      }
      if(Math.max(...state.part.size)*setup.fit<22){
        const [cx,cy]=setup.onScreen(state.part.centre);
        svgNode('circle',{cx,cy,r:14,stroke:'#a33e30','stroke-width':1.5,fill:'none'},overlay);
      }
    }else if(state.options.pickPanels && state.options.selectedPanel){
      const it=state.items.find(i=>i.p.id===state.options.selectedPanel);
      if(!it)return;
      const p=it.points.map(setup.onScreen);
      const d=wire.map(([a,b])=>'M'+p[a][0]+' '+p[a][1]+' L'+p[b][0]+' '+p[b][1]).join(' ');
      svgNode('path',{d,stroke:'#a24e3d','stroke-width':1.25,'stroke-opacity':.78,fill:'none'},overlay);
    }else if(!state.amount && state.options.selected){
      for(const id of state.options.selection || [state.options.selected]){
      const c=state.cells.get(id);if(!c)continue;
      const outward=c.run===1?1:-1;
      if(setup.eye[1]*outward<.01)return;
      const y=outward<0?c.y-1.1:c.y+c.d+1.1;
      const seg=Math.min(14,c.w*.07,c.h*.07),path=[];
      for(const [x,xsign] of [[c.x+2,1],[c.x+c.w-2,-1]])for(const [z,zsign] of [[c.z+2,1],[c.z+c.h-2,-1]]){
        const a=setup.onScreen([x+xsign*seg,y,z]),b=setup.onScreen([x,y,z]),e=setup.onScreen([x,y,z+zsign*seg]);
        path.push('M'+a[0]+' '+a[1]+'L'+b[0]+' '+b[1]+'L'+e[0]+' '+e[1]);
      }
      svgNode('path',{d:path.join(' '),fill:'none',stroke:'#aa6651','stroke-width':1.2,'stroke-opacity':.64},overlay);
      }
    }
  }
  function markDimensions(overlay,state,setup) {
    const allowance=state.model.brace?.rearAllowance||0,origin=[0,state.model.brace?.run?-allowance:0,0];
    const size=[state.model.size.w,state.model.size.d+allowance,state.model.size.h], labels=['W','D','H'];
    const pts=corners(origin,size).map(setup.onScreen);
    const centre=setup.onScreen(size.map((v,i)=>origin[i]+v/2));
    const used=[], reserved=[], smaller=setup.width<500, offset=smaller?15:24;
    for(const axis of [0,2,1]){
      const bit=1<<axis;
      const options=[];
      for(let i=0;i<8;i++){
        if(i&bit)continue;
        const a=pts[i], b=pts[i|bit],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
        if(length<Math.max(28,Math.min(60,setup.width*.12)))continue;
        const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2;
        let nx=-dy/length,ny=dx/length,dist=(mx-centre[0])*nx+(my-centre[1])*ny;
        if(dist<0){nx*=-1;ny*=-1;dist*=-1;}
        // Prefer bottom width, left height and right depth while keeping arrows clear.
        const preference=axis===2?-nx:axis===0?ny:nx;
        const score=dist+(preference*38)+(a[2]+b[2])*.00001;
        options.push({a,b,nx,ny,mx,my,score});
      }
      if(!options.length)continue;
      const label=labels[axis]+' '+Math.round(size[axis]*10)/10+' mm';
      const labelWidth=label.length*(smaller?5:5.75)+10;
      options.forEach(q=>{
        q.tx=clamp(q.mx+q.nx*(offset+8),labelWidth/2+3,setup.width-labelWidth/2-3);
        q.ty=clamp(q.my+q.ny*(offset+8),10,setup.height-10);
        if(reserved.some(r=>Math.abs(q.tx-r.x)<(r.w+labelWidth)/2+3 && Math.abs(q.ty-r.y)<19))q.score-=2000;
      });
      const {a,b,nx,ny,tx,ty}=options.sort((a,b)=>b.score-a.score)[0];
      reserved.push({x:tx,y:ty,w:labelWidth});
      const line=(p1,p2)=>'M'+p1.join(' ')+'L'+p2.join(' ');
      const displaced=(p,d)=>[p[0]+nx*d,p[1]+ny*d];
      const path=line(displaced(a,offset),displaced(b,offset))+line(displaced(a,4),displaced(a,offset+4))+line(displaced(b,4),displaced(b,offset+4));
      svgNode('path',{d:path,stroke:'#5e655d','stroke-width':.85,fill:'none'},overlay);
      svgNode('rect',{x:tx-labelWidth/2,y:ty-8.2,width:labelWidth,height:16.4,rx:3,fill:'#fafaf7','fill-opacity':.97},overlay);
      const text=svgNode('text',{x:tx,y:ty,'text-anchor':'middle','dominant-baseline':'central','font-size':smaller?9:10,'font-weight':'600','font-family':'system-ui,sans-serif',fill:'#444b43'},overlay);
      text.textContent=label;used.push(axis);
    }
    overlay.setAttribute('aria-label','Assembled dimensions: width '+size[0]+', height '+size[2]+', depth '+size[1]+' millimetres.');
    // In a square-on view the dimension normal to the screen has zero projected length.
    [0,2,1].filter(i=>!used.includes(i)).forEach((axis,row)=>{
      const text=svgNode('text',{x:12,y:18+14*row,'font-size':11,'font-family':'system-ui,sans-serif',fill:'#555c54'},overlay);
      text.textContent=['Width','Depth','Height'][axis]+' '+size[axis]+' mm';
    });
  }

  function create(host,handlers={}) {
    if(!host)throw Error('A viewport element is required.');
    if(getComputedStyle(host).position==='static')host.style.position='relative';
    const makeCanvas=()=>{
      const el=document.createElement('canvas');el.style.cssText='display:block;width:100%;height:100%;touch-action:none;cursor:grab;user-select:none';
      el.title='Click a part to inspect · Drag to orbit · Shift-drag to pan';
      el.tabIndex=0;el.setAttribute('role','img');
      el.setAttribute('aria-label','3D furniture. Select a part to inspect it. Drag or use arrow keys to orbit. Shift-drag or Shift and arrow keys to pan. Pinch or scroll to zoom.');
      return el;
    };
    let canvas=makeCanvas();host.append(canvas);
    let state,setup,pendingModel,pendingOptions,openSignature='',raf=0,dirty=false,destroyed=false,panMode=false,viewName='3d',focusId='';
    const shapeCache=new Map();
    let partId='',braceFocus=false;
    const cam={scale:0,az:.46,el:.23,zoom:1,panX:0,panY:0};
    const schedule=()=>{if(!destroyed && !raf)raf=requestAnimationFrame(draw);};
    let painter=gpu(canvas,schedule);
    if(!painter){const replacement=makeCanvas();canvas.replaceWith(replacement);canvas=replacement;painter=software(canvas,schedule);host.dataset.renderer='canvas';}
    else host.dataset.renderer='webgl';
    const overlay=svgNode('svg',{focusable:'false','aria-hidden':'true',style:'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden'},host);
    function draw(){
      raf=0;if(!pendingModel)return;
      if(dirty){
        state=makeState(pendingModel,pendingOptions,shapeCache,focusId?chooseStation(pendingModel,focusId):null,braceFocus);
        painter.set(state);
        dirty=false;
        if(partId){
          state.part=selectedPart(state,partId);
          if(state.part)handlers.onInspect?.(state.part);
          else clearPart();
        }
      }
      else state.options=pendingOptions;
      const rect=canvas.getBoundingClientRect();if(rect.width<1||rect.height<1)return;
      setup=projection(state,cam,Math.round(rect.width),Math.round(rect.height));
      painter.paint(state,setup);overlay.replaceChildren();
      if(state.focus && !state.part)jointLabels(overlay,state,setup);
      else{markSelection(overlay,state,setup);if(state.options.dimensions)markDimensions(overlay,state,setup);}
    }
    function clearPart(){
      if(!partId)return;
      partId='';
      state.part=null;
      cam.scale=cam.panX=cam.panY=0;
      cam.zoom=1;
      handlers.onInspect?.(null);
      schedule();
    }
    function inspect(id){
      if(!state || !setup)return;
      const part=selectedPart(state,id);
      if(!part)return;
      cam.scale=setup.fit;
      cam.zoom=1;
      cam.panX=cam.panY=0;
      partId=id;
      state.part=part;
      handlers.onInspect?.(part);
      schedule();
    }
    function framePart(){
      if(!state?.part)return;
      const projected=state.part.points.map(setup.onScreen);
      const span=axis=>Math.max(...projected.map(p=>p[axis]))-Math.min(...projected.map(p=>p[axis]));
      cam.scale=.7*setup.fit*Math.min(setup.width/Math.max(1,span(0)),setup.height/Math.max(1,span(1)));
      cam.zoom=1;
      cam.panX=cam.panY=0;
      schedule();
    }
    function view(name,model=pendingModel){
      const presets={'3d':[.46,.23],front:[0,0],rear:[Math.PI,0],side:[Math.PI/2,0],underside:[0,-Math.PI/2]};
      if(model?.brace)presets.brace=[model.brace.run ? .55 : Math.PI+.55,.32];
      if(!Object.hasOwn(presets,name))name='3d';
      if(braceFocus || name==='brace'){clearPart();braceFocus=name==='brace';dirty=true;}
      if(focusId){clearPart();focusId='';dirty=true;}
      [cam.az,cam.el]=presets[name];if(!partId)cam.zoom=1;cam.panX=cam.panY=0;viewName=name;schedule();
    }
    function focusJoint(bayId){
      if(!pendingModel)return false;
      const station=chooseStation(pendingModel,bayId);if(!station)return false;
      clearPart();braceFocus=false;focusId=bayId;dirty=true;viewName='3d';
      const az=station.serviceFace==='+x'?1.03:-1.03;
      cam.az=station.run===0?az:Math.PI-az;cam.el=station.side==='+z'?.25:-.25;
      cam.zoom=1;cam.panX=cam.panY=0;schedule();return true;
    }
    function zoom(factor){
      if(partId){
        const full=projection(state,{...cam,scale:0,zoom:1},setup.width,setup.height).fit;
        cam.scale=clamp(cam.scale*factor,full*.35,Math.max(full*6,Math.min(setup.width,setup.height)/4));
      }else cam.zoom=clamp(cam.zoom*factor,.35,6);
      schedule();
    }
    function changeOrbit(dx,dy){
      cam.az-=dx*.008;cam.el=clamp(cam.el+dy*.006,-Math.PI/2+.002,Math.PI/2-.002);
      if(viewName!=='3d'){viewName='3d';handlers.onView?.('3d');}
    }
    function pick(x,y){
      if(!state||!setup)return;
      const rect=canvas.getBoundingClientRect();
      const dx=(x-rect.left-rect.width/2)/setup.fit,dy=(rect.height/2-y+rect.top)/setup.fit;
      const origin=setup.target.map((v,i)=>v+dx*setup.right[i]+dy*setup.up[i]+setup.distance*setup.eye[i]);
      const dir=setup.eye.map(n=>-n);let near=Infinity,nearest=null;
      for(const item of [...state.items,...state.hardware]){
        const distance=hitItem(item,origin,dir);
        if(distance<near){near=distance;nearest=item;}
      }
      if(nearest){
        const panel=nearest.p;
        const id=panel?.id||nearest.component.id;
        const repeat=id===partId;
        inspect(id);
        if(panel && state.options.pickPanels)handlers.onPanel?.(panel.id);
        else if(panel?.cellId && !focusId)handlers.onBay?.(panel.cellId,repeat?panel.kind:null);
        return;
      }
      if(partId){clearPart();return;}
      if(state.options.pickPanels || focusId)return;
      if(state.amount>0)return;
      let result=null,dist=Infinity;
      for(const c of state.model.cells){
        const t=rayDistance(origin,dir,[c.x,c.y,c.z],[c.w,c.d,c.h]);
        if(t<dist){dist=t;result=c;}
      }
      if(result && dist<near+1)handlers.onBay?.(result.id);
    }
    const pointers=new Map();let longGesture=false;
    const pair=()=>{
      const [a,b]=Array.from(pointers.values());
      return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
    };
    canvas.addEventListener('pointerdown',e=>{
      if(e.button!==0 && e.button!==1)return;
      if(!pointers.size)longGesture=false;
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,pan:panMode||e.shiftKey||e.button===1});
      if(pointers.size>1)longGesture=true;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove',e=>{
      const p=pointers.get(e.pointerId);if(!p)return;
      const previous=pointers.size===2?pair():null,dx=e.clientX-p.x,dy=e.clientY-p.y;
      if(!longGesture && Math.hypot(e.clientX-p.sx,e.clientY-p.sy)<4)return;
      longGesture=true;p.x=e.clientX;p.y=e.clientY;
      if(previous){const next=pair();zoom(next.d/previous.d);cam.panX+=next.x-previous.x;cam.panY+=next.y-previous.y;}
      else if(p.pan){cam.panX+=dx;cam.panY+=dy;}else changeOrbit(dx,dy);
      canvas.style.cursor='grabbing';schedule();
    });
    canvas.addEventListener('pointerup',e=>{
      if(e.button===0 && pointers.has(e.pointerId)&&!longGesture)pick(e.clientX,e.clientY);
      pointers.delete(e.pointerId);canvas.style.cursor='grab';
    });
    canvas.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);longGesture=true;canvas.style.cursor='grab';});
    canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0017));},{passive:false});
    canvas.addEventListener('keydown',e=>{
      const arrows={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]};
      if(arrows[e.key]){
        const [dx,dy]=arrows[e.key];if(e.shiftKey||panMode){cam.panX+=dx;cam.panY+=dy;}else changeOrbit(dx,dy);
      }else if(e.key==='+'||e.key==='=')zoom(1.16);else if(e.key==='-')zoom(1/1.16);
      else if(e.key==='0'){view('3d');handlers.onView?.('3d');handlers.onReset?.();}else return;
      e.preventDefault();schedule();
    });
    const observer=new ResizeObserver(schedule);observer.observe(host);
    return {
      update(model,options={}){
        if(!model?.panels||!model?.size)return;
        if(braceFocus && !model.brace){view('3d');handlers.onView?.('3d');}
        if(options.view && options.view!==pendingOptions?.view)view(options.view,model);
        const nextOpen=Array.from(options.opened||[]).sort().join('|');
        if(model!==pendingModel){shapeCache.clear();dirty=true;}
        if(options.explode!==pendingOptions?.explode || nextOpen!==openSignature)dirty=true;
        openSignature=nextOpen;pendingModel=model;pendingOptions={...options};schedule();
      },
      view,zoom,focusJoint,inspect,clearPart,framePart,reset(){clearPart();view('3d');},
      setPan(value){panMode=!!value;canvas.title=panMode?'Drag to pan':'Click a part to inspect · Drag to orbit · Shift-drag to pan';},
      dispose(){destroyed=true;cancelAnimationFrame(raf);observer.disconnect();painter.dispose();canvas.remove();overlay.remove();}
    };
  }
  window.SetViewer={create};
})();
