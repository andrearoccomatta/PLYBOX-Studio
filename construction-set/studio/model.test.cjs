const test = require('node:test');
const assert = require('node:assert/strict');
const {build,nominalThicknesses} = require('./model');

function checkGeometry(m,checkPairs=true) {
  assert.equal(m.panels.length, new Set(m.panels.map(p=>p.id)).size);
  assert.equal(m.nodes.length, new Set(m.nodes.map(p=>p.id)).size);
  assert.equal(m.counts.panels,m.panels.length);
  assert.equal(m.panels.length,m.cuts.reduce((s,c)=>s+c.qty,0));
  assert.equal(m.fittings.inserts,m.fittings.blinds+m.fittings.through);
  assert.equal(m.fittings.bodies,m.fittings.blinds+2*m.fittings.through);
  for (const p of m.panels) {
    assert(p.w>0 && p.d>0 && p.h>0 && Math.min(p.x,p.y,p.z)>=0, p.id);
    assert(p.length>0 && (p.length<=2420 || (m.delivery.oversize && m.delivery.review)) && p.width<=1200 && p.thickness>0,p.id);
    assert.deepEqual([p.w,p.d,p.h].sort((a,b)=>a-b),[p.width,p.length,p.thickness].sort((a,b)=>a-b),p.id);
  }
  if (!checkPairs) return;
  for (const [i,a] of m.panels.entries()) for(let j=0;j<i;j++) {
    const b=m.panels[j];
    const overlap=(k,extent)=>Math.min(a[k]+a[extent],b[k]+b[extent])-Math.max(a[k],b[k]);
    assert(overlap('x','w')<.00001 || overlap('y','d')<.00001 || overlap('z','h')<.00001,'Panel intersection '+a.id+' / '+b.id);
  }
}

// Existing geometry matches the first construction set when no custom dimensions or interiors are requested.
for (const [heights,size,count] of [
  [[[1]],{w:396,h:432,d:396},4], [[[1,1]],{w:774,h:432,d:396},5], [[[2,2],[2,2]],{w:774,h:846,d:792},18]
]) {
  const m=build({heights,feet:false});
  assert.deepEqual(m.size,size);assert.equal(m.counts.panels,count);checkGeometry(m);
}

// Separate rectangles share a supported seam on the upright centre and occupy the same footprint.
const two=build({heights:[[1,1]],seam:'perBay'});
assert.equal(two.size.w,774);
assert.deepEqual(two.panels.filter(p=>p.kind==='horizontal'&&p.level===1).map(p=>[p.x,p.w]),[[0,387],[387,387]]);
assert.equal(two.fittings.seamKits,2);
assert.equal(two.nodes.find(n=>n.kind==='seam').insertCount,0);
checkGeometry(two);

// Feet sit completely on the owning base, including split blanks and footprints with re-entrant corners.
for (const cfg of [{heights:[[1,2]]},{heights:[[1,0,1],[2,1,1]],seam:'perBay'},
  {heights:[[2,1,3],[2,3,1]],customSize:true,moduleSize:{w:960,h:480,d:900}}]) {
  const raised=build(cfg), flat=build({...cfg,feet:false});
  assert.equal(raised.feetHeight,20);assert.equal(raised.size.h,flat.size.h+20);
  assert.deepEqual(raised.cuts,flat.cuts);
  for (const items of ['panels','nodes','cells']) for (const [i,p] of flat[items].entries()) {
    assert.equal(raised[items][i].z,p.z+20,p.id);
  }
  assert.equal(flat.feet.length,0);assert.equal(flat.fittings.footBolts,0);
  assert.equal(raised.feet.length,new Set(raised.feet.map(f=>f.x+'|'+f.y)).size);
  for (const key of ['rubberFeet','footInserts','footBolts']) assert.equal(raised.fittings[key],raised.feet.length);
  for (const f of raised.feet) {
    const base=raised.panels.find(p=>p.id===f.panelId), r=f.diameter/2;
    assert.equal(base.surface,'base');assert.equal(base.z,f.z+f.height);
    assert(f.x-r>=base.x && f.x+r<=base.x+base.w);
    assert(f.y-r>=base.y && f.y+r<=base.y+base.d);
  }
}
assert.equal(build({heights:[[1,1]]}).feet.length,6);
assert.equal(build({heights:[[1,1]],seam:'perBay'}).feet.length,8);

const caps=(m,surface)=>m.panels.filter(p=>p.surface===surface).map(p=>[p.firstColumn,p.lastColumn]);
const mixed=build({heights:[[2,2,2]],seam:'perBay',seams:{top:'continuous',middle:'rightPair',base:'leftPair'}});
assert.deepEqual(caps(mixed,'top'),[[0,2]]);
assert.deepEqual(caps(mixed,'middle'),[[0,0],[1,2]]);
assert.deepEqual(caps(mixed,'base'),[[0,1],[2,2]]);
checkGeometry(mixed);
const rising=build({heights:[[1,2,2,1,1]],seams:{middle:'leftPair',top:'continuous'}});
assert.deepEqual(caps(rising,'middle'),[[0,1],[2,3],[4,4]]); // Partial roof and shared deck use one pattern.
assert.deepEqual(caps(rising,'top'),[[1,2]]);
assert.deepEqual(caps(build({heights:[[1,1,1,1,1]],seams:{top:'rightPair'}}),'top'),[[0,0],[1,2],[3,4]]);
checkGeometry(rising);

// A stepped skyline may contain disconnected rows at the top without disconnecting the base.
const stepped=build({heights:[[2,1,2]]});
assert(!stepped.warnings.length);
assert.deepEqual(stepped.panels.filter(p=>p.kind==='horizontal'&&p.level===2).map(p=>[p.firstColumn,p.lastColumn]),[[0,0],[2,2]]);
checkGeometry(stepped);
assert(build({heights:[[1,0,1]]}).warnings.length);
assert(!build({heights:[[1,0,1],[1,1,1]]}).warnings.length);
assert(build({heights:[[1],[0,1]]}).warnings.length);
assert(build({heights:[[],[]]}).warnings.length);
assert(build({heights:[[12]]}).warnings.length);
assert.equal(build({heights:[Array(11).fill(1)]}).cells.length,10);

for (const thickness of nominalThicknesses) for (const moduleSize of [
  {w:240,h:200,d:200}, {w:478.2,h:695.4,d:350.5}, {w:1200,h:1200,d:900}
]) {
  for (const shelves of [0,1,3]) {
    const m=build({heights:[[2,3],[1,2]],thickness,customSize:true,moduleSize,
      backs:['0:0:0','1:1:0'],frameFinish:'ember',backFinish:'forest',frontFinish:'chalk',
      finishes:{'DF-0:0:0':'blue','U-0-0-0':'ochre'},
      bays:{'0:0:0':{front:'drawer',shelves},'1:1:0':{front:'door',shelves},'1:0:0':{front:'drawer',shelves}}});
    assert(!m.warnings.length);checkGeometry(m);
    const p=id=>m.panels.find(p=>p.id===id);
    assert.equal(p('B-0:0:0').finish,'forest');assert.equal(p('DF-0:0:0').finish,'blue');
    assert.equal(p('U-0-0-0').finish,'ochre');assert.equal(p('D-1:1:0').finish,'chalk');
    assert.equal(m.counts.drawers,2);assert.equal(m.counts.doors,1);
    const installed=m.cells.reduce((qty,c)=>qty+(c.front==='drawer' ? Math.min(shelves,c.maxShelves) : c.front==='door' ? shelves : 0),0);
    assert.equal(m.counts.shelves,installed);assert.equal(m.fittings.shelfSupports,4*(installed+2));
    assert.equal(m.counts.backs,2);assert.equal(m.fittings.runnerPairs,2);assert.equal(m.fittings.latches,1);
    assert.equal(p('B-1:1:0').y,moduleSize.d);
    assert(p('D-1:1:0').y>p('B-1:1:0').y);assert(p('B-0:0:0').y>p('DF-0:0:0').y);
    assert.equal(m.panels.filter(p=>p.kind.startsWith('drawer')).length,12);
    assert.equal(m.counts.drawerDecks,2);
    for (const cell of m.cells.filter(c=>c.front==='drawer')) {
      const deck=p('T-'+cell.id),face=p('DF-'+cell.id);
      assert.equal(deck.kind,'fixedShelf');assert.equal(deck.finish,'ember');
      assert(Math.abs(deck.z-face.z-face.h-3)<.0001,'3 mm clearance over moving front');
      assert(Math.abs(deck.z-cell.z-Math.min(260,cell.h*.46))<=.0051);
      for (const s of m.panels.filter(p=>p.cellId===cell.id && p.kind==='shelf'))
        assert(s.z>=deck.z+deck.h+19.99);
      const seats=m.shelfSupports.filter(f=>f.shelfId===deck.id);assert.equal(seats.length,4);
      for (const seat of seats) {
        const upright=p(seat.panelId);
        assert.equal(upright.kind,'upright'); assert(Math.abs(seat.x-(seat.face==='+x'?upright.x+upright.w:upright.x))<.001);
        assert.equal(seat.z,deck.z);assert(seat.y>deck.y && seat.y<deck.y+deck.d);
        assert(Math.abs(seat.sidePosition[2]-(deck.z-5))<.001);
        assert.ok(!('undersidePosition' in seat));
      }
    }
  }
}
const oldSize=build({heights:[[1]],thickness:24,customSize:false,moduleSize:{w:1000,h:900,d:850}});
assert.deepEqual(oldSize.size,{w:396,h:464,d:396});
const singleRear=build({heights:[[],[0,0,1]]});
assert.deepEqual(singleRear.size,{w:396,h:452,d:396});
assert.equal(singleRear.cells[0].outward,1);

// Maximum front and rear elevations with irregular stock seams and individual furnishings.
const elevation=Array(10).fill(10), bays={},backs=[];
for(let r=0;r<2;r++) for(let c=0;c<10;c++) for(let k=0;k<10;k++) {
  const id=[r,c,k].join(':');backs.push(id);bays[id]={front:k%2?'door':'drawer',shelves:2};
}
const assembly=build({heights:[elevation,elevation],backs,bays,thickness:18});
assert.deepEqual(assembly.size,{w:3798,h:4178,d:792});
assert.equal(assembly.counts.cells,200);assert.equal(assembly.counts.uprights,220);
assert.equal(assembly.counts.shelves,400);assert.equal(assembly.fittings.depthSeams,110);
assert(assembly.reviewNotes.some(s=>s.includes('2420')));assert.equal(assembly.fittings.seamKits,0);
assert.equal(assembly.delivery.longest,3798);
assert.equal(assembly.delivery.review,true);
const oldAssembly=build({heights:[elevation,elevation],backs,bays,thickness:18,panelRule:'legacy'});
assert.equal(oldAssembly.fittings.seamKits,22);
assert.ok(oldAssembly.delivery.legacySplit && oldAssembly.delivery.review);
checkGeometry(oldAssembly,false);
checkGeometry(assembly,false);
console.log('Construction Set model passed grid, seam, stock, thickness, bidirectional fitting and 200-bay tests.');

test('one support pattern uses the upright datum for different shelf edge gaps',()=>{
  for(const thickness of [12,18,24,30]){
    const m=build({thickness,heights:[[1,1],[1,1]],bays:Object.fromEntries(['0:0:0','0:1:0','1:0:0','1:1:0'].map(id=>[id,{front:'drawer',shelves:2}]))});
    const panels=m.panels.filter(p=>['shelf','fixedShelf'].includes(p.kind));
    assert.equal(m.shelfSupports.length,panels.length*4);
    for(const p of panels){
      const seats=m.shelfSupports.filter(s=>s.shelfId===p.id);
      assert.equal(seats.length,4);
      for(const s of seats){
        assert.ok(!('undersidePosition' in s));
        assert.ok(Math.abs(p.z-s.sidePosition[2]-5)<.001);
        assert.equal(s.y,s.sidePosition[1]);
        assert.ok(!m.shelfSupports.some(t=>t.panelId===s.panelId && t.face!==s.face && Math.hypot(t.y-s.y,t.z-s.z)<5));
      }
    }
  }
});

test('The standard bedside has a recessed back and four pins at any of three reusable levels',()=>{
  for (const run of [0,1]) {
    const key=run+':0:0';
    let pattern;
    for (const offset of [-32,0,32,100,'32']) {
      const selected=[-32,32].includes(offset)?offset:0;
      const m=build({heights:run?[[],[1]]:[[1]],backs:[key],bays:{[key]:{front:'door',shelves:1,shelfOffset:offset}}});
      checkGeometry(m);
      assert.equal(m.panels.length,7);
      assert.equal(m.cells[0].adjustable,true);
      assert.equal(m.cells[0].shelfOffset,selected);
      const shelf=m.panels.find(p=>p.kind==='shelf');
      assert.deepEqual([shelf.w,shelf.d,shelf.h,shelf.y,shelf.z],[357,347,18,run?14:35,227+selected]);
      const back=m.panels.find(p=>p.kind==='back');
      assert.deepEqual([back.w,back.h,back.d,back.y,back.backSystem],[358,394,6,run?5:385,'B01']);
      assert.equal(m.shelfBores.length,12);
      assert.equal(m.fittings.shelfSupports,4);
      assert.deepEqual(m.shelfBores.filter(b=>b.occupied),m.shelfSupports);
      const positions=m.shelfBores.map(b=>[b.id,b.sidePosition]);
      if (pattern) assert.deepEqual(positions,pattern);
      pattern=positions;
      assert.equal(new Set(m.shelfBores.map(b=>b.id)).size,12);
      for(const s of m.shelfBores) {
        assert.ok([75,342].includes(run?396-s.y:s.y));
        assert.ok([152,184,216].includes(s.sidePosition[2]-m.cells[0].z));
        assert.equal(s.occupied,s.z===shelf.z);
        assert.deepEqual([s.boreDiameter,s.boreDepth],[5,8.5]);
      }
    }
  }
});

test('Sideboard fronts, covers, hinge hands and B01 mounting positions match Revision 02',()=>{
  for (const run of [0,1]) for (const drawer of [true,false]) for(const seam of ['continuous','perBay']) {
    const keys=[0,1,2].map(i=>run+':'+(run?2-i:i)+':0');
    const bays={[keys[0]]:{front:'door',shelves:1},[keys[1]]:{front:'open',shelves:1},
      [keys[2]]:drawer?{front:'drawer',shelves:0}:{front:'door',shelves:1}};
    const m=build({heights:run?[[],[1,1,1]]:[[1,1,1]],seam,bays,backs:keys});
    checkGeometry(m);
    assert.equal(m.panels.length,(drawer?19:14)+(seam==='continuous'?0:4));
    assert.equal(m.shelfSupports.length,12);
    assert.equal(m.shelfBores.length,drawer?28:36);
    for (const s of m.shelfBores) {
      assert.ok(!m.shelfBores.some(t=>t.panelId===s.panelId && t.face!==s.face && Math.abs(t.y-s.y)<32));
    }
    const cell=i=>m.cells.find(c=>c.id===keys[i]);
    const p=id=>m.panels.find(panel=>panel.id===id);
    const dims=part=>[part.w,part.d,part.h];
    assert.equal(cell(0).hingeSide,'left');
    assert.deepEqual(dims(p('D-'+keys[0])),[354,18,390]);
    const centre=p('S1-'+keys[1]);
    assert.deepEqual(dims(centre),[357,377,18]);
    assert.deepEqual([centre.y,centre.z],[run?14:5,227]);
    if(drawer) {
      const deck=p('T-'+keys[2]);
      assert.deepEqual(dims(deck),dims(centre));
      assert.deepEqual([deck.y,deck.z],[centre.y,centre.z]);
      assert.deepEqual(dims(p('DF-'+keys[2])),[354,18,183]);
      assert.deepEqual(dims(p('DS-L-'+keys[2])),[12,350,165]);
      assert.deepEqual(dims(p('DB-'+keys[2])),[310,12,165]);
      assert.deepEqual(dims(p('DU-'+keys[2])),[334,350,6]);
      assert.equal(cell(2).runnerAxis,64);
      assert.equal(cell(2).runnerCode,'DZ3832-0035TR');
      assert.equal(cell(2).adjustable,false);
    } else {
      assert.equal(cell(2).hingeSide,'right');
      assert.deepEqual(dims(p('D-'+keys[2])),dims(p('D-'+keys[0])));
    }
    assert.equal(m.fittings.backKits,3);
    assert.equal(m.fittings.backAngles,12);
    assert.equal(m.b01.length,12);
    for (const a of m.b01) {
      const back=p(a.panelId),cap=p(a.capId);
      assert.equal(back.cellId,a.cellId);
      assert.ok(a.x>cap.x && a.x<cap.x+cap.w);
      assert.ok([49,back.w-49].includes(a.x-back.x));
      assert.equal(a.y,run?26:370);
      assert.equal(a.z,a.top?cap.z:cap.z+cap.h);
      assert.equal(a.top?back.z+back.h-(a.z-16):a.z+16-back.z,15);
    }
  }
});

test('B01 is confined to supported single-tier bays and extra shelves survive a saved drawer layout',()=>{
  for(const change of [{heights:[[2]]},{heights:[[1],[1]]},{thickness:12},{customSize:true,moduleSize:{w:450,h:432,d:396}}]){
    const m=build({heights:[[1]],backs:['0:0:0'],...change});
    assert.equal(m.fittings.backKits,1);
    assert.equal(m.fittings.backAngles,0);
    assert.equal(m.b01.length,0);
    assert.equal(m.panels.find(p=>p.kind==='back').backSystem,undefined);
  }
  const m=build({heights:[[1]],bays:{'0:0:0':{front:'drawer',shelves:1,shelfOffset:32}}});
  checkGeometry(m);
  assert.equal(m.counts.shelves,1);
  assert.equal(m.shelfBores.length,8);
  assert.equal(m.cells[0].shelfOffset,0);
});

test('C04 fits the same frame as an open grid and measures between eyes, independently of the feet',()=>{
  for (const [across,tiers] of [[2,1],[2,2],[4,2],[4,4]]) {
    for (const feet of [true,false]) for (const run of [0,1]) {
      const heights=[[],[]];
      heights[run]=Array(across).fill(tiers);
      const open=build({heights,feet});
      const m=build({heights,feet,brace:'C04'});
      assert.equal(open.brace,null);
      assert.deepEqual(m.panels,open.panels);
      assert.equal(m.brace.run,run);
      assert.equal(m.brace.eyeSpan,Math.hypot(378*across+18-96,414*tiers+18-96));
      assert.equal(m.brace.installedDepth,414);
      assert.equal(m.size.d,396);
      assert.equal(m.fittings.braceScrews,8);
      assert.equal(m.fittings.braceInserts,tiers===1?8:12);
      assert.equal(m.fittings.bodies,open.fittings.bodies);
    }
  }
});

test('Unsupported C04 layouts never retain active hardware',()=>{
  for(const change of [{backs:['0:0:0']},{heights:[[1,2]]},{heights:[[1,0,1]]},{heights:[[1],[1]]},
    {seam:'perBay'},{thickness:24},{customSize:true,moduleSize:{d:410}},{bays:{'0:0:0':{front:'drawer'}}}]){
    const m=build({heights:[[2,2]],brace:'C04',...change});
    assert.equal(m.brace,null,JSON.stringify(change));
    assert.equal(m.fittings.braceInserts,undefined);
    assert(m.reviewNotes.some(n=>n.includes('inactive')));
    if (change.backs) assert.equal(m.counts.backs,1);
  }
});

test('Continuous panels are held intact at the stock limit and C04 recovers',()=>{
  const cfg={heights:[Array(6).fill(1),[]],brace:'C04',restrictedAccess:true};
  const ok=build(cfg);
  assert.equal(ok.delivery.longest,2286);
  assert.ok(ok.brace && ok.restrictedAccess && !ok.delivery.review);
  cfg.heights[0].push(1);
  const long=build(cfg);
  assert.equal(long.delivery.longest,2664);
  assert.equal(long.fittings.seamKits,0);
  assert.ok(long.delivery.braceConflict && long.delivery.oversize && !long.brace);
  assert.equal(long.delivery.holds.length,2);
  assert.ok(long.delivery.holds.every(h=>long.reviewNotes.includes(h)));
  cfg.heights[0].pop();
  assert.ok(build(cfg).brace);
});
test('Legacy and new seven-bay snapshots retain distinct geometry and finishes',()=>{
  const {readSaved}=require('./model');
  const d={heights:[Array(7).fill(1),[]],finishes:{'H-0-1-6':'ember'}};
  const prior=build(readSaved(d));
  assert.equal(prior.panels.find(p=>p.id==='H-0-1-6').finish,'ember');
  assert.equal(prior.delivery.longest,2277);
  assert.ok(prior.delivery.review && prior.delivery.legacySplit);
  assert.equal(build(readSaved({...d,panelRule:'review'})).delivery.longest,2664);
  const byLevel=build({heights:[[2,2,2,2],[]],seams:{middle:'perBay'},brace:'C04'});
  assert.equal(byLevel.delivery.longest,1530);
  assert.ok(byLevel.delivery.review && byLevel.delivery.braceConflict);
  assert.equal(byLevel.fittings.seamKits,3);
  assert.equal(build({heights:[[1,1]],seam:'perBay'}).delivery.longest,396);
});
