const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {build} = require('./model.js');
const {frameStations} = require('./detail.js');
require('../../fabrication.js');
const window={SetDetail:require('./detail.js'),PlyFabrication:globalThis.PlyFabrication};
const source=fs.readFileSync(require.resolve('./viewer.js'),'utf8')
  .replace('window.SetViewer={create}','window.SetViewer={makeState,hitItem,selectedPart,software,projection}');
vm.runInNewContext(source,{window,document:{currentScript:{src:'https://example.test/viewer.js'}},URL,Image:class{}});
const {makeState,hitItem,selectedPart,software,projection}=window.SetViewer;

test('C04 hardware follows both orientations, frame dimensions and the parts list',()=>{
  for(const [heights,feet] of [[[[1],[]],false], [[[],[2,2]],true], [[[0,2,2,2,2],[]],true], [[[4,4,4,4],[]],true]]){
    const model=build({heights,feet,brace:'C04'});
    const {brace,size,fittings}=model;
    const state=makeState(model,{},new Map());
    const all=name=>state.hardware.filter(p=>p.component.name===name);
    assert.equal(all('C04 folded corner').length,fittings.braceBrackets);
    assert.equal(all('C04 fixing screw').length,fittings.braceScrews);
    assert.equal(all('C04 adjustable eye').length,fittings.bracePivots);
    assert.equal(all('C04 wall stop').length,fittings.bracePads);
    assert.equal(all('Capped C04 insert').length,fittings.braceInserts-8);
    assert.equal(state.high[1]-state.low[1],brace.installedDepth);
    const rear=brace.run?-1:1,datum=brace.run?0:size.d;
    for(const part of state.hardware.filter(p=>p.component.id.startsWith('C04|'))){
      const outer=(part.shift[1]-datum)*rear+part.bounds[1]/2;
      if(part.component.name==='C04 wall stop')assert.equal(outer,brace.rearAllowance);
      else if(part.component.name==='C04 folded corner')assert.equal(outer,-brace.plateInset);
      else assert.ok(outer<brace.rearAllowance);
    }
    const spacers=all('C04 spacer');
    assert.deepEqual(Array.from(spacers,p=>p.bounds[1]).sort((a,b)=>a-b),[6.5,6.5,11,11]);
    for(const spacer of spacers) {
      assert.ok(spacer.component.description.startsWith(spacer.bounds[1]+' mm trial collar'));
    }
    const cables=all('C04 cable');
    assert.equal(cables.length,fittings.braceCables);
    const ray=[size.w/2,datum+rear*100,(size.h+model.feetHeight)/2];
    const depths=Array.from(cables,c=>100-hitItem(c,ray,[0,-rear,0])-brace.cableDiameter/2).sort((a,b)=>a-b);
    for(const [i,depth] of depths.entries())assert.ok(Math.abs(depth-brace.wireCentres[i])<1e-6);
    assert.ok(selectedPart(state,cables[0].component.id).description.includes(brace.eyeSpan.toFixed(1)));
  }
});

test('C04 stays together when exploded and is absent from unrelated joint views',()=>{
  const model=build({heights:[[2,2],[]],brace:'C04'}),cache=new Map();
  const opened=makeState(model,{explode:1},cache,null,true);
  const eyes=opened.hardware.filter(p=>p.component.name==='C04 adjustable eye');
  const cables=opened.hardware.filter(p=>p.component.name==='C04 cable');
  assert.ok(opened.focus);
  for(const cable of cables)assert.equal(eyes.filter(p=>Math.abs(p.shift[1]-cable.shift[1])<1e-5).length,2);
  const joint=makeState(model,{},cache,frameStations(model)[0]);
  const plain=makeState(build({heights:[[2,2],[]]}),{},new Map());
  for(const state of [joint,plain])assert.ok(!state.hardware.some(p=>p.component.id.startsWith('C04|')));
});

test('the canvas renderer paints the folded red bracket in the close-up',()=>{
  const model=build({heights:[[2,2],[]],brace:'C04'});
  const state=makeState(model,{},new Map(),null,true);
  const setup=projection(state,{zoom:1,panX:0,panY:0,az:Math.PI+.55,el:.32},300,240);
  let pixels;
  const ctx=new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:image=>{pixels=image.data;}},{get:(t,key)=>t[key]||(()=>{})});
  software({getContext:()=>ctx},()=>{}).paint(state,setup);
  let oxide=0;
  for(let i=0;i<pixels.length;i+=4)if(pixels[i]>80 && pixels[i]>pixels[i+1]*2)oxide++;
  assert.ok(oxide>300);
});
