/* Reference hardware in assembled millimetres. Every moving item belongs to a physical panel.
   Hardware outside the tested stock range remains subject to the workshop review in the kit. */
(function (scope) {
  'use strict';

  function frameStations(model) {
    const panels = new Map(model.panels.map(p => [p.id, p]));
    const stations = [];
    for (const node of model.nodes) {
      // Over a split cap the bearing is shared. Its prototype splice is a separate fitting.
      if (node.kind === 'seam') continue;
      const cap = panels.get(node.panelId);
      const sign = node.serviceSide === '+x' ? 1 : -1;
      const serviceX = node.x + sign * model.thickness / 2;
      const x = serviceX - sign * 5; // Captive screw axis from the machined broad face.
      const inset = Math.min(64, cap.d / 3);
      for (const dir of [1, -1]) {
        if (dir === 1 ? !node.above : !node.below) continue;
        const z = cap.z + (dir === 1 ? cap.h : 0);
        const tier = node.level - (dir === -1 ? 1 : 0);
        for (const fromFront of [inset, cap.d - inset]) {
          stations.push({
            nodeId:node.id, panelId:cap.id, uprightId:'U-' + node.run + '-' + node.boundary + '-' + tier,
            kind:node.kind, run:node.run, boundary:node.boundary, tier, serviceX, serviceFace:node.serviceSide,
            position:[x, cap.y + fromFront, z], fromFront, side:dir === 1 ? '+z' : '-z'
          });
        }
      }
    }
    return stations;
  }

  // B01 fastens through the rear face. The M5 receiver envelope illustrates
  // the fit, not a pilot size. Other layouts retain the edge-pin study.
  function backStations(model) {
    const caps=new Map(),result=[];
    for(const p of model.panels)if(p.kind==='horizontal')
      for(let i=p.firstColumn;i<=p.lastColumn;i++)caps.set([p.run,i,p.level].join(':'),p);
    for(const {panelId,capId,x,y,z,top} of model.b01||[]){
      const p=model.panels.find(panel=>panel.id===panelId);
      const id='B01-'+panelId+'-'+(top?'T':'B')+(x<p.x+p.w/2?'1':'2');
      const sign=top?-1:1,rear=p.run===1?-1:1;
      const cut={kind:'hole',panelId,axis:1,sign:rear,center:[x,p.y+(rear>0?p.d:0),z+sign*16],
        radius:2.5,depth:p.d,plainThrough:true,backStation:id};
      const receiver={kind:'hole',panelId:capId,axis:2,sign,center:[x,y,z],
        radius:5.05,depth:11,backStation:id};
      result.push({id,system:'B01',top,cut,receiver});
    }
    for(const p of model.panels)if(p.kind==='back'&&p.backSystem!=='B01'){
      const y=p.y+p.d/2,inset=Math.min(48,p.w/3);
      for(const x of [p.x+inset,p.x+p.w-inset])for(const sign of [-1,1]){
        const top=sign===1,cap=caps.get([p.run,p.col,p.tier+Number(top)].join(':'));
        const z=p.z+(top?p.h:0),id=p.id+'-'+(top?'T':'B')+(x===p.x+inset?'1':'2');
        const receiver={kind:'hole',panelId:cap.id,axis:2,sign:-sign,center:[x,y,cap.z+(top?0:cap.h)],
          radius:1.9,depth:Math.min(6,(cap.h-2)/2),backStation:id};
        const cut={kind:top?'catchSlot':'hole',panelId:p.id,axis:2,sign,center:[x,y,z],
          radius:top?3.2:1.8,depth:top?16:5,backStation:id};
        result.push({id,cut,receiver});
      }
    }
    return result;
  }

  // B01 is a single bent sheet. Cache one normalised mesh per orientation,
  // including the two clearance holes exposed in the exploded view.
  const angleCache=new Map();
  function angleShape(rear,dir){
    const key=rear+','+dir;
    if(angleCache.has(key))return angleCache.get(key);
    const points=[],faces=[],indices=new Map();
    const point=([x,y,z])=>[x/24,(24-y)*rear/26,(z-12)*dir/24];
    function face(vertices,[nx,ny,nz]){
      const ids=vertices.map(v=>{
        const k=v.join(',');
        if(!indices.has(k)){indices.set(k,points.length);points.push(point(v));}
        return indices.get(k);
      });
      const [a,b,c]=ids.map(i=>points[i]);
      const [i,j,k]=b.map((v,m)=>v-a[m]),[u,v,w]=c.map((t,m)=>t-a[m]);
      const r=[j*w-k*v,k*u-i*w,i*v-j*u];
      if(r[0]*nx-r[1]*ny*rear+r[2]*nz*dir<0)ids.reverse();
      const n=[24*nx,-rear*26*ny,24*dir*nz], length=Math.hypot(...n);
      faces.push({ids,normal:n.map(x=>x/length)});
    }
    // Sweep the two planar portions between the outside edges and bore.
    function leg(map,length,axis,radius){
      const outline=[[-12,0],[12,0]];
      for(const side of [1,-1])for(let i=0;i<=4;i++){
        const a=Math.PI*(i+(side===1?0:4))/8;
        outline.push([10*side+2*Math.cos(a),length-2+2*Math.sin(a)]);
      }
      const loop=outline.flatMap(([x,y],i)=>{
        const [u,v]=outline[(i+1)%outline.length],count=Math.ceil(Math.hypot(u-x,v-y)/4);
        return Array.from({length:count},(_,j)=>[x+(u-x)*j/count,y+(v-y)*j/count]);
      });
      const rim=loop.map(([x,y])=>{
        const t=radius/Math.hypot(x,y-axis);
        return [t*x,axis+t*(y-axis)];
      });
      const origin=map(0,0,0),normal=(...q)=>map(...q).map((v,i)=>v-origin[i]);
      const wall=(a,b)=>face([map(...a,0),map(...b,0),map(...b,2),map(...a,2)],normal(b[1]-a[1],a[0]-b[0],0));
      for(let i=0;i<loop.length;i++){
        const j=(i+1)%loop.length,a=loop[i],b=loop[j];
        if(a[1]||b[1])wall(a,b); // the edge at zero is continuous with the bend
        wall(rim[j],rim[i]);
        for(const t of [0,2])face([a,b,rim[j],rim[i]].map(p=>map(...p,t)),normal(0,0,t-1));
      }
    }
    leg((x,y,t)=>[x,15+y,t],22,11,2.8);
    leg((x,z,t)=>[x,11+t,4+z],20,12,2.25);
    // Radius 2 inside, 4 outside. Both legs meet the bend tangentially.
    const arc=(x,r,i)=>[x,15-r*Math.cos(i*Math.PI/12),4-r*Math.sin(i*Math.PI/12)];
    for(let i=0;i<6;i++){
      const a=(i+.5)*Math.PI/12;
      for(const r of [2,4])face([arc(-12,r,i),arc(12,r,i),arc(12,r,i+1),arc(-12,r,i+1)],
        [0,(3-r)*Math.cos(a),(3-r)*Math.sin(a)]);
      for(const x of [-12,12])face([arc(x,2,i),arc(x,4,i),arc(x,4,i+1),arc(x,2,i+1)],[x,0,0]);
    }
    const shape={points,faces};angleCache.set(key,shape);return shape;
  }

  function primitives(model, options = {}) {
    const output = [], panels = new Map(model.panels.map(p => [p.id, p]));
    const horizontal = new Map();
    for (const panel of model.panels) {
      if (panel.kind === 'horizontal') for (let col = panel.firstColumn; col <= panel.lastColumn; col++)
        horizontal.set([panel.run, col, panel.level].join(':'), panel);
    }
    const exploded = Number(options.explode) > 0;
    // The meshes of one physical fitting share an identity through movement and explosion.
    let component;
    function begin(name, ...keys) {
      component = {name, id:[name,...keys].join('|')};
    }
    const box = (p,center,size,material,offset) => output.push({kind:'box', component, panelId:p.id, center,size,material,offset});
    const cylinder = (p,center,axis,radius,length,material,offset,innerRadius) => {
      const primitive={kind:'cylinder', component, panelId:p.id, center,axis,radius,length,material,offset,innerRadius};
      output.push(primitive);return primitive;
    };
    const hole = (p,center,axis,sign,radius,depth) =>
      output.push({kind:'hole', panelId:p.id, center,axis,sign,radius,depth});
    // Keep the drive inside the quoted head envelope, including in the rear view.
    function buttonHead(p,seat,axis,sign,radius,height,offset) {
      const at=d=>seat.map((n,i)=>i===axis?n+sign*d:n);
      cylinder(p,at((height-.75)/2),axis,radius,height-.75,'zinc',offset);
      cylinder(p,at(height-.375),axis,radius-.75,.75,'zinc',offset,1.55);
      cylinder(p,at(height-.7),axis,1.55,.1,'socket',offset).segments=6;
    }
    function screw(p, point, axis, sign, radius, offset) {
      const head = point.slice(); head[axis] += .5 * sign;
      cylinder(p,head,axis,radius,1,'zinc',offset);
      const mouth = head.slice(); mouth[axis] += .53 * sign;
      const slot = [radius * .36,radius * .36,radius * .36];
      slot[axis] = .16; slot[(axis+1)%3] = radius*1.35;
      box(p,mouth,slot,'bore',offset);
    }

    for (const station of frameStations(model)) {
      const cap=panels.get(station.panelId), upright=panels.get(station.uprightId);
      const dir = station.side === '+z' ? 1 : -1, sign = station.serviceFace === '+x' ? 1 : -1;
      const [x,y,z] = station.position, serviceX = station.serviceX;
      const stationKey=station.nodeId+'|'+station.side+'|'+station.fromFront;
      // Paired shallow depth stations mirror the 18 mm sample. The housing enters sideways and
      // the screw enters the horizontal insert axially. The show face of the top stays clean.
      const withdraw = [sign*26,0,0], lift = [0,0,dir*21];
      const mid = [serviceX,y,z + dir*14.8];
      output.push({kind:'pocket',panelId:upright.id,axis:0,sign,center:[serviceX,y,z],direction:dir,radius:7.5,depth:Math.min(11,model.thickness-1)});
      // A moulded rim, two open rails and a rounded end. Between the rails the driver reaches
      // the captive screw. The dark material remains visibly distinct from the machined plywood.
      begin('Connector body', stationKey);
      for (const side of [-1,1]) box(upright,[serviceX-sign*3.8,y+side*5.7,mid[2]], [8.8,3,24],'graphite',withdraw);
      const housing=cylinder(upright,[serviceX-sign*4,y,z+dir*26],0,7.2,9,'graphite',withdraw);
      Object.assign(housing,{stationKey,stationFocus:'Connector body'});
      box(upright,[serviceX-sign*4,y,z+dir*3.6],[9,12.1,7.2],'graphite',withdraw);
      begin('Captive screw', stationKey);
      cylinder(upright,[x,y,z+dir*2.4],2,2.7,17,'steel',withdraw);
      cylinder(upright,[x,y,z+dir*9.2],2,3.9,5.4,'zinc',withdraw);
      cylinder(upright,[x,y,z+dir*12],2,2.05,.38,'bore',withdraw);

      begin('Threaded insert', stationKey);
      if (station.kind === 'blind') {
        hole(cap,[x,y,z],2,dir,4,Math.min(16.5,cap.h-1));
        const sleeveLength=Math.min(15.3,cap.h-2);
        const insert=cylinder(cap,[x,y,z-dir*(1+sleeveLength/2)],2,3.9,sleeveLength,'brass',lift,2.5);
        Object.assign(insert,{stationKey,stationFocus:'Threaded insert'});
      } else {
        // The same brass sleeve receives the two opposing screws.
        output.push({kind:'hole',panelId:cap.id,center:[x,y,z],axis:2,sign:dir,radius:4,depth:cap.h,plainThrough:true,exit:dir<0});
        const sleeveLength=Math.min(15.3,cap.h-1);
        if (dir === 1) cylinder(cap,[x,y,cap.z+cap.h/2],2,3.9,sleeveLength,'brass',undefined,2.5);
      }
    }

    for (const foot of model.feet || []) {
      const cap=panels.get(foot.panelId);
      const {x,y,z,height,diameter}=foot;
      const lift=[0,0,-25];
      // Slightly recessed washer and button head sit above the rubber contact face.
      begin('Rubber foot', foot.id);
      cylinder(cap,[x,y,z+height/2],2,diameter/2,height,'rubber',lift,7.1);
      begin('Foot washer', foot.id);
      cylinder(cap,[x,y,z+2.7],2,7.08,.65,'steel',lift,3.05);
      begin('Foot screw', foot.id);
      cylinder(cap,[x,y,z+2],2,4.8,1.05,'zinc',lift);
      cylinder(cap,[x,y,z+1.42],2,1.9,.11,'bore',lift);
      if (exploded && model.thickness >= 18) {
        hole(cap,[x,y,cap.z],2,-1,4.5,14);
        begin('Foot insert', foot.id);
        cylinder(cap,[x,y,cap.z+.1],2,5.2,.9,'steel',undefined,2.95);
        begin('Foot screw', foot.id);
        cylinder(cap,[x,y,z+height+4],2,2.95,9,'steel',lift);
      }
    }
    // The extra positions are empty holes. Only the selected four pins support a shelf.
    for (const f of model.shelfBores || model.shelfSupports || []) {
      const post=panels.get(f.panelId);
      if(post)hole(post,f.sidePosition,0,f.face==='+x'?1:-1,f.boreDiameter/2,f.boreDepth);
    }
    for (const f of model.shelfSupports || []) {
      const post=panels.get(f.panelId), shelf=panels.get(f.shelfId);
      if (!post || !shelf) continue;
      const s=f.face==='+x'?1:-1;
      const side=f.sidePosition;
      // Sekura 2 schematic casting. The flat ledge stops at the panel underside.
      const shift=[s*13,0,-13];
      begin('Sekura 2 shelf support',f.id);
      cylinder(post,[side[0]-s*4,side[1],side[2]],0,f.boreDiameter/2,8,'zinc',shift);
      box(post,[side[0]+s*1.5,side[1],f.z-6],[3,8,12],'zinc',shift);
      box(post,[side[0]+s*5,side[1],f.z-1.25],[10,8,2.5],'zinc',shift);
      cylinder(post,[side[0]+s*10,side[1],f.z-1.25],2,4,2.5,'zinc',shift);
    }

    for (const cell of model.cells) {
      const outward=cell.outward, frontY=outward<0?cell.y:cell.y+cell.d;
      const insideY=dist=>frontY-outward*dist;
      const top=horizontal.get([cell.run,cell.col,cell.tier+1].join(':'));
      const left=panels.get('U-'+cell.run+'-'+cell.col+'-'+cell.tier);
      const right=panels.get('U-'+cell.run+'-'+(cell.col+1)+'-'+cell.tier);
      if (cell.front === 'drawer') {
        for (const [post,side,innerSign] of [[left,'L',1],[right,'R',-1]]) {
          const wall=panels.get('DS-'+side+'-'+cell.id);
          const faceX=innerSign>0?post.x+post.w:post.x;
          const z=cell.runnerAxis!=null ? cell.z+cell.runnerAxis : wall.z+Math.min(cell.runnerCode?25:22,wall.h*.50);
          const y=wall.y+wall.d/2;
          const h=cell.runnerCode?45.7:Math.min(26,wall.h*.86);
          // The outer channel stays on the upright. The inner member follows the drawer side.
          begin('Fixed drawer runner', wall.id);
          box(post,[faceX+innerSign*2.5,y,z],[4.5,wall.d,h],'steel');
          for(const edge of [-1,1]) box(post,[faceX+innerSign*4,y,z+edge*(h/2-1)], [6,wall.d,2],'zinc');
          begin('Sliding drawer runner', wall.id);
          box(wall,[faceX+innerSign*9.8,y,z],[5.8,wall.d-5,h*.53],'zinc');
          if(!cell.runnerCode)for(const yy of [wall.y+26,wall.y+wall.d-26]){
            begin('Runner screw', wall.id, yy===wall.y+26);
            screw(post,[faceX+innerSign*5,yy,z],0,innerSign,2.8);
          }
        }
      }

      if (cell.front === 'door') {
        const door=panels.get('D-'+cell.id);
        // Hinge hand is relative to the accessible side of the run.
        const s=cell.hingeSide==='right'?outward:-outward, post=s===1?left:right;
        const sideX=s>0?post.x+post.w:post.x, nearX=s>0?door.x:door.x+door.w;
        const cupX=nearX+s*21.5, innerDepth=5+door.d, rearY=insideY(innerDepth);
        const shelfLevels=model.panels.filter(p=>p.cellId===cell.id && p.kind==='shelf');
        const limit=door.h/2-12;
        const hingeOffset=topEnd=>{
          const candidates=[72,88,56,104,120,136,44,32].filter(gap=>gap<limit);
          const gap=candidates.find(gap=>shelfLevels.every(p=>Math.abs((topEnd?door.z+door.h-gap:door.z+gap)-(p.z+p.h/2))>p.h/2+23));
          return gap??Math.min(72,door.h*.24);
        };
        const zz=[door.z+hingeOffset(false),door.z+door.h-hingeOffset(true)];
        if(cell.h>800){
          const candidates=[.5,.46,.54,.42,.58];
          const mid=candidates.find(f=>shelfLevels.every(p=>Math.abs(door.z+door.h*f-(p.z+p.h/2))>p.h/2+23));
          zz.splice(1,0,door.z+door.h*(mid??.5));
        }
        for(const z of zz){
          begin('Hinge cup', cell.id, zz.indexOf(z));
          const cupShift=[0,-outward*18,0];
          // A 13 mm cup bore cannot be illustrated on a 12 mm door. The plate position is
          // a reference for the alternative thin-door hinge that must be selected on review.
          if (door.d>=15) {
            hole(door,[cupX,rearY,z],1,-outward,17.5,13);
            cylinder(door,[cupX,rearY-outward*.7,z],1,18.4,1.4,'zinc',cupShift,14.6);
            cylinder(door,[cupX,rearY+outward*4.8,z],1,16.75,10,'steel',cupShift,14.6);
            cylinder(door,[cupX,rearY+outward*10.1,z],1,16.7,1,'graphite',cupShift);
            for(const edge of [-1,1]){
              const x=cupX+s*9.5, zh=z+edge*22.5;
              hole(door,[x,rearY,zh],1,-outward,1.4,10);
              begin('Hinge cup', cell.id, zz.indexOf(z));
              box(door,[x,rearY-outward*.8,z+edge*17.2],[12,1.5,14],'zinc',cupShift);
              begin('Hinge screw', cell.id, zz.indexOf(z), edge);
              screw(door,[x,rearY-outward*1.6,zh],1,-outward,3.1,cupShift);
            }
          }
          const plateY=insideY(innerDepth+37);
          begin('Hinge mounting plate', cell.id, zz.indexOf(z));
          box(post,[sideX+s*1.1,plateY,z],[2.2,16,36],'zinc');
          for(const edge of [-1,1]){
            begin('Mounting plate screw', cell.id, zz.indexOf(z), edge);
            screw(post,[sideX+s*2.3,plateY,z+edge*15],0,s,3.2);
          }
          begin('Hinge arm', cell.id, zz.indexOf(z));
          box(post,[sideX+s*4.75,plateY,z],[5.8,24,12],'graphite');
          box(post,[sideX+s*7,insideY(innerDepth+25),z],[3,32,10],'steel');
          // Door & frame leaves meet at the pivot; the cup and ears follow the open door.
          begin('Hinge pivot', cell.id, zz.indexOf(z));
          box(door,[nearX+s*11,insideY(innerDepth+3),z],[21,6,8],'steel',cupShift);
          cylinder(door,[nearX+s*1.5,insideY(innerDepth+4),z],2,3,13,'zinc',cupShift);
        }
        const latchX=(s>0?door.x+door.w:door.x)-s*Math.min(42,door.w/2);
        // One centreline and a common contact plane for strike and plunger.
        const nose=innerDepth+1.2, latchZ=top.z-16;
        begin('Magnetic push latch', cell.id);
        box(top,[latchX,insideY(nose+45),top.z-5.5],[14,72,11],'graphite');
        cylinder(top,[latchX,insideY(nose+43),latchZ],1,6,68,'graphite');
        cylinder(top,[latchX,insideY(nose+4.5),latchZ],1,4.8,9,'zinc');
        begin('Latch strike plate', cell.id);
        cylinder(door,[latchX,rearY-outward*.6,latchZ],1,7.5,1.2,'steel');
        for (const depth of [innerDepth+22,innerDepth+54]) {
          hole(top,[latchX,insideY(depth),top.z],2,-1,1.25,Math.min(10,top.h-2));
        }
      }

    }
    for(const {id,system,cut,receiver} of backStations(model)){
      output.push(cut,receiver);
      if(system==='B01'){
        // Open the inner face too. Only the entry cut draws the wall of this bore.
        const back=panels.get(cut.panelId), cap=panels.get(receiver.panelId);
        const [x,y,z]=receiver.center, dir=receiver.sign, rear=cut.sign;
        const at=(depth,rise)=>[x,y+rear*(26-depth),z+dir*rise];
        output.push({...cut,center:[x,cut.center[1]-rear*back.d,cut.center[2]],sign:-rear,exit:true});

        // Local depth is measured inwards from the back of the frame.
        const shift=[0,rear*44,dir*22];
        begin('B01 folded angle',id);
        component.description='24 × 26 × 24 mm · 2 mm steel · trial';
        output.push({kind:'angle',component,panelId:cap.id,center:at(24,12),size:[24,26,24],
          shape:angleShape(rear,dir),material:'graphite',offset:shift});
        begin('B01 captive receiver',id);
        cylinder(cap,at(15.5,16),1,4.5,5,'graphite',shift,2.05);
        begin('B01 blind insert',id);
        cylinder(cap,at(26,-5),2,5,10,'brass',undefined,2.55);
        begin('B01 cap screw',id);
        component.description='M5 × 10 mm · trial';
        const up=[0,shift[1],dir*44];
        cylinder(cap,at(26,-3),2,2.5,10,'steel',up);
        buttonHead(cap,at(26,2),2,dir,4.7,2.75,up);
        begin('B01 back screw',id);
        component.description='M4 × 12 mm · 2.4 mm inside the rear edge';
        const pull=[0,rear*25,0];
        cylinder(back,at(11,16),1,2,12,'steel',pull);
        buttonHead(back,at(5,16),1,rear,4.9,2.6,pull);
        continue;
      }
      const p=panels.get(cut.panelId),[x,y,z]=cut.center,top=cut.sign===1;
      const shift=top?[0,p.outward*22,0]:[0,0,-15];
      begin(top?'Back release catch':'Back locating pin',p.cellId,x===p.x+Math.min(48,p.w/3));
      cylinder(p,[x,y,z+cut.sign],2,1.7,9,'steel',shift);
      if(top){
        const faceY=y+p.outward*p.d/2;
        box(p,[x,y,z-6.5],[5.8,5.8,12.6],'graphite',shift);
        cylinder(p,[x,y,z-12.8],1,2.9,5.8,'graphite',shift);
        box(p,[x,faceY+p.outward*1.4,z-9],[8,3,17],'graphite',shift);
        box(p,[x,faceY+p.outward*3.5,z-10],[5,2,5],'zinc',shift);
      }
    }
    return output;
  }

  // Remove the union of three intersecting tool passes from an upright. The outline exits the
  // butt end, so the same operation also removes material from the adjoining end-grain face.
  // Input panel follows Furniture Studio's centred panel convention, in panel-local space.
  function machinePocketFace(panel,axis,sign,corners,holes,pockets,surface,inner,slots=[]) {
    const pureThrough=holes?.some(h=>h.plainThrough);
    const slotFace=slots.length&&(axis===1||(axis===2&&sign===1));
    if (!slotFace && !pureThrough && (!pockets?.length || (axis!==0 && axis!==2))) return false;
    const sizes=[panel.sx,panel.sy,panel.sz], centre=[panel.x,panel.y,panel.z];
    const active=(pockets||[]).filter(p=>axis===0 ? p.sign===sign : axis===2 && -p.direction===sign);
    if (!slotFace && !active.length && !pureThrough) return false;
    const a=(axis+1)%3,b=(axis+2)%3,plane=corners[0][axis], contours=[];
    const lo=[Math.min(...corners.map(p=>p[a])),Math.min(...corners.map(p=>p[b]))];
    const hi=[Math.max(...corners.map(p=>p[a])),Math.max(...corners.map(p=>p[b]))];
    const point=(u,v,d=0)=>{
      const p=centre.slice();p[a]=u;p[b]=v;p[axis]=plane-sign*d;return p;
    };
    const faceNormal=[0,0,0]; faceNormal[axis]=sign;
    function pocketOutline(p) {
      const stations=[3.6,14.8,26],radius=p.radius,divisions=10;
      const right=[];
      for(let k=0;k<stations.length;k++){
        const s=stations[k],start=k===0?0:(stations[k-1]+s)/2;
        const end=k===2?s+radius:(s+stations[k+1])/2;
        const beginAngle=Math.asin((start-s)/radius);
        const endAngle=Math.asin(Math.min(1,(end-s)/radius));
        for(let i=k?1:0;i<=divisions;i++){
          const ang=beginAngle+(endAngle-beginAngle)*i/divisions;
          right.push([Math.cos(ang)*radius,s+Math.sin(ang)*radius]);
        }
      }
      const left=right.slice(0,-1).reverse().map(([u,v])=>[-u,v]);
      return right.concat(left).map(([dy,dz])=>[p.center[1]+dy,p.center[2]+p.direction*dz]);
    }
    // CCW contours in the manufactured face plane give each pocket wall an inward normal.
    function orient(points){
      const area=points.reduce((sum,[u,v],i)=>{const q=points[(i+1)%points.length];return sum+u*q[1]-v*q[0];},0);
      return area<0?points.reverse():points;
    }
    // The release housing slides in from the bay. Its U cut opens through
    // both veneers and the upper edge. Generate the internal walls just once.
    if(slotFace)for(const slot of slots){
      const [x,,z]=slot.center,r=slot.radius;
      if(axis===2){
        contours.push({coords:[[x-r,0],[x+r,0],[x+r,sizes[1]],[x-r,sizes[1]]],mouthOnly:true});
      }else{
        const arc=Array.from({length:17},(_,i)=>[z-slot.depth+r-r*Math.sin(i*Math.PI/16),x-r*Math.cos(i*Math.PI/16)]);
        const coords=orient([[z,x-r],...arc,[z,x+r]]);
        contours.push({coords,mouthOnly:true});
        if(sign===1)for(let i=1;i<coords.length;i++){
          const [u,v]=coords[i-1],[a1,b1]=coords[i],len=Math.hypot(a1-u,b1-v);
          inner([point(u,v),point(a1,b1),point(a1,b1,sizes[1]),point(u,v,sizes[1])],
            [ (a1-u)/len,0,(v-b1)/len ],'cutPly');
        }
      }
    }
    for(const p of active) {
      if(axis===0) contours.push({coords:orient(pocketOutline(p)),depth:p.depth,edge:p.center[2]});
      else{
        const x=p.center[0],y=p.center[1],endHalf=Math.sqrt(p.radius*p.radius-3.6*3.6);
        contours.push({coords:orient([[x,y-endHalf],[x-p.sign*p.depth,y-endHalf],[x-p.sign*p.depth,y+endHalf],[x,y+endHalf]]),mouthOnly:true});
      }
    }
    for(const h of holes||[]) {
      const x=centre[a]+h.offset[a],y=centre[b]+h.offset[b],r=h.radius;
      if(x-r<lo[0]||x+r>hi[0]||y-r<lo[1]||y+r>hi[1])continue;
      const pts=Array.from({length:20},(_,i)=>{const angle=i*Math.PI/10;return [x+r*Math.cos(angle),y+r*Math.sin(angle)];});
      contours.push({coords:pts,depth:Math.min(h.depth||sizes[axis],sizes[axis]),exit:h.exit,through:h.plainThrough});
    }
    // Trapezoids between the projected contour vertices fill only the remaining face.
    const levels=[lo[1],hi[1]];
    const edges=contours.map(c=>{
      const segments=[];
      for(let i=0;i<c.coords.length;i++){
        const [x1,y1]=c.coords[i],[x2,y2]=c.coords[(i+1)%c.coords.length];
        if(y1>lo[1]&&y1<hi[1])levels.push(y1);
        if(Math.abs(y2-y1)<1e-8) continue;
        const slope=(x2-x1)/(y2-y1);
        segments.push({low:Math.min(y1,y2),high:Math.max(y1,y2),at:y=>x1+(y-y1)*slope});
      }
      return segments;
    });
    levels.sort((u,v)=>u-v);
    for(let i=1;i<levels.length;i++){
      const bottom=levels[i-1],top=levels[i]; if(top-bottom<1e-6)continue;
      const mid=(bottom+top)/2;
      const intervals=[];
      for(const segments of edges){
        const crossing=segments.filter(e=>e.low<mid&&e.high>mid).sort((l,r)=>l.at(mid)-r.at(mid));
        for(let k=0;k+1<crossing.length;k+=2)intervals.push([crossing[k],crossing[k+1]]);
      }
      intervals.sort((l,r)=>l[0].at(mid)-r[0].at(mid));
      let left={at:()=>lo[0]};
      function strip(right){
        if(right.at(mid)-left.at(mid)<1e-6)return;
        const bound=n=>Math.max(lo[0],Math.min(hi[0],n));
        if(bound(right.at(mid))-bound(left.at(mid))<1e-6)return;
        surface([point(bound(left.at(bottom)),bottom),point(bound(right.at(bottom)),bottom),
          point(bound(right.at(top)),top),point(bound(left.at(top)),top)]);
      }
      for(const [start,end] of intervals){
        strip(start);
        if(end.at(mid)>left.at(mid))left=end;
      }
      strip({at:()=>hi[0]});
    }

    for(const c of contours){
      if(c.mouthOnly || c.exit)continue;
      const q=c.coords;
      for(let i=0;i<q.length;i++){
        const [x1,y1]=q[i],[x2,y2]=q[(i+1)%q.length];
        if(c.edge!=null && Math.abs(y1-c.edge)<1e-5 && Math.abs(y2-c.edge)<1e-5)continue;
        const dx=x2-x1,dy=y2-y1,l=Math.hypot(dx,dy); if(l<1e-8)continue;
        const normal=[0,0,0];normal[a]=-dy/l;normal[b]=dx/l;
        inner([point(x1,y1),point(x2,y2),point(x2,y2,c.depth),point(x1,y1,c.depth)],normal,[.49,.35,.22]);
      }
      if(c.through)continue;
      if(c.edge!=null) {
        // The three-lobed pocket floor is concave. Split it into strips between its
        // two identically sampled sides, so a triangle fan cannot bridge the small waists.
        const middle=(q.length-1)/2;
        for(let i=0;i<middle;i++){
          const strip=[q[i],q[i+1],q[q.length-2-i],q[q.length-1-i]];
          inner(strip.map(([u,v])=>point(u,v,c.depth)),faceNormal,[.28,.20,.13]);
        }
      } else inner(q.map(([u,v])=>point(u,v,c.depth)),faceNormal,[.28,.20,.13]);
    }
    return true;
  }

  const api={backStations,frameStations,primitives,machinePocketFace};
  scope.SetDetail=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
