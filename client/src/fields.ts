// `actionFields` standalone: devolve os atributos de formulário gerados
// por `scripts/gen-fields.ts` a partir dos schemas Zod do servidor.
// (No Muse isto era um macro do SDK que lia server/src/actions.ts em
// tempo de build; aqui o arquivo gerado `fields.generated.ts` já traz
// o resultado, e o build o regenera a cada `bun run build`.)
// O retorno é `any` de propósito: a árvore é aninhada por action/campo
// (`FIELDS.updateSettings.settings.productTitle`) e só é espalhada em
// `<input {...props}>` — a validação de verdade continua no servidor.
import { FIELDS } from "./fields.generated";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function actionFields<_A>(): any {
  return FIELDS;
}
