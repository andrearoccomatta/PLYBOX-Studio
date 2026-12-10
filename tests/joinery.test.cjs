const test=require('node:test');
const assert=require('node:assert/strict');
require('../model.js');
require('../joinery.js');
require('../fabrication.js');
require('../renderer.js');

test('sideboard fittings are counted from actual panel joints and feet',()=>{
  const m=Plybox.build(Plybox.presets.sideboard),{plans,counts,issues}=PlyJoinery.designPlan(m);
  assert.deepEqual(issues,[]);
  assert.deepEqual(counts,{connector:24,foot:8,insert:8,bolt:8,pin:12,hinge:4,plate:4,hingeScrew:16,latch:2,adapter:2,adapterScrew:4,restraint:1});
  const {holes}=plans.get(m.kits[0]);
  for(const [type,n] of [['pilot',24],['connector',24],['pin',12],['insert',8],['cup',4],['plate',4],['adapter',4],['strike',2]])
    assert.equal(holes.filter(h=>h.type===type).length,n);
  assert.ok(holes.filter(h=>h.panel.startsWith('front')).every(h=>h.face==='zn'));
});

test('direct TIP-ON fixing, plunger and screw-on catch all register to the closed inset door',()=>{
  for(const patch of [{w:300,h:300,d:250},{},{w:1800,h:750,d:600},{w:1260,t:24}]){
    const model=Plybox.build({...patch,front:'closed'}),kit=model.kits[0];
    const {holes,fittings}=PlyJoinery.modulePlan(kit,model.unit);
    const top=kit.pieces.find(p=>p.panel==='top'),underside=top.y-top.sy/2;
    for(const door of kit.pieces.filter(p=>p.label==='Front')){
      const rear=door.z-door.sz/2;
      const screws=holes.filter(h=>h.type==='adapter' && h.mate===door.panel);
      assert.deepEqual(screws.map(h=>h.v),[5+door.sz+22,5+door.sz+54]);
      assert.ok(screws.every(h=>h.panel==='top' && h.face==='yn' && h.offset[1]===-top.sy/2));
      const latch=fittings.find(f=>f.style==='latch' && f.door===door.panel);
      const [x,y,z]=latch.offset.map((v,i)=>v+[top.x,top.y,top.z][i]);
      assert.equal(underside-y,8);
      assert.ok(Math.abs(rear-z-3.1)<.00001);
      const strike=fittings.find(f=>f.style==='strike'&&f.owner===door.panel);
      const centre=strike.offset.map((v,i)=>v+[door.x,door.y,door.z][i]);
      assert.deepEqual(centre,[x,y-3,rear]);
      assert.equal(door.y+door.sy/2-centre[1]-7.5,.5);
      const hole=holes.find(h=>h.type==='strike' && h.panel===door.panel);
      assert.deepEqual(hole.offset,strike.offset);
      const fixings=PlyView.mesh({pieces:[top,door],fittings:[latch]}).filter(face=>face.detail);
      const points=fixings.flatMap(face=>face.points);
      assert.equal(Math.max(...points.map(p=>p[1])),underside);
      assert.ok(Math.abs(Math.min(...points.map(p=>p[1]))-(underside-14.5))<.00001);
      assert.ok(Math.abs(Math.max(...points.map(p=>p[2]))-(rear-1.2))<.00001);
      for(const shelf of kit.pieces.filter(p=>p.panel?.startsWith('shelf'+door.panel.slice(5)+'-'))){
        assert.ok(rear-(shelf.z+shelf.sz/2)>3.1);
      }
    }
  }
});

test('the drilling maps fit each cut part and keep foot and frame fixings apart',()=>{
  for(const w of [300,510,540,980,1260,1800])for(const h of [300,480,750])for(const d of [250,400,500,600]){
    const m=Plybox.build({w,h,d,front:'closed'}),plan=PlyJoinery.modulePlan(m.kits[0],m.unit);
    assert.deepEqual(plan.issues,[]);
    for(const op of plan.holes){
      const part=m.pieces.find(p=>p.panel===op.panel),layout=PlyJoinery.faceLayout(part,op.face);
      assert.ok(op.u>=0&&op.u<=layout.width+.001&&op.v>=0&&op.v<=layout.height+.001,JSON.stringify(op));
    }
    const base=plan.holes.filter(op=>op.panel==='base'&&op.face==='yn');
    for(const foot of base.filter(p=>p.type==='insert'))for(const screw of base.filter(p=>p.type==='connector'))
      assert.ok(Math.hypot(foot.u-screw.u,foot.v-screw.v)>=24-.001);
    for(const divider of m.pieces.filter(p=>p.label==='Divider')){
      const onDivider=plan.holes.filter(op=>op.panel===divider.panel&&op.type==='pin');
      for(const a of onDivider.filter(op=>op.face==='xp'))for(const b of onDivider.filter(op=>op.face==='xn'))
        assert.ok(Math.hypot(a.u-b.u,a.v-b.v)>5,'opposed pin bores must stay apart');
    }
    for(const shelf of m.pieces.filter(p=>p.label==='Shelf')){
      const bay=(w-(m.cols+1)*18)/m.cols;
      assert.ok(Math.abs(bay-shelf.sx-3)<.001);
    }
  }
});

test('the reference sideboard back fits the plywood with grain along its long edge',()=>{
  require('../kit.js');
  const model=Plybox.build({}),p=model.pieces.find(x=>x.panel==='back');
  assert.equal(Plybox.faceGrain(p),0);
  assert.deepEqual(Plybox.partSize(p),[1260,444,18]);
  const layout=PlyKit.pack(model);
  assert.equal(layout.oversize.length,0);
  assert.equal(layout.batches.reduce((n,b)=>n+b.sheets.reduce((sum,s)=>sum+s.cuts.length,0),0),layout.panels);
});

test('top and base share front-to-back fixing stations on every upright across the size ranges',()=>{
  const sizes=[100,249,250,299,300,600,601,750,751,1800,1801,2400];
  for(const patch of [...['w','h','d'].flatMap(axis=>sizes.map(v=>({[axis]:v}))),
    {w:100,h:100,d:100,t:30,back:false},{w:2400,h:2400,d:2400,t:12,ny:2}]){
    const model=Plybox.build({...patch,front:'closed'}),kit=model.kits[0];
    const {holes,fittings}=PlyJoinery.designPlan(model).plans.get(kit);
    const posts=kit.pieces.filter(p=>p.label==='Side'||p.label==='Divider');
    const top=kit.pieces.find(p=>p.panel==='top'),back=kit.pieces.find(p=>p.panel==='back');
    const topHeads=fittings.filter(f=>f.style==='connector'&&f.owner==='top');
    const baseHeads=fittings.filter(f=>f.style==='connector'&&f.owner==='base');
    assert.deepEqual(topHeads.map(f=>[f.offset[0],f.offset[2]]),baseHeads.map(f=>[f.offset[0],f.offset[2]]));
    for(const post of posts){
      const heads=topHeads.filter(f=>Math.abs(top.x+f.offset[0]-post.x)<.001);
      const zs=heads.map(f=>top.z+f.offset[2]).sort((a,b)=>a-b);
      const margin=Math.min(64,post.sz/3);
      assert.equal(zs.length,1+Math.max(1,Math.ceil((post.sz-2*margin)/320)));
      assert.ok(Math.abs(zs[0]-(post.z-post.sz/2+margin))<.001);
      assert.ok(Math.abs(zs.at(-1)-(post.z+post.sz/2-margin))<.001);
      const pilots=holes.filter(h=>h.type==='pilot'&&h.panel===post.panel&&h.mate==='top');
      assert.equal(pilots.length,zs.length);
      for(const head of heads){
        assert.ok(head.axis===1&&head.sign===1);
        assert.ok(pilots.some(h=>h.face==='yp'&&Math.abs(post.z+h.offset[2]-top.z-head.offset[2])<.001));
      }
      const topJoint=holes.filter(h=>h.panel==='top'&&h.mate===post.panel);
      assert.equal(topJoint.length,zs.length);
      assert.ok(topJoint.every(h=>h.type==='connector'&&h.face==='yp'));
      assert.deepEqual(holes.filter(h=>h.panel===post.panel&&h.mate==='top'),pilots);
      if(back)assert.equal(back.z+back.sz/2,post.z-post.sz/2);
    }
    assert.ok(fittings.filter(f=>f.style==='connector').every(f=>['top','base','back'].includes(f.owner)));
    assert.equal(fittings.filter(f=>f.style==='latch').length,model.cols);
  }
});

test('pressing one door releases just its instance, and picking follows the moving face',()=>{
  require('../scene.js');
  const m=Plybox.build({nx:2,front:'closed'}),id=m.modulesList[1].id;
  const preview=StudioScene.releasedModel(m,new Set([id+'.front0']));
  const module=preview.modulesList[1],door=module.kit.pieces.find(p=>p.panel==='front0');
  assert.equal(door.swing,Math.PI/4);
  const hinge=StudioScene.hingeLine(door);
  assert.deepEqual(StudioScene.swing(hinge,door.swing,hinge),hinge);
  assert.equal(preview.modulesList[0].kit.pieces.find(p=>p.panel==='front0').swing,undefined);
  assert.equal(module.kit.pieces.find(p=>p.panel==='front1').swing,undefined);
  assert.equal(m.modulesList[1].kit.pieces.find(p=>p.panel==='front0').swing,undefined);
  const at=StudioScene.swing([door.x,door.y,door.z+door.sz/2],door.swing,StudioScene.hingeLine(door));
  const f=PlyView.frame(preview,900,560,{yaw:.4,pitch:.2,zoom:1});
  const hit=StudioScene.pick(preview,f,900,560,...f.project(at.map((v,i)=>v+module.offset[i])),true);
  assert.equal(hit.id,id);assert.equal(hit.face,'zp');assert.equal(hit.part,door);
});

test('bay edits, repeated modules and out-of-range construction',()=>{
  const edited=Plybox.build({nx:2,front:'open',edits:{'1.0.0.1':{closed:true,shelves:2}}});
  const plan=PlyJoinery.designPlan(edited);assert.deepEqual(plan.issues,[]);
  assert.equal(plan.counts.pin,28);assert.equal(plan.counts.hinge,2);assert.equal(plan.counts.foot,16);
  for(const patch of [{ny:2},{nz:2},{t:12},{h:1300},{d:100}]){
    const result=PlyJoinery.designPlan(Plybox.build(patch));
    assert.ok(result.issues.length);assert.deepEqual(result.counts,{});
  }
});

test('negative-pitch framing and lower-face picking include the base',()=>{
  require('../scene.js');
  const m=Plybox.build({}),p=m.pieces.find(p=>p.panel==='base');
  const f=PlyView.frame(m,640,420,{yaw:0,pitch:-1.5,zoom:1});
  assert.equal(f.scale,PlyView.frame(m,640,420,{yaw:0,pitch:1.5,zoom:1}).scale);
  const hit=StudioScene.pick(m,f,640,420,...f.project([p.x,p.y-p.sy/2,p.z]),true);
  assert.equal(hit.part.panel,'base');assert.equal(hit.face,'yn');
  const foot=m.pieces.find(p=>p.round);assert.ok(PlyView.mesh({pieces:[foot]}).some(face=>face.normal[1]===-1));
});

test('round ties terminate at the four opening corners with two pilots per shoe',()=>{
  for(const [w,h,d] of [[300,300,250],[1260,480,400],[1800,750,600]]){
    const m=Plybox.build({w,h,d,back:false,nx:2}),design=PlyJoinery.designPlan(m),p=design.plans.get(m.kits[0]);
    assert.deepEqual(design.issues,[]);
    assert.equal(design.counts.brace,4);assert.equal(design.counts.braceScrew,16);
    assert.equal(design.counts.lowShoe,2);assert.equal(design.counts.highShoe,2);
    assert.equal(design.counts.rodNut,8);assert.equal(design.counts.rodWasher,8);
    const base=m.pieces.find(b=>b.panel==='base');
    const holes=p.holes.filter(h=>h.type==='bracePilot');
    assert.equal(holes.length,8);
    const bars=p.fittings.filter(f=>f.style==='brace');
    assert.equal(bars.length,2);assert.equal(bars[0].dy,-bars[1].dy);
    assert.equal(Plybox.rearTie.diameter,4);
    assert.equal(bars[1].axisDepth-bars[0].axisDepth-Plybox.rearTie.diameter,1.5);
    for(const bar of bars){
      const a=bar.offset.map((v,i)=>v+[base.x,base.y,base.z][i]),b=[a[0]+bar.dx,a[1]+bar.dy,a[2]];
      assert.equal(bar.cutLength,17+Math.hypot(w-36,h-36));
      assert.equal(a[2],-d/2+17);
      for(const [ex,ey,ez] of [a,b]){
        assert.equal(Math.abs(ex),w/2-18);assert.ok(ey===38||ey===h+2);
        const xs=ex<0?1:-1,ys=ey===38?1:-1;
        for(const [panel,x,y] of [[xs===1?'left':'right',ex-xs*9,ey+ys*12],[ys===1?'base':'top',ex+xs*12,ey-ys*9]]){
          const board=m.pieces.find(s=>s.panel===panel);
          assert.ok(holes.some(h=>h.panel===panel&&h.face==='zn'&&h.offset.every((v,i)=>
            Math.abs(v+[board.x,board.y,board.z][i]-[x,y,ez][i])<.001)));
        }
      }
    }
    const mesh=PlyView.mesh({pieces:[base],fittings:bars,holes:[]}).filter(f=>f.detail);
    for(const bar of bars){
      const offsetZ=base.z+bar.offset[2]-bar.axisDepth;
      const longFaces=mesh.filter(f=>Math.abs(f.points[0][0]-f.points[2][0])>bar.dx*.8&&Math.abs(f.points[0][2]-offsetZ)<2.01);
      assert.equal(longFaces.length,16);
      assert.ok(longFaces.every(f=>f.points.every(pt=>pt[2]>=offsetZ-2.001&&pt[2]<=offsetZ+2.001)));
    }
    assert.ok(mesh.every(f=>f.points.every(p=>p[2]>=-d/2-.001)));
    assert.ok(m.pieces.filter(b=>b.panel).every(b=>b.z-b.sz/2>=-d/2+17-.001));
    assert.equal(PlyJoinery.designPlan(Plybox.build({back:true})).counts.brace,undefined);
  }
});

test('the top has an open clearance bore and its upright has a 32 mm blind pilot on the same axis',()=>{
  require('../scene.js');
  const model=Plybox.build({}),mod=model.modulesList[0],plan=PlyJoinery.designPlan(model).plans.get(mod.kit);
  const sample=StudioScene.jointSample(model,mod,plan,'frame',1),kit=sample.kits[0];
  const [top,post]=kit.pieces;
  const head=kit.plan.fittings.find(f=>f.style==='connector');
  const x=top.x+head.offset[0],z=top.z+head.offset[2];
  function heights(panel){
    const polys=PlyView.mesh({pieces:[panel],holes:kit.plan.holes}),result=[];
    for(const face of polys){
      const a=face.points[0];
      for(let i=1;i<face.points.length-1;i++){
        const b=face.points[i],c=face.points[i+1],dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2];
        const area=dx*ez-dz*ex;if(Math.abs(area)<1e-7)continue;
        const u=((x-a[0])*ez-(z-a[2])*ex)/area,v=(dx*(z-a[2])-dz*(x-a[0]))/area;
        if(u>=-1e-8&&v>=-1e-8&&u+v<=1+1e-8)result.push(a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]));
      }
    }
    return result;
  }
  assert.deepEqual(heights(top),[]);
  assert.ok(Math.abs(Math.max(...heights(post))-(post.y+post.sy/2-32))<.001);
  const hinge=StudioScene.jointSample(model,mod,plan,'hinge',1).kits[0];
  assert.deepEqual(hinge.plan.fittings.map(f=>f.style),['hinge','plate']);
  assert.equal(hinge.plan.holes.filter(h=>h.type==='cup').length,1);
});
