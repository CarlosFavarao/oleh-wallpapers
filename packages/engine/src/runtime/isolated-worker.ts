import workerUrl from "./worker?worker&url";

export type IsolatedWorker = { worker: Worker; revokeUrl(): void };

export function createIsolatedWorker(): IsolatedWorker {
  const url = JSON.stringify(new URL(workerUrl, location.href).href);
  const bootstrap = `import(${url}).catch((error) => setTimeout(() => { throw error; }));`;
  const bootstrapUrl = URL.createObjectURL(new Blob([bootstrap], { type: "text/javascript" }));
  const worker = new Worker(bootstrapUrl, { type: "module" });
  return { worker, revokeUrl: () => URL.revokeObjectURL(bootstrapUrl) };
}
