import type { Sprite } from "@oleh-wallpapers/engine";
import { SpriteThumbnail } from "../sprites/sprite-thumbnail";
import { SelectField } from "./value-fields";

export type SpriteFieldProps = {
  readonly label: string;
  readonly value: string;
  readonly sprites: readonly Sprite[];
  readonly onChange: (name: string | undefined) => void;
};

export function SpriteField({ label, value, sprites, onChange }: SpriteFieldProps) {
  if (sprites.length === 0) {
    return (
      <div data-part="sprite-field" data-empty="">
        <span data-part="sprite-field-label">{label}</span>
        <p data-part="sprite-empty">No sprites yet. Import one in the Sprites tab.</p>
      </div>
    );
  }
  const known = sprites.find((sprite) => sprite.name === value);
  const options = [{ value: "", label: "Choose a sprite" }].concat(
    sprites.map((sprite) => ({ value: sprite.name, label: sprite.name })),
  );
  if (value !== "" && !known) {
    options.push({ value, label: `${value} (not in the package)` });
  }
  return (
    <div data-part="sprite-field">
      <SelectField
        label={label}
        value={value}
        options={options}
        onChange={(name) => onChange(name === "" ? undefined : name)}
      />
      {known ? <SpriteThumbnail sprite={known} label={`Preview of ${known.name}`} /> : null}
    </div>
  );
}
