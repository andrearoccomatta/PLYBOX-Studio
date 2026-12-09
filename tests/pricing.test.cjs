const test=require('node:test'),assert=require('node:assert/strict');
for(const name of ['model','joinery','kit','pricing'])require('../'+name);
const price=input=>PlyPricing.estimate(Plybox.build(input));
test('the reference quote compares two acquisition routes and prices one of them',()=>{
  const q=price(Plybox.presets.sideboard);
  assert.deepEqual(q.issues,[]);assert.equal(q.material,492.82);assert.equal(q.sheets,2);assert.equal(q.sawCuts,36);
  assert.equal(q.cutting,70.8);assert.equal(q.cutToSize,466.95);assert.equal(q.panelCost,466.95);
  assert.equal(q.rows.filter(r=>r.label==='Latch packer').length,2);
  assert.equal(q.spend,657.29);assert.equal(q.retail,1012);
  assert.ok((q.retail-q.spend)/q.retail>=PlyPricing.rates.margin);
  const csv=PlyPricing.csv(q);assert.equal(csv.split('\r\n').length,15);assert.ok(csv.includes('Upper'));assert.ok(csv.includes('Exposed ply'));
});
test('cutting charges include four trim cuts per sheet and only necessary panel divisions',()=>{
  const make=(l,w)=>PlyKit.pack({schedule:[{label:'Top',qty:1,size:[l,w,18],spec:{stock:['birch']}}]},4).batches[0].sheets[0];
  assert.equal(make(2420,1200).sawCuts,4);assert.equal(make(2420,600).sawCuts,5);
  assert.equal(make(500,600).sawCuts,6);
});
test('custom, oversize, repeated and mixed-face orders retain the correct scope',()=>{
  assert.equal(price({t:12}).retail,null);
  const q=price({h:2000,w:1700,back:true});assert.ok(q.oversize);assert.equal(q.retail,null);
  const one=price({back:false}),twice=price({back:false,nx:2});assert.equal(twice.metalwork,2*one.metalwork);
  assert.equal(twice.rows.length,one.rows.length*2);assert.equal(new Set(twice.rows.map(r=>r.id)).size,twice.rows.length);
  const m=Plybox.build({bodyFinish:'chalk',finish:'chalk',frontFacing:null});
  const white=PlyPricing.estimate(m,{whiteMelamine:true});assert.ok(white.rows.some(r=>r.stock==='chalk'));
  assert.ok(white.rows.filter(r=>r.stock==='chalk').every(r=>r.t===18&&r.faces.every(f=>f.finish==='chalk')));
});
