import { type Manifest, parseManifest } from "@oleh-wallpapers/engine";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import plasma from "../../wallpapers/src/plasma/manifest.json";
import rain from "../../wallpapers/src/rain/manifest.json";
import { defaultParamInputs, type ParamInputs, ParamsPanel } from "../src/params-panel";
import { defaultTheme, ThemeProvider } from "../src/theme";

function paramsOf(json: unknown): Manifest["params"] {
  const result = parseManifest(json);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value.params;
}

const INVENTED = {
  apiVersion: 1,
  id: "invented",
  name: "Invented",
  version: "1.0.0",
  author: "Specimen",
  params: {
    long: {
      type: "number",
      label: "Abcdefghij Abcdefghij Abcdefghij 12345",
      min: 0,
      max: 1,
      default: 0.5,
    },
    wide: {
      type: "number",
      label: "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
      min: 0,
      max: 1,
      default: 0.5,
    },
    drift: {
      type: "number",
      label: "Horizontal drift of the whole field",
      description:
        "How far the field slides sideways each second, in cells. Large values blur the motion.",
      min: -5,
      max: 5,
      default: 0.5,
    },
    glow: {
      type: "boolean",
      label: "Glow",
      description: "Adds a soft halo around bright cells.",
      default: true,
    },
    tint: {
      type: "color",
      label: "Tint",
      restart: true,
      description: "Base color of the field.",
      default: "#f2a",
    },
    mode: {
      type: "select",
      label: "Mode",
      restart: true,
      options: ["calm", "stormy", "chaotic", "glacial"],
      default: "calm",
    },
  },
};

const CASES = [
  { title: "Plasma", params: paramsOf(plasma) },
  { title: "Rain", params: paramsOf(rain) },
  { title: "Invented, all four types", params: paramsOf(INVENTED) },
  { title: "No params", params: paramsOf({ ...INVENTED, params: {} }) },
];

function Case({ title, params }: { title: string; params: Manifest["params"] }) {
  const [values, setValues] = useState<ParamInputs>(() => defaultParamInputs(params));

  return (
    <section
      style={{
        boxSizing: "border-box",
        width: 480,
        background: "var(--color-surface)",
        padding: "var(--space-4)",
      }}
    >
      <h2
        style={{
          font: "var(--text-xs) var(--font-body)",
          textTransform: "uppercase",
          color: "var(--color-text-muted)",
        }}
      >
        {title}
      </h2>
      <ParamsPanel
        params={params}
        values={values}
        onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
        onReset={() => setValues(defaultParamInputs(params))}
      />
      <pre style={{ font: "var(--text-code) var(--font-mono)", color: "var(--color-text-muted)" }}>
        {JSON.stringify(values, null, 2)}
      </pre>
    </section>
  );
}

function ParamsPanelSpecimen() {
  return (
    <main
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "var(--space-6)",
        padding: "var(--space-6)",
      }}
    >
      {CASES.map((item) => (
        <Case key={item.title} {...item} />
      ))}
    </main>
  );
}

const container = document.getElementById("root");
if (!container) throw new Error("missing #root");

createRoot(container).render(
  <StrictMode>
    <ThemeProvider theme={defaultTheme}>
      <ParamsPanelSpecimen />
    </ThemeProvider>
  </StrictMode>,
);
