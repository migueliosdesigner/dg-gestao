/**
 * Mensagens prontas para o WhatsApp da cliente. Puro. Nada é enviado sozinho:
 * o link abre a conversa com o texto, e a dona confere e aperta enviar.
 */
import { formatarMoeda } from "@/lib/formatos";

export interface ContextoMensagem {
  nome: string;
  /** "AAAA-MM-DD" ou null. */
  aniversario: string | null;
  diasSemComprar: number | null;
  saldoValeCentavos: number;
  tamanhos: string | null;
  /** "AAAA-MM-DD" de hoje em São Paulo. */
  hoje: string;
}

export interface MensagemPronta {
  chave: "novidades" | "aniversario" | "saudade" | "vale" | "agradecimento";
  titulo: string;
  texto: string;
}

export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;

/** Aniversário nos próximos 7 dias (ou hoje), ignorando o ano. */
export function aniversarioProximo(aniversario: string | null, hoje: string, dias = 7): boolean {
  if (!aniversario) return false;
  const ano = +hoje.slice(0, 4);
  const h = Date.UTC(ano, +hoje.slice(5, 7) - 1, +hoje.slice(8, 10));
  for (const a of [ano, ano + 1]) {
    const d = Date.UTC(a, +aniversario.slice(5, 7) - 1, +aniversario.slice(8, 10));
    const dif = (d - h) / 86400000;
    if (dif >= 0 && dif <= dias) return true;
  }
  return false;
}

/** Mensagem de aniversário (usada na ficha da cliente e na agenda). */
export function mensagemAniversario(nomeCompleto: string, ehHoje: boolean): string {
  const nome = primeiroNome(nomeCompleto);
  return `Oi, ${nome}! ${ehHoje ? "Feliz aniversário!" : "Seu aniversário está chegando!"} 🎉 Separei um carinho especial para você aqui na Dany Gontijo Concept. Passa aqui para ver?`;
}

export function mensagensProntas(c: ContextoMensagem): MensagemPronta[] {
  const nome = primeiroNome(c.nome);
  const lista: MensagemPronta[] = [];
  if (aniversarioProximo(c.aniversario, c.hoje)) {
    const hojeE = c.aniversario?.slice(5) === c.hoje.slice(5);
    lista.push({
      chave: "aniversario",
      titulo: hojeE ? "Parabéns (é hoje!)" : "Aniversário chegando",
      texto: mensagemAniversario(c.nome, hojeE),
    });
  }
  if (c.saldoValeCentavos > 0) {
    lista.push({ chave: "vale", titulo: "Lembrar do vale-troca", texto: `Oi, ${nome}! Lembrando que você tem ${formatarMoeda(c.saldoValeCentavos)} de vale-troca aqui na loja. Chegaram peças novas, quer que eu separe algumas para você ver?` });
  }
  if (c.diasSemComprar !== null && c.diasSemComprar >= 60) {
    lista.push({ chave: "saudade", titulo: "Faz tempo que não vem", texto: `Oi, ${nome}! Que saudade de você por aqui. Chegaram novidades lindas na Dany Gontijo Concept e lembrei de você. Quer que eu mande fotos?` });
  }
  lista.push({
    chave: "novidades",
    titulo: "Novidades",
    texto: `Oi, ${nome}! Chegaram peças novas na Dany Gontijo Concept${c.tamanhos ? ` e separei algumas no seu tamanho (${c.tamanhos})` : ""}. Quer que eu te mande as fotos?`,
  });
  lista.push({ chave: "agradecimento", titulo: "Agradecer a compra", texto: `Oi, ${nome}! Obrigada pela compra. Qualquer coisa sobre as peças, troca ou ajuste, é só me chamar por aqui. 🤍` });
  return lista;
}

/** Dias entre a última compra (ISO) e hoje ("AAAA-MM-DD"), ou null sem compra. */
export function diasDesde(dataIso: string | null, hoje: string): number | null {
  if (!dataIso) return null;
  const d = new Date(dataIso);
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
  return Math.round((Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 1, +hoje.slice(8, 10)) - Date.UTC(+dia.slice(0, 4), +dia.slice(5, 7) - 1, +dia.slice(8, 10))) / 86400000);
}
