export const ViewerMode = {
  PREVIEW: 'preview',
  DEBUG: 'debug'
};

export const ViewerRoute = {
  EMPTY: 'empty',
  SCENE_PREVIEW: 'scene-preview',
  STL_PREVIEW: 'stl-preview'
};

export function parseViewerQuery(search = '') {
  const params = new URLSearchParams(search);
  return {
    payloadKey: params.get('payloadKey')?.trim() || '',
    stl: params.get('stl')?.trim() || ''
  };
}

export function isPreviewMode(mode) {
  return mode === ViewerMode.PREVIEW;
}

export function getViewerRoute(parsedQuery) {
  if (parsedQuery.stl) {
    return ViewerRoute.STL_PREVIEW;
  }

  if (parsedQuery.payloadKey) {
    return ViewerRoute.SCENE_PREVIEW;
  }

  return ViewerRoute.EMPTY;
}

export function buildStlPreviewUrlFromUploadId(stlId, currentHref = window.location.href) {
  const previewUrl = new URL('../', currentHref);
  previewUrl.search = '';
  previewUrl.hash = '';
  previewUrl.searchParams.set('stl', stlId);
  return previewUrl.toString();
}
