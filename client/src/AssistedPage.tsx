import { useEffect, useState } from "react";
import { api } from "./api";
import { queueCoupon } from "./WelcomePopup";

/**
 * Link de checkout assistido: o afiliado manda para o cliente, que
 * conclui e paga ele mesmo no checkout oficial. O link não carrega
 * dado pessoal; produto/quantidade/cupom/afiliado vêm do servidor e
 * expiram em 72h. Pedido já criado abre a página do pedido (pagar
 * pendente); lead abre o checkout com produto e cupom preservados.
 */
export function AssistedPage({ token }: { token: string }) {
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void api
      .resolveAssistedCheckoutLink({ token })
      .then((r) => {
        if (!alive) return;
        if (!r.ok) {
          setError("Este link expirou ou não é válido. Peça um link novo para quem te atendeu ou compre direto na loja.");
          return;
        }
        try {
          if (r.affiliateCode) localStorage.setItem("vf-ref", r.affiliateCode);
          sessionStorage.setItem("vf-qty", String(r.quantity || 1));
          if (r.productSlug && r.productSlug !== "escova") {
            sessionStorage.setItem("vf-product-slug", r.productSlug);
          } else {
            sessionStorage.removeItem("vf-product-slug");
          }
        } catch {
          /* storage indisponível: checkout abre mesmo assim */
        }
        if (r.orderCode) {
          window.location.hash = `#/pedido/${encodeURIComponent(r.orderCode)}`;
        } else {
          if (r.couponCode) queueCoupon(r.couponCode);
          window.location.hash = "#/checkout";
        }
      })
      .catch(() => {
        if (alive) setError("Não consegui abrir este link agora. Tente de novo em instantes.");
      });
    return () => {
      alive = false;
    };
  }, [token]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4">
      <div className="max-w-sm text-center">
        <p className="font-display text-lg font-extrabold">
          {error ? "Link indisponível" : "Abrindo seu checkout seguro…"}
        </p>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {error || "Você conclui e paga você mesmo, no seu celular, no checkout oficial da VF Shop."}
        </p>
        {error && (
          <a href="#/" className="font-display mt-4 inline-flex min-h-11 items-center rounded-full bg-[var(--accent)] px-6 font-bold text-white">
            Ir para a loja
          </a>
        )}
      </div>
    </div>
  );
}
