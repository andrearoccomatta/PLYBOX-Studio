const assert=require('node:assert/strict');
const test=require('node:test');
require('../pricing.js');
globalThis.SetModel=require('./model.js');
require('./kit.js');
require('./transport.js');
const {compare,packing,totals}=PBTransport;
const standard={heights:[[2,2,2,2],[]],thickness:18,feet:true};

test('two complete frames add a side at every tier, their own feet and a second kit setup',()=>{
  const config={...standard,restrictedAccess:true};
  const before=structuredClone(config);
  const {current,split,access}=compare(config);
  assert.equal(access,true);
  assert.deepEqual(split.units.map(m=>m.size.w),[774,774]);
  for(const [key,a,b] of [
    ['width',1530,1548],['height',866,866],['depth',396,396],['longest',1530,774],
    ['horizontals',3,6],['uprights',10,12],['structural',13,18],['bodies',40,48],
    ['blinds',20,24],['through',10,12],['feet',10,12],['seams',0,0]
  ])assert.deepEqual([current[key],split[key]],[a,b],key);
  assert.equal(current.guide,SetKit.estimate(SetModel.build(config)).total);
  assert.equal(split.guide,2*SetKit.estimate(SetModel.build({...config,heights:[[2,2],[]]})).total);
  assert.ok(split.guide>current.guide);
  assert.deepEqual(config,before);
});

test('bracing is per frame and a new drawer conflict holds independent units',()=>{
  const cfg={...standard,brace:'C04',feet:false};
  const {current,split}=compare(cfg);
  assert.deepEqual([current.height,current.depth,current.cables,current.feet],[846,414,2,0]);
  assert.deepEqual([split.height,split.depth,split.cables,split.feet],[846,414,4,0]);
  const blocked=compare({...cfg,bays:{'0:1:0':{front:'drawer'}}});
  assert.ok(blocked.current.units[0].brace);
  assert.match(blocked.reason,/corner conflicts with C04/);
  assert.equal(blocked.split,undefined);
});

test('rear-run units retain selected bay equipment, panel finishes and odd end unit',()=>{
  const cfg={heights:[[],[0,1,1,1,0]],restrictedAccess:false,backs:['1:3:0'],
    bays:{'1:1:0':{front:'drawer'},'1:3:0':{front:'door',shelves:1}},
    finishes:{'H-1-0-1':'blue','D-1:3:0':'grey','U-1-3-0':'ember','DF-1:1:0':'ochre'}};
  const {current,split,access}=compare(cfg);
  assert.equal(access,false);
  assert.deepEqual([current.width,split.width],[1152,1170]);
  const [a,b]=split.units;
  assert.deepEqual([a.size.w,b.size.w],[774,396]);
  assert.equal(a.counts.drawers,1);
  assert.deepEqual([b.counts.doors,b.counts.shelves,b.counts.backs],[1,1,1]);
  assert.ok(b.b01.length);
  for(const [m,id,finish] of [[a,'U-1-2-0','ember'],[b,'U-1-0-0','ember'],[a,'DF-1:0:0','ochre'],
    [b,'D-1:0:0','grey'],[a,'H-1-0','blue'],[b,'H-1-0','blue']])
    assert.equal(m.panels.find(p=>p.id===id).finish,finish,id);
});

test('current shared seams and oversize panels stay on hold when independent units fit',()=>{
  const seams=compare({...standard,seam:'leftPair'});
  assert.deepEqual([seams.current.width,seams.current.longest,seams.current.seams],[1530,765,3]);
  assert.deepEqual([seams.split.width,seams.split.longest,seams.split.seams],[1548,774,0]);
  assert.equal(seams.current.guide,null);
  const large=compare({heights:[Array(8).fill(2),[]]});
  assert.equal(large.current.guide,null);
  assert.equal(large.current.units[0].delivery.oversize,true);
  assert.equal(large.split.width-large.current.width,54);
  assert.ok(large.split.guide>0);
  assert.equal(large.split.units.length,4);
});

test('overlength C04 intent is on hold with provisional braces only for fully compatible units',()=>{
  const cfg={heights:[Array(7).fill(2),[]],brace:'C04'};
  const {current,split}=compare(cfg);
  assert.equal(current.units[0].delivery.braceConflict,true);
  assert.equal(current.guide,null);
  assert.deepEqual([current.width,current.cables,current.depth],[2664,0,396]);
  assert.deepEqual([split.width,split.cables,split.depth],[2718,8,414]);
  assert.ok(split.units.every(m=>m.brace));
  assert.equal(compare({...cfg,backs:['0:1:0']}).split,undefined);
  assert.equal(compare({...cfg,bays:{'0:3:0':{front:'drawer'}}}).split,undefined);
});

test('unsupported layouts keep a current route and a reason, without an invented split',()=>{
  for(const item of [{thickness:24},{customSize:true,moduleSize:{w:410,h:432,d:396}},
    {heights:[[2,2,2],[1]]},{heights:[[2,1,2,2],[]]},{heights:[[2,2],[]]},
    {seam:'perBay',finishes:{'H-0-0':'blue'}}]){
    const result=compare({...standard,...item});
    assert.ok(result.reason);
    assert.ok(result.current.longest>0);
    assert.equal(result.split,undefined);
  }
  assert.equal(compare({heights:[[],[]]}).current,null);
});

test('measurements override illustrative padding, never allow a pack shorter than a panel',()=>{
  assert.deepEqual([774,1152,1530].map(n=>packing(n,'25','1200').forecast),[824,1202,1580]);
  assert.deepEqual(packing(1152,25,1200),{forecast:1202,length:1202,margin:-2});
  assert.deepEqual(packing(1152,25,1200,1200),{forecast:1202,length:1200,margin:0});
  assert.deepEqual(packing(774,25,1200,815.5),{forecast:824,length:815.5,margin:384.5});
  assert.equal(packing(774,25,'').margin,null);
  assert.equal(packing(774,25,0).margin,null);
  assert.equal(packing(774,'',800).length,null);
  assert.equal(packing(774,'',800,795).length,795);
  assert.equal(packing(774,0,774).margin,0);
  assert.equal(packing(774,25,1000,773.99).length,null);
  assert.equal(packing(774,-1,1200).forecast,null);
});

test('only actual costs contribute to delivered prices, with exact pence and explicit zeros',()=>{
  const v={build:'100.50',pack:'10',units:'115.75',unitPack:'12.99',links:'1.76'};
  assert.deepEqual(totals({}),{delivered:null,separate:null,delta:null,breakEven:null});
  assert.deepEqual(totals(v),{delivered:null,separate:null,delta:null,breakEven:2000});
  assert.deepEqual(totals({...v,freight:'55.01',unitFreight:'34.99'}),
    {delivered:16551,separate:16549,delta:-2,breakEven:2000});
  assert.equal(totals({...v,freight:'20',unitFreight:'0'}).delta,0);
  assert.equal(totals({...v,freight:'0',unitFreight:'0',links:'0'}).delta,1824);
  assert.equal(totals({...v,build:200}).breakEven,-7950);
  for(const links of ['',undefined,null,NaN,Infinity,-4,1.333,'1e2','1,00','£10']){
    const result=totals({...v,links,freight:1,unitFreight:10});
    assert.equal(result.breakEven,null);assert.equal(result.separate,null);assert.equal(result.delta,null);
  }
});
