const escapeStack: (() => void)[] = [];

export function pushEscapeHandler(onDismiss: () => void): () => void {
  const entry = () => onDismiss();
  escapeStack.push(entry);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && escapeStack[escapeStack.length - 1] === entry) {
      event.preventDefault();
      entry();
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => {
    const index = escapeStack.indexOf(entry);
    if (index >= 0) {
      escapeStack.splice(index, 1);
    }
    window.removeEventListener("keydown", onKeyDown);
  };
}

let openDialogCount = 0;
let openDrawerCount = 0;

function syncScrimAttribute() {
  if (typeof document === "undefined") {
    return;
  }
  if (openDialogCount > 0) {
    document.documentElement.dataset.scrim = "";
  } else if (openDrawerCount > 0) {
    document.documentElement.dataset.scrim = "drawer";
  } else {
    delete document.documentElement.dataset.scrim;
  }
}

export function acquireScrim(kind: "dialog" | "drawer"): () => void {
  if (kind === "drawer") {
    openDrawerCount += 1;
  } else {
    openDialogCount += 1;
  }
  syncScrimAttribute();
  let released = false;
  return () => {
    if (released) {
      return;
    }
    released = true;
    if (kind === "drawer") {
      openDrawerCount = Math.max(0, openDrawerCount - 1);
    } else {
      openDialogCount = Math.max(0, openDialogCount - 1);
    }
    syncScrimAttribute();
  };
}
