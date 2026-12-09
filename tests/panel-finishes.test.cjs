const test = require('node:test');
const assert = require('node:assert/strict');
require('../model.js');

const { build, decode, directions, encode, faceFinish, finishSpec, normalise } = globalThis.Plybox;

test('both broad faces take the sheet finish and all four cut edges expose the core', () => {
  const model = build({ front: 'closed', finish: 'ember', bodyFinish: 'ember' });
  for (const piece of model.pieces.filter(part => part.panel)) {
    const axis = piece.sx === 18 ? 'x' : piece.sy === 18 ? 'y' : 'z';
    for (const side of directions) {
      assert.equal(faceFinish(piece, side), side[0] === axis ? 'ember' : 'edge', piece.panel + ' ' + side);
    }
    assert.deepEqual(finishSpec(piece).stock, ['ember']);
  }
});

test('old designs retain painted veneer and discard colour on cut edges', () => {
  const saved = normalise({
    frontFacing: 'ember',
    surfaces: {
      '0.0.0.top': { yp: 'blue', zp: 'ember' },
      '0.0.0.left': { xn: 'chalk', yn: 'ochre' },
      '0.0.0.back': { zn: 'grey', yp: 'ember' }
    }
  });
  assert.deepEqual(saved.surfaces, {
    '0.0.0.top': { yp: 'blue' }, '0.0.0.left': { xn: 'chalk' }, '0.0.0.back': { zn: 'grey' }
  });
  assert.deepEqual(decode(encode(saved)), saved);
  const panel = id => build(saved).pieces.find(piece => piece.panel === id);
  assert.equal(faceFinish(panel('top'), 'yn'), 'birch');
  assert.equal(faceFinish(panel('top'), 'zp'), 'edge');
  assert.equal(faceFinish(panel('back'), 'zp'), 'ember');
  assert.equal(faceFinish(panel('back'), 'zn'), 'grey');
});

test('a single face override belongs to one sheet in one module', () => {
  const model = build({
    nx: 2, bodyFinish: 'forest', surfaces: { '1.0.0.shelf1-1': { yn: 'birch' } }
  });
  const shelves = model.modulesList.map(mod => mod.kit.pieces.find(piece => piece.panel === 'shelf1-1'));
  assert.deepEqual(shelves.map(piece => faceFinish(piece, 'yp')), ['forest', 'forest']);
  assert.deepEqual(shelves.map(piece => faceFinish(piece, 'yn')), ['forest', 'birch']);
  assert.deepEqual(finishSpec(shelves[1]).stock, ['birch', 'forest']);
});
