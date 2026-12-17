const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {build}=require('./model.js');
const parts=require('./parts.js');
const frame=(height,options={})=>build({heights:[[height,height],[]],brace:'C04',...options});
const register=(height,options)=>parts.build(frame(height,options),'J01');
const role=(r,name)=>r.parts.find(p=>p.role===name);
const sockets=r=>r.features.filter(f=>f.label==='C04 socket');

test('Five boards move into nine and return, including the top and its local pattern',()=>{
  const a=register(1),b=register(2),c=register(1);
  assert.deepEqual(c,a);
  assert.deepEqual([a,b,c].map(r=>r.features.length),[38,60,38]);
  assert.deepEqual([a,b,c].map(r=>sockets(r).length),[8,12,8]);
  assert.equal(sockets(b).filter(f=>f.state==='plugged').length,4);
  assert.ok(sockets(b).every(f=>f.status==='HOLD'));
  assert.ok(b.holds.some(s=>s.includes('C04')));
  const up=parts.compare(a,b),down=parts.compare(b,c);
  assert.deepEqual(up.kept.map(p=>p.id),a.parts.map(p=>p.id));
  assert.deepEqual(up.added,down.removed);
  assert.equal(up.added.length,4);
  assert.equal(up.removed.length+down.added.length,0);
  assert.deepEqual(down.kept,a.parts);
  const t=role(a,'T'),raised=role(b,'T'),middle=role(b,'M');
  assert.equal(raised.z-t.z,414);
  assert.equal(raised.id,t.id);
  assert.equal(raised.pattern,t.pattern);
  assert.equal(middle.slot,t.slot);
  assert.notEqual(middle.id,t.id);
  assert.notEqual(middle.pattern,t.pattern);
  const shared=b.features.filter(f=>f.part===middle.id);
  assert.equal(shared.length,6);
  assert.ok(shared.every(f=>f.face==='both Z' && f.label==='Frame through' && f.depth===18));
  assert.equal(new Set(b.parts.map(p=>p.pattern)).size,5);
  const [left,right]=a.parts.filter(p=>p.role==='U');
  assert.equal(left.pattern,right.pattern);
  assert.notEqual(left.signature,right.signature);
  assert.deepEqual([left.face,right.face],['+X','-X']);
  const painted=register(1,{frameFinish:'chalk'}).parts.filter(p=>p.role==='U');
  assert.notEqual(painted[0].pattern,painted[1].pattern);
});

test('Compare checks ID and local geometry even when a short code agrees',()=>{
  const a=register(1);
  assert.equal(parts.compare(a,parts.build(frame(1),'J02')).kept.length,0);
  const changed=register(1,{finishes:{'H-0-1':'chalk'}});
  const delta=parts.compare(a,changed);
  assert.deepEqual(delta.removed,[role(a,'T')]);
  assert.deepEqual(delta.added,[role(changed,'T')]);
  assert.equal(parts.compare(a,register(1,{brace:null})).kept.length,1);
  const edited=register(1);
  edited.features[0].face='-Z';
  assert.deepEqual(parts.compare(a,edited).removed,[role(a,'B')]);
  const seams=register(1,{seam:'perBay'});
  assert.equal(parts.compare(seams,seams).kept.length,0);
});

test('A moved shelf leaves spare bores in the same positions',()=>{
  const shelf=shelfOffset=>register(1,{bays:{'0:0:0':{shelves:1,shelfOffset}}});
  const a=shelf(-32),b=shelf(32);
  assert.equal(parts.compare(a,b).kept.length,a.parts.length);
  assert.equal(a.features.filter(f=>f.state==='spare').length,8);
});

test('C04 local socket centres, faces and envelopes match viewer geometry',()=>{
  const window={SetDetail:globalThis.SetDetail};
  const source=fs.readFileSync(require.resolve('./viewer.js'),'utf8')
    .replace('window.SetViewer={create}','window.SetViewer={cableParts}');
  vm.runInNewContext(source,{window,document:{currentScript:{src:'https://example.test/viewer.js'}},URL,Image:class{}});
  for(const heights of [[[1],[]],[[2,2],[]],[[],[0,3,3,3]]]){
    const m=frame(1,{heights});
    const expected=Array.from(window.SetViewer.cableParts(m).holes,h=>{
      const p=m.panels.find(p=>p.id===h.panelId);
      const [x,y,z]=h.center;
      const [u,v]=h.axis===0?[y-p.y,z-p.z]:[x-p.x,y-p.y];
      return [p.id,(h.sign>0?'+':'-')+'XYZ'[h.axis],u,v,h.radius*2,h.depth];
    });
    const actual=sockets(parts.build(m)).map(f=>[f.slot,f.face,f.u,f.v,f.diameter,f.depth]);
    assert.deepEqual(actual.sort(),expected.sort());
  }
});
