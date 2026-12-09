// Gera `client/src/fields.generated.ts` com os atributos de formulário
// (minLength, maxLength, type, step, min, max, required) de cada campo
// de cada action, lidos dos mesmos schemas Zod que o servidor impõe.
// É o substituto do `actionFields` com macro do SDK do Muse: no Muse o
// macro lia `server/src/actions.ts` em tempo de build; aqui um script
// Bun faz a mesma leitura e grava o resultado num arquivo gerado, que o
// cliente importa normalmente. Uso: `bun run gen:fields` (o build já
// chama este script antes de empacotar o cliente).

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Actions } from "../server/src/actions";

// --- describeRequest: cópia fiel da lógica do SDK (field-props) --------
const WRAPPERS = new Set([
  "optional",
  "nullable",
  "default",
  "prefault",
  "readonly",
  "catch",
]);
const INTEGER_FORMATS = new Set(["safeint", "int32", "uint32", "int64", "uint64"]);

type AnyNode = {
  _zod?: { def: { type: string; innerType?: AnyNode; shape?: Record<string, AnyNode>; element?: AnyNode }; bag?: Record<string, unknown> };
};

function describeRequest(schema: unknown): Record<string, unknown> {
  const node = schema as AnyNode;
  if (node?._zod?.def.type !== "object") return {};
  return describe(node, "", new Set());
}

function describe(
  start: AnyNode,
  name: string,
  active: Set<AnyNode>,
  parentOptional = false,
): Record<string, unknown> {
  let node = start;
  let optional = parentOptional;
  while (
    node._zod?.def.type !== undefined &&
    WRAPPERS.has(node._zod.def.type) &&
    node._zod.def.innerType !== undefined
  ) {
    if (node._zod.def.type !== "readonly" && node._zod.def.type !== "catch") {
      optional = true;
    }
    node = node._zod.def.innerType;
  }
  const def = node._zod?.def;
  if (!def) return { name };
  if (def.type === "object" && def.shape !== undefined) {
    if (active.has(node)) return {};
    active.add(node);
    const fields: Record<string, unknown> = {};
    for (const [field, child] of Object.entries(def.shape)) {
      fields[field] = describe(child, field, active, optional);
    }
    active.delete(node);
    return fields;
  }
  if (def.type === "array" && def.element !== undefined) {
    return describe(def.element, name, active, true);
  }
  return scalar(node, name, optional);
}

function tightest(
  pick: (...v: number[]) => number,
  inclusive: unknown,
  exclusive: unknown,
  integerStep: number,
): number | undefined {
  const bounds = [inclusive, exclusive === undefined ? undefined : (exclusive as number) + integerStep]
    .filter((b): b is number => typeof b === "number" && Number.isFinite(b) && Math.abs(b) < Number.MAX_SAFE_INTEGER);
  return bounds.length === 0 ? undefined : bounds.reduce(pick);
}

function scalar(node: AnyNode, name: string, optional: boolean): Record<string, unknown> {
  const props: Record<string, unknown> = { name };
  const bag = (node._zod?.bag ?? {}) as Record<string, unknown>;
  const defType = node._zod?.def.type;
  if (defType === "string") {
    if (typeof bag.minimum === "number" && bag.minimum > 0) {
      props.minLength = bag.minimum;
      if (!optional) props.required = true;
    }
    if (typeof bag.maximum === "number") props.maxLength = bag.maximum;
    if (bag.format === "email" || bag.format === "url") {
      props.type = bag.format;
      if (!optional) props.required = true;
    }
    return props;
  }
  if (defType === "number") {
    const integer =
      typeof bag.format === "string" && INTEGER_FORMATS.has(bag.format);
    const step = integer ? 1 : 0;
    props.type = "number";
    props.step = integer ? 1 : "any";
    if (!optional) props.required = true;
    const min = tightest(Math.max, bag.minimum, bag.exclusiveMinimum, step);
    const max = tightest(Math.min, bag.maximum, bag.exclusiveMaximum, -step);
    if (min !== undefined) props.min = min;
    if (max !== undefined) props.max = max;
  }
  return props;
}
// ---------------------------------------------------------------------------

const fields: Record<string, unknown> = {};
for (const [action, definition] of Object.entries(Actions)) {
  fields[action] = describeRequest(
    (definition as { request: unknown }).request,
  );
}

const out = `// GERADO por scripts/gen-fields.ts — não edite à mão.
// Atributos de formulário derivados dos schemas Zod de server/src/actions.ts.
export const FIELDS = ${JSON.stringify(fields, null, 2)} as const;
`;

await writeFile(join(process.cwd(), "client", "src", "fields.generated.ts"), out);
console.log(
  `fields.generated.ts: ${Object.keys(fields).length} actions, ${Object.values(fields).reduce((n, f) => n + Object.keys(f as object).length, 0)} campos de topo.`,
);
