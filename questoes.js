// Questões e histórico pertencem à conta, não ao edital
let qLista = [], qHist = [], qBase, qParar = [], qAba = "Resolver", qAtual = null, rasc = {};
const qFiltro = { m: "", topico: "", situacao: "", banca: "", erros: false };
// o PDF pode repetir a disciplina no começo do assunto; aqui ficam só os tópicos
const qTopicos = q => (q.a || "").split(" , ").map(t => {
  t = t.trim();
  return q.m && t.startsWith(q.m) ? t.slice(q.m.length).replace(/^[\s>]+/, "") : t;
}).filter(Boolean);
const qNorm = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const qUnicos = l => [...new Set(l.filter(Boolean))].sort();
const qTaxa = l => l.length ? Math.round(100 * l.filter(r => r.ok).length / l.length) : 0;
const qRedesenhar = () => { if (tela === "Questões" && !/TEXTAREA|INPUT/.test(document.activeElement.tagName)) render(); };
const qFalha = e => document.getElementById("aviso").textContent = "Questões: " + e.message;

firebase.auth().onAuthStateChanged(u => {
  qParar.forEach(p => p()); qParar = []; qLista = []; qHist = []; qAtual = null; rasc = {};
  if (!u) return;
  qBase = firebase.firestore().collection("usuarios").doc(u.uid);
  qParar = [
    qBase.collection("questoes").onSnapshot(s => { qLista = s.docs.map(d => ({ ...d.data(), id: d.id })); qRedesenhar(); }, qFalha),
    qBase.collection("historico").onSnapshot(s => { qHist = s.docs.flatMap(d => d.data().r || []); qRedesenhar(); }, qFalha)
  ];
});

function qSelect(vazio, itens, valor, mudar) {
  const s = el("select", {}, ...[["", vazio], ...itens.map(x => [x, x])].map(([v, n]) => el("option", { value: v, textContent: n })));
  s.value = valor; s.onchange = () => mudar(s.value); return s;
}
function qResponder(q, i) {
  if (qAtual.resposta !== null) return;
  qAtual.resposta = i;
  const r = { t: Date.now(), d: dia(), q: q.id, m: q.m, ok: i === q.gab };
  // um documento por mês: o histórico continua mesmo se a questão ou o edital forem excluídos
  qBase.collection("historico").doc(r.d.slice(0, 7)).set({ r: firebase.firestore.FieldValue.arrayUnion(r) }, { merge: true }).catch(qFalha);
  render();
}
function qComentario(q) {
  const campo = el("textarea", { placeholder: "Meu comentário: por que está certo ou errado?", rows: 4, value: qAtual.coment ?? q.comentario ?? "" });
  campo.oninput = () => qAtual.coment = campo.value;
  return [el("label", {}, "Meu comentário", campo), botao("Salvar comentário", () => {
    qBase.collection("questoes").doc(q.id).set({ comentario: campo.value.trim() }, { merge: true })
      .then(() => document.getElementById("aviso").textContent = "Comentário salvo").catch(qFalha);
  })];
}
function qResolver() {
  const ultima = {};
  [...qHist].sort((a, b) => a.t - b.t).forEach(r => ultima[r.q] = r);
  const fila = qLista.filter(q => (!qFiltro.m || q.m === qFiltro.m) && (!qFiltro.banca || q.banca === qFiltro.banca) && (!qFiltro.topico || qTopicos(q).includes(qFiltro.topico)) && (!qFiltro.situacao || (qFiltro.situacao === "Já resolvidas") === !!ultima[q.id]) && (!qFiltro.erros || ultima[q.id]?.ok === false))
    .sort((a, b) => (ultima[a.id]?.t || 0) - (ultima[b.id]?.t || 0));
  const trocar = (k, v) => { qFiltro[k] = v; qAtual = null; render(); };
  const marca = el("input", { type: "checkbox", checked: qFiltro.erros, onchange: () => trocar("erros", marca.checked) });
  marca.style.width = "auto";
  const filtros = [qSelect("Todas as matérias", qUnicos(qLista.map(q => q.m)), qFiltro.m, v => { qFiltro.topico = ""; trocar("m", v); }),
    qSelect("Todos os tópicos", qUnicos(qLista.filter(q => !qFiltro.m || q.m === qFiltro.m).flatMap(qTopicos)), qFiltro.topico, v => trocar("topico", v)),
    qSelect("Todas (resolvidas ou não)", ["Não resolvidas", "Já resolvidas"], qFiltro.situacao, v => trocar("situacao", v)),
    qSelect("Todas as bancas", qUnicos(qLista.map(q => q.banca)), qFiltro.banca, v => trocar("banca", v)),
    el("label", {}, marca, " Só caderno de erros")];
  let q = qAtual && qLista.find(x => x.id === qAtual.id);
  if (!q) { q = fila[0]; qAtual = q ? { id: q.id, riscadas: new Set(), marcas: new Set(), resposta: null } : null; }
  if (!q) return [...filtros, cartao("Nenhuma questão aqui. Cadastre na aba Cadastrar.")];
  const respondida = qAtual.resposta !== null;
  const palavras = q.enun.split(/(\s+)/).map((p, i) => {
    const n = el("span", { textContent: p, className: qAtual.marcas.has(i) ? "marcado" : "" });
    n.onclick = () => { qAtual.marcas.has(i) ? qAtual.marcas.delete(i) : qAtual.marcas.add(i); n.className = qAtual.marcas.has(i) ? "marcado" : ""; };
    return n;
  });
  const alts = (q.alts.length ? q.alts : ["Certo", "Errado"]).map((a, i) => {
    const cls = respondida ? (i === q.gab ? "certa" : i === qAtual.resposta ? "errada" : "") : qAtual.riscadas.has(i) ? "riscada" : "";
    return el("div", { className: "alt" },
      botao((q.alts.length ? "ABCDE"[i] + ") " : "") + a, () => qResponder(q, i), cls),
      respondida ? "" : botao("Riscar", () => { qAtual.riscadas.has(i) ? qAtual.riscadas.delete(i) : qAtual.riscadas.add(i); render(); }, "x"));
  });
  const fim = respondida ? [texto("strong", qAtual.resposta === q.gab ? "Você acertou!" : "Você errou."), texto("p", q.exp || "", "nota"), ...qComentario(q),
    botao("Próxima questão", () => { qAtual = null; render(); })] : [texto("small", "Toque nas palavras para destacar.")];
  const apagar = botao("Excluir questão", () => { apagar.textContent = "Confirmar exclusão"; apagar.onclick = () => { qAtual = null; qBase.collection("questoes").doc(q.id).delete().catch(qFalha); }; }, "x");
  return [...filtros, cartao(texto("small", [q.codigo, q.m, qTopicos(q).join(", "), q.banca, q.ano, q.orgao, q.cargo].filter(Boolean).join(" · ")), q.base ? el("details", { open: true }, texto("summary", "Texto de apoio"), texto("p", q.base, "nota")) : "", el("p", { className: "nota" }, ...palavras), ...alts, ...fim), apagar];
}
function qCadastrar() {
  const campo = (k, dica, tag = "input", lista) => {
    const n = el(tag, { placeholder: dica, value: rasc[k] || "" });
    n.oninput = () => rasc[k] = n.value;
    if (lista) n.setAttribute("list", lista);
    return n;
  };
  const todas = conta.editais.flatMap(e => e.disciplinas);
  const sugestoes = (i, itens) => el("datalist", { id: i }, ...qUnicos(itens).map(v => el("option", { value: v })));
  const tipo = qSelect("Certo ou Errado", ["Alternativas"], rasc.tipo || "", v => { rasc.tipo = v; rasc.gab = ""; render(); });
  const opcoes = rasc.tipo ? ["A", "B", "C", "D", "E"] : ["Certo", "Errado"];
  const gab = qSelect("Gabarito", opcoes, rasc.gab || "", v => rasc.gab = v);
  return [qImportador(), cartao(
    sugestoes("materias", [...todas.map(d => d.nome), ...qLista.map(q => q.m)]), sugestoes("assuntos", todas.flatMap(d => d.topicos.map(t => t.nome))),
    campo("m", "Matéria", "input", "materias"), campo("a", "Assunto ou tópico", "input", "assuntos"),
    campo("banca", "Banca ou concurso"), campo("ano", "Ano"), campo("orgao", "Órgão"), campo("cargo", "Cargo"), campo("enun", "Enunciado", "textarea"), tipo,
    ...(rasc.tipo ? opcoes.map(l => campo("alt" + l, "Alternativa " + l)) : []), gab, campo("exp", "Explicação (opcional)", "textarea"),
    botao("Salvar questão", () => {
      const alts = rasc.tipo ? opcoes.map(l => (rasc["alt" + l] || "").trim()) : [];
      while (alts.length && !alts[alts.length - 1]) alts.pop();
      const g = opcoes.indexOf(rasc.gab);
      if (!rasc.m?.trim() || !rasc.enun?.trim() || g < 0 || (rasc.tipo && (alts.length < 2 || alts.includes("") || g >= alts.length))) return qFalha({ message: "preencha matéria, enunciado, alternativas em sequência e gabarito." });
      qBase.collection("questoes").doc(id()).set({ m: rasc.m.trim(), a: rasc.a || "", banca: rasc.banca || "", ano: rasc.ano || "", orgao: rasc.orgao || "", cargo: rasc.cargo || "", enun: rasc.enun.trim(), alts, gab: g, exp: rasc.exp || "" }).catch(qFalha);
      rasc = { m: rasc.m, a: rasc.a, banca: rasc.banca, ano: rasc.ano, orgao: rasc.orgao, cargo: rasc.cargo, tipo: rasc.tipo };
      render();
    }))];
}
function qDesempenho() {
  const linha = (nome, l) => el("div", { className: "topico" }, texto("div", l.length ? `${nome}: ${qTaxa(l)}% em ${l.length} resoluções` : `${nome}: sem resoluções`), barra(qTaxa(l)));
  const porMateria = qUnicos(qHist.map(r => r.m));
  return [
    cartao(texto("strong", "Toda a minha vida de estudos"), linha("Geral", qHist), linha("Últimos 30 dias", qHist.filter(r => r.d >= dia(-30)))),
    cartao(texto("strong", "Por matéria"), ...porMateria.map(m => linha(m, qHist.filter(r => r.m === m)))),
    cartao(texto("strong", `Comparativo com o edital aberto: ${dados.edital || "sem nome"}`), ...dados.disciplinas.map(d => linha(d.nome, qHist.filter(r => qNorm(r.m) === qNorm(d.nome))))),
    cartao(texto("strong", "Evolução por mês"), ...qUnicos(qHist.map(r => r.d.slice(0, 7))).map(m => linha(br(m), qHist.filter(r => r.d.startsWith(m)))))
  ];
}
views["Questões"] = () => [
  el("div", { className: "linha" }, ...["Resolver", "Cadastrar", "Desempenho"].map(n => botao(n, () => { qAba = n; render(); }, n === qAba ? "sel" : ""))),
  ...{ Resolver: qResolver, Cadastrar: qCadastrar, Desempenho: qDesempenho }[qAba]()
];
