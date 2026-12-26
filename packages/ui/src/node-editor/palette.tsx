import {
  type GroupId,
  NODE_CATALOG,
  type NodeCategory,
  type NodeType,
} from "@oleh-wallpapers/engine";
import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./layout.module.css";

export type NodeChoice = { readonly type: NodeType; readonly group?: GroupId };

export type PaletteGroupEntry = { readonly id: GroupId; readonly name: string };

type PaletteItem = { readonly key: string; readonly label: string; readonly choice: NodeChoice };

const CATEGORIES: readonly { readonly id: NodeCategory; readonly label: string }[] = [
  { id: "source", label: "Sources" },
  { id: "math", label: "Math" },
  { id: "color", label: "Color" },
  { id: "char", label: "Character" },
  { id: "layer", label: "Layers" },
  { id: "motion", label: "Motion" },
  { id: "group", label: "Groups" },
];

const HIDDEN: ReadonlySet<NodeType> = new Set([
  "output",
  "scene",
  "group",
  "groupInput",
  "groupOutput",
]);

type Group = { readonly id: NodeCategory; readonly label: string; readonly items: PaletteItem[] };

function catalogItems(graphVersion: 1 | 2): (PaletteItem & { category: NodeCategory })[] {
  return Object.values(NODE_CATALOG)
    .filter((spec) => !HIDDEN.has(spec.type) && spec.graphVersion <= graphVersion)
    .map((spec) => ({
      key: spec.type,
      label: spec.label,
      category: spec.category,
      choice: { type: spec.type },
    }));
}

export function paletteGroups(
  query: string,
  graphVersion: 1 | 2 = 1,
  usable: readonly PaletteGroupEntry[] = [],
): readonly Group[] {
  const needle = query.trim().toLowerCase();
  const available = [
    ...catalogItems(graphVersion),
    ...usable.map((entry) => ({
      key: `group:${entry.id}`,
      label: `${entry.name} (group)`,
      category: "group" as const,
      choice: { type: "group" as const, group: entry.id },
    })),
  ].filter(
    (item) =>
      needle === "" ||
      item.label.toLowerCase().includes(needle) ||
      item.choice.type.toLowerCase().includes(needle),
  );
  return CATEGORIES.map((category) => ({
    ...category,
    items: available.filter((item) => item.category === category.id),
  })).filter((group) => group.items.length > 0);
}

const KEEP_SCROLL = { preventScroll: true };

export type PaletteProps = {
  readonly graphVersion: 1 | 2;
  readonly groups: readonly PaletteGroupEntry[];
  readonly onAdd: (choice: NodeChoice) => void;
  readonly onClose: () => void;
};

export function Palette({ graphVersion, groups: usable, onAdd, onClose }: PaletteProps) {
  const id = useId();
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => search.current?.focus(KEEP_SCROLL), []);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const groups = useMemo(
    () => paletteGroups(query, graphVersion, usable),
    [query, graphVersion, usable],
  );
  const flat = groups.flatMap((group) => group.items);
  const current = flat[Math.min(active, flat.length - 1)];
  const optionId = (key: string) => `${id}-option-${key}`;
  const activeType = current?.key;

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
      onAdd(current.choice);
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
        aria-activedescendant={current ? optionId(current.key) : undefined}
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
            {group.items.map((item) => (
              <div
                key={item.key}
                tabIndex={-1}
                id={optionId(item.key)}
                role="option"
                aria-selected={item.key === current?.key}
                data-part="palette-option"
                data-active={item.key === current?.key || undefined}
                onMouseMove={() => {
                  followActive.current = false;
                  setActive(flat.indexOf(item));
                }}
                onMouseDown={(event) => {
                  event.preventDefault();
                  onAdd(item.choice);
                }}
              >
                {item.label}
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
