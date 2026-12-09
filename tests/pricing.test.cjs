const test=require('node:test'),assert=require('node:assert/strict');
for(const name of ['model','kit','pricing'])require('../'+name);
const price=patch=>PlyPricing.estimate(Plybox.build(patch));
test('live retail responds to options, finishes and repeats without exposing procurement',()=>{
  assert.deepEqual(price({}),{retail:1340,review:true});
  assert.ok(price({w:1340}).retail>price({}).retail);
  assert.ok(price({t:24}).retail>price({}).retail);
  assert.ok(price({front:'open'}).retail<price({}).retail);
  assert.ok(price({bodyFinish:'chalk'}).retail>price({}).retail);
  assert.ok(price({nx:2}).retail>price({}).retail && price({nx:2}).retail<2*price({}).retail);
  assert.equal(price({t:12}).review,true);
  assert.equal(price({h:2000,w:1700}).retail,null);
});
const rows=sizes=>sizes.map(([w,h],i)=>({label:String(i),size:[w,h,18],spec:{stock:['birch']},qty:1}));
test('saw layout fits a group that height-first placement split over two sheets',()=>{
  const parts=rows([[500,600],[1600,400],[1200,400],[100,800],[600,200]]);
  const plan=PlyKit.pack({schedule:parts}),sheets=plan.batches[0].sheets;
  assert.equal(sheets.length,1);
  const {cuts,sawCuts}=sheets[0];assert.equal(cuts.length,parts.length);assert.ok(sawCuts>=4);
  for(const [i,a] of cuts.entries()){
    assert.deepEqual([a.width,a.height],parts[Number(a.label)].size.slice(0,2));
    assert.ok(a.x>=10&&a.y>=10&&a.x+a.width<=2430&&a.y+a.height<=1210);
    for(const b of cuts.slice(i+1))assert.ok(a.x+a.width+4<=b.x || b.x+b.width+4<=a.x || a.y+a.height+4<=b.y || b.y+b.height+4<=a.y);
  }
  assert.equal(PlyKit.pack({schedule:rows([[2420,1200]])}).batches[0].sheets[0].sawCuts,4);
});
test('sideboard cuts respect both laminate faces, board thickness and grain',()=>{
  const model=Plybox.build({}),plan=PlyKit.productionPlan(model);
  assert.equal(plan.panels,14);
  assert.deepEqual(plan.batches.map(b=>[b.stock,b.sheets.length]),[[['birch'],2],[['ember'],1]]);
  const placements=plan.batches.flatMap(b=>b.sheets.flatMap(s=>s.cuts.map(c=>c.id)));
  assert.equal(new Set(placements).size,14);
  const mixed=PlyKit.productionPlan(Plybox.build({surfaces:{'0.0.0.top':{yp:'ember'},'0.0.0.base':{yn:'ember'}}}));
  assert.equal(mixed.batches.filter(b=>b.stock.join('/')==='birch/ember').length,1);
  assert.ok(mixed.batches.some(b=>b.stock.join('/')==='ember'));
  assert.equal(PlyKit.productionPlan(Plybox.build({t:24})).batches.length,3);
  assert.equal(PlyKit.pack({schedule:rows([[300,1210]])}).oversize.length,1);
});
