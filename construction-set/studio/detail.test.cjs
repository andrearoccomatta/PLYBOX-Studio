const test = require('node:test');
const assert = require('node:assert/strict');
const {build} = require('./model.js');
const {primitives,frameStations,backStations,machinePocketFace} = require('./detail.js');

test('the assembled joint uses one sleeve per pair, with a service-face housing in each upright end', () => {
  const model = build({heights:[[2,2],[1,1]]});
  const parts = primitives(model,{explode:1}), stations = frameStations(model);
  assert.equal(parts.filter(p=>p.material==='brass').length,model.fittings.inserts);
  assert.equal(parts.filter(p=>p.kind==='pocket').length,model.fittings.bodies);
  for(const station of stations) {
    const sign=station.serviceFace==='+x'?1:-1;
    assert.equal(station.serviceX - station.position[0], sign*5);
    assert.ok(model.panels.some(p=>p.id===station.uprightId));
    assert.ok(parts.some(p=>p.panelId===station.panelId && p.kind==='hole' &&
      p.center.every((value,axis)=>value===station.position[axis])));
  }
});

test('shelves and covers remain undrilled and foot fittings sit above the contact surface', () => {
  for(const thickness of [12,18,24,30]) {
    const model=build({thickness,heights:[[1],[1]],bays:{'0:0:0':{front:'drawer'},'1:0:0':{front:'drawer',shelves:3}}});
    const parts=primitives(model,{explode:1});
    for(const f of model.shelfSupports) {
      assert.ok(!parts.some(p=>p.panelId===f.shelfId && p.kind==='hole'));
      const sideDrill=parts.find(p=>p.panelId===f.panelId && p.kind==='hole' && p.center.every((n,i)=>n===f.sidePosition[i]));
      assert.equal(sideDrill.radius,2.5);
      assert.equal(sideDrill.depth,8.5);
      assert.ok(sideDrill.depth<thickness);
      assert.equal(sideDrill.axis,0);
    }
    const feet=parts.filter(p=>p.material==='rubber');
    assert.equal(feet.length,model.feet.length);
    for(const p of parts.filter(p=>p.offset?.[2]===-25)) {
      assert.ok(p.center[2] - p.length/2 >= 0);
    }
  }
});

test('large grids retain machining and fittings in both runs regardless of the active bay',()=>{
  const row=Array(10).fill(10);
  const model=build({heights:[row,row],backs:['1:9:9'],bays:{
    '0:9:9':{front:'drawer',shelves:1},'1:9:9':{front:'door',shelves:2}
  }});
  assert.equal(model.cells.length,200);
  for(const selected of ['0:0:0','1:9:9']){
    const parts=primitives(model,{selected,explode:1});
    const count=name=>new Set(parts.filter(p=>p.component?.name===name).map(p=>p.component.id)).size;
    const f=model.fittings;
    assert.equal(parts.filter(p=>p.kind==='pocket').length,f.bodies);
    assert.equal(count('Connector body'),f.bodies);
    assert.equal(count('Threaded insert'),f.inserts);
    assert.equal(count('Sekura 2 shelf support'),f.shelfSupports);
    assert.equal(count('Sliding drawer runner'),2*f.runnerPairs);
    assert.equal(count('Hinge cup'),f.hinges);
    assert.equal(count('Magnetic push latch'),f.latches);
    assert.equal(count('Back release catch'),2*f.backKits);
    const holes=new Set(parts.filter(p=>p.kind==='hole').map(p=>[p.panelId,...p.center].join('|')));
    for(const station of frameStations(model)){
      assert.ok(holes.has([station.panelId,...station.position].join('|')));
    }
  }
});

function polygonArea(points, axis) {
  const a=(axis+1)%3,b=(axis+2)%3;
  return Math.abs(points.reduce((sum,p,i)=>{
    const q=points[(i+1)%points.length];return sum+p[a]*q[b]-q[a]*p[b];
  },0)/2);
}
test('the three-pass pocket removes the same area as its floor and opens onto either end',()=>{
  const panel={x:9,y:198,z:198,sx:18,sy:396,sz:396};
  for(const sign of [-1,1]) for(const direction of [-1,1]){
    const service=sign>0?18:0, end=direction>0?0:396;
    const pocket={sign,direction,center:[service,64,end],radius:7.5,depth:11};
    const face=[[0,0],[396,0],[396,396],[0,396]].map(([y,z])=>[service,y,z]);
    let faceArea=0, floorArea=0, endArea=0;
    assert.ok(machinePocketFace(panel,0,sign,face,[],[pocket],poly=>faceArea+=polygonArea(poly,0),
      (poly,normal)=>{if(normal[0]===sign)floorArea+=polygonArea(poly,0);}));
    const removedArea=396*396-faceArea;
    assert.ok(removedArea>430&&removedArea<450);
    assert.ok(Math.abs(floorArea-removedArea)<1e-5);
    const endFace=[[0,0],[18,0],[18,396],[0,396]].map(([x,y])=>[x,y,end]);
    machinePocketFace(panel,2,-direction,endFace,[],[pocket],poly=>endArea+=polygonArea(poly,2),()=>{});
    const edgeSlot=2*Math.sqrt(7.5**2-3.6**2)*11;
    assert.ok(Math.abs(18*396-endArea-edgeSlot)<1e-5);
  }
});

function detailViewer(){
  const fs=require('node:fs'),vm=require('node:vm');
  require('../../fabrication.js');
  const window={SetDetail:require('./detail.js'),PlyFabrication:globalThis.PlyFabrication};
  const code=fs.readFileSync(require.resolve('./viewer.js'),'utf8');
  vm.runInNewContext(code.replace('window.SetViewer={create}', 'window.SetViewer={makeState,panelShape,hitItem}'),
    {window,document:{currentScript:{src:'https://example.test/viewer.js'}}});
  return window.SetViewer;
}

test('back slots, lower pin bores and both sockets are open in the actual viewer mesh',()=>{
  const {panelShape,hitItem}=detailViewer();
  for(const thickness of [12,18,24,30]){
    const model=build({thickness,heights:[[2,2],[2,2]],backs:['0:0:0','0:0:1','1:1:0','1:1:1']});
    const ops=primitives(model,{explode:1}),cache=new Map(),items=new Map();
    const stations=backStations(model);
    assert.equal(stations.length,16);
    for(const {cut,receiver} of stations){
      assert.deepEqual(cut.center.slice(0,2),receiver.center.slice(0,2));
      assert.equal((receiver.center[2]-cut.center[2])*cut.sign,1);
      assert.ok(receiver.depth>=4.5&&receiver.depth*2<=thickness-2);
      for(const op of [cut,receiver]){
        const p=model.panels.find(panel=>panel.id===op.panelId);
        if(!items.has(p.id)){
          const cuts=ops.filter(o=>o.panelId===p.id&&['hole','catchSlot','pocket'].includes(o.kind));
          items.set(p.id,{p,c:1,s:0,size:[p.w,p.d,p.h],shift:[p.x,p.y,p.z],shape:panelShape(p,cuts,cache)});
        }
        const item=items.get(p.id),[x,y,z]=op.center;
        const depth=dx=>hitItem(item,[x+dx,y,z+op.sign],[0,0,-op.sign])-1;
        assert.ok(Math.abs(depth(0)-op.depth)<1e-5,p.id+' depth '+depth(0));
        assert.equal(depth(op.radius+1),0);
        if(op.kind==='catchSlot')for(const dir of [-1,1]){
          assert.equal(hitItem(item,[x,y+dir*6,z-8],[0,-dir,0]),Infinity);
        }
      }
    }
  }
});

test('B01 angles, face bores and cap inserts share screw axes on either run',()=>{
  const {makeState,hitItem}=detailViewer();
  for(const run of [0,1]){
    const rear=run?-1:1,datum=run?0:396;
    const model=build({heights:run?[[],[1]]:[[1],[]],backs:[run+':0:0']});
    const stations=backStations(model),parts=primitives(model);
    assert.equal(stations.length,4);
    assert.ok(!parts.some(p=>p.kind==='catchSlot'||p.component?.name==='Back locating pin'));
    const state=makeState(model,{},new Map()),board=id=>state.items.find(p=>p.p.id===id);
    const hardware=name=>state.hardware.filter(p=>p.component.name===name);
    const angles=hardware('B01 folded angle');
    assert.equal(angles.length,4);
    assert.equal(new Set(angles.map(p=>p.shape)).size,2);
    for(const {id,system,top,cut,receiver} of stations){
      const dir=top?-1:1;
      const [x,y,z]=cut.center;
      assert.equal(system,'B01');
      assert.equal(cut.radius,2.5);
      assert.ok(x===68||x===328);
      assert.equal(y,datum-rear*5);
      assert.equal(z,top?418:54);
      assert.deepEqual(receiver.center,[x,datum-rear*26,z-dir*16]);
      assert.equal(receiver.sign,dir);
      const angle=angles.find(p=>p.component.id.endsWith('|'+id));
      const backRay=[x,datum+rear*2,z],backDir=[0,-rear,0];
      const capRay=[x,receiver.center[1],receiver.center[2]+dir*28],capDir=[0,0,-dir];
      assert.equal(hitItem(board(cut.panelId),backRay,backDir),Infinity);
      assert.equal(hitItem(angle,backRay,backDir),Infinity);
      assert.equal(hitItem(angle,capRay,capDir),Infinity);
      assert.ok(Math.abs(hitItem(board(receiver.panelId),capRay,capDir)-39)<1e-5);
      backRay[0]+=4; capRay[0]+=4;
      assert.ok(Math.abs(hitItem(board(cut.panelId),backRay,backDir)-7)<1e-5);
      assert.ok(Math.abs(hitItem(angle,backRay,backDir)-13)<1e-5);
      assert.ok(Math.abs(hitItem(angle,capRay,capDir)-26)<1e-5);
    }
    const screws=hardware('B01 back screw');
    assert.equal(new Set(screws.map(h=>h.component.id)).size,4);
    const inset=Math.min(...screws.map(h=>(datum-h.shift[1])*rear-h.scale[1]/2));
    assert.ok(Math.abs(inset-2.4)<1e-5);
  }
});

test('one adjustable shelf has twelve bores and four supports in every position',()=>{
  for(const offset of [-32,0,32]){
    const model=build({heights:[[1],[]],bays:{'0:0:0':{front:'door',shelves:1,shelfOffset:offset}}});
    const parts=primitives(model);
    const bores=parts.filter(p=>p.kind==='hole'&&p.axis===0&&p.radius===2.5);
    const pins=parts.filter(p=>p.component?.name==='Sekura 2 shelf support'&&p.axis===0);
    assert.equal(bores.length,12);
    assert.equal(pins.length,4);
    for(const z of [152,184,216])assert.equal(bores.filter(p=>p.center[2]===38+z).length,4);
    for(const pin of pins){
      assert.equal(pin.center[2],38+184+offset);
      assert.ok(bores.some(p=>p.panelId===pin.panelId&&p.center[1]===pin.center[1]&&p.center[2]===pin.center[2]));
    }
  }
});

test('both door hands use the outer posts and the strike and plunger meet on a common axis',()=>{
  const {makeState}=detailViewer();
  for(const run of [0,1]){
    const ids=[run+':0:0',run+':2:0'];
    const model=build({heights:run?[[],[1,1,1]]:[[1,1,1],[]],bays:Object.fromEntries(ids.map(id=>[id,{front:'door'}]))});
    const parts=primitives(model),state=makeState(model,{opened:ids},new Map());
    for(const id of ids){
      const door=model.panels.find(p=>p.kind==='door'&&p.cellId===id), left=door.col===0;
      const plates=parts.filter(p=>p.component?.name==='Hinge mounting plate'&&p.component.id.includes('|'+id+'|'));
      assert.equal(plates.length,2);
      assert.ok(plates.every(p=>p.panelId==='U-'+run+'-'+(left?0:3)+'-0'));
      const pivot=state.items.find(p=>p.p.id===door.id).pivot;
      assert.equal(pivot[0],left?0:354);
      assert.equal(pivot[1],run?18:0);
      const strike=parts.find(p=>p.panelId===door.id&&p.component?.name==='Latch strike plate');
      const nose=parts.find(p=>p.radius===4.8&&p.component?.id==='Magnetic push latch|'+id);
      assert.equal(strike.center[0],nose.center[0]);
      assert.equal(strike.center[2],nose.center[2]);
      assert.equal(nose.center[2],434-16);
      assert.ok(Math.abs(Math.abs(strike.center[1]-nose.center[1])-(nose.length+strike.length)/2)<1e-6);
    }
  }
});

test('D01 runner has 7.95 mm vertical clearance to the lower connector and cover has fixed supports',()=>{
  const model=build({heights:[[1],[]],backs:['0:0:0'],bays:{'0:0:0':{front:'drawer'}}});
  const parts=primitives(model);
  const rails=parts.filter(p=>p.component?.name==='Fixed drawer runner'&&p.size[2]===45.7);
  assert.equal(rails.length,2);
  for(const rail of rails){
    assert.equal(rail.center[2],38+64);
    assert.ok(Math.abs(rail.center[2]-rail.size[2]/2-(38+33.2)-7.95)<1e-6);
  }
  assert.equal(parts.filter(p=>p.kind==='hole'&&p.axis===0&&p.radius===2.5).length,4);
  const floor=model.panels.find(p=>p.kind==='drawerBase');
  const keepers=parts.filter(p=>p.component?.name==='B01 captive receiver');
  const receiverReach=Math.min(...keepers.map(p=>p.center[1]-p.length/2));
  assert.equal(receiverReach-(floor.y+floor.d),5);
  const heads=parts.filter(p=>p.component?.name==='B01 cap screw'&&p.center[2]<floor.z);
  const headTop=Math.max(...heads.map(p=>p.center[2]+p.length/2));
  assert.equal(floor.z-headTop,5.25);
});
