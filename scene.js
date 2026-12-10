/* View-only geometry and picking. Drawings always use the assembled design. */
globalThis.StudioScene = (() => {
  // Rotate around the vertical hinge line. The magnetic plunger acts at the catch.
  function swing(point,angle,pivot=[0,0,0]) {
    const dx=point[0]-pivot[0],dz=point[2]-pivot[2],c=Math.cos(angle),s=Math.sin(angle);
    return [pivot[0]+dx*c-dz*s,point[1],pivot[2]+dx*s+dz*c];
  }
  function hingeLine(p) {return [p.x-p.sx/2,p.y,p.z+p.sz/2];}
  function releasedModel(source,released) {
    if(!released.size)return source;
    const groups=new Map();
    const modulesList=source.modulesList.map(mod=>{
      const fronts=mod.kit.pieces.filter(p=>p.label==='Front'&&released.has(mod.id+'.'+p.panel));
      const key=mod.kit.index+':'+fronts.map(p=>p.panel).join(',');
      if(!groups.has(key)){
        const pieces=mod.kit.pieces.map(p=>fronts.includes(p)?{...p,swing:Math.PI/4}:p);
        groups.set(key,{...mod.kit,sourceKit:mod.kit,pieces,instances:[]});
      }
      const kit=groups.get(key);kit.instances.push(mod.offset);
      return {...mod,kit};
    });
    return {...source,modulesList,kits:[...groups.values()]};
  }
  function slab(origin, direction, centre, size) {
    let front = -Infinity,
      back = Infinity,
      axis = -1;
    for (let i = 0; i < 3; i++) {
      const d = direction[i],
        lo = centre[i] - size[i] / 2,
        hi = centre[i] + size[i] / 2;
      if (Math.abs(d) < 1e-8) {
        if (origin[i] < lo || origin[i] > hi) return null;
        continue;
      }
      const a = (lo - origin[i]) / d,
        b = (hi - origin[i]) / d;
      const start = Math.min(a, b);
      if (start > front) {
        front = start;
        axis = i;
      }
      back = Math.min(back, Math.max(a, b));
      if (front > back) return null;
    }
    return {
      front,
      axis
    };
  }

  function pick(model, f, w, h, x, y, assembly = false) {
    const right = (x - f.center[0]) / f.scale,
      up = (f.center[1] - y) / f.scale,
      depth = model.width + model.height + model.depth;
    const origin = f.eye.map((v, i) => v * depth + right * f.right[i] + up * f.up[i] + (i === 1 ? model
      .height / 2 : 0));
    const dir = f.eye.map(v => -v);
    let hit = null;
    for (const mod of model.modulesList) {
      const [X, Y, Z] = mod.offset, [W, H, D, T] = model.unit;
      if (assembly) {
        for (const p of mod.kit.pieces) {
          const local=[origin[0]-X,origin[1]-Y,origin[2]-Z];
          const ray=p.swing?swing(dir,-p.swing):dir;
          const eye=p.swing?swing(local,-p.swing,hingeLine(p)):local;
          const m = slab(eye,ray,[p.x,p.y,p.z],[p.sx,p.sy,p.sz]);
          if (m && (!hit || m.front < hit.dist)) hit = {
            dist: m.front,
            part: p, id:mod.id, face:'xyz'[m.axis]+(ray[m.axis]<0?'p':'n')
          };
        }
        continue;
      }
      const m = slab(origin, dir, [X, Y + 20 + H / 2, Z], [W, H, D]);
      if (!m || (hit && m.front >= hit.dist)) continue;
      hit = {
        dist: m.front
      };
      if (m.axis !== 2 || dir[2] >= 0) continue;
      const px = origin[0] + dir[0] * m.front - X + W / 2,
        py = origin[1] + dir[1] * m.front - Y - 20;
      if (py < T || py > H - T || px < T || px > W - T) continue;
      const bay = Math.min(model.cols - 1, Math.floor((px - T / 2) / ((W - T) / model.cols)));
      hit = {
        dist: m.front,
        id: mod.id,
        bay
      };
    }
    return hit;
  }

  function exploded(m, id, amount) {
    const mod = m.modulesList.find(x => x.id === id) || m.modulesList[0];
    const [w, h, d] = m.unit;
    const pieces = mod.kit.pieces.map(p => {
      const next = {
        ...p, grainOffset: PlyView.grainOffset(p)
      };
      const side = Math.sign(p.x);
      switch (p.label) {
        case 'Top / base':
          next.y += amount * (p.y > h / 2 + 20 ? h * .36 : -h * .18);
          break;
        case 'Side':
          next.x += amount * side * w * .24;
          break;
        case 'Divider':
          next.x += amount * p.x * .24;
          next.y += amount * h * .13;
          break;
        case 'Front':
          next.z += amount * d * .72;
          next.x += amount * p.x * .24;
          break;
        case 'Back':
          next.z -= amount * d * .56;
          break;
        case 'Shelf':
          next.x += amount * p.x * .24;
          next.z += amount * d * .18;
          break;
        case 'Foot':
          next.y -= amount * h * .30;
          break;
      }
      next.y += amount * h * .30;
      return next;
    });
    const kit = {
      pieces,
      index: 0,
      instances: [
        [0, 0, 0]
      ]
    };
    return {
      ...m,
      kits: [kit],
      pieces,
      instances: kit.instances,
      modulesList: [{
        ...mod,
        kit,
        offset: [0, 0, 0]
      }],
      width: w * (1 + .52 * amount),
      height: h * (1 + .68 * amount) + 20,
      depth: d * (1 + 1.44 * amount)
    };
  }

  // Crop actual panels around one joint for inspection. Local offsets are rebased
  // onto the cropped pieces before they separate, keeping both drill axes aligned.
  function jointSample(model,mod,plan,kind,amount) {
    const frame=kind==='frame';
    const fitting=frame?plan.fittings.find(f=>f.style==='connector'&&f.owner==='top'&&
      plan.holes.some(h=>h.panel==='top'&&h.type==='connector'&&h.mate.startsWith('divider')&&Math.abs(h.offset[0]-f.offset[0])<.01))
      ??plan.fittings.find(f=>f.style==='connector'&&f.owner==='top'):plan.fittings.find(f=>f.style==='hinge');
    if(!fitting)return null;
    const source=mod.kit.pieces.find(p=>p.panel===fitting.owner);
    const position=(p,offset)=>offset.map((v,i)=>v+[p.x,p.y,p.z][i]);
    const anchor=position(source,fitting.offset), primary=plan.holes.find(h=>h.panel===source.panel&&
      h.type===(frame?'connector':'cup')&&h.offset.every((v,i)=>Math.abs(v-fitting.offset[i])<.001));
    const names=[source.panel,primary.mate],pieces=[],holes=[],fittings=[];
    const extent=frame?[48,56,43]:[54,43,56];
    for(const name of names){
      const p=mod.kit.pieces.find(p=>p.panel===name),pc=[p.x,p.y,p.z],size=[p.sx,p.sy,p.sz];
      const lo=pc.map((v,i)=>Math.max(v-size[i]/2,anchor[i]-extent[i]));
      const hi=pc.map((v,i)=>Math.min(v+size[i]/2,anchor[i]+extent[i]));
      const centre=hi.map((v,i)=>(v+lo[i])/2),[sx,sy,sz]=hi.map((v,i)=>v-lo[i]);
      const shift=name===source.panel?(frame?[0,amount*28,0]:[amount*18,0,amount*54]):[0,0,0];
      const [x,y,z]=centre.map((v,i)=>v-anchor[i]+shift[i]+(i===1?(frame?68:47):0));
      pieces.push({...p,x,y,z,sx,sy,sz,grainOffset:PlyView.grainOffset(p)});
      const near=item=>position(p,item.offset).every((v,i)=>v>=lo[i]-.01&&v<=hi[i]+.01);
      const rebase=item=>({...item,offset:position(p,item.offset).map((v,i)=>v-centre[i])});
      holes.push(...plan.holes.filter(h=>h.panel===name&&near(h)&&
        (frame?['connector','pilot']:['cup','plate']).includes(h.type)).map(rebase));
      fittings.push(...plan.fittings.filter(f=>f.owner===name&&near(f)&&
        (frame?f.style==='connector':['hinge','plate'].includes(f.style))).map(rebase));
    }
    const instances=[[0,0,0]],kit={pieces,instances,index:0,plan:{holes,fittings}};
    return {...model,pieces,kits:[kit],instances,modulesList:[{...mod,kit,offset:instances[0]}],
      width:frame?110:136,height:frame?164:100,depth:frame?100:175};
  }

  function outline(ctx, m, f, selection) {
    if (!selection || f.eye[2] < .001) return;
    const mod = m.modulesList.find(v => v.id === selection.id);
    if (!mod) return;
    const [W, H, D, T] = m.unit, pitch = (W - T) / m.cols;
    const x = mod.offset[0] - W / 2 + T + selection.bay * pitch,
      y = mod.offset[1] + 20 + T,
      z = mod.offset[2] + D / 2;
    const width = pitch - T,
      height = H - 2 * T;
    let corners = [
      [x, y, z],
      [x + width, y, z],
      [x + width, y + height, z],
      [x, y + height, z]
    ];
    const door=mod.kit.pieces.find(p=>p.panel==='front'+selection.bay);
    if(door?.swing){
      const facing=swing(f.eye,-door.swing)[2];
      const faceZ=door.z+Math.sign(facing)*door.sz/2;
      corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([sx,sy])=>{
        const pt=swing([door.x+sx*door.sx/2,door.y+sy*door.sy/2,faceZ],door.swing,hingeLine(door));
        return pt.map((v,i)=>v+mod.offset[i]);
      });
    }
    const pts=corners.map(f.project);
    const center=pts[0].map((v,i)=>(v+pts[2][i])/2);
    const box = ctx.canvas.getBoundingClientRect();
    const hit = pick(m, f, box.width, box.height, ...center,Boolean(door?.swing));
    if (hit?.id !== selection.id || (door?.swing?hit.part!==door:hit.bay!==selection.bay)) return;
    ctx.beginPath();
    pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,252,.95)';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = '#6c4937';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function surfaceMarker(ctx,model,f,selection) {
    const mod=model.modulesList.find(m=>m.id===selection.id);
    const p=mod?.kit.pieces.find(part=>part.panel===selection.panel);
    if (!p) return;
    const axis='xyz'.indexOf(selection.face[0]), sign=selection.face[1]==='p'?1:-1;
    const eye=p.swing?swing(f.eye,-p.swing):f.eye;
    if (eye[axis]*sign<=.001) return;
    let centre=[p.x,p.y,p.z];
    centre[axis]+=[p.sx,p.sy,p.sz][axis]*sign/2;
    if(p.swing)centre=swing(centre,p.swing,hingeLine(p));
    centre=centre.map((v,i)=>v+mod.offset[i]);
    const [x,y]=f.project(centre), box=ctx.canvas.getBoundingClientRect();
    const hit=pick(model,f,box.width,box.height,x,y,true);
    if(hit?.id!==mod.id || hit.part!==p || hit.face!==selection.face)return;
    ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI);
    ctx.fillStyle='#fffefa';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#373930';ctx.stroke();
  }

  function ground(ctx, m, f, room) {
    const {
      width: w,
      height: h
    } = ctx.canvas.getBoundingClientRect();
    const polygon = (vertices, colour) => {
      ctx.beginPath();
      vertices.map(f.project).forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fillStyle = colour;
      ctx.fill();
    };
    if (room && f.eye[2] > .02) {
      const wall = -m.depth / 2 - 70,
        reach = 4 * (w + h) / f.scale + m.width + m.depth;
      const wallPaint = ctx.createLinearGradient(0, 0, w, h);
      wallPaint.addColorStop(0, '#efece2');
      wallPaint.addColorStop(1, '#c6c3b6');
      ctx.fillStyle = wallPaint;
      ctx.fillRect(0, 0, w, h);
      // Window light follows the wall plane as the viewer orbits.
      const sillX=-m.width*.40;
      ctx.save();
      ctx.filter='blur(14px)';
      for(let pane=0;pane<2;pane++){
        const x=sillX+pane*330;
        polygon([[x,110,wall],[x+300,110,wall],[x+730,920,wall],[x+430,920,wall]],'rgba(255,249,224,.34)');
      }
      ctx.restore();
      const floor=ctx.createLinearGradient(0,0,w,h);
      floor.addColorStop(0,'#e3d3b9');floor.addColorStop(1,'#baa58a');
      polygon([
        [-reach, 0, wall],
        [reach, 0, wall],
        [reach, 0, reach],
        [-reach, 0, reach]
      ], floor);
      const start = Math.max(-reach, -m.width / 2 - 2 * w / f.scale);
      const end = Math.min(reach, m.width / 2 + 2 * w / f.scale),
        stride = Math.max(1, Math.ceil(4 / f.scale / 160)) * 160;
      ctx.lineWidth = .7;
      ctx.strokeStyle = 'rgba(107,83,56,.23)';
      for (let i = Math.floor(start / stride); i <= end / stride; i++) {
        const x = i * stride;
        ctx.beginPath();
        ctx.moveTo(...f.project([x, 0, wall]));
        ctx.lineTo(...f.project([x, 0, reach]));
        ctx.stroke();
        const z = wall + (Math.abs(i) % 3 + 1) * 430;
        ctx.beginPath();
        ctx.moveTo(...f.project([x, 0, z]));
        ctx.lineTo(...f.project([x + stride, 0, z]));
        ctx.stroke();
      }
      polygon([
        [-reach, 0, wall],
        [reach, 0, wall],
        [reach, 100, wall],
        [-reach, 100, wall]
      ], '#e4e0d3');
      polygon([
        [-reach, 100, wall],
        [reach, 100, wall],
        [reach, 103, wall - 7],
        [-reach, 103, wall - 7]
      ], '#faf8f2');
    }
    ctx.save();
    ctx.filter = 'blur(10px)';
    const X = m.width / 2,
      Z = m.depth / 2;
    polygon([
      [-X, 0, -Z],
      [X, 0, -Z],
      [X + 22, 0, Z + 8],
      [-X + 22, 0, Z + 8]
    ], 'rgba(63,44,26,.20)');
    ctx.restore();
    for (const kit of m.kits)
      for (const off of kit.instances) {
        if (off[1] > 0) continue;
        for (const p of kit.pieces) {
          if (!p.round) continue;
          const [x, y] = f.project([p.x + off[0], 0, p.z + off[2]]), radius = Math.max(2.5, 37 * f.scale);
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(1, Math.max(.14, f.eye[1]));
          const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
          shade.addColorStop(0, 'rgba(49,37,25,.54)');
          shade.addColorStop(1, 'rgba(49,37,25,0)');
          ctx.fillStyle = shade;
          ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
          ctx.restore();
        }
      }
  }
  return {
    swing,hingeLine,releasedModel,jointSample,
    pick,
    exploded,
    outline,
    surfaceMarker,
    ground
  };
})();
