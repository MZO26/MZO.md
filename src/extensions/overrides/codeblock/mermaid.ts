import { openLightbox } from "@/extensions/editor-handler/lightbox";
import { resolveTheme } from "@/settings/setting-actions";
import {
  BASE_MERMAID_CONFIG,
  DEBOUNCE_MS,
  MERMAID_DOMPURIFY_CONFIG,
  THEME_MAP,
} from "@/utils/constants";
import { debounce, rendererLogger, withLatestGuard } from "@/utils/helpers";
import { type APP_ICONS, renderIcons } from "@/utils/icons";
import type { Theme } from "@shared/schemas/store-schema";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { type Node } from "@tiptap/pm/model";
import DOMPurify from "dompurify";

/* eslint-disable @typescript-eslint/consistent-type-imports */

type Mermaid = typeof import("mermaid").default;

type ResolvedAppTheme = Exclude<Theme, "system">;

interface MermaidState {
  modulePromise: Promise<Mermaid> | undefined;
  activeTheme: ResolvedAppTheme | undefined;
  observer: MutationObserver | undefined;
  themeListeners: Set<() => void>;
  docSearchActive: boolean;
}

export const MermaidState: MermaidState = {
  modulePromise: undefined,
  activeTheme: undefined,
  observer: undefined,
  themeListeners: new Set<() => void>(),
  docSearchActive: false,
};

export interface NodeViewState {
  currentNode: Node;
  isEditing: boolean;
  currentIcon: keyof typeof APP_ICONS | undefined;
  lastRenderedCode: string | undefined;
  lastRenderedTheme: ResolvedAppTheme | undefined;
}

export const readMermaidThemeVariables = (theme: ResolvedAppTheme) => {
  const styles = getComputedStyle(document.documentElement);
  const cssVar = (name: string) => styles.getPropertyValue(name).trim();
  const isDark = theme.startsWith("dark");

  return {
    darkMode: isDark,
    background: cssVar("--bg-editor"),
    primaryColor: cssVar("--bg-button"),
    primaryTextColor: cssVar("--text-main"),
    primaryBorderColor: cssVar("--border-color"),
    secondaryColor: cssVar("--bg-sidebar-section"),
    secondaryTextColor: cssVar("--text-main"),
    secondaryBorderColor: cssVar("--border-color"),
    tertiaryColor: isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(0, 0, 0, 0.04)",
    tertiaryTextColor: cssVar("--text-main"),
    tertiaryBorderColor: cssVar("--border-subtle"),
    lineColor: cssVar("--text-muted"),
    textColor: cssVar("--text-main"),
    mainBkg: cssVar("--bg-button"),
    nodeBorder: cssVar("--border-color"),
    clusterBkg: isDark ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.03)",
    clusterBorder: cssVar("--border-subtle"),
    edgeLabelBackground: cssVar("--bg-editor"),
    noteBkgColor: cssVar("--bg-sidebar-section"),
    noteTextColor: cssVar("--text-main"),
    noteBorderColor: cssVar("--border-color"),
    fontFamily: "inherit",
  };
};

function subscribeTheme(cb: () => void) {
  MermaidState.themeListeners.add(cb);
  if (!MermaidState.observer) {
    MermaidState.observer = new MutationObserver(() => {
      MermaidState.themeListeners.forEach((fn) => fn());
    });
    MermaidState.observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
  }
  return () => {
    MermaidState.themeListeners.delete(cb);
    if (MermaidState.themeListeners.size === 0) {
      MermaidState.observer?.disconnect();
      MermaidState.observer = undefined;
    }
  };
}

const VALID_THEMES = Object.keys(THEME_MAP).filter((t) => t !== "system");

const isValidTheme = (raw: unknown): raw is ResolvedAppTheme =>
  typeof raw === "string" && VALID_THEMES.includes(raw);

export function getTheme() {
  const raw = document.documentElement.dataset["theme"];
  const resolved = !raw || raw === "system" ? resolveTheme("system") : raw;
  return isValidTheme(resolved) ? resolved : undefined;
}

export async function getMermaid(): Promise<Mermaid> {
  if (!MermaidState.modulePromise) {
    MermaidState.modulePromise = import("mermaid")
      .then((m) => m.default)
      .catch((error: unknown) => {
        MermaidState.modulePromise = undefined;
        rendererLogger.appError("[getMermaid]: Failed to lazy load mermaid", error);
        throw error;
      });
  }
  const mermaid = await MermaidState.modulePromise;
  const resolved = getTheme();
  // "system" is always resolved
  // in "data-theme". Acts purely as defensive check
  if (resolved && MermaidState.activeTheme !== resolved) {
    rendererLogger.devLog("[getMermaid]: Re-Initialising mermaid with new theme");
    mermaid.initialize({
      ...BASE_MERMAID_CONFIG,
      themeVariables: readMermaidThemeVariables(resolved),
      htmlLabels: false,
    });
    MermaidState.activeTheme = resolved;
  }
  return mermaid;
}

export const isMermaidBlock = (node: Node) =>
  !!node.type.spec.code && node.attrs["language"] === "mermaid";

export const MermaidBlock = CodeBlockLowlight.extend({
  addNodeView() {
    return ({ editor, node, getPos }) => {
      const createInitialNodeViewState = (): NodeViewState => ({
        currentNode: node,
        isEditing: node.textContent.trim() === "",
        currentIcon: undefined,
        lastRenderedCode: undefined,
        lastRenderedTheme: undefined,
      });
      const nvState = createInitialNodeViewState();
      const dom = document.createElement("div");
      dom.className = "mermaid-block";
      const preview = document.createElement("div");
      preview.className = "mermaid-block-preview";
      preview.contentEditable = "false";
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "mermaid-block-toggle";
      toggleBtn.contentEditable = "false";
      const pre = document.createElement("pre");
      pre.className = "mermaid-block-code";
      const contentDOM = document.createElement("code");
      pre.append(contentDOM);
      dom.append(preview, pre, toggleBtn);
      const previewClickHandler = () => {
        if (nvState.isEditing) return;
        const svg = preview.querySelector<SVGElement>("svg");
        if (!svg) return;
        const clone = svg.cloneNode(true);
        if (!(clone instanceof SVGElement)) return;
        clone.style.maxWidth = "none";
        void openLightbox(clone).catch(rendererLogger.appError);
      };
      toggleBtn.addEventListener("click", previewClickHandler);
      const refreshPreview = () => {
        if (isMermaidBlock(nvState.currentNode) && !nvState.isEditing) showPreview();
      };
      const unsubscribeTheme = subscribeTheme(refreshPreview);
      const resetView = () => {
        preview.innerHTML = "";
        guardedRender.invalidate();
        debouncedShowPreview.cancel();
        preview.classList.remove("is-loading");
        nvState.lastRenderedCode = undefined;
        nvState.lastRenderedTheme = undefined;
      };
      const setHidden = (el: HTMLElement, hidden: boolean) => {
        if (el.hidden !== hidden) el.hidden = hidden;
      };
      const syncEditingWithSelection = () => {
        const pos = getPos();
        if (typeof pos !== "number") return;
        const { from, to } = editor.state.selection;
        const end = pos + nvState.currentNode.nodeSize;
        const isInside = editor.isFocused && from >= pos && to <= end;
        if (nvState.isEditing !== isInside) {
          nvState.isEditing = isInside;
          updateVisibility();
          if (isInside) {
            guardedRender.invalidate();
            debouncedShowPreview.cancel();
            preview.classList.remove("is-loading");
          } else {
            showPreview();
          }
        }
      };
      editor.on("selectionUpdate", syncEditingWithSelection);
      editor.on("focus", syncEditingWithSelection);
      editor.on("blur", syncEditingWithSelection);
      const selectionHandler = () => {
        const pos = getPos();
        if (typeof pos !== "number") return;
        const editorWrapper = editor.view.dom.parentElement;
        if (!editorWrapper) return;
        editor.view.dom.focus({ preventScroll: true });
        editor.commands.setTextSelection(pos + 1);
        requestAnimationFrame(() => {
          const wrapperRect = editorWrapper.getBoundingClientRect();
          const domRect = dom.getBoundingClientRect();
          const isOutOfView = domRect.top < wrapperRect.top || domRect.bottom > wrapperRect.bottom;
          if (!isOutOfView) return;
          const topOffset = Math.max(16, (wrapperRect.height - domRect.height) / 2);
          editorWrapper.scrollTop += domRect.top - wrapperRect.top - topOffset;
        });
      };
      preview.addEventListener("mousedown", selectionHandler);
      const updateVisibility = () => {
        const { currentNode, isEditing } = nvState;
        const isMermaid = isMermaidBlock(currentNode);
        const hasCode = currentNode.textContent.trim() !== "";
        const showCode = !isMermaid || isEditing || !hasCode || MermaidState.docSearchActive;
        dom.classList.toggle("is-mermaid", isMermaid);
        setHidden(pre, !showCode);
        setHidden(preview, showCode);
        setHidden(toggleBtn, showCode);
        if (isMermaid) {
          Object.assign(toggleBtn, {
            disabled: !hasCode,
            title: "Maximize",
          });
          updateIcon("Maximize2");
        }
      };
      const updateIcon = (icon: keyof typeof APP_ICONS) => {
        if (nvState.currentIcon === icon) return;
        nvState.currentIcon = icon;
        const placeholder = document.createElement("i");
        placeholder.setAttribute("data-lucide", icon);
        toggleBtn.replaceChildren(placeholder);
        renderIcons(toggleBtn);
      };
      const showPreview = () => {
        debouncedShowPreview.cancel();
        const code = nvState.currentNode.textContent.trim();
        if (!isMermaidBlock(nvState.currentNode) || !code) {
          resetView();
          return;
        }
        const resolved = getTheme();
        if (
          code === nvState.lastRenderedCode &&
          resolved === nvState.lastRenderedTheme &&
          preview.querySelector<SVGElement>("svg")
        ) {
          rendererLogger.devLog("[Mermaid-Block]: Prevented unnecessary re-render");
          return;
        }
        void guardedRender(code).catch(rendererLogger.appError);
      };
      const debouncedShowPreview = debounce(showPreview, DEBOUNCE_MS.normal);
      const guardedRender = withLatestGuard(async (isStale, code: string) => {
        const id = `mermaid-${crypto.randomUUID()}`;
        preview.classList.add("is-loading");
        try {
          const mermaid = await getMermaid();
          if (isStale()) return;
          const { svg } = await mermaid.render(id, code);
          if (isStale()) return;
          const sanitized = DOMPurify.sanitize(svg, MERMAID_DOMPURIFY_CONFIG);
          preview.innerHTML = sanitized;
          toggleBtn.disabled = false;
          nvState.lastRenderedCode = code;
          nvState.lastRenderedTheme = getTheme();
        } catch (error) {
          document.getElementById(`d${id}`)?.remove();
          document.getElementById(id)?.remove();
          if (isStale()) return;
          toggleBtn.disabled = true;
          nvState.lastRenderedCode = undefined;
          nvState.lastRenderedTheme = undefined;
          const errEl = document.createElement("span");
          errEl.className = "mermaid-block-error";
          errEl.textContent = "Invalid Syntax";
          preview.replaceChildren(errEl);
          rendererLogger.appError(
            "[guardedRender (Mermaid-Extension)]: Failed to render svg",
            error,
          );
        } finally {
          if (!isStale()) preview.classList.remove("is-loading");
        }
      });
      syncEditingWithSelection();
      updateVisibility();
      if (!nvState.isEditing) {
        showPreview();
      }
      return {
        dom,
        contentDOM,
        update(updated) {
          if (updated.type !== nvState.currentNode.type) {
            return false;
          }
          nvState.currentNode = updated;
          updateVisibility();
          if (!isMermaidBlock(updated)) {
            resetView();
            return true;
          }
          if (!nvState.isEditing) {
            debouncedShowPreview();
          }
          return true;
        },
        ignoreMutation(mutation) {
          if (mutation.type === "selection") return false;
          return !contentDOM.contains(mutation.target);
        },
        stopEvent(event) {
          if (!(event.target instanceof globalThis.Node)) return false;
          if (toggleBtn.contains(event.target)) return true;
          if (preview.contains(event.target)) return true;
          return false;
        },
        destroy() {
          editor.off("selectionUpdate", syncEditingWithSelection);
          editor.off("focus", syncEditingWithSelection);
          editor.off("blur", syncEditingWithSelection);
          guardedRender.invalidate();
          debouncedShowPreview.cancel();
          preview.classList.remove("is-loading");
          toggleBtn.removeEventListener("click", previewClickHandler);
          preview.removeEventListener("click", selectionHandler);
          unsubscribeTheme();
        },
      };
    };
  },
});
