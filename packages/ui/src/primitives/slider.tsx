import { type CSSProperties, useId } from "react";
import styles from "./slider.module.css";

type FillStyle = CSSProperties & { "--fill": string };

export type SliderProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  describedBy?: string | undefined;
  format?: (value: number) => string;
};

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  disabled,
  describedBy,
  format = String,
}: SliderProps) {
  const id = useId();
  const fill = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const style: FillStyle = { "--fill": `${fill}%` };

  return (
    <div data-part="slider" className={styles.slider}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-describedby={describedBy}
        aria-valuetext={format(value)}
        style={style}
        className={styles.input}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
      <output htmlFor={id} className={styles.value}>
        {format(value)}
      </output>
    </div>
  );
}
