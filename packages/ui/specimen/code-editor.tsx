import { type Manifest, parseManifest } from "@oleh-wallpapers/engine";
import { StrictMode, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import plasmaCode from "../../wallpapers/src/plasma/main.js?raw";
import plasmaManifest from "../../wallpapers/src/plasma/manifest.json?raw";
import { CodeEditor, ManifestEditor } from "../src/code-editor";
import { Button } from "../src/primitives";
import { defaultTheme, ThemeProvider } from "../src/theme";
import styles from "./code-editor.module.css";

function parsePlasma(): Manifest {
  const result = parseManifest(JSON.parse(plasmaManifest));
  if (!result.ok) throw new Error("the plasma manifest is invalid");
  return result.value;
}

function Specimen() {
  const manifest = useMemo(parsePlasma, []);
  const [code, setCode] = useState(plasmaCode);
  const [manifestText, setManifestText] = useState(plasmaManifest);
  const [parsedManifest, setParsedManifest] = useState<Manifest | null>(manifest);
  const [markers, setMarkers] = useState<{ line: number; message: string }[]>([]);
  const [second, setSecond] = useState(false);
  const [reveal, setReveal] = useState<{ line: number; nonce: number } | undefined>(undefined);

  return (
    <main className={styles.page}>
      <div className={styles.actions}>
        <Button onClick={() => setMarkers([{ line: 3, message: "Runtime error on this line" }])}>
          Mark line 3
        </Button>
        <Button onClick={() => setMarkers([])}>Clear markers</Button>
        <Button onClick={() => setReveal({ line: 3, nonce: (reveal?.nonce ?? 0) + 1 })}>
          Reveal line 3
        </Button>
        <Button onClick={() => setSecond(!second)}>Toggle second editor</Button>
        <Button onClick={() => setCode("export function main(cell, ctx) {\n  return ctx.\n}\n")}>
          Replace text
        </Button>
      </div>
      <div className={styles.columns}>
        <div className={styles.column}>
          <div className={styles.editor}>
            <CodeEditor
              label="Wallpaper code"
              value={code}
              onChange={setCode}
              manifest={parsedManifest}
              markers={markers}
              revealLine={reveal}
            />
          </div>
        </div>
        <div className={styles.column}>
          {second ? (
            <div className={styles.editor}>
              <CodeEditor
                label="Second editor"
                value={"export function main(cell, ctx) {\n  return ctx.\n}\n"}
                onChange={() => undefined}
                manifest={null}
                markers={[]}
              />
            </div>
          ) : null}
          <div className={styles.editor}>
            <ManifestEditor
              label="Wallpaper manifest"
              value={manifestText}
              onChange={(text, parsed) => {
                setManifestText(text);
                if (parsed.ok) setParsedManifest(parsed.value);
              }}
            />
          </div>
        </div>
      </div>
    </main>
  );
}

const container = document.getElementById("root");
if (!container) throw new Error("missing #root");

createRoot(container).render(
  <StrictMode>
    <ThemeProvider theme={defaultTheme}>
      <Specimen />
    </ThemeProvider>
  </StrictMode>,
);
