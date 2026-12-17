const test=require('node:test'),assert=require('node:assert/strict');
require('../../model.js');require('../../kit.js');require('../pricing.js');
global.SetModel=require('./model.js');
for(const file of ['parts','enquiry','stock-review','cutting','job'])require('./'+file+'.js');
const J=PBJob,valid=d=>!SetModel.build(d).warnings.length;
const design=()=>({name:'Study',heights:[[2,2,2],[]],thickness:18,brace:'C04',seam:'continuous',
  seams:{},feet:true,restrictedAccess:true,customSize:false,moduleSize:{w:396,h:432,d:396}});
const start=(d=design())=>J.start(d,'PB-1122334455');
const save=j=>JSON.parse(JSON.stringify(J.snapshot(j,J.calculate(j))));
const edit=(j,options)=>J.reconfigure(j,{...J.construction(j.config),...options},valid);

test('Incompatible construction changes keep C04 selected and require an explicit opt-out',()=>{
  const d=design(),j=start(d),before=structuredClone(j);
  for(const proposal of [{thickness:12},{thickness:24},{thickness:30},{seam:'perBay'},
    {seams:{base:'leftPair'}},{seams:{middle:'rightPair'}},{seams:{top:'perBay'}}]){
    const draft=J.preview(j,{...J.construction(d),...proposal});
    assert.equal(draft.config.brace,'C04');assert.match(draft.conflict,/C04/);
    assert.throws(()=>edit(j,proposal),/C04/);
  }
  assert.throws(()=>edit(j,{brace:false,thickness:17.7}),/nominal/);
  assert.throws(()=>edit(j,{seams:{middle:'unrecognised'}}),/pattern/);
  assert.deepEqual(j,before);assert.deepEqual(d,design());
  const withBack=start({...d,brace:undefined,backs:['0:0:0']});
  assert.throws(()=>edit(withBack,{brace:true}),/backs/);
  assert.deepEqual(withBack.config.backs,['0:0:0']);
  const conflict=start({...d,seam:'perBay'});
  assert.equal(J.restore(save(conflict),valid).config.brace,'C04');
  assert(J.calculate(conflict).holds.some(x=>/C04 is inactive/.test(x)));
  assert(J.calculate(edit(conflict,{seam:'continuous'})).model.brace);
});

test('Private overrides recompute stock, layouts and holds and reopen with exact original choices',()=>{
  const d=design(),j=start(d);
  j.costs[5]=Array(9).fill('200');j.source='Private quote';j.notes='Test piece';
  j.settings.length=2600;j.settings.copies=5;j.records[0].lot='Original';
  j.scope='replace';j.selected=['part'];j.checks=[true];j.stage='Sample inspected';
  j.remnants=[{id:'A',length:410,width:408,lot:'Original',finish:'birch',thickness:18}];
  assert.equal(edit(j,{}),j);
  for(const thickness of SetModel.nominalThicknesses){
    const next=edit(j,{thickness,brace:false,seams:{top:'leftPair',middle:'rightPair',base:'perBay'}});
    const saved=save(next),r=J.restore(saved,valid),v=J.calculate(r);
    assert.equal(r.jobId,j.jobId);assert.equal(r.revision,2);assert.notEqual(r.ref,j.ref);
    assert.deepEqual(r.originalConfig,d);assert.equal(r.config.restrictedAccess,true);
    assert.equal(r.config.moduleSize.h,396+2*thickness);
    assert.equal(r.records[0].thickness,thickness);assert.equal(r.records[0].lot,'');
    assert.equal(v.model.fittings.seamKits,4);assert.equal(v.model.brace,null);
    assert.equal(v.plan.partCount,15);assert.equal(r.settings.length,2600);assert.equal(r.settings.copies,1);
    assert.deepEqual(r.costs,{});assert.equal(r.source,'');assert.equal(r.notes,'');
    assert.equal(r.scope,'all');assert.deepEqual(r.selected,[]);assert.equal(r.stage,'Review');assert(!r.checks.some(Boolean));
    assert.equal(saved.release,false);assert.match(saved.status,/EXPERIMENTAL/);assert.equal(v.experimental,true);
    assert(v.holds.some(s=>s.includes('C04 excluded')));assert(v.holds.some(s=>s.includes('Experimental')));
    assert(!JSON.stringify(saved).includes('Private quote'));
    const restored=J.reconfigure(r,J.construction(r.originalConfig),valid);
    assert.equal(restored.ref,j.ref);assert.deepEqual(restored.config,d);assert.equal(restored.revision,3);
    assert.equal(J.calculate(restored).model.brace.installedDepth,414);
    assert.equal(J.restore(save(restored),valid).originalConfig,undefined);
  }
  assert.deepEqual(d,design());assert.equal(j.notes,'Test piece');
});

test('R03 overlength jobs retain original splits, then support explicit continuous panels and restore',()=>{
  const config={...design(),heights:[Array(7).fill(1),[]],finishes:{'H-0-0-6':'blue'}};
  delete config.brace;
  const r03=save(start({...config,panelRule:'legacy'}));
  r03.format='PLYBOX workshop R03';delete r03.config.panelRule;r03.ref=SetEnquiry.designId(config);
  const imported=J.restore(r03,valid);
  assert.equal(J.calculate(imported).model.delivery.legacySplit,true);
  const current=edit(imported,{legacy:false}),v=J.calculate(current);
  assert.equal(v.model.fittings.seamKits,0);assert.equal(v.plan.oversize.length,2);
  assert.equal(current.config.panelRule,'review');assert.equal(v.model.delivery.review,true);
  const reopened=J.restore(save(current),valid);
  const back=J.reconfigure(reopened,J.construction(reopened.originalConfig),valid);
  assert.deepEqual(J.calculate(back).manifest,r03.record.manifest);
  const bad=save(current);bad.originalConfig.name='Other job';
  assert.throws(()=>J.restore(bad,valid));
});

test('Trial protects dormant seam conflicts and never reuses a stale baseline after construction changes',()=>{
  const single=start({...design(),heights:[[1,1],[]]});
  const conflict=edit(single,{seams:{middle:'perBay'}});
  assert.throws(()=>J.cycle(conflict),/C04/);
  const expanded=J.cycle(single),changed=edit(expanded,{brace:false,thickness:24});
  assert.equal(changed.baseline,null);assert.equal(changed.policy,'standard');
  assert.equal(J.calculate(changed).plan.partCount,9);
  assert.equal(J.calculate(expanded).diff.kept.length,5);
  const custom=start({...design(),customSize:true,moduleSize:{w:510,h:521,d:310}});
  assert.deepEqual(edit(custom,{brace:false,thickness:30}).config.moduleSize,custom.config.moduleSize);
});
