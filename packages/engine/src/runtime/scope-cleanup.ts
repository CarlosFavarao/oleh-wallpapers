export const FORBIDDEN_GLOBALS = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "WebSocketStream",
  "WebTransport",
  "EventSource",
  "importScripts",
  "indexedDB",
  "caches",
  "BroadcastChannel",
  "Worker",
  "SharedWorker",
  "RTCPeerConnection",
  "Notification",
  "webkitRequestFileSystem",
  "webkitRequestFileSystemSync",
  "webkitResolveLocalFileSystemURL",
  "webkitResolveLocalFileSystemSyncURL",
  "postMessage",
  "close",
  "navigator",
  "FontFace",
  "fonts",
] as const;

function removeOwn(holder: object, name: string) {
  if (!Object.hasOwn(holder, name)) return;
  if (Reflect.deleteProperty(holder, name)) return;
  try {
    Object.defineProperty(holder, name, { value: undefined });
  } catch {
    return;
  }
}

function removeFromChain(scope: object, name: string) {
  for (
    let holder: object | null = scope;
    holder !== null;
    holder = Reflect.getPrototypeOf(holder)
  ) {
    removeOwn(holder, name);
  }
}

export function stripForbiddenGlobals(scope: object): string[] {
  const visible: string[] = [];
  for (const name of FORBIDDEN_GLOBALS) {
    removeFromChain(scope, name);
    if (Reflect.get(scope, name) !== undefined) visible.push(name);
  }
  return visible;
}
