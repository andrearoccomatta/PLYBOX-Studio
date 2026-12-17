const assert=require('node:assert/strict');
const test=require('node:test');
require('../../model.js');
require('../../kit.js');
require('../pricing.js');
const modelApi=require('./model.js');
require('./detail.js');
require('./kit.js');
require('./enquiry.js');
const make=(extra={})=>modelApi.build({heights:[[2,1],[1,0]],thickness:18,backs:['0:0:1'],frameFinish:'birch',...extra});

test('guide price follows the chosen panels, stock, hardware and finishes',()=>{
  const plain=make(),quote=SetKit.estimate(plain),basic=quote.total;
  assert.ok(Number.isInteger(basic)&&basic>0);
  assert.equal(quote.beforeDelivery,true);
  for(const change of [{frameFinish:'ember'},{thickness:24},{bays:{'0:0:0':{front:'door'}}},
    {bays:{'0:0:0':{front:'drawer'}}},{bays:{'0:0:0':{shelves:2}}}]){
    assert.ok(SetKit.estimate(make(change)).total>basic);
  }
  const mixed=make({bays:{'0:0:0':{front:'drawer',shelves:2},'1:0:0':{front:'door'}},frontFinish:'blue'});
  const hardware=SetKit.hardware(mixed);
  assert.equal(hardware.find(i=>i.id==='runnerPairs').quantity,1);
  assert.equal(hardware.find(i=>i.id==='hinges').quantity,2);
  assert.equal(hardware.find(i=>i.id==='shelfSupports').quantity,12);
  const lines=SetKit.partsCsv(mixed).split('\r\n');assert.equal(lines.length,mixed.panels.length+1);
  assert.ok(lines.some(s=>s.includes('Drawer box front'))&&lines.some(s=>s.includes('Cobalt laminate')));
  assert.equal(SetKit.estimate({...plain,panels:[{...plain.panels[0],length:2500}]}).total,null);
  assert.equal(SetKit.estimate(plain),quote);
});

test('every stock layout uses the exact parts, finish and gauge of the model',()=>{
  const m=make({frontFinish:'ember',backFinish:'grey',bays:{'0:0:0':{front:'drawer',shelves:1},'1:0:0':{front:'door'}}});
  const plan=SetKit.layout(m),rows=new Map(m.panels.map(p=>[p.id,p]));
  for(const {batch,sheet} of plan.pages)for(const cut of sheet.cuts){
    const p=rows.get(cut.id);assert(p);assert.equal(batch.thickness,p.thickness);assert.equal(batch.material,p.finish);
    assert.deepEqual([cut.width,cut.height],[p.length,p.width]);
    assert(cut.x>=10&&cut.y>=10&&cut.x+cut.width<=2430&&cut.y+cut.height<=1210);
    rows.delete(p.id);
  }
  assert.equal(rows.size,0);assert.equal(plan.oversize.length,0);assert.equal(SetKit.layout(m),plan);
});

test('large multi-run layout retains every shared panel in quote and sheet count',()=>{
  const full=Array(10).fill(10),m=make({heights:[full,full],frameFinish:'chalk',customSize:true,moduleSize:{w:250}});
  assert.equal(m.cells.length,200);assert.ok(Number.isFinite(SetKit.estimate(m).total));
  const pages=SetKit.layout(m).pages;
  assert.equal(pages.reduce((count,{sheet})=>count+sheet.cuts.length,0),m.panels.length);
});

test('restricted access is reported with actual longest panel, independent of seam pricing',()=>{
  const config={heights:[[2,2,2,2],[]],backs:[],restrictedAccess:true};
  const whole=make(config),base=SetKit.estimate(whole);
  assert.equal(base.total,1240);
  assert.equal(base.total,SetKit.estimate(make({...config,restrictedAccess:false})).total);
  assert.match(SetEnquiry.designSummary(whole,config,base).delivery,/Restricted access.*1,530 mm/);
  assert.match(SetKit.deliverySummary(make()).access,/No access restrictions reported/);
  for(const [edit,longest] of [[{seams:{middle:'perBay'}},'1,530'],[{seam:'leftPair'},'765'],[{seam:'perBay'},'396']]){
    const cfg={...config,...edit},m=make(cfg),price=SetKit.estimate(m);
    assert.equal(price.total,null);
    assert.equal(price.oversize,false);
    assert.ok(m.fittings.seamKits>0);
    assert.ok(!SetKit.hardware(m).some(f=>f.id==='seamKits'));
    assert.deepEqual(SetKit.buildSteps(m).map(([title])=>title),['Hold assembly for workshop review']);
    const summary=SetEnquiry.designSummary(m,cfg,base); // stale guide must not override a hold
    assert.match(summary.price,/Quote only/);
    assert.ok(summary.review.includes(m.fittings.seamKits+' horizontal'));
    assert.ok(summary.delivery.includes('Longest panel '+longest+' mm'));
    for(const fn of [SetKit.partsCsv,SetKit.hardwareCsv,SetKit.stationsCsv]){
      const csv=fn(m);
      assert.ok(csv.includes(summary.delivery));
      assert.match(csv,/Quote only.*horizontal/);
      assert.doesNotMatch(csv,/Panel seam fitting set|£6/);
    }
  }
});

test('overlength and legacy split designs both need review, including when C04 was requested',()=>{
  const cfg={heights:[Array(10).fill(10),Array(10).fill(10)],brace:'C04',frameFinish:'chalk'};
  for(const config of [cfg,modelApi.readSaved(cfg)]){
    const m=make(config),plan=SetKit.layout(m),quote=SetKit.estimate(m);
    assert.equal(m.cells.length,200);
    assert.equal(quote.total,null);
    assert.equal(plan.oversize.length,config===cfg?22:0);
    assert.equal(plan.pages.reduce((n,p)=>n+p.sheet.cuts.length,plan.oversize.length),m.panels.length);
    const summary=SetEnquiry.designSummary(m,config,quote);
    assert.match(summary.price,/Quote only/);
    assert.match(summary.review,/C04 is inactive/);
    assert.match(summary.review,config===cfg?/2420/:/Original sheet splits/);
    assert.doesNotMatch(summary.items,/cable X prototype/);
    assert.equal(quote.oversize,config===cfg);
  }
});

test('feet and stationary drawer covers reach the quote, cut list and face-specific station export',()=>{
  const grid={heights:[[1,1],[0,1]],bays:{'0:0:0':{front:'drawer'},'1:1:0':{front:'drawer',shelves:2}}};
  const raised=make({...grid,feet:true}), flush=make({...grid,feet:false});
  const fittings=SetKit.hardware(raised),feetItems=['rubberFeet','footInserts','footBolts'].map(id=>fittings.find(f=>f.id===id));
  for(const f of feetItems)assert.equal(f.quantity,raised.feet.length);
  assert.ok(SetKit.hardware(flush).every(f=>!feetItems.some(item=>item.id===f.id)));
  const footCost=feetItems.reduce((sum,f)=>sum+f.quantity*f.rate,0);
  assert.ok(Math.abs(SetKit.estimate(raised).total-SetKit.estimate(flush).total-footCost)<1);
  const covers=raised.panels.filter(p=>p.kind==='fixedShelf');
  assert.equal(covers.length,2);assert.ok(covers.every(p=>SetKit.partsCsv(raised).includes('"'+p.id+'"')));
  assert.equal(fittings.find(f=>f.id==='shelfSupports').quantity,4*covers.length+8);
  const rows=SetKit.stationsCsv(raised).split('\r\n');
  const frameCount=SetDetail.frameStations(raised).length;
  assert.ok(frameCount>0);assert.equal(rows.filter(r=>r.includes('Frame insert axis')).length,frameCount);
  assert.equal(rows.filter(r=>r.includes('Connector pocket mouth')).length,frameCount);
  for(const f of raised.feet){
    assert.equal(rows.filter(r=>r.includes('"'+f.id+'"')&&r.includes('"Underside"')).length,1);
  }
  for(const s of raised.shelfSupports){
    const points=rows.filter(r=>r.includes('"'+s.id+'"'));assert.equal(points.length,1);
    assert.ok(points[0].includes('"'+s.panelId+'"') && points[0].includes('Sekura 2'));
    assert.ok(!rows.some(r=>r.startsWith('"'+s.shelfId+'",')));
  }
  assert.ok(!SetKit.stationsCsv(flush).includes('Rubber foot insert centre'));
});

test('Accuride slide lengths follow each drawer and flag unsupported box sizes',()=>{
  const build=(w,d)=>make({customSize:true,moduleSize:{w,d,h:432},heights:[[1]],backs:[],bays:{'0:0:0':{front:'drawer'}}});
  for(const [w,d,code] of [[396,396,'DZ3832-0035TR'],[396,500,'DZ3832-0045TR'],[320,345,'DZ3832-0030TR'],[600,396,null],[396,900,null],[270,250,null]]){
    const m=build(w,d),r=SetKit.hardware(m).filter(f=>f.id==='runnerPairs');
    assert.equal(r.length,1);assert.equal(r[0].quantity,1);
    assert.ok(r[0].name.includes(code||'workshop selection'));
    const rails=SetDetail.primitives(m).filter(p=>p.component?.name==='Fixed drawer runner'&&p.material==='steel');
    assert.equal(rails.length,2);
    if(code)assert.equal(rails[0].size[2],45.7);
  }
});
test('inside face cup offsets follow the model on both runs and exclude thin doors',()=>{
  for(const thickness of [12,18,24]){
    const m=make({thickness,heights:[[1],[1]],backs:[],bays:{'0:0:0':{front:'door'},'1:0:0':{front:'door'}}});
    const rows=SetKit.stationsCsv(m).split('\r\n').filter(r=>r.includes('Hinge cup'));
    assert.equal(rows.length,thickness===12?0:4);
    for(const r of rows){
      const [id,,,u]=r.split('","');const p=m.panels.find(x=>x.id===id.slice(1));
      assert.equal(+u,p.run===0?21.5:p.w-21.5);
    }
  }
});

test('C04 hardware is quoted separately and stays out of sheet layout and drilling coordinates',()=>{
  for(const [heights,span,spares] of [
    [[[1,1],[]],'756.7',0],
    [[[],[2,2]],'1,011',4],
    [[[4,4,4,4],[]],'2,132.2',4]
  ]){
    const frame={heights,backs:[]};
    const base=make(frame),m=make({...frame,brace:'C04'});
    const kit=SetKit.hardware(m).filter(r=>r.rate===null);
    assert.deepEqual(Object.fromEntries(kit.map(r=>[r.id,r.quantity])),{
      braceBrackets:4,braceScrews:8,bracePivots:4,braceCables:2,bracePads:4,braceInserts:8+spares
    });
    assert.equal(SetKit.estimate(m).total,SetKit.estimate(base).total);
    assert.equal(SetKit.estimate(m).quoteBrace,true);
    assert.deepEqual(SetKit.layout(m),SetKit.layout(base));
    const fittings=SetKit.hardwareCsv(m);
    assert.ok(fittings.includes(span+' mm nominal eye centres'));
    assert.equal(fittings.match(/separate workshop quote/g).length,6);
    assert.equal(SetKit.partsCsv(m).match(/C04 blind insert holes/g).length,2+2*Math.min(2,m.tiers));
    const stations=SetKit.stationsCsv(m).split('\r\n');
    assert.equal(stations.length,SetKit.stationsCsv(base).split('\r\n').length);
    assert.ok(stations.slice(1).every(r=>r.includes('C04 blind insert holes excluded')));
  }
});

test('C04 has no fittings or machining for unbraced or incompatible backed configurations',()=>{
  for(const m of [make({heights:[[1,1]],backs:[]}),make({heights:[[1,1]],backs:['0:0:0'],brace:'C04'})]){
    assert.ok(!SetKit.estimate(m).quoteBrace);
    for(const fn of [SetKit.partsCsv,SetKit.hardwareCsv,SetKit.stationsCsv]){
      const csv=fn(m);
      for(const row of csv.split('\r\n').slice(1))assert.doesNotMatch(row.split('","').slice(0,-2).join(' '),/C04/);
      if(m.counts.backs){
        assert.equal(SetKit.estimate(m).total,null);
        assert.match(csv,/Quote only.*C04 is inactive/);
        assert.doesNotMatch(csv,/£8|Guide allowance/);
      }else assert.doesNotMatch(csv,/C04/);
    }
  }
});

test('B01 rear bores and cap stations follow both run orientations and the shelf setting',()=>{
  for(const run of [0,1]){
    const id=run+':0:0';
    const m=make({heights:run?[[],[1]]:[[1],[]],backs:[id],bays:{[id]:{front:'door',shelves:1,shelfOffset:32}},frontFinish:'ember'});
    const quote=SetKit.estimate(m);
    assert.equal(quote.total,867);
    assert.equal(quote.b01Rate,8);
    const rows=SetKit.stationsCsv(m).split('\r\n').slice(1).map(line=>line.split('","'));
    const back=rows.filter(r=>r[2]==='Rear face'),caps=rows.filter(r=>r[5].includes('M5 blind insert centre'));
    assert.deepEqual(back.map(r=>[+r[3],+r[4]]),[[49,15],[309,15],[49,379],[309,379]]);
    assert.deepEqual(caps.map(r=>r[1]),back.map(r=>r[1]));
    assert.deepEqual(caps.map(r=>[r[2],+r[3]]),[['Upper',68],['Upper',328],['Underside',68],['Underside',328]]);
    assert.ok(caps.every(r=>+r[4]===(run?26:370)));
    const pins=rows.filter(r=>r[5].includes('Sekura 2'));
    assert.equal(pins.length,12);
    assert.equal(pins.filter(r=>r[5].includes('Fit support')&&+r[4]===216).length,4);
    assert.equal(pins.filter(r=>r[5].includes('Spare position')).length,8);
    assert.equal(SetKit.hardware(m).find(f=>f.id==='shelfSupports').quantity,4);
  }
});

test('R02 sideboards include one B01 allowance per back, plus the correct doors or drawer',()=>{
  for(const drawer of [false,true]){
    const m=make({heights:[[1,1,1],[]],backs:['0:0:0','0:1:0','0:2:0'],frontFinish:'ember',
      bays:{'0:0:0':{front:'door',shelves:1},'0:1:0':{shelves:1},'0:2:0':drawer?{front:'drawer'}:{front:'door',shelves:1}}});
    const hardware=SetKit.hardware(m),parts=SetKit.partsCsv(m);
    assert.equal(m.panels.length,drawer?19:14);
    assert.equal(SetKit.estimate(m).total,drawer?1531:1395);
    assert.equal(hardware.find(f=>f.id==='backKits').quantity,3);
    for(const id of ['backAngles','backReceivers','backScrews','capInserts','capScrews']){
      const f=hardware.find(f=>f.id===id);
      assert.equal(f.quantity,12);assert.equal(f.includedIn,'backKits');assert.equal(f.rate,0);
    }
    assert.equal(SetKit.stationsCsv(m).match(/Sekura 2/g).length,drawer?28:36);
    assert.match(parts,/Hinges on the left/);
    assert.match(parts,drawer?/D01 trial .*64 mm/:/Hinges on the right/);
  }
});

test('legacy and custom backs stay separate from B01',()=>{
  for(const m of [make(),make({customSize:true,moduleSize:{w:444,d:400,h:432},heights:[[1]],backs:['0:0:0']})]){
    assert.ok(!SetKit.estimate(m).b01Rate);
    assert.doesNotMatch(SetKit.hardwareCsv(m),/B01/);
    assert.doesNotMatch(SetKit.stationsCsv(m),/B01/);
  }
});
