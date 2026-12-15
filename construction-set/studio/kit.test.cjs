const assert=require('node:assert/strict');
const test=require('node:test');
require('../../model.js');
require('../../kit.js');
require('../pricing.js');
const modelApi=require('./model.js');
require('./detail.js');
require('./kit.js');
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
  const full=Array(10).fill(10),m=make({heights:[full,full],frameFinish:'chalk'});
  assert.equal(m.cells.length,200);assert.ok(Number.isFinite(SetKit.estimate(m).total));
  const pages=SetKit.layout(m).pages;
  assert.equal(pages.reduce((count,{sheet})=>count+sheet.cuts.length,0),m.panels.length);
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
