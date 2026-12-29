import { NODE_CATALOG, SPRITE_NAME_PATTERN } from "./catalog";
import { CompileFailure } from "./compile-shared";
import {
  type Declaration,
  type EmitScope,
  numberValue,
  renderDeclaration,
  textValue,
} from "./emit-node";
import type { HelperName } from "./generated-helpers";
import type { GraphNode } from "./graph";
import { arrayLiteral, numberLiteral, stringLiteral } from "./literals";
import { spriteTables } from "./sprite-art";

const SPACE = 32;
const ON = 0.5;
const PAINT_INPUTS = ["char", "fg", "bg"];
const PARTICLE_KINDS = ["fall", "rise", "drift", "twinkle"] as const;
const PARTICLE_HELPERS: Readonly<Record<(typeof PARTICLE_KINDS)[number], HelperName>> = {
  fall: "fallParticles",
  rise: "riseParticles",
  drift: "driftParticles",
  twinkle: "twinkleParticles",
};
const MIN_PARTICLES = 1;
const MAX_PARTICLES = 2000;

export type LayerEnv = {
  readonly scope: EmitScope;
  readonly defaultFg: string;
  readonly defaultBg: string;
  input(node: GraphNode, name: string): string | undefined;
  isWired(node: GraphNode, name: string): boolean;
  inputRate(node: GraphNode, name: string): "frame" | "cell";
  cellStatements(node: GraphNode, inputs: readonly string[]): CellStatements;
};

export type CellStatements = {
  readonly row: readonly Declaration[];
  readonly column: readonly Declaration[];
  readonly cell: readonly Declaration[];
};

const NO_STATEMENTS: CellStatements = { row: [], column: [], cell: [] };

export type LayerDraw = { readonly node: GraphNode; readonly index: number; readonly slot: number };

export function block(header: string, body: readonly string[]): string[] {
  return [header === "" ? "{" : `${header} {`, ...body.map((line) => `  ${line}`), "}"];
}

function codePointOf(text: string): number {
  return text.codePointAt(0) ?? SPACE;
}

function rawCharInput(node: GraphNode, name: string): string {
  const own = node.values?.[name];
  if (typeof own === "string") return own;
  const spec = NODE_CATALOG[node.type].inputs.find((entry) => entry.name === name);
  return typeof spec?.default === "string" ? spec.default : " ";
}

type NumberInput = { readonly code: string; readonly constant: number | null };

function numberInput(env: LayerEnv, node: GraphNode, name: string): NumberInput {
  if (!env.isWired(node, name)) {
    const constant = numberValue(node, name);
    return { code: numberLiteral(constant), constant: Number.isFinite(constant) ? constant : 0 };
  }
  env.scope.helpers.add("finite");
  return { code: `finite(${env.input(node, name) ?? "undefined"})`, constant: null };
}

function choice<T extends string>(node: GraphNode, name: string, options: readonly T[]): T {
  const value = node.values?.[name];
  return options.find((option) => option === value) ?? (options[0] as T);
}

function glyphCodes(text: string): string[] {
  return [...text].map((glyph) => String(codePointOf(glyph)));
}

function declareArtTable(
  name: string,
  rows: readonly (readonly string[])[],
  scope: EmitScope,
): void {
  const table = arrayLiteral(rows.map((row) => arrayLiteral(glyphCodes(row.join("")))));
  scope.tables.push(`const ${name} = ${table};`);
}

function maskGate(env: LayerEnv, node: GraphNode): "always" | "never" | "frame" | "cell" {
  if (!env.isWired(node, "mask")) {
    return numberValue(node, "mask") >= ON ? "always" : "never";
  }
  return env.inputRate(node, "mask");
}

function columnSetters(lines: readonly string[]): string[] {
  const text = lines.join("\n");
  return [
    ...(text.includes("cell.x") ? ["cell.x = column;"] : []),
    ...(text.includes("cell.u") ? ["cell.u = lastColumn === 0 ? 0 : column / lastColumn;"] : []),
  ];
}

function cachedPerColumn(
  perColumn: readonly Declaration[],
  cellBody: readonly string[],
): { readonly pass: string[]; readonly loads: string[] } {
  const cellText = cellBody.join("\n");
  const names = perColumn
    .map((declaration) => declaration.name)
    .filter((name) => new RegExp(`\\b${name}\\b`).test(cellText));
  if (names.length === 0) return { pass: [], loads: [] };
  const statements = perColumn.map(renderDeclaration);
  return {
    pass: [
      ...names.map((name) => `const ${name}_columns = new Array(cols);`),
      ...block("for (let column = 0; column < cols; column++)", [
        ...columnSetters(statements),
        ...statements,
        ...names.map((name) => `${name}_columns[column] = ${name};`),
      ]),
    ],
    loads: names.map((name) => `const ${name} = ${name}_columns[column];`),
  };
}

function fillCode(env: LayerEnv, { node, slot }: LayerDraw): string[] {
  const gate = maskGate(env, node);
  if (gate === "never") return [];
  const maskPerCell = gate === "cell" ? env.cellStatements(node, ["mask"]) : NO_STATEMENTS;
  const computed = new Set(
    [...maskPerCell.row, ...maskPerCell.column, ...maskPerCell.cell].map(({ name }) => name),
  );
  const paint = env.cellStatements(node, PAINT_INPUTS);
  const notComputed = ({ name }: Declaration) => !computed.has(name);
  const perRow = [...maskPerCell.row, ...paint.row.filter(notComputed)];
  const perColumn = [...maskPerCell.column, ...paint.column.filter(notComputed)];
  const perCell = paint.cell.filter(notComputed);
  const hoisted: Declaration[] = [];
  let char = String(codePointOf(rawCharInput(node, "char")));
  if (env.isWired(node, "char")) {
    char = `d${slot}_char`;
    const declaration = {
      name: char,
      expression: `${env.input(node, "char")}.codePointAt(0) ?? ${SPACE}`,
    };
    (env.inputRate(node, "char") === "frame" ? hoisted : perCell).push(declaration);
  }
  const fg = env.input(node, "fg") ?? env.defaultFg;
  const bg = env.input(node, "bg") ?? env.defaultBg;
  const write = [
    `grid.chars[index] = ${char};`,
    `grid.fg[index] = ${fg};`,
    `grid.bg[index] = ${bg};`,
  ];
  const mask = env.input(node, "mask") ?? "1";
  const cellBody =
    gate === "cell"
      ? [
          ...maskPerCell.cell.map(renderDeclaration),
          ...block(`if (${mask} >= ${ON})`, [...perCell.map(renderDeclaration), ...write]),
        ]
      : [...perCell.map(renderDeclaration), ...write];
  const cached = cachedPerColumn(perColumn, cellBody);
  const cells = [...cached.loads, ...cellBody];
  const rowStatements = perRow.map(renderDeclaration);
  const text = [...rowStatements, ...cached.pass, ...cells].join("\n");
  const uses = (field: string) => text.includes(`cell.${field}`);
  const setup = [
    "const cols = ctx.cols;",
    "const rows = ctx.rows;",
    ...(text.includes("cell.") ? ["const cell = { x: 0, y: 0, u: 0, v: 0 };"] : []),
    ...(uses("u") ? ["const lastColumn = cols - 1;"] : []),
    ...(uses("v") ? ["const lastRow = rows - 1;"] : []),
  ];
  const columns = block("for (let column = 0; column < cols; column++)", [
    "const index = row * cols + column;",
    ...columnSetters(cells),
    ...cells,
  ]);
  const rows = block("for (let row = 0; row < rows; row++)", [
    ...(uses("y") ? ["cell.y = row;"] : []),
    ...(uses("v") ? ["cell.v = lastRow === 0 ? 0 : row / lastRow;"] : []),
    ...rowStatements,
    ...columns,
  ]);
  const loop = [...setup, ...cached.pass, ...rows];
  return block("", [
    ...hoisted.map(renderDeclaration),
    ...(gate === "frame" ? block(`if (${mask} >= ${ON})`, loop) : loop),
  ]);
}

function spriteLayerCode(env: LayerEnv, { node, index }: LayerDraw): string[] {
  const x = numberInput(env, node, "x");
  const y = numberInput(env, node, "y");
  const flip = numberInput(env, node, "flip");
  const tint = env.input(node, "tint");
  const flipped = flip.constant === null ? `${flip.code} >= ${ON}` : String(flip.constant >= ON);
  const name = node.values?.sprite;
  if (typeof name === "string") {
    if (!SPRITE_NAME_PATTERN.test(name)) {
      throw new CompileFailure(node.id, "refers to a sprite name that is not valid");
    }
    const options =
      tint === undefined ? `{ flip: ${flipped} }` : `{ flip: ${flipped}, tint: ${tint} }`;
    return [`grid.sprite(ctx.sprites[${stringLiteral(name)}], ${x.code}, ${y.code}, ${options});`];
  }
  const { rows, mirrored } = spriteTables(textValue(node, "art"));
  const normalName = `n${index}_art`;
  const mirroredName = `n${index}_artMirrored`;
  const needNormal = flip.constant === null || flip.constant < ON;
  const needMirrored = flip.constant === null || flip.constant >= ON;
  if (needNormal) declareArtTable(normalName, rows, env.scope);
  if (needMirrored) declareArtTable(mirroredName, mirrored, env.scope);
  env.scope.helpers.add("drawArt");
  const table =
    flip.constant === null
      ? `${flipped} ? ${mirroredName} : ${normalName}`
      : flip.constant >= ON
        ? mirroredName
        : normalName;
  return [`drawArt(grid, ctx, ${table}, ${x.code}, ${y.code}, ${tint ?? env.defaultFg});`];
}

function particleGlyphs(env: LayerEnv, node: GraphNode, index: number): string {
  const chars = textValue(node, "chars");
  const name = `n${index}_glyphs`;
  if (chars.length > 0) {
    env.scope.tables.push(`const ${name} = ${arrayLiteral(glyphCodes(chars))};`);
    return name;
  }
  if (env.isWired(node, "char")) return `[${env.input(node, "char")}.codePointAt(0) ?? ${SPACE}]`;
  env.scope.tables.push(
    `const ${name} = ${arrayLiteral([String(codePointOf(rawCharInput(node, "char")))])};`,
  );
  return name;
}

function particlesCode(env: LayerEnv, { node, index }: LayerDraw): string[] {
  const kind = choice(node, "kind", PARTICLE_KINDS);
  const helper = PARTICLE_HELPERS[kind];
  env.scope.helpers.add(helper);
  const count = Math.min(
    Math.max(Math.trunc(numberValue(node, "count")) || 0, MIN_PARTICLES),
    MAX_PARTICLES,
  );
  const seed = Math.trunc(numberValue(node, "seed")) || 0;
  const [speed, left, right, top, bottom] = ["speed", "left", "right", "top", "bottom"].map(
    (name) => numberInput(env, node, name).code,
  );
  const glyphs = particleGlyphs(env, node, index);
  const color = env.input(node, "color") ?? env.defaultFg;
  return [
    `${helper}(grid, ctx, ${numberLiteral(count)}, ${numberLiteral(seed)}, ${glyphs}, ${speed}, ${left}, ${right}, ${top}, ${bottom}, ${color});`,
  ];
}

function textCode(env: LayerEnv, { node }: LayerDraw): string[] {
  const x = numberInput(env, node, "x").code;
  const y = numberInput(env, node, "y").code;
  const color = env.input(node, "color");
  const text = stringLiteral(textValue(node, "text"));
  const tail = color === undefined ? "" : `, ${color}`;
  return [`grid.text(Math.floor(${x}), Math.floor(${y}), ${text}${tail});`];
}

export function layerCode(env: LayerEnv, draw: LayerDraw): string[] {
  switch (draw.node.type) {
    case "fill":
      return fillCode(env, draw);
    case "spriteLayer":
      return spriteLayerCode(env, draw);
    case "particles":
      return particlesCode(env, draw);
    case "text":
      return textCode(env, draw);
    default:
      throw new CompileFailure(draw.node.id, `${draw.node.type} is not a drawable layer`);
  }
}
