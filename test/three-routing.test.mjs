import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { once } from 'node:events';

const require = createRequire(import.meta.url);
const { app } = require('../server.js');
const pkg = require('../package.json');
const lock = require('../package-lock.json');
assert.equal(pkg.dependencies.three, '0.185.0');
assert.equal(lock.packages['node_modules/three'].version, pkg.dependencies.three);
const server = app.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const imports = {
    three: '/svg3d/vendor/three/build/three.module.js',
    'three/addons/': '/svg3d/vendor/three/examples/jsm/'
  };
  for (const page of ['/', '/svg3d/', '/nc/', '/svg3d/nc/', '/stl/', '/svg3d/stl/']) {
    const response = await fetch(base + page);
    assert.equal(response.status, 200, page);
    const html = await response.text();
    const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
    assert.deepEqual(map.imports, imports, page);
  }
  for (const route of [imports.three, '/svg3d/vendor/three/build/three.core.js',
    ...['controls/OrbitControls.js', 'loaders/STLLoader.js', 'utils/BufferGeometryUtils.js'].map(name => imports['three/addons/'] + name)]) {
    const response = await fetch(base + route);
    assert.equal(response.status, 200, route);
    assert.match(response.headers.get('content-type'), /javascript/, route);
    assert.ok((await response.text()).length > 100, route);
  }
  assert.equal((await fetch(base + '/svg3d/vendor/three/package.json')).status, 404);
} finally {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
console.log('Local Three.js routing tests passed');
