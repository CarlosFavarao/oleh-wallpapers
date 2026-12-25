import { useId, useRef } from "react";
import { Button, ChipGroup, ColorField, Slider, Switch } from "../primitives";
import {
  defaultParamInputs,
  numberDecimals,
  type ParamEntries,
  type ParamInput,
  type ParamInputs,
  type ResolvedParam,
  resolveParams,
  snapToStep,
  stepOf,
} from "./param-inputs";
import { ParamRow } from "./param-row";
import styles from "./params-panel.module.css";

export type ParamsPanelProps = {
  params: ParamEntries;
  values: ParamInputs;
  onChange: (key: string, value: ParamInput) => void;
  onReset: () => void;
  disclosure?: { open: boolean; onOpenChange: (open: boolean) => void } | undefined;
};

type ControlProps = {
  param: ResolvedParam;
  onChange: (value: ParamInput) => void;
  describedBy: string | undefined;
};

function Control({ param, onChange, describedBy }: ControlProps) {
  switch (param.type) {
    case "number": {
      const { spec } = param;
      const decimals = numberDecimals(spec);
      return (
        <Slider
          label={spec.label}
          value={snapToStep(spec, param.value)}
          min={spec.min}
          max={spec.max}
          step={stepOf(spec)}
          describedBy={describedBy}
          format={(shown) => shown.toFixed(decimals)}
          onChange={(next) => onChange(snapToStep(spec, next))}
        />
      );
    }
    case "boolean":
      return (
        <Switch
          label={param.spec.label}
          checked={param.value}
          describedBy={describedBy}
          onChange={onChange}
        />
      );
    case "color":
      return (
        <ColorField
          label={param.spec.label}
          value={param.value}
          describedBy={describedBy}
          onChange={onChange}
        />
      );
    case "select":
      return (
        <ChipGroup
          label={param.spec.label}
          options={param.spec.options.map((option) => ({ value: option, label: option }))}
          value={param.value}
          describedBy={describedBy}
          onChange={onChange}
        />
      );
  }
}

export function ParamsPanel({ params, values, onChange, onReset, disclosure }: ParamsPanelProps) {
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const toggle = useRef<HTMLElement>(null);
  const resolved = resolveParams(params, values);
  const defaults = defaultParamInputs(params);
  const dirty = resolved.some(([key, param]) => param.value !== defaults[key]);

  const resetButton = (
    <Button
      disabled={!dirty}
      onClick={() => {
        (toggle.current ?? heading.current)?.focus();
        onReset();
      }}
    >
      Reset
    </Button>
  );

  const body =
    resolved.length === 0 ? (
      <p className={styles.empty}>This wallpaper has no parameters.</p>
    ) : (
      <div className={styles.list}>
        {resolved.map(([key, param]) => (
          <ParamRow key={key} description={param.spec.description} restart={param.spec.restart}>
            {(describedBy) => (
              <Control
                param={param}
                describedBy={describedBy}
                onChange={(next) => onChange(key, next)}
              />
            )}
          </ParamRow>
        ))}
      </div>
    );

  if (disclosure) {
    return (
      <section data-part="params-panel" aria-labelledby={titleId} className={styles.panel}>
        <details
          open={disclosure.open}
          onToggle={(event) => disclosure.onOpenChange(event.currentTarget.open)}
        >
          <summary ref={toggle} id={titleId} className={styles.summary}>
            Parameters
          </summary>
          <div className={styles.detailsBody}>
            <div className={styles.detailsActions}>{resetButton}</div>
            {body}
          </div>
        </details>
      </section>
    );
  }

  return (
    <section data-part="params-panel" aria-labelledby={titleId} className={styles.panel}>
      <header className={styles.header}>
        <h2 ref={heading} id={titleId} tabIndex={-1} className={styles.title}>
          Parameters
        </h2>
        {resetButton}
      </header>
      {body}
    </section>
  );
}
