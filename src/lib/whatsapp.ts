/**
 * Telefone brasileiro → formato internacional do wa.me (só dígitos, com 55).
 * Aceita "(31) 99999-8888", "31999998888", "+55 31 99999-8888", "0 31 99999 8888".
 * Devolve null se não der um celular/fixo válido (DDD + 8 ou 9 dígitos): link inválido não aparece.
 */
export function telefoneInternacional(telefone: string | null | undefined): string | null {
  if (!telefone) return null;
  let d = telefone.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0") && (d.length === 11 || d.length === 12)) d = d.slice(1); // 0 de longa distância
  if (d.length === 12 || d.length === 13) {
    if (!d.startsWith("55")) return null;
    d = d.slice(2);
  }
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99) return null;
  if (d.length === 11 && d[2] !== "9") return null;
  return `55${d}`;
}

/** Link para abrir a conversa (nada é enviado sozinho: a pessoa confere e aperta enviar). */
export function linkWhatsApp(telefone: string | null | undefined, mensagem?: string): string | null {
  const numero = telefoneInternacional(telefone);
  if (!numero) return null;
  return `https://wa.me/${numero}${mensagem ? `?text=${encodeURIComponent(mensagem)}` : ""}`;
}

/** Link sem destinatário: a pessoa escolhe o contato no WhatsApp. */
export function linkWhatsAppSemNumero(mensagem: string): string {
  return `https://wa.me/?text=${encodeURIComponent(mensagem)}`;
}

/** "(31) 99999-8888" para mostrar na tela. */
export function formatarTelefone(telefone: string | null | undefined): string | null {
  const n = telefoneInternacional(telefone);
  if (!n) return telefone?.trim() || null;
  const d = n.slice(2);
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
}
