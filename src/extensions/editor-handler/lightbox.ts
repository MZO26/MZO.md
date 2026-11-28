import { rendererLogger, showDialog, waitForAnimations } from "@/utils/helpers";
import { useDialog } from "@/utils/registry";

async function openLightbox(content: Element): Promise<void> {
  const { lightboxDialog, lightboxContent } = useDialog("lightboxDialog", "lightboxContent");
  if (lightboxDialog.open) return;
  const closeClickHandler = (event: MouseEvent) => {
    if (event.target === lightboxDialog) lightboxDialog.close();
  };
  lightboxContent.replaceChildren(content);
  lightboxDialog.addEventListener("click", closeClickHandler);
  try {
    await showDialog(lightboxDialog);
  } finally {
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
