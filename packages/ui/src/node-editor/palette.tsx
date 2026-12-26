import {
  NODE_CATALOG,
  type NodeCategory,
  type NodeSpec,
  type NodeType,
} from "@oleh-wallpapers/engine";
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./layout.module.css";

const CATEGORIES: readonly { readonly id: NodeCategory; readonly label: string }[] = [
  { id: "source", label: "Sources" },
  { id: "math", label: "Math" },
  { id: "color", label: "Color" },
  { id: "char", label: "Character" },
  { id: "layer", label: "Layers" },
  { id: "motion", label: "Motion" },
];

const HIDDEN: ReadonlySet<NodeType> = new Set([
  "output",
  "scene",
  "group",
  "groupInput",
  "groupOutput",
]);

type Group = { readonly id: NodeCategory; readonly label: string; readonly specs: NodeSpec[] };

export function paletteGroups(query: string, graphVersion: 1 | 2 = 1): readonly Group[] {
  const needle = query.trim().toLowerCase();
  const available = Object.values(NODE_CATALOG).filter(
    (spec) =>
      !HIDDEN.has(spec.type) &&
      spec.graphVersion <= graphVersion &&
      (needle === "" ||
        spec.label.toLowerCase().includes(needle) ||
        spec.type.toLowerCase().includes(needle)),
  );
  return CATEGORIES.map((category) => ({
    ...category,
    specs: available.filter((spec) => spec.category === category.id),
  })).filter((group) => group.specs.length > 0);
}

const KEEP_SCROLL = { preventScroll: true };

export type PaletteProps = {
  readonly graphVersion: 1 | 2;
  readonly onAdd: (type: NodeType) => void;
  readonly onClose: () => void;
};

export function Palette({ graphVersion, onAdd, onClose }: PaletteProps) {
  const id = useId();
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => search.current?.focus(KEEP_SCROLL), []);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const groups = useMemo(() => paletteGroups(query, graphVersion), [query, graphVersion]);
  const flat = groups.flatMap((group) => group.specs);
  const current = flat[Math.min(active, flat.length - 1)];
  const optionId = (type: NodeType) => `${id}-option-${type}`;
  const activeType = current?.type;

  const followActive = useRef(false);

  useEffect(() => {
    if (!activeType || !followActive.current) return;
    followActive.current = false;
    const option = document.getElementById(`${id}-option-${activeType}`);
    if (!option) return;
    option.scrollIntoView({ block: "nearest" });
    const heading = option.previousElementSibling;
    const list = option.closest('[role="listbox"]');
    if (
      heading instanceof HTMLElement &&
      heading.tagName === "LEGEND" &&
      list &&
      heading.getBoundingClientRect().top < list.getBoundingClientRect().top
    ) {
      heading.scrollIntoView({ block: "nearest" });
    }
  }, [id, activeType]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (flat.length === 0) return;
      followActive.current = true;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (Math.min(index, flat.length - 1) + step + flat.length) % flat.length);
    } else if (event.key === "Enter" && current) {
      event.preventDefault();
      onAdd(current.type);
    }
  };

  return (
    <div data-part="palette" role="dialog" aria-label="Add node">
      <input
        ref={search}
        type="text"
        role="combobox"
        aria-label="Search nodes"
        aria-expanded="true"
        aria-controls={`${id}-list`}
        aria-activedescendant={current ? optionId(current.type) : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        placeholder="Search nodes…"
        data-part="palette-search"
        value={query}
        onChange={(event) => {
          setQuery(event.currentTarget.value);
          followActive.current = true;
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      <div id={`${id}-list`} role="listbox" aria-label="Nodes" data-part="palette-list">
        {groups.map((group) => (
          <fieldset key={group.id} data-part="palette-section">
            <legend data-part="palette-group">{group.label}</legend>
            {group.specs.map((spec) => (
              <div
                key={spec.type}
                tabIndex={-1}
                id={optionId(spec.type)}
                role="option"
                aria-selected={spec.type === current?.type}
                data-part="palette-option"
                data-active={spec.type === current?.type || undefined}
                onMouseMove={() => {
                  followActive.current = false;
                  setActive(flat.indexOf(spec));
                }}
                onMouseDown={(event) => {
                  event.preventDefault();
                  onAdd(spec.type);
                }}
              >
                {spec.label}
              </div>
            ))}
          </fieldset>
        ))}
        {flat.length === 0 ? <p data-part="palette-empty">No node matches “{query}”.</p> : null}
      </div>
      <div className={styles.live} role="status">
        {flat.length === 1 ? "1 node" : `${flat.length} nodes`}
      </div>
    </div>
  );
}
