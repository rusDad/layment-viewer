import { ViewerBase, disposeMaterial } from './core/ViewerBase.js';
import { createViewerScene } from './core/SceneFactory.js';
import { PreviewSceneViewer } from './svg3d/PreviewSceneViewer.js';
import { StlViewer } from './stl/StlViewer.js';
import { ViewerMode, ViewerRoute, buildStlPreviewUrlFromUploadId, getViewerRoute, isPreviewMode, parseViewerQuery } from './routing.js';

const root = document.getElementById('canvas-root');
const previewStateEl = document.getElementById('preview-state');

const query = parseViewerQuery(window.location.search);
const viewerMode = ViewerMode.PREVIEW;
const viewerRoute = getViewerRoute(query);

if (viewerRoute === ViewerRoute.EMPTY) showEmptyPage();
else startPreview();

function showEmptyPage() {
  document.getElementById('viewer-layout')?.remove();
  const emptyPage = document.getElementById('empty-page');
  if (emptyPage) emptyPage.hidden = false;
}

function startPreview() {
  document.body.classList.add(`viewer-mode-${viewerMode}`);
  setPreviewState('Готовим 3D предпросмотр...');

  const threeContext = createViewerScene(root, viewerMode, isPreviewMode);
  const viewerBase = new ViewerBase({ root, viewerMode, isPreviewMode, ...threeContext });
  const { scene } = threeContext;
  const state = { modelGroup: null };

  const clearCurrentModel = () => {
    if (!state.modelGroup) return;
    scene.remove(state.modelGroup);
    state.modelGroup.traverse((obj) => {
      if (obj.isMesh || obj.isLine || obj.isLineSegments) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach(disposeMaterial);
        else if (obj.material) disposeMaterial(obj.material);
      }
    });
    state.modelGroup = null;
  };

  const sharedContext = {
    state,
    ...threeContext,
    viewerMode,
    isPreviewMode,
    setLoadingState,
    setErrorState,
    setSuccessState,
    buildPreviewUrl,
    payloadKey: query.payloadKey,
    stlId: query.stl,
    disposeMaterial,
    fitCamera: viewerBase.fitCamera,
    clearNcPreview: () => {},
    clearCurrentModel
  };

  const activeViewer = viewerRoute === ViewerRoute.STL_PREVIEW
    ? new StlViewer(sharedContext)
    : new PreviewSceneViewer(sharedContext);

  viewerBase.init();
  activeViewer.init();

  window.addEventListener('pagehide', () => {
    activeViewer.dispose();
    viewerBase.dispose();
  }, { once: true });
}

function setPreviewState(message) {
  if (!previewStateEl) return;
  if (!message) {
    previewStateEl.textContent = '';
    previewStateEl.classList.remove('is-visible');
    return;
  }
  previewStateEl.textContent = message;
  previewStateEl.classList.add('is-visible');
}

function setLoadingState(message = 'Готовим 3D предпросмотр...') {
  setPreviewState(message);
}

function setErrorState(message) {
  setPreviewState(message);
}

function setSuccessState(_metaText) {
  setPreviewState('');
}

function buildPreviewUrl(_relativeUrl) {
  return buildStlPreviewUrlFromUploadId(query.stl, window.location.href);
}
