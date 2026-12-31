// Importa o PDF gerado pelo Qconcursos (questões de Certo/Errado)
function qLerTexto(texto) {
  texto = texto.replace(/\u00a0/g, " ").replace(/Ano:\s*(\d{4})\s*Banca:\s*([\s\S]{1,80}?)\s*Órgão:\s*/g, "\nAno: $1 Banca: $2 Órgão: ").replace(/^\s*Certo\s*Errado\s*$/gm, "Certo\nErrado");
  const linhas = texto.split("\n").map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const corpo = [], metas = {}, gab = {};
  let meta = null, respostas = false;
  // o rótulo pode ser "Prova:" ou "Provas:"; o bloco termina no rodapé, na próxima questão ou no gabarito
  const fechar = () => {
    if (!meta) return;
    const [assunto, prova = ""] = meta.t.split(/Provas?:/);
    const limpo = assunto.replace(/^[\s>]+/, "").trim();
    // alguns leitores de PDF não extraem o ">" entre disciplina e assunto
    const disc = limpo.match(/^(Noções de \S+|Português|Matemática|Direito \S+)\s*>?\s*/);
    const i = limpo.indexOf(">");
    metas[meta.n] = { codigo: meta.codigo, m: i >= 0 ? limpo.slice(0, i).trim() : disc?.[1] || limpo, a: i >= 0 ? limpo.slice(i + 1).trim() : disc ? limpo.slice(disc[0].length) : "", prova: prova.replace(/(\.\.\.|…)\s*$/, "").trim() };
    meta = null;
  };
  for (const l of linhas) {
    if (/^\d{2}\/\d{2}\/\d{4},|^https?:\/\/|^www\.qconcursos/i.test(l)) { fechar(); continue; }
    const inicio = l.match(/^(\d+) ?(Q\d+)\b ?(.*)$/);
    if (inicio) { fechar(); meta = { n: +inicio[1], codigo: inicio[2], t: inicio[3] }; continue; }
    if (l === "Respostas") { fechar(); respostas = true; continue; }
    if (/^Ano: \d{4} /.test(l)) fechar();
    if (meta) { meta.t += " " + l; continue; }
    if (respostas && /^\d+: ?[A-E]/.test(l)) { for (const r of l.matchAll(/(\d+): ?([A-E])/g)) gab[r[1]] = r[2]; continue; }
    corpo.push(l);
  }
  fechar();
  const fimTexto = texto.split(/^\s*Respostas\s*$/m)[1] || "";
  for (const r of fimTexto.matchAll(/(\d+)\s*:\s*([A-E])(?![a-zA-Z])/g)) gab[r[1]] = r[2];
  const blocos = [];
  for (const l of corpo) {
    const cab = l.match(/^Ano: (\d{4}) Banca: (.+?) Órgão: (.+)$/);
    if (cab) blocos.push({ ano: cab[1], banca: cab[2], orgao: cab[3], linhas: [] });
    else blocos[blocos.length - 1]?.linhas.push(l);
  }
  const juntar = ls => ls.reduce((s, l, i) => s + (i ? (/[.:?]$/.test(ls[i - 1]) && ls[i - 1].length < 100 ? "\n" : " ") : "") + l, "");
  qDiag = `questões localizadas: ${blocos.length}, gabaritos: ${Object.keys(gab).length}, linhas: ${linhas.length}`;
  let base = "", orgaoBase = "";
  return blocos.map((b, i) => {
    const fim = b.linhas.findIndex((l, j) => l === "Certo" && b.linhas[j + 1] === "Errado");
    const n = i + 1, g = gab[n];
    if (fim < 0 || !/^[CE]$/.test(g)) return null;
    const ls = b.linhas.slice(0, fim);
    const cmd = Math.max(0, ls.findIndex(l => /julgue o|^Tendo o texto|^Considerando os sentidos/i.test(l)));
    const antes = juntar(ls.slice(0, cmd)), enun = juntar(ls.slice(antes.length > 200 ? cmd : 0));
    if (antes.length > 200) { base = antes; orgaoBase = b.orgao; }
    const usaBase = antes.length > 200 || (b.orgao === orgaoBase && /julgue.*texto|texto.*julgue|dos textos/i.test(juntar(ls.slice(cmd, cmd + 3))));
    const x = metas[n] || {};
    const cargo = x.prova?.split(b.orgao + " - ")[1] || "";
    return { id: x.codigo || id(), m: x.m || "", a: x.a || "", cargo, codigo: x.codigo || "", banca: b.banca, ano: b.ano, orgao: b.orgao,
      base: usaBase ? base : "", enun, alts: [], gab: g === "C" ? 0 : 1, exp: "" };
  }).filter(Boolean);
}

async function qLerPdf(arquivo) {
  const lib = window.pdfjsLib;
  lib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf = await lib.getDocument({ data: await arquivo.arrayBuffer(), isEvalSupported: false }).promise;
  let texto = "";
  for (let p = 1; p <= pdf.numPages; p++) {
    const c = await (await pdf.getPage(p)).getTextContent();
    texto += c.items.map(i => i.str + (i.hasEOL ? "\n" : "")).join("") + "\n";
  }
  return qLerTexto(texto);
}

let qPrevia = [], qMateria = "", qStatus = "", qDiag = "";
function qImportador() {
  const arq = el("input", { type: "file", accept: "application/pdf" });
  const aviso = t => { qStatus = t; document.getElementById("aviso").textContent = t; };
  arq.onchange = () => {
    const f = arq.files[0];
    if (!f) return;
    qPrevia = []; qDiag = ""; aviso(`Lendo ${f.name}…`); render();
    qLerPdf(f).then(l => { qPrevia = l; aviso(l.length ? `${l.length} questões encontradas.` : `Nenhuma questão reconhecida (${qDiag}).`); render(); })
      .catch(e => { aviso("Não consegui ler o PDF: " + e.message); render(); });
  };
  const materia = el("input", { placeholder: "Salvar na matéria (ex.: Língua Portuguesa)", value: qMateria });
  materia.oninput = () => qMateria = materia.value;
  return cartao(texto("strong", "Importar PDF do Qconcursos (versão 4)"), arq, qStatus ? texto("p", qStatus) : "",
    ...(qPrevia.length ? [texto("p", `${qPrevia.length} questões prontas. 1ª: ${qPrevia[0].codigo} · ${qPrevia[0].banca} · ${qPrevia[0].orgao} · gabarito ${qPrevia[0].gab ? "Errado" : "Certo"}`), materia,
      botao("Salvar no meu caderno", () => {
        const lote = firebase.firestore().batch();
        for (const { id: i, ...q } of qPrevia) lote.set(qBase.collection("questoes").doc(i), { ...q, m: qMateria.trim() || q.m }, { merge: true }); // mantém o comentário ao reimportar
        lote.commit().catch(e => { aviso("Não foi salvo: " + e.message); render(); });
        aviso("Questões salvas"); qPrevia = []; qAba = "Resolver"; render();
      })] : []));
}
