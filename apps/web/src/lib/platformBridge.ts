"use client";

interface CapacitorPluginCallMap {
  App?: {
    addListener: (
      eventName: "appUrlOpen",
      listener: (event: { url: string }) => void
    ) => Promise<{ remove: () => Promise<void> }>;
  };
  Filesystem?: {
    writeFile: (options: {
      path: string;
      data: string;
      directory: string;
      encoding?: string;
    }) => Promise<{ uri?: string }>;
    getUri: (options: {
      path: string;
      directory: string;
    }) => Promise<{ uri: string }>;
  };
  Share?: {
    share: (options: {
      title?: string;
      url?: string;
      dialogTitle?: string;
    }) => Promise<unknown>;
  };
  Haptics?: {
    impact: (options: { style: "LIGHT" | "MEDIUM" | "HEAVY" }) => Promise<void>;
    notification: (options: {
      type: "SUCCESS" | "WARNING" | "ERROR";
    }) => Promise<void>;
  };
  StatusBar?: {
    setStyle: (options: { style: "DARK" | "LIGHT" | "DEFAULT" }) => Promise<void>;
    setBackgroundColor?: (options: { color: string }) => Promise<void>;
  };
  SplashScreen?: {
    hide: () => Promise<void>;
  };
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: CapacitorPluginCallMap;
}

declare global {
  interface Window {
    Capacitor?: CapacitorGlobal;
  }
}

function getCapacitor(): CapacitorGlobal | undefined {
  if (typeof window === "undefined") return undefined;
  return window.Capacitor;
}

export function isNativeCapacitor(): boolean {
  const cap = getCapacitor();
  return Boolean(cap?.isNativePlatform?.());
}

export function isCapacitorIos(): boolean {
  const cap = getCapacitor();
  return Boolean(cap?.isNativePlatform?.() && cap.getPlatform?.() === "ios");
}

function isCancelError(err: unknown): boolean {
  if (!err) return false;
  const name = err instanceof Error ? err.name : "";
  const msg = err instanceof Error ? err.message : String(err);
  return name === "AbortError" || /cancel/i.test(msg);
}

function browserBlobDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveOrShareFile(
  filename: string,
  content: string,
  mimeType: string
): Promise<void> {
  const cap = getCapacitor();
  const fs = cap?.Plugins?.Filesystem;
  const share = cap?.Plugins?.Share;

  if (cap?.isNativePlatform?.() && fs && share) {
    try {
      await fs.writeFile({
        path: filename,
        data: content,
        directory: "CACHE",
        encoding: "utf8",
      });
      const { uri } = await fs.getUri({
        path: filename,
        directory: "CACHE",
      });
      await share.share({
        title: filename,
        url: uri,
        dialogTitle: filename,
      });
      return;
    } catch (err) {
      if (isCancelError(err)) return;
      // Fall back to standard download if share sheet genuinely fails
    }
  }

  browserBlobDownload(filename, content, mimeType);
}

export async function saveOrShareImage(
  filename: string,
  pngDataUrl: string
): Promise<"shared" | "downloaded"> {
  const cap = getCapacitor();
  const fs = cap?.Plugins?.Filesystem;
  const share = cap?.Plugins?.Share;

  if (cap?.isNativePlatform?.() && fs && share) {
    try {
      const commaIdx = pngDataUrl.indexOf(",");
      const base64 = commaIdx >= 0 ? pngDataUrl.slice(commaIdx + 1) : pngDataUrl;
      await fs.writeFile({
        path: filename,
        data: base64,
        directory: "CACHE",
      });
      const { uri } = await fs.getUri({
        path: filename,
        directory: "CACHE",
      });
      await share.share({
        title: filename,
        url: uri,
        dialogTitle: "Share Hand History",
      });
      return "shared";
    } catch (err) {
      if (isCancelError(err)) {
        throw err;
      }
      // Fall through to web download/share fallback
    }
  }

  if (typeof window !== "undefined") {
    try {
      const res = await fetch(pngDataUrl);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: "image/png" });
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] }) &&
        typeof navigator.share === "function"
      ) {
        await navigator.share({ files: [file], title: filename });
        return "shared";
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return "downloaded";
    } catch (err) {
      if (isCancelError(err)) {
        throw err;
      }
      // Fallback anchor download using data URL
    }
  }

  if (typeof document !== "undefined") {
    const a = document.createElement("a");
    a.href = pngDataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
  return "downloaded";
}

export function triggerHaptic(
  style: "light" | "medium" | "success" | "warning"
): void {
  const cap = getCapacitor();
  const haptics = cap?.Plugins?.Haptics;
  if (!cap?.isNativePlatform?.() || !haptics) return;

  if (style === "light" || style === "medium") {
    void haptics
      .impact({ style: style === "light" ? "LIGHT" : "MEDIUM" })
      .catch(() => {});
  } else {
    void haptics
      .notification({ type: style === "success" ? "SUCCESS" : "WARNING" })
      .catch(() => {});
  }
}

export function initIosShell(): void {
  const cap = getCapacitor();
  if (!cap?.isNativePlatform?.()) return;

  const statusBar = cap.Plugins?.StatusBar;
  if (statusBar) {
    void statusBar.setStyle({ style: "DARK" }).catch(() => {});
    void statusBar.setBackgroundColor?.({ color: "#0e1217" }).catch(() => {});
  }

  const splash = cap.Plugins?.SplashScreen;
  if (splash) {
    void splash.hide().catch(() => {});
  }
}

export function subscribeAuthDeepLink(
  onUrl: (url: string) => void
): () => void {
  const cap = getCapacitor();
  const app = cap?.Plugins?.App;
  if (!cap?.isNativePlatform?.() || !app?.addListener) {
    return () => {};
  }

  let disposed = false;
  let handle: { remove: () => Promise<void> } | null = null;

  void app
    .addListener("appUrlOpen", (event) => {
      if (event?.url) onUrl(event.url);
    })
    .then((sub) => {
      if (disposed) {
        void sub.remove().catch(() => {});
      } else {
        handle = sub;
      }
    })
    .catch(() => {});

  return () => {
    disposed = true;
    if (handle) {
      void handle.remove().catch(() => {});
      handle = null;
    }
  };
}
