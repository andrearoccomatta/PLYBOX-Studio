const assert=require('node:assert/strict');
const test=require('node:test');
require('../../kit.js');
require('./cutting.js');
const {build}=require('./model.js');
const blank={length:396,width:396,thickness:18,finish:'birch',id:'U'};
const trial=Array.from({length:17},(_,i)=>({...blank,id:'T'+i,length:i<3?774:i<13?396:200}));
const near=(a,b)=>Math.abs(a-b)<1e-7;

// Replay each saw stroke on the remaining blocks. Each stroke must traverse
// exactly one current block. Compare both finished panels and all offcuts.
function replay(s,kerf){
  const t=s.trim;
  const blocks=[[t,t,s.length-2*t,s.width-2*t]];
  assert.equal(s.sawCuts,s.operations.length);
  assert.equal(s.operations.filter(o=>o.type==='trim').length,t?4:0);
  for(const {type,x,y,x2,y2} of s.operations.slice(t?4:0)){
    const rip=type==='rip';
    const i=blocks.findIndex(([a,b,w,h])=>rip?
      near(a,x)&&near(a+w,x2)&&b<y&&y<b+h:
      near(b,y)&&near(b+h,y2)&&a<x&&x<a+w);
    assert(i>=0);
    const [[a,b,w,h]]=blocks.splice(i,1);
    blocks.push([a,b,rip?w:x-a,rip?y-b:h]);
    const tail=rip?[a,y+kerf,w,b+h-y-kerf]:[x+kerf,b,a+w-x-kerf,h];
    if(Math.min(...tail.slice(2))>1e-7)blocks.push(tail);
  }
  for(const p of [...s.cuts,...s.free]){
    const rect=[p.x,p.y,p.w??p.width,p.h??p.height];
    const i=blocks.findIndex(r=>r.every((v,j)=>near(v,rect[j])));
    assert(i>=0);
    blocks.splice(i,1);
  }
  assert.equal(blocks.length,0);
}
function check(parts,options){
  const result=PBCut.plan(parts,options);
  const {sheets,kerf,copies}=result;
  const pending=new Map();
  for(const p of parts)for(let i=1;i<=copies;i++)pending.set(p.id+'/'+i,p);
  for(const s of sheets){
    replay(s,kerf);
    for(const [i,c] of s.cuts.entries()){
      const k=c.id+'/'+c.copy,p=pending.get(k);
      assert(p);pending.delete(k);
      assert.deepEqual([s.finish,s.thickness,c.width,c.height],[p.finish,p.thickness,p.length,p.width]);
      for(const d of s.cuts.slice(0,i))
        assert(c.x+c.width+kerf<=d.x+1e-7 || d.x+d.width+kerf<=c.x+1e-7 ||
          c.y+c.height+kerf<=d.y+1e-7 || d.y+d.height+kerf<=c.y+1e-7);
    }
  }
  assert.deepEqual(result.oversize,[]);
  assert.equal(pending.size,0);
  assert(near(result.grossM2,result.scrapM2+result.netM2+result.remnantM2));
  return result;
}
test('all 81 two-by-two height grids retain IDs, grain, separation and saw order',()=>{
  for(let n=0;n<81;n++){
    const [a,b,c,d]=[1,3,9,27].map(k=>Math.floor(n/k)%3);
    const m=build({heights:[[a,b],[c,d]],thickness:18});
    check(m.panels,{kerf:3.2});
  }
});
test('17-blank trial, pooled runs and wider kerf',()=>{
  const p=check(trial);
  assert.deepEqual([p.newSheets,p.grossPct,p.usablePct,p.longest],[1,94.21,96.57,774]);
  assert.deepEqual([p.trimCuts,p.rips,p.crosscuts],[4,3,17]);
  for(const copies of [10,50])assert.equal(check(trial,{copies}).newSheets,copies);
  assert.equal(check(trial,{kerf:6.35}).newSheets,2);
});
test('only matching squared remnants are used once and counted separately',()=>{
  const good={...blank,id:'R'};
  const p=check([blank],{copies:2,remnants:[{...good,id:'F',finish:'chalk'},good,{...good,id:'T',thickness:24}]});
  assert.deepEqual([p.newSheets,p.usedRemnants,p.trimCuts],[1,1,4]);
  assert.equal(p.sheets[0].remnantId,'R');
  assert.equal(p.sheets[0].operations.length,0);
  assert(p.remnantM2>0&&p.scrapM2>0);
  assert.throws(()=>PBCut.plan([blank],{remnants:[good,good]}),RangeError);
});
test('mixed gauges and finishes, custom stock, no rotation and bounds',()=>{
  const parts=[blank,{...blank,id:'A',thickness:12},{...blank,id:'B',finish:'chalk'}];
  assert.equal(check(parts,{length:900,width:500,trim:0}).newSheets,3);
  const p=PBCut.plan([{...blank,width:1201}]);
  assert.equal(p.oversize[0].id,'U');
  assert.equal(p.sheets.length,0);
  for(const options of [{kerf:-1},{trim:610},{copies:51},{copies:1.5},{width:NaN}])
    assert.throws(()=>PBCut.plan(parts,options),RangeError);
});
