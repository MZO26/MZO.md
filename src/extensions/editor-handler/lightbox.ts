import { rendererLogger, showDialog, waitForAnimations } from "@/utils/helpers";
import { useDialog } from "@/utils/registry";

interface ZoomState {
  scale: number;
  x: number;
  y: number;
}

const MAX_SCALE = 8;
const ZOOM_STEP = 1.1;
const PAN_SLACK = 0.25;

function applyZoom(stage: HTMLElement, zoom: ZoomState) {
  const slackX = stage.offsetWidth * PAN_SLACK;
  const slackY = stage.offsetHeight * PAN_SLACK;
  zoom.x = Math.min(slackX, Math.max(stage.offsetWidth * (1 - zoom.scale) - slackX, zoom.x));
  zoom.y = Math.min(slackY, Math.max(stage.offsetHeight * (1 - zoom.scale) - slackY, zoom.y));
  stage.style.transform = `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`;
}

function createZoomViewport(content: Element) {
  const viewport = document.createElement("div");
  viewport.className = "lightbox-viewport";
  const stage = document.createElement("div");
  stage.className = "lightbox-stage";
  stage.append(content);
  viewport.append(stage);
  const zoom: ZoomState = { scale: 1, x: 0, y: 0 };
  const wheelHandler = (event: WheelEvent) => {
    event.preventDefault();
    const factor = event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
    const scale = Math.min(MAX_SCALE, Math.max(1, zoom.scale * factor));
    const ratio = scale / zoom.scale;
    const rect = stage.getBoundingClientRect();
    zoom.x += (event.clientX - rect.left) * (1 - ratio);
    zoom.y += (event.clientY - rect.top) * (1 - ratio);
    zoom.scale = scale;
    applyZoom(stage, zoom);
  };
  const pointerMoveHandler = (event: PointerEvent) => {
    if (event.buttons === 0) return;
    zoom.x += event.movementX;
    zoom.y += event.movementY;
    applyZoom(stage, zoom);
  };
  const resetHandler = () => {
    Object.assign(zoom, { scale: 1, x: 0, y: 0 });
    applyZoom(stage, zoom);
  };
  viewport.addEventListener("wheel", wheelHandler, { passive: false });
  viewport.addEventListener("pointermove", pointerMoveHandler);
  viewport.addEventListener("dblclick", resetHandler);
  const unsubscribe = () => {
    viewport.removeEventListener("wheel", wheelHandler);
    viewport.removeEventListener("pointermove", pointerMoveHandler);
    viewport.removeEventListener("dblclick", resetHandler);
  };
  return { element: viewport, unsubscribe };
}

async function openLightbox(content: Element) {
  const { lightboxDialog, lightboxContent } = useDialog("lightboxDialog", "lightboxContent");
  if (lightboxDialog.open) return;
  const closeClickHandler = (event: MouseEvent) => {
    if (event.target === lightboxDialog) lightboxDialog.close();
  };
  const { element, unsubscribe } = createZoomViewport(content);
  lightboxContent.replaceChildren(element);
  lightboxDialog.addEventListener("click", closeClickHandler);
  try {
    await showDialog(lightboxDialog);
  } finally {
    unsubscribe();
    lightboxDialog.removeEventListener("click", closeClickHandler);
    void waitForAnimations(lightboxDialog)
      .then(() => {
        if (!lightboxDialog.open) {
          lightboxContent.replaceChildren();
        }
      })
      .catch(rendererLogger.appError);
  }
}

export { openLightbox };
