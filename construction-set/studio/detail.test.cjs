const test = require('node:test');
const assert = require('node:assert/strict');
const {build} = require('./model.js');
const {primitives,frameStations,machinePocketFace} = require('./detail.js');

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

test('fixed cover locators enter its underside and foot fittings sit above the contact surface', () => {
  for(const thickness of [12,18,24,30]) {
    const model=build({thickness,heights:[[1],[1]],bays:{'0:0:0':{front:'drawer'},'1:0:0':{front:'drawer',shelves:3}}});
    const parts=primitives(model,{explode:1});
    for(const f of model.deckFixings) {
      const deckDrill=parts.find(p=>p.panelId===f.shelfId && p.kind==='hole' && p.center.every((n,i)=>n===f.undersidePosition[i]));
      const sideDrill=parts.find(p=>p.panelId===f.panelId && p.kind==='hole' && p.center.every((n,i)=>n===f.sidePosition[i]));
      assert.equal(deckDrill.axis,2);
      assert.equal(deckDrill.sign,-1);
      assert.ok(deckDrill.depth<thickness);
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
    assert.equal(count('Shelf pin'),f.shelfPins);
    assert.equal(count('Drawer cover support'),f.deckFixings);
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

test('back slots, lower pin bores and both sockets are open in the actual viewer mesh',()=>{
  const fs=require('node:fs'),vm=require('node:vm');
  require('../../fabrication.js');
  const window={SetDetail:require('./detail.js'),PlyFabrication:globalThis.PlyFabrication};
  const code=fs.readFileSync(require.resolve('./viewer.js'),'utf8');
  vm.runInNewContext(code.replace('window.SetViewer={create}', 'window.SetViewer={panelShape,hitItem}'),
    {window,document:{currentScript:{src:'https://example.test/viewer.js'}}});
  const {panelShape,hitItem}=window.SetViewer;
  for(const thickness of [12,18,24,30]){
    const model=build({thickness,heights:[[2,2],[2,2]],backs:['0:0:0','0:0:1','1:1:0','1:1:1']});
    const ops=primitives(model,{explode:1}),cache=new Map(),items=new Map();
    const stations=window.SetDetail.backStations(model);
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
