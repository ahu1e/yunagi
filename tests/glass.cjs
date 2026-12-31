// Exercise the real resize callback. The fake canvas returns raw RGBA before PNG encoding.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const path = require('node:path');
const sizes = [[620,64,32],[432,850,28],[360,280,24],[256,240,20],[1200,820,38],
  [42,42,21],[340,55,18],[19,41,9.5],[561,561,0],[2,2,1],[37,37,18.5]];
let resize, startup, data, encodes = 0;
const noop = () => {};
const element = () => ({ classList: { add: noop }, append: noop, getAttribute: noop,
  style: { setProperty: noop }, setAttribute(key, value) { if (key === 'href') this.map = value; } });
const targets = sizes.map(([, , radius]) => ({ ...element(), radius }));
targets.push({ ...element(), radius: sizes[0][2] });
const entries = targets.map((target, i) => {
  const [inlineSize, blockSize] = sizes[i % sizes.length];
  return { target, borderBoxSize: [{ inlineSize, blockSize }] };
});
const images = [];
const canvas = {
  getContext: () => ({
    createImageData: (width,height) => ({ width,height,data:new Uint8ClampedArray(width*height*4) }),
    putImageData: image => { data = image.data; }
  }),
  toDataURL() { encodes++; return data; }
};
const body = { append: noop, classList: { contains: () => true } };
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../liquid-glass.js'), 'utf8');
const env = {
  navigator: { userAgent: 'Chrome/114' }, CSS: { supports: () => true },
  matchMedia: () => ({ addEventListener: noop }), getComputedStyle: t => ({borderTopLeftRadius:t.radius}),
  document: { body, createElement: () => canvas, getElementById: noop, querySelectorAll: () => targets,
    createElementNS(_, tag) { const node = element(); if (tag === 'feImage') images.push(node); return node; } },
  ResizeObserver: class { constructor(fn) { resize = fn; } observe() {} },
  MutationObserver: class { constructor(fn) { this.fn = fn; } observe(el) { if (el === body) startup = this.fn; } disconnect() {} }
};
vm.runInNewContext(source, env);
startup();
resize(entries);
const hash = crypto.createHash('sha256');
for (const image of images) hash.update(image.map);
const digest = hash.digest('hex');
assert.equal(digest, 'e242cfcf2628b2a66867f626288a69e9214073db0f2a46015819df67cb0304ef', 'RGBA must match beb7904');
assert.equal(encodes, sizes.length, 'share identical maps within a resize batch');
resize(entries);
assert.equal(encodes, sizes.length, 'unchanged geometry needs no work');
console.log('PASS: glass pixel equivalence, shared geometry and unchanged resize');
