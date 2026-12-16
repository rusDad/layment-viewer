import assert from 'node:assert/strict';
import { buildStlPreviewUrlFromUploadId, getViewerRoute, parseViewerQuery, ViewerRoute } from '../public/routing.js';

assert.equal(getViewerRoute(parseViewerQuery('')), ViewerRoute.EMPTY);
assert.equal(getViewerRoute(parseViewerQuery('?payloadKey=abc')), ViewerRoute.SCENE_PREVIEW);
assert.equal(getViewerRoute(parseViewerQuery('?stl=model-1')), ViewerRoute.STL_PREVIEW);
assert.equal(getViewerRoute(parseViewerQuery('?payloadKey=abc&stl=model-1')), ViewerRoute.STL_PREVIEW);
assert.equal(getViewerRoute(parseViewerQuery('?payloadKey=%20%20')), ViewerRoute.EMPTY);

// debug has no effect on routing.
assert.equal(getViewerRoute(parseViewerQuery('?debug=1')), ViewerRoute.EMPTY);
assert.equal(getViewerRoute(parseViewerQuery('?debug=1&payloadKey=abc')), ViewerRoute.SCENE_PREVIEW);
assert.equal(getViewerRoute(parseViewerQuery('?debug=1&stl=model-1')), ViewerRoute.STL_PREVIEW);
assert.equal(getViewerRoute(parseViewerQuery('?debug=yes&payloadKey=abc&stl=model-1')), ViewerRoute.STL_PREVIEW);
assert.equal('debug' in parseViewerQuery('?debug=1'), false);

assert.equal(
  buildStlPreviewUrlFromUploadId('abc123', 'https://example.com/svg3d/stl/'),
  'https://example.com/svg3d/?stl=abc123'
);
assert.equal(
  buildStlPreviewUrlFromUploadId('abc123', 'https://example.com/arbitrary/prefix/stl/?x=1#hash'),
  'https://example.com/arbitrary/prefix/?stl=abc123'
);
