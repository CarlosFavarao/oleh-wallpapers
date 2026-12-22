import { useEffect, useRef, useState } from "react";
import {
  Button,
  Callout,
  ChipGroup,
  ColorField,
  Slider,
  Switch,
  Tabs,
  TextField,
} from "../src/primitives";
import { COLOR_TOKENS, type Hex, useTheme } from "../src/theme";
import styles from "./specimen.module.css";

const TEXT_SIZES = [
  ["--text-xs", "11px"],
  ["--text-sm", "13px"],
  ["--text-md", "14px"],
  ["--text-code", "12.5px"],
  ["--text-lg", "20px"],
  ["--text-xl", "22px"],
  ["--text-display", "46px"],
] as const;

const STYLES = [
  { value: "dots", label: "Dots" },
  { value: "bars", label: "Bars" },
  { value: "waves", label: "Waves" },
] as const;

type StyleId = (typeof STYLES)[number]["value"];
type TabId = "code" | "manifest";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{title}</h2>
      {children}
    </section>
  );
}

function Controls({ disabled }: { disabled: boolean }) {
  const [speed, setSpeed] = useState(4);
  const [mirror, setMirror] = useState(true);
  const [tint, setTint] = useState<Hex>("#ff5a36");
  const [style, setStyle] = useState<StyleId>("dots");
  const [name, setName] = useState("Rain");

  return (
    <div className={styles.controls}>
      <Slider
        label="Speed"
        value={speed}
        min={0}
        max={10}
        step={0.5}
        disabled={disabled}
        onChange={setSpeed}
      />
      <Switch label="Mirror" checked={mirror} disabled={disabled} onChange={setMirror} />
      <ColorField label="Tint" value={tint} disabled={disabled} onChange={setTint} />
      <ChipGroup
        label="Style"
        options={STYLES}
        value={style}
        disabled={disabled}
        onChange={setStyle}
      />
      <TextField label="Name" value={name} disabled={disabled} onChange={setName} />
    </div>
  );
}

function FocusedButton() {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return <Button ref={ref}>Focused</Button>;
}

export function Specimen() {
  const theme = useTheme();
  const [tab, setTab] = useState<TabId>("code");

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{theme.label}</h1>

      <Section title="Colors">
        <ul className={styles.swatches}>
          {COLOR_TOKENS.map((token) => (
            <li key={token} className={styles.swatch}>
              <span
                className={styles.chip}
                style={{ background: `var(--color-${token})` }}
                aria-hidden="true"
              />
              <code>{token}</code>
              <code className={styles.hex}>{theme.colors[token]}</code>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Fonts">
        <p className={styles.display}>Instrument Serif, the name of the work</p>
        <p className={styles.body}>Hanken Grotesk, the interface</p>
        <p className={styles.mono}>Fragment Mono, code and numbers 0123456789</p>
      </Section>

      <Section title="Type scale">
        {TEXT_SIZES.map(([variable, size]) => (
          <p key={variable} className={styles.scaleRow} style={{ fontSize: `var(${variable})` }}>
            <code className={styles.scaleName}>
              {variable} {size}
            </code>
            Quiet rain over the gallery
          </p>
        ))}
      </Section>

      <Section title="Buttons">
        <div className={styles.row}>
          <Button>Default</Button>
          <Button variant="primary">Primary</Button>
          <Button disabled>Disabled</Button>
          <Button variant="primary" disabled>
            Primary disabled
          </Button>
          <FocusedButton />
        </div>
      </Section>

      <Section title="Tabs">
        <Tabs
          label="Editor"
          value={tab}
          onChange={setTab}
          items={[
            { value: "code", label: "Code", panel: <p>Code panel</p> },
            { value: "manifest", label: "Manifest", panel: <p>Manifest panel</p> },
          ]}
        />
      </Section>

      <div className={styles.columns}>
        <Section title="Controls">
          <Controls disabled={false} />
        </Section>
        <Section title="Controls, disabled">
          <Controls disabled />
        </Section>
      </div>

      <Section title="Callout">
        <Callout
          tone="danger"
          title="SyntaxError"
          message="Unexpected token '}' in main.js"
          action={{ label: "Go to line 12", onClick: () => undefined }}
        />
      </Section>
    </main>
  );
}
