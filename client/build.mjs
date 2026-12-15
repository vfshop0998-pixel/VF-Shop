// Build do cliente — versão standalone (fora do Muse).
//
// Antes, `buildClient` do `@hatch/space-sdk/build` empacotava
// `client/index.html` para `client/dist/`; aqui o `Bun.build` faz o
// mesmo diretamente, com o plugin do Tailwind. O `bun run build` já
// gerou `client/src/fields.generated.ts` antes de chamar este script.
//
// Detalhe copiado do build do SDK: o Bun grava os assets importados
// em `assets/<nome>-<hash>.<ext>`, mas emite a URL de importação como
// `./<nome>-<hash>.<ext>` (sem o prefixo `assets/`). O navegador
// então pediria `/<arquivo>` e daria 404. O pós-processo abaixo
// re-prefixa essas URLs para `./assets/...`, como o SDK fazia.

import { basename } from "node:path";
import tailwindPlugin from "bun-plugin-tailwind";

const ENTRY = "./client/index.html";
const OUTDIR = "./client/dist";

const result = await Bun.build({
  entrypoints: [ENTRY],
  outdir: OUTDIR,
  minify: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  naming: {
    asset: "assets/[name]-[hash].[ext]",
    chunk: "assets/[name]-[hash].[ext]",
    entry: "[name].[ext]",
  },
  plugins: [tailwindPlugin],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  throw new Error("build do cliente falhou; ver os erros acima");
}

const assetFiles = result.outputs
  .filter((output) => output.kind === "asset")
  .map((output) => basename(output.path));
for (const output of result.outputs) {
  if (!/\.(js|css|html)$/.test(output.path)) continue;
  let text = await output.text();
  let changed = false;
  for (const name of assetFiles) {
    const bare = `./${name}`;
    if (text.includes(bare)) {
      text = text.split(bare).join(`./assets/${name}`);
      changed = true;
    }
  }
  if (changed) await Bun.write(output.path, text);
}
// PWA: os links do manifesto/ícones são rotas do servidor, não arquivos
// do cliente. No index.html eles vão como href="data:," com o endereço
// real em data-vf-pwa (senão o Bun tenta resolver como asset e quebra);
// aqui o endereço real entra no HTML final.
{
  const indexPath = `${OUTDIR}/index.html`;
  let html = await Bun.file(indexPath).text();
  html = html.replace(
    /href="data:," data-vf-pwa="([^"]+)"/g,
    (_m, href) => `href="${href}"`,
  );
  await Bun.write(indexPath, html);
}
console.log(`cliente empacotado em ${OUTDIR}`);
