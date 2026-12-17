const test=require('node:test'), assert=require('node:assert/strict');
const {build}=require('./model.js');
require('./stock-review.js');
const {review}=globalThis.PBStock;
const kit=t=>build({heights:[[t,t]],brace:'C04'});
const lot=(t,overrides={})=>({lot:'A',thickness:18,finish:'birch',min:t,working:String(t),max:t,cutTol:'0',boreTol:'0',...overrides});

test('Reference stock series follows the service face and keeps 360 × 396 clear',()=>{
  const m=kit(2), copy=JSON.stringify(m);
  for(const [t,w,h,axes] of [[17.7,773.1,865.1,[12.7,382.7,760.4]],[18,774,866,[13,383,761]],[18.3,774.9,866.9,[13.3,383.3,761.6]]]){
    const r=review(m,[lot(t)]);
    assert.deepEqual(r.holds,[]);
    assert.deepEqual(r.axes,axes);
    assert.deepEqual(r.size,{w,h,d:414});
    assert.equal(r.rows[0].length,w);
    assert.deepEqual(r.openings,{w:360,h:396});
    assert.equal(r.released,false);
  }
  assert.equal(JSON.stringify(m),copy);
});

test('Fixed envelope and extension distinguish new from retained boards',()=>{
  const fixed=review(kit(1),[lot(17.7)],'fixed');
  assert.deepEqual(fixed.size,{w:774,h:452,d:414});
  assert.deepEqual(fixed.openings,{w:360.45,h:396.6});
  const first=review(kit(1),[lot(18)]);
  const r=review(kit(2),[lot(18,{lot:'new'})],'extension',first);
  assert.equal(r.rows.filter(p=>p.reusedFrom).length,5);
  assert.equal(r.rows.at(-1).reusedFrom,'H-0-1');
  assert.equal(r.rows.at(-1).lot,'A');
  assert.equal(r.rows.find(p=>p.id==='H-0-1').lot,'new');
  assert.equal(review(kit(2),[lot(18.3)],'extension',first).supported,false);
  const m=build({heights:[[2,2]],brace:'C04',finishes:{'H-0-1':'ember'}});
  const raised=review(m,[lot(18),lot(17.7,{finish:'ember',faceA:.5,faceB:.5})],'extension',first);
  assert.equal(raised.size.h,865.7);
  assert.equal(raised.eyeSpan.toFixed(4),'1010.8086');
});

test('Worst case cover includes drill tolerance, both tips and feet',()=>{
  const r=review(kit(2),[lot(18,{min:16.6,cutTol:.1,boreTol:.3})]);
  assert.equal(r.tipGap,0);
  assert.equal(r.blindCover,-.2);
  assert.equal(r.footCover,2.3);
  assert.ok(r.holds.length>=2);
});

test('Missing, invalid and unsupported inputs preserve nominal blanks',()=>{
  for(const overrides of [{lot:''},{min:''},{max:17},{cutTol:-1},{boreTol:'1x'},{faceA:.5}]){
    const r=review(kit(1),[lot(17.7,overrides)]);
    assert.ok(!r.supported && r.holds.length);
    assert.equal(r.rows[0].length,774);
  }
  assert.ok(review(build({heights:[[2,1]]}),[lot(18)]).holds.length);
});

test('Fitted components require trials and show depleted runner clearance',()=>{
  const m=build({heights:[[1,1]],backs:['0:0:0'],bays:{'0:0:0':{front:'door'},'0:1:0':{front:'drawer'}}});
  const r=review(m,[18,12,6].map(t=>lot(t,{thickness:t,cutTol:.2})));
  assert.ok(r.gaps.runner<12.7 && r.gaps.back<1 && r.gaps.door<3 && r.holds.length);
});
