const test=require('node:test'),assert=require('node:assert/strict');
require('../model');require('../pricing');

test('short and previous design links reopen the exact same design and reference',()=>{
  const example=Plybox.normalise({w:2400,h:400,d:400,front:'open',bodyFinish:'ember',back:false,shelves:false});
  const examples=[Plybox.normalise({}),example,Plybox.normalise({
    ...Plybox.presets.shelving,name:'Laia & Nora — 家 + # / %',nx:2,t:24,
    surfaces:{'1.0.0.top':{yp:'blue',yn:'chalk'}},edits:{'0.0.0.1':{closed:true,finish:'forest',shelves:2}}
  })];
  for(const state of examples){
    const previous=Plybox.encode(state),short=Plybox.shareHash(state);
    assert.ok(short.length<previous.length);
    assert.deepEqual(Plybox.decode('#'+previous),state);
    assert.deepEqual(Plybox.decode('#'+short),state);
    assert.equal(PlyPricing.reference(Plybox.decode(short)),PlyPricing.reference(Plybox.decode(previous)));
  }
  assert.equal(PlyPricing.reference(examples[0]),'PB-B37F4407');
  assert.ok(('https://plybox.xyz/#'+Plybox.shareHash(examples[0])).length<60);
  assert.equal(Plybox.decode('#v=1&design=%5B%5D'),null);
});
test('quote counts refer to physical panels and their two face finishes',()=>{
  const baseline=Plybox.kitSummary(Plybox.build({}));
  assert.deepEqual(baseline,{
    size:'1260 × 500 × 400 mm',construction:'1 module · 2 doors · 3 shelves · Panel back',
    panels:'18 mm nominal · 12 panels',finishes:'Natural birch × 10 · Vermilion laminate × 2'
  });
  const mixed=Plybox.kitSummary(Plybox.build({nx:2,surfaces:{'1.0.0.top':{yp:'blue'}}}));
  assert.match(mixed.construction,/2 modules · 4 doors · 6 shelves/);
  assert.match(mixed.finishes,/Natural birch \/ Cobalt laminate × 1/);
});
