import type { Manifest } from "@oleh-wallpapers/engine";
import type { editor, languages } from "monaco-editor/editor/editor.api.js";
import { apiLibs, paramsLib } from "./extra-libs";
import { createLibRegistry, type LibRegistry } from "./lib-registry";
import type { MonacoRuntime } from "./load-monaco";
import { fromTypedOffset, toTypedOffset, typedSource } from "./typed-source";

export type WallpaperTypes = {
  setManifest(manifest: Manifest | null): void;
  dispose(): void;
};

type MessageChain = { messageText: string; next?: MessageChain[] };
type TsDiagnostic = {
  start?: number | undefined;
  length?: number | undefined;
  messageText: string | MessageChain;
  category: number;
};
type CompletionEntry = { name: string; kind: string; sortText: string };

const DIAGNOSTICS_DELAY_MS = 200;
const TYPES_OWNER = "wallpaper-types";
const TS_ERROR_CATEGORY = 1;

let shadowCounter = 0;
let sharedRegistry: LibRegistry | undefined;

function libRegistry(runtime: MonacoRuntime): LibRegistry {
  sharedRegistry ??= createLibRegistry(runtime.javascriptDefaults, {
    [paramsLib(null).filePath]: paramsLib(null).content,
  });
  return sharedRegistry;
}

function flattenMessage(message: string | MessageChain): string {
  if (typeof message === "string") return message;
  const rest = (message.next ?? []).map(flattenMessage);
  return [message.messageText, ...rest].join("\n");
}

function completionKind(kinds: typeof languages.CompletionItemKind, tsKind: string) {
  switch (tsKind) {
    case "method":
    case "construct":
      return kinds.Method;
    case "function":
    case "local function":
      return kinds.Function;
    case "property":
    case "getter":
    case "setter":
      return kinds.Property;
    case "var":
    case "let":
    case "const":
    case "local var":
    case "parameter":
      return kinds.Variable;
    case "keyword":
      return kinds.Keyword;
    case "class":
      return kinds.Class;
    case "interface":
    case "type":
      return kinds.Interface;
    case "enum":
      return kinds.Enum;
    case "module":
      return kinds.Module;
    default:
      return kinds.Text;
  }
}

export function attachWallpaperTypes(
  runtime: MonacoRuntime,
  model: editor.ITextModel,
  apiTypes: string,
  manifest: Manifest | null,
): WallpaperTypes {
  const { monaco, getJavaScriptWorker, WALLPAPER_JS } = runtime;
  shadowCounter += 1;
  const shadowUri = monaco.Uri.parse(`file:///oleh/typed-${shadowCounter}.js`);
  const shadowName = shadowUri.toString();
  let typed = typedSource(model.getValue());
  const shadow = monaco.editor.createModel(typed.source, "javascript", shadowUri);
  const registry = libRegistry(runtime);
  const owner = Symbol("wallpaper-types");
  const sharedLibs = apiLibs(apiTypes);
  const paramsPath = paramsLib(null).filePath;
  const acquireParams = (next: Manifest | null) =>
    registry.acquire(owner, {
      filePath: paramsPath,
      content: next ? paramsLib(next).content : null,
    });
  for (const lib of sharedLibs) registry.acquire(owner, lib);
  acquireParams(manifest);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let lastCompletionOffset = 0;

  const workerForShadow = async () => (await getJavaScriptWorker())(shadowUri);

  async function refreshMarkers() {
    const version = model.getVersionId();
    const worker = await workerForShadow();
    const [syntax, semantic] = await Promise.all([
      worker.getSyntacticDiagnostics(shadowName),
      worker.getSemanticDiagnostics(shadowName),
    ]);
    if (disposed || model.getVersionId() !== version) return;
    const markers: editor.IMarkerData[] = [...syntax, ...semantic]
      .filter((diagnostic: TsDiagnostic) => diagnostic.start !== undefined)
      .map((diagnostic: TsDiagnostic) => {
        const start = fromTypedOffset(typed.insertions, diagnostic.start ?? 0);
        const end = fromTypedOffset(
          typed.insertions,
          (diagnostic.start ?? 0) + (diagnostic.length ?? 0),
        );
        const from = model.getPositionAt(start);
        const to = model.getPositionAt(Math.max(start + 1, end));
        return {
          severity:
            diagnostic.category === TS_ERROR_CATEGORY
              ? monaco.MarkerSeverity.Error
              : monaco.MarkerSeverity.Warning,
          message: flattenMessage(diagnostic.messageText),
          startLineNumber: from.lineNumber,
          startColumn: from.column,
          endLineNumber: to.lineNumber,
          endColumn: to.column,
        };
      });
    monaco.editor.setModelMarkers(model, TYPES_OWNER, markers);
  }

  function scheduleMarkers() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      refreshMarkers().catch(() => undefined);
    }, DIAGNOSTICS_DELAY_MS);
  }

  const contentListener = model.onDidChangeContent(() => {
    typed = typedSource(model.getValue());
    shadow.setValue(typed.source);
    scheduleMarkers();
  });

  const completions = monaco.languages.registerCompletionItemProvider(WALLPAPER_JS, {
    triggerCharacters: ["."],
    async provideCompletionItems(target, position) {
      if (target !== model) return undefined;
      const offset = toTypedOffset(typed.insertions, model.getOffsetAt(position));
      lastCompletionOffset = offset;
      const worker = await workerForShadow();
      const info = await worker.getCompletionsAtPosition(shadowName, offset);
      if (!info) return { suggestions: [] };
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      const entries: CompletionEntry[] = info.entries;
      return {
        suggestions: entries.map((entry) => ({
          label: entry.name,
          kind: completionKind(monaco.languages.CompletionItemKind, entry.kind),
          insertText: entry.name,
          sortText: entry.sortText,
          range,
        })),
      };
    },
    async resolveCompletionItem(item) {
      const label = typeof item.label === "string" ? item.label : item.label.label;
      const worker = await workerForShadow();
      const details = await worker.getCompletionEntryDetails(
        shadowName,
        lastCompletionOffset,
        label,
      );
      if (!details) return item;
      const join = (parts: { text: string }[] | undefined) =>
        (parts ?? []).map((part) => part.text).join("");
      return {
        ...item,
        detail: join(details.displayParts),
        documentation: join(details.documentation),
      };
    },
  });

  scheduleMarkers();

  return {
    setManifest(next) {
      acquireParams(next);
      scheduleMarkers();
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      completions.dispose();
      contentListener.dispose();
      monaco.editor.setModelMarkers(model, TYPES_OWNER, []);
      shadow.dispose();
      for (const lib of sharedLibs) registry.release(owner, lib.filePath);
      registry.release(owner, paramsPath);
    },
  };
}
