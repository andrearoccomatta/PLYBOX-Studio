const test=require('node:test'),assert=require('node:assert/strict');
require('../../model.js');require('../../kit.js');require('../pricing.js');
global.SetModel=require('./model.js');
for(const name of ['parts','enquiry','stock-review','cutting','job'])require('./'+name+'.js');
const start=()=>PBJob.start({name:'Starter',heights:[[1,1],[]],brace:'C04',feet:true,thickness:18},'PB-123456ABCD');
const save=j=>JSON.parse(JSON.stringify(PBJob.snapshot(j,PBJob.calculate(j))));
function measure(j,t=17.7,lot='Test'){
 Object.assign(j.records[0],{lot,min:t,working:t,max:t,cutTol:'0',boreTol:'0'});return j;
}
test('Starter to extension to return preserves marked boards, prices and CS2 references',()=>{
 const a=measure(start()),va=PBJob.calculate(a),b=PBJob.cycle(a);
 measure(b,17.7,'New');
 const vb=PBJob.calculate(b),c=PBJob.cycle(PBJob.restore(save(b),()=>true)),vc=PBJob.calculate(c);
 assert.deepEqual([va,vb,vc].map(v=>v.rows.length),[5,9,5]);
 assert.deepEqual([va,vb,vc].map(v=>v.manifest.features.length),[38,60,38]);
 assert.deepEqual([va,vb,vc].map(v=>v.selected.length),[5,4,5]);
 assert.equal(vb.diff.kept.length,5);assert.equal(vb.stock.size.w,773.1);
 assert.equal(vb.rows.filter(r=>r.lot==='Test').length,5);
 assert.deepEqual(va.rows,vc.rows);assert.equal(va.ref,vc.ref);
 assert.equal(SetKit.estimate(va.model).total,453);assert.equal(SetKit.estimate(vb.model).total,742);
 assert.equal([...new Set(vb.manifest.parts.map(r=>r.pattern))].length,5);
 assert.equal(save(b).release,false);
});
test('Reject stale manifests, cross-job baselines and incompatible material',()=>{
 const j=PBJob.cycle(measure(start()));const data=save(j);
 data.record.manifest.features[0].u+=1;assert.throws(()=>PBJob.restore(data,()=>true));
 const second=save(j);second.baseline.jobId='PB-0000000001';assert.throws(()=>PBJob.restore(second,()=>true));
 const changed=PBJob.calculate(measure(j,18.3));assert.equal(changed.measured,false);assert(changed.holds.some(h=>h.includes('service faces')));
});
test('Pilot, replacements, full order, batch and private costing stay separate',()=>{
 const j=PBJob.cycle(start());j.scope='pilot';
 const v=PBJob.calculate(j);assert.equal(v.plan.partCount,17);assert.equal(v.plan.newSheets,1);
 j.scope='replace';j.selected=[v.rows[1].id];assert.equal(PBJob.calculate(j).plan.partCount,1);
 j.scope='all';j.settings.copies=10;assert.equal(PBJob.calculate(j).plan.partCount,90);
 assert.equal(PBJob.economics(['','0','0','0','0','0','0','0','100'],10),null);
 assert.deepEqual(PBJob.economics(['600','0','0','0','0','0','0','0','100'],10),{cost:60,margin:40,target:100});
 j.notes='PRIVATE TEST';j.costs[10]=Array(9).fill('1');assert(!JSON.stringify(PBJob.calculate(j).config).includes('PRIVATE TEST'));
 assert.equal(PBJob.restore(save(j),()=>true).notes,j.notes);
});
test('Finished decimals cannot leak into the nominal retail tariff',()=>{
 const v=PBJob.calculate(start());v.model.panels[0].thickness=17.7;
 assert.throws(()=>SetKit.estimate(v.model),/nominal/);
});
test('Lab footprint regression across all 81 height maps and four Studio gauges',()=>{
 for(let code=0;code<81;code++)for(const thickness of SetModel.nominalThicknesses){
  const h=[[],[]];
  for(let j=0;j<4;j++)h[j>>1].push(Math.floor(code/3**j)%3);
  const m=SetModel.build({heights:h,thickness,feet:false});
  const r=PBParts.build(m,'TEST');
  assert.equal(new Set(r.parts.map(p=>p.id)).size,m.panels.length);
  assert.equal(m.fittings.bodies,m.fittings.blinds+2*m.fittings.through);
  if(code)assert.equal(m.cells.length,h.flat().reduce((a,b)=>a+b));
  for(const [i,p] of m.panels.entries())for(const q of m.panels.slice(0,i)){
   assert([['x','w'],['y','d'],['z','h']].some(([x,w])=>Math.min(p[x]+p[w],q[x]+q[w])<=Math.max(p[x],q[x])+1e-6));
  }
 }
});

test('private delivery rates round trip without entering customer designs or future builds',()=>{
 const j=start(),before=j.ref;
 Object.assign(j.deliveryQuotes,{pad:'30',build:'169.00',links:'12.34',ref774:'9.89',actual:'835'});
 const file=save(j),restored=PBJob.restore(file,()=>true);
 assert.equal(restored.ref,before);
 assert.deepEqual(restored.deliveryQuotes,j.deliveryQuotes);
 assert.ok(!JSON.stringify(file.config).includes('12.34'));
 assert.ok(!JSON.stringify(file.record).includes('12.34'));
 const grown=PBJob.cycle(restored);
 assert.deepEqual(grown.deliveryQuotes,{pad:'25'});
 assert.deepEqual(PBJob.cycle(grown).deliveryQuotes,j.deliveryQuotes);
 const older=structuredClone(file);delete older.deliveryQuotes;
 assert.deepEqual(PBJob.restore(older,()=>true).deliveryQuotes,{pad:'25'});
 file.deliveryQuotes.pad={};assert.throws(()=>PBJob.restore(file,()=>true));
});
