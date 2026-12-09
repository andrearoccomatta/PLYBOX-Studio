const test=require('node:test');
const assert=require('node:assert/strict');
require('../model.js');
require('../joinery.js');
require('../renderer.js');

test('sideboard fittings are counted from actual panel joints and feet',()=>{
  const m=Plybox.build(Plybox.presets.sideboard),{plans,counts,issues}=PlyJoinery.designPlan(m);
  assert.deepEqual(issues,[]);
  assert.deepEqual(counts,{connector:32,foot:8,insert:8,bolt:8,pin:12,hinge:4,plate:4,hingeScrew:16,knob:2,restraint:1});
  const {holes}=plans.get(m.kits[0]);
  for(const [type,n] of [['pilot',32],['connector',32],['pin',12],['insert',8],['cup',4],['plate',4],['knob',2]])
    assert.equal(holes.filter(h=>h.type===type).length,n);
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
  assert.deepEqual(Plybox.partSize(p),[1224,444,18]);
  const layout=PlyKit.pack(model);
  assert.equal(layout.oversize.length,0);
  assert.equal(layout.batches.reduce((n,b)=>n+b.sheets.reduce((sum,s)=>sum+s.cuts.length,0),0),layout.panels);
});

test('bay edits, repeated modules and out-of-range construction',()=>{
  const edited=Plybox.build({nx:2,front:'open',edits:{'1.0.0.1':{closed:true,shelves:2}}});
  const plan=PlyJoinery.designPlan(edited);assert.deepEqual(plan.issues,[]);
  assert.equal(plan.counts.pin,28);assert.equal(plan.counts.hinge,2);assert.equal(plan.counts.foot,16);
  for(const patch of [{ny:2},{nz:2},{t:12},{back:false},{h:1300},{d:100}]){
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
