type ToastType = "info" | "success" | "error";

type ToastOptions = {
  type?: ToastType;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
};

const MAX_TOASTS = 3;

const DEFAULT_DURATION: Record<ToastType, number> = {
  info: 2500,
  success: 2500,
  error: 4500,
};

const state: { root: HTMLElement | null } = { root: null };

function dismiss(toast: HTMLElement) {
  toast.classList.add("is-closing");
}

function onAnimationEnd(e: AnimationEvent) {
  const toast = e.target as HTMLElement | null;
  if (!toast || !toast.matches(".toast")) return;
  if (e.animationName === "toast-timer") dismiss(toast);
  else if (e.animationName === "toast-out") toast.remove();
}

function getRoot() {
  if (state.root?.isConnected) return state.root;
  const root = document.createElement("div");
  root.className = "toast-container";
  root.addEventListener("animationend", onAnimationEnd);
  document.body.appendChild(root);
  state.root = root;
  return root;
}

export function showToast(message: string, options: ToastOptions = {}): () => void {
  const type = options.type ?? "info";
  const duration = options.duration ?? DEFAULT_DURATION[type];
  const root = getRoot();
  const open = Array.from(root.querySelectorAll<HTMLElement>(".toast:not(.is-closing)"));
  while (open.length >= MAX_TOASTS) {
    const oldest = open.shift();
    if (oldest) dismiss(oldest);
  }
  const toast = document.createElement("div");
  toast.className = `toast toast--${type}`;
  toast.style.setProperty("--toast-duration", `${duration}ms`);
  if (type === "error") toast.setAttribute("role", "alert");
  const text = document.createElement("span");
  text.className = "toast-message";
  text.textContent = message;
  toast.appendChild(text);
  const { action } = options;
  if (action) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toast-action";
    btn.textContent = action.label;
    btn.addEventListener("click", () => {
      dismiss(toast);
      action.onClick();
    });
    toast.appendChild(btn);
  }
  root.appendChild(toast);
  return () => dismiss(toast);
}
