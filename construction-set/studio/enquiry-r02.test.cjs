const test=require('node:test');
const assert=require('node:assert/strict');
require('../../model.js');
require('../../kit.js');
require('../pricing.js');
const {build}=require('./model.js');
require('./detail.js');
require('./kit.js');
require('./enquiry.js');

function summary(cfg) {
  const model=build(cfg);
  return SetEnquiry.designSummary(model,cfg,SetKit.estimate(model));
}

test('bedside guide already includes the provisional B01 allowance',()=>{
  const result=summary({heights:[[1],[]],thickness:18,frontFinish:'ember',backs:['0:0:0'],
    bays:{'0:0:0':{front:'door',shelves:1,shelfOffset:-32}}});
  assert.equal(result.price,'£867 before delivery');
  assert.match(result.fittings,/B01 · 4 rear angles.*includes a provisional £8 per back/);
  assert.doesNotMatch(result.fittings,/C04|D01/);
  assert.equal(result.shelves,'Front · 32 mm below centre (A1)');
});

test('quote identifies adjustable heights by bay and distinguishes the drawer cover',()=>{
  const result=summary({heights:[[1,1,1],[]],thickness:18,backs:['0:0:0','0:1:0','0:2:0'],
    bays:{'0:0:0':{front:'door',shelves:1},'0:1:0':{shelves:1,shelfOffset:32},'0:2:0':{front:'drawer'}}});
  assert.match(result.items,/1 lift-off drawer cover · 2 shelves/);
  assert.equal(result.shelves,'Front · centred (A1) / Front · 32 mm above centre (B1)');
  assert.match(result.fittings,/B01 · 12 rear angles.*D01/);
  assert.doesNotMatch(result.fittings,/C04/);
});

test('brace enquiry retains installed depth and price exclusion',()=>{
  const result=summary({heights:[[2,2],[]],thickness:18,brace:'C04'});
  assert.match(result.size,/414 mm .*18 mm rear pads/);
  assert.match(result.price,/excludes C04/);
  assert.match(result.fittings,/C04/);
  assert.doesNotMatch(result.fittings,/B01|D01/);
  assert.equal(result.shelves,'');
});

test('custom thickness and legacy shelves omit inapplicable prototype notes',()=>{
  const result=summary({heights:[[1],[1]],thickness:24,backs:['0:0:0'],
    bays:{'0:0:0':{front:'door',shelves:1},'1:0:0':{front:'drawer'}}});
  assert.equal(result.fittings,'');
  assert.equal(result.shelves,'');
  assert.match(result.items,/1 shelf/);
  assert.doesNotMatch(result.items,/adjustable/);
});
