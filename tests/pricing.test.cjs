const test=require('node:test'),assert=require('node:assert/strict');
for(const name of ['model','kit','pricing'])require('../'+name);
const price=patch=>PlyPricing.estimate(Plybox.build(patch));
test('live retail responds to options, finishes and repeats without exposing procurement',()=>{
  assert.deepEqual(price({}),{retail:1166,review:true});
  assert.ok(price({w:1340}).retail>price({}).retail);
  assert.ok(price({t:24}).retail>price({}).retail);
  assert.ok(price({front:'open'}).retail<price({}).retail);
  assert.ok(price({bodyFinish:'chalk'}).retail>price({}).retail);
  assert.ok(price({nx:2}).retail>price({}).retail && price({nx:2}).retail<2*price({}).retail);
  assert.equal(price({t:12}).review,true);
  assert.equal(price({h:2000,w:1700}).retail,null);
});
test('the 2400 mm open cabinet retains the same core when switching to laminate',()=>{
  const cabinet={w:2400,h:400,d:400,t:18,front:'open',back:false,shelves:false};
  assert.equal(price({...cabinet,bodyFinish:'birch',finish:'birch'}).retail,876);
  for(const finish of Object.keys(Plybox.finishes).filter(key=>key!=='birch')){
    assert.deepEqual(price({...cabinet,bodyFinish:finish,finish}),{retail:1159,review:true});
  }
  const custom={...cabinet,nx:2,surfaces:{'1.0.0.top':{yp:'blue'}}};
  const comparison=PlyPricing.compareFinishes(Plybox.build(custom));
  assert.equal(comparison.retail,price(custom).retail);
  assert.equal(comparison.birchRetail,price({...custom,surfaces:{},finish:'birch',bodyFinish:'birch'}).retail);
  assert.equal(PlyPricing.compareFinishes(Plybox.build({w:2000,h:2000})).birchRetail,null);
});
test('adding laminate to previously natural faces never reduces a mixed or repeated design',()=>{
  for(const nx of [1,2,4]){
    for(const t of [12,18,24,30]){
      const base={nx,t,bodyFinish:'birch',finish:'birch'};
      const top='0.0.0.top',side='0.0.0.left';
      const stages=[{}, {[top]:{yp:'ember'}}, {[top]:{yp:'ember',yn:'ember'}},
        {[top]:{yp:'ember',yn:'ember'},[side]:{xp:'blue'}},
        {[top]:{yp:'ember',yn:'ember'},[side]:{xp:'blue',xn:'ember'}}];
      const prices=stages.map(surfaces=>price({...base,surfaces}).retail);
      for(let i=1;i<prices.length;i++)assert.ok(prices[i]>prices[i-1]);
      assert.ok(price({...base,bodyFinish:'ember',finish:'ember'}).retail>prices[0]);
    }
  }
});
test('a small laminated kit reflects the minimum without duplicating the first stock charge',()=>{
  const small={w:400,h:400,d:400,front:'open',back:false,shelves:false};
  const decorated={...small,bodyFinish:'ember'};
  const once=price(decorated).retail,twice=price({...decorated,nx:2}).retail;
  assert.ok(once>price(small).retail);
  assert.ok(twice>once && twice<2*once);
  assert.equal(price({...decorated,h:2000,w:1700,back:true}).retail,null);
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
  assert.equal(plan.panels,12);
  assert.deepEqual(plan.batches.map(b=>[b.stock,b.sheets.length]),[[['birch'],2],[['ember'],1]]);
  const placements=plan.batches.flatMap(b=>b.sheets.flatMap(s=>s.cuts.map(c=>c.id)));
  assert.equal(new Set(placements).size,12);
  assert.ok(placements.every(id=>!id.includes('packer')));
  const mixed=PlyKit.productionPlan(Plybox.build({surfaces:{'0.0.0.top':{yp:'ember'},'0.0.0.base':{yn:'ember'}}}));
  assert.equal(mixed.batches.filter(b=>b.stock.join('/')==='birch/ember').length,1);
  assert.ok(mixed.batches.some(b=>b.stock.join('/')==='ember'));
  assert.equal(PlyKit.productionPlan(Plybox.build({t:24})).batches.length,2);
  assert.equal(PlyKit.pack({schedule:rows([[300,1210]])}).oversize.length,1);
});
