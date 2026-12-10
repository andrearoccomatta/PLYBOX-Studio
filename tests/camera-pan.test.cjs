const test = require('node:test');
const assert = require('node:assert/strict');
require('../model.js');
require('../renderer.js');
require('../scene.js');

test('panned face picking follows the rendered door at each viewport size', () => {
  const model = Plybox.build({});
  const door = model.pieces.find(piece => piece.panel === 'front0');
  const surface = [door.x, door.y, door.z + door.sz/2];
  const camera = {yaw: .2, pitch: .12, zoom: 1.5};
  for (const [width,height] of [[1000,600],[350,300]]) {
    const original = PlyView.frame(model, width, height, camera);
    const shifted = PlyView.frame(model, width, height, {...camera, panX: .30, panY: -.15});
    const [x,y] = shifted.project(surface), [oldX,oldY] = original.project(surface);
    assert.ok(Math.abs(x-oldX-width*.30) < 1e-6 && Math.abs(y-oldY+height*.15) < 1e-6);
    assert.deepEqual(shifted.eye, original.eye);
    assert.equal(shifted.scale, original.scale);
    const hit = StudioScene.pick(model, shifted, width, height, x, y, true);
    assert.equal(hit.part.panel, door.panel);
    assert.equal(hit.face, 'zp');
  }
});
