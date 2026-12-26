import { Button } from "../primitives";

export type TrailItem = { readonly key: string; readonly name: string };

export function Trail({
  items,
  onGoTo,
}: {
  readonly items: readonly TrailItem[];
  readonly onGoTo: (depth: number) => void;
}) {
  return (
    <nav aria-label="Group path" data-part="trail">
      <ol>
        <li>
          <Button onClick={() => onGoTo(0)}>Graph</Button>
        </li>
        {items.map(({ key, name }, index) => (
          <li key={key}>
            {index === items.length - 1 ? (
              <span aria-current="location" data-part="trail-current">
                {name}
              </span>
            ) : (
              <Button onClick={() => onGoTo(index + 1)}>{name}</Button>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
