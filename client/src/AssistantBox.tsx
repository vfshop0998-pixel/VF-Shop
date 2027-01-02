import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bot, Check, Play, TriangleAlert } from "lucide-react";
import { api, type ApiResponse } from "./api";
import { affiliateSessionToken } from "./affiliate-session";

type AssistantResult = ApiResponse<typeof api, "runAssistantCommand">;

const EXAMPLES_OWNER = [
  "importa esse produto https://exemplo.com/produto",
  "importa as avaliações desse link https://exemplo.com/produto para o depilador",
  "organiza as avaliações do depilador com as mais recentes em cima e as antigas embaixo",
  "coloca o preço da escova em 119,90",
  "muda a oferta para Oferta Relâmpago até às 22h",
  "coloca o depilador em Beleza e Cuidados",
  "publica o depilador",
];
const EXAMPLES_AFFILIATE = [
  "importa esse produto https://exemplo.com/produto",
  "importa as avaliações desse link https://exemplo.com/produto para o meu depilador",
  "organiza as avaliações do meu depilador com as mais recentes em cima",
  "coloca o meu preço da escova em 139,90",
  "coloca o depilador em Beleza e Cuidados na minha cópia",
];

/**
 * Assistente de comandos da loja: campozinho de prompt em português
 * que executa tarefas usando as funções da própria loja (importador,
 * avaliações, preços, ofertas, categorias). No Admin (dono) mexe na
 * loja; no painel do afiliado, só na cópia e nos produtos dele.
 * Avaliação ele não inventa: importa avaliação real de um link ou
 * organiza as que já existem. Apagar pede confirmação no painel.
 */
export function AssistantBox({
  pin,
  affiliateCode,
}: {
  pin?: string;
  affiliateCode?: string;
}) {
  const queryClient = useQueryClient();
  const [command, setCommand] = useState("");
  const [history, setHistory] = useState<
    { command: string; result: AssistantResult }[]
  >([]);
  const examples = affiliateCode ? EXAMPLES_AFFILIATE : EXAMPLES_OWNER;

  const run = useMutation({
    mutationFn: (args: { command: string; confirm: boolean }) =>
      affiliateCode
        ? api.runAffiliateAssistantCommand({
            sessionToken: affiliateSessionToken(),
            code: affiliateCode,
            command: args.command,
            confirm: args.confirm,
          })
        : api.runAssistantCommand({
            pin: pin ?? "",
            command: args.command,
            confirm: args.confirm,
          }),
    onSuccess: (result, args) => {
      setHistory((h) => [{ command: args.command, result }, ...h].slice(0, 10));
      if (result.status === "done") {
        setCommand("");
        void queryClient.invalidateQueries();
      }
    },
    onError: (e, args) => {
      setHistory((h) =>
        [
          {
            command: args.command,
            result: {
              ok: false,
              status: "needs_info" as const,
              message:
                e instanceof Error
                  ? e.message
                  : "Não consegui executar agora. Tente de novo.",
              details: [],
              examples: [],
            },
          },
          ...h,
        ].slice(0, 10),
      );
    },
  });

  const execute = (confirm = false) => {
    const text = command.trim();
    if (!text || run.isPending) return;
    run.mutate({ command: text, confirm });
  };

  return (
    <section
      className="rounded-2xl bg-[var(--surface)] p-5 shadow-sm"
      aria-label="Assistente da loja"
    >
      <h2 className="font-display flex items-center gap-2 text-lg font-extrabold">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)]">
          <Bot size={20} />
        </span>
        Assistente da loja
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Escreva o que quer fazer, em português, e aperte Executar.{" "}
        {affiliateCode
          ? "Ele mexe só na sua cópia e nos produtos que você importou — nunca na vitrine do dono."
          : "Ele importa produto e avaliações reais de um link, organiza as datas das avaliações, muda preço, categoria e oferta, publica e despublica."}{" "}
        Avaliação ele não inventa: só importa avaliação real de um link ou
        organiza as que já existem no produto.
      </p>

      <label htmlFor="assistant-command" className="sr-only">
        Comando para o assistente da loja
      </label>
      <textarea
        id="assistant-command"
        value={command}
        onChange={(e) => setCommand(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) execute();
        }}
        rows={3}
        placeholder="Ex.: importa as avaliações desse link https://… para o depilador, com as mais recentes em cima"
        className="mt-4 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/25"
      />
      <button
        type="button"
        onClick={() => execute()}
        disabled={run.isPending || !command.trim()}
        className="font-display mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] font-black uppercase text-white disabled:opacity-60"
      >
        <Play size={18} />
        {run.isPending ? "Executando…" : "Executar"}
      </button>

      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">
        Exemplos prontos — toque, troque o produto, o link ou o valor:
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {examples.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => setCommand(ex)}
            className="min-h-11 rounded-full bg-[var(--space-surface-alt)] px-3.5 py-2 text-left text-[13px] font-semibold text-[var(--dim)]"
          >
            {ex}
          </button>
        ))}
      </div>

      {history.length > 0 && (
        <div className="mt-5 space-y-3" aria-label="Registro do assistente">
          {history.map((entry, i) => (
            <div
              key={`${entry.command}-${i}`}
              className={`rounded-xl px-4 py-3 text-sm ${
                entry.result.status === "done"
                  ? "bg-emerald-50 text-emerald-900"
                  : "bg-amber-50 text-amber-900"
              }`}
              role={entry.result.status === "done" ? "status" : "alert"}
            >
              <p className="flex items-start gap-2 font-semibold">
                {entry.result.status === "done" ? (
                  <Check size={17} className="mt-0.5 shrink-0" />
                ) : (
                  <TriangleAlert size={17} className="mt-0.5 shrink-0" />
                )}
                <span>{entry.result.message}</span>
              </p>
              <p className="mt-1 pl-6 text-xs opacity-75">
                Comando: “{entry.command}”
              </p>
              {entry.result.details.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-1 pl-10">
                  {entry.result.details.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              )}
              {entry.result.examples.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2 pl-6">
                  {entry.result.examples.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setCommand(ex)}
                      className="min-h-11 rounded-full bg-white/70 px-3 py-1.5 text-left text-[13px] font-semibold"
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              )}
              {entry.result.status === "needs_confirmation" && i === 0 && (
                <button
                  type="button"
                  disabled={run.isPending}
                  onClick={() => {
                    setCommand(entry.command);
                    run.mutate({ command: entry.command, confirm: true });
                  }}
                  className="font-display ml-6 mt-3 flex min-h-11 items-center gap-2 rounded-full bg-red-600 px-5 font-black uppercase text-white disabled:opacity-60"
                >
                  Confirmar e apagar
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
