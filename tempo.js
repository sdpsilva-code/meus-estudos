// Cronômetro e histórico de tempo: pertencem à conta, não ao edital
let tLista = [], tBase, tParar, tPeriodo = "Semana", tAba = "Tempo de estudo", tDe = "", tAte = "", tRel = { m: "", top: "", acc: 0, ini: 0 }, tRasc = { d: "", m: "", h: "", min: "" };
try { tRel = JSON.parse(localStorage.getItem("relogio")) || tRel; } catch (e) {}
const tGuardar = () => { try { localStorage.setItem("relogio", JSON.stringify(tRel)); } catch (e) {} };
const tSeg = () => Math.floor(tRel.acc + (tRel.ini ? (Date.now() - tRel.ini) / 1000 : 0));
const tFmt = s => `${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, "0")}m ${String(s % 60).padStart(2, "0")}s`;
const tErro = e => document.getElementById("aviso").textContent = "Tempo: " + e.message;
const tSoma = l => l.reduce((a, r) => a + r.s, 0);
const tMaterias = () => [...new Set([...conta.editais.flatMap(e => e.disciplinas.map(d => d.nome)), ...tLista.filter(r => !r.hist).map(r => r.m), "Simulados", "Redação"])].sort();
const tCor = m => `hsl(${[...m].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 3600, 7) % 360} 70% 52%)`;
const tGravar = r => tBase.collection("tempo").doc(r.d.slice(0, 7)).set({ r: firebase.firestore.FieldValue.arrayUnion(r) }, { merge: true }).catch(tErro);

const tBarra = el("div", { id: "relogio", hidden: true });
document.body.append(tBarra);
function tDesenharBarra() {
  const sel = (vazio, itens, valor, mudar) => {
    const s = el("select", {}, ...[["", vazio], ...itens.map(x => [x, x])].map(([v, n]) => el("option", { value: v, textContent: n })));
    s.value = valor; s.onchange = () => { mudar(s.value); tGuardar(); tDesenharBarra(); }; return s;
  };
  const disc = dados.disciplinas.find(d => d.nome === tRel.m);
  const visor = el("strong", { id: "visor", textContent: tFmt(tSeg()) });
  const alternar = botao(tRel.ini ? "Pausar" : tRel.acc ? "Continuar" : "▶ Iniciar", () => {
    if (!tRel.ini && !tRel.m) return tErro({ message: "escolha a matéria." });
    if (tRel.ini) { tRel.acc = tSeg(); tRel.ini = 0; } else { tRel.inicio = tRel.inicio || dia(); tRel.ini = Date.now(); }
    tGuardar(); tDesenharBarra();
  });
  const salvarT = tSeg() || tRel.ini ? botao("Salvar", () => {
    const s = tSeg();
    const reg = { t: Date.now(), d: tRel.inicio || dia(), m: tRel.m, top: tRel.top, s };
    if (s > 0) { tGravar(reg); tJanela(reg); }
    tRel = { m: tRel.m, top: tRel.top, acc: 0, ini: 0 }; tGuardar(); tDesenharBarra();
  }) : "";
  const cancelar = tSeg() || tRel.ini ? botao("Cancelar", () => {
    const zerarT = () => { tRel = { m: tRel.m, top: tRel.top, acc: 0, ini: 0 }; tGuardar(); tDesenharBarra(); };
    if (tSeg() < 60) return zerarT();
    cancelar.textContent = "Descartar o tempo?"; cancelar.onclick = zerarT;
  }, "x") : "";
  tBarra.replaceChildren(sel("Matéria", tMaterias(), tRel.m, v => { tRel.m = v; tRel.top = ""; }),
    sel("Tópico", disc ? disc.topicos.map(t => t.nome) : [], tRel.top, v => tRel.top = v), visor, alternar, salvarT, cancelar);
}
setInterval(() => { const v = document.getElementById("visor"); if (v && tRel.ini) v.textContent = tFmt(tSeg()); }, 1000);

firebase.auth().onAuthStateChanged(u => {
  if (tParar) tParar();
  tLista = []; tBarra.hidden = true;
  if (!u) return;
  tBase = firebase.firestore().collection("usuarios").doc(u.uid);
  tParar = tBase.collection("tempo").onSnapshot(s => {
    tLista = s.docs.flatMap(d => d.data().r || []);
    tBarra.hidden = false;
    if (!/SELECT/.test(document.activeElement.tagName)) tDesenharBarra();
    if (tela === "Acompanhamento" && !/INPUT|SELECT/.test(document.activeElement.tagName)) render();
  }, tErro);
});

const tTipos = ["Teoria", "Questões", "Revisão", "Videoaula", "Lei seca", "Simulado", "Redação"];
function tJanela(reg) {
  const num = d => el("input", { type: "number", min: 0, placeholder: d });
  const qtd = num("Exercícios feitos fora do site"), ac = num("Acertos");
  const tipo = el("select", {}, ...["Não definido", ...tTipos].map(x => el("option", { value: x, textContent: x })));
  const nota = el("textarea", { placeholder: "Anotações", rows: 3 });
  const rev = el("input", { type: "checkbox" }); rev.style.width = "auto";
  const topico = dados.disciplinas.find(d => d.nome === reg.m)?.topicos.find(t => t.nome === reg.top);
  const fundo = el("div", { id: "janela" });
  const nome = firebase.auth().currentUser?.displayName?.split(" ")[0] || "";
  fundo.append(cartao(texto("strong", `Como foi${nome ? ", " + nome : ""}?`), texto("small", `Tempo salvo: ${tFmt(reg.s)}`), qtd, ac, tipo, nota,
    topico ? el("label", {}, rev, " Agendar revisões deste tópico") : "",
    el("div", { className: "linha" }, botao("Pular", () => fundo.remove(), "x"), botao("Atualizar", () => {
      const q = +qtd.value || 0, a = +ac.value || 0;
      if (q < 0 || a < 0 || a > q) return tErro({ message: "os acertos não podem passar da quantidade." });
      const doc = tBase.collection("tempo").doc(reg.d.slice(0, 7)), F = firebase.firestore.FieldValue;
      doc.set({ r: F.arrayRemove(reg) }, { merge: true }).catch(tErro);
      tGravar({ ...reg, q, ac: a, tipo: tipo.value === "Não definido" ? "" : tipo.value, nota: nota.value.trim() });
      if (rev.checked && topico) { agendar(topico, true); salvar(); }
      fundo.remove();
    }))));
  document.body.append(fundo);
}

// linhas no formato Matéria;horas:minutos:segundos
const tLerHistorico = txt => txt.split("\n").map(l => l.trim().match(/^(.+);(\d+):(\d\d):(\d\d)$/)).filter(Boolean)
  .map((x, i) => ({ t: i, d: "", m: x[1].trim(), top: "", s: +x[2] * 3600 + +x[3] * 60 + +x[4], hist: true }));

function tPizza(grupos) {
  const total = grupos.reduce((a, g) => a + g[1], 0);
  if (!total) return [texto("p", "Sem registros neste período.", "mudo")];
  let ang = 0;
  const p = el("div", { className: "pizza" });
  p.style.background = `conic-gradient(${grupos.map(([m, v]) => `${tCor(m)} ${ang}% ${ang += 100 * v / total}%`).join(",")})`;
  return [p, ...tLegenda(grupos, total)];
}
const tLegenda = (grupos, total) => grupos.map(([m, v]) => {
  const bola = el("span", { className: "bola" }); bola.style.background = tCor(m);
  return el("div", { className: "linha topico" }, el("span", {}, bola, m), texto("span", `${tFmt(v)} (${(100 * v / total).toFixed(1)}%)`));
});
const tGrupos = (l, chave) => Object.entries(l.reduce((a, r) => (a[chave(r)] = (a[chave(r)] || 0) + r.s, a), {})).sort((a, b) => b[1] - a[1]);

views.Acompanhamento = () => {
  const dentro = d => {
    if (tPeriodo === "Total") return true;
    if (!d) return false;
    if (tPeriodo === "Dia") return d === dia();
    if (tPeriodo === "Semana") return d >= dia(-6);
    if (tPeriodo === "Mês") return d >= dia(-29);
    if (tPeriodo === "Ano") return d.startsWith(dia().slice(0, 4));
    return (!tDe || d >= tDe) && (!tAte || d <= tAte);
  };
  const lista = tLista.filter(r => dentro(r.d));
  const botoes = (itens, atual, mudar) => el("div", { className: "linha" }, ...itens.map(n => botao(n, () => { mudar(n); render(); }, n === atual ? "sel" : "")));
  const data = (v, mudar) => { const c = el("input", { type: "date", value: v }); c.onchange = () => { mudar(c.value); c.blur(); render(); }; return c; };
  let corpo;
  if (tAba === "Desempenho") {
    const res = [...qHist.filter(r => dentro(r.d)).map(r => ({ m: r.m, d: r.d, q: 1, ac: r.ok ? 1 : 0 })), ...lista.filter(r => r.q)];
    const linha = (nome, l) => {
      const q = l.reduce((a, r) => a + r.q, 0), pc = q ? Math.round(100 * l.reduce((a, r) => a + r.ac, 0) / q) : 0;
      return el("div", { className: "topico" }, texto("div", `${nome}: ${pc}% em ${q} questões`), barra(pc));
    };
    const unicos = f => [...new Set(res.map(f))].sort();
    corpo = [cartao(linha("Geral", res)), cartao(texto("strong", "Por matéria"), ...unicos(r => r.m).map(m => linha(m, res.filter(r => r.m === m)))),
      cartao(texto("strong", "Evolução por mês"), ...unicos(r => r.d.slice(0, 7)).map(k => linha(br(k), res.filter(r => r.d.startsWith(k)))))];
  } else if (tAba === "Linha do tempo") {
    const datado = lista.filter(r => r.d);
    const porAno = tPeriodo === "Total", porMes = tPeriodo === "Ano";
    const chave = r => r.d.slice(0, porAno ? 4 : porMes ? 7 : 10);
    const chaves = [...new Set(datado.map(chave))].sort();
    const max = Math.max(1, ...chaves.map(k => tSoma(datado.filter(r => chave(r) === k))));
    const grafico = el("div", { className: "grafico" }, ...chaves.map(k => {
      const l = datado.filter(r => chave(r) === k);
      return el("div", { className: "dia" }, el("div", { className: "col", title: tFmt(tSoma(l)) }, ...tGrupos(l, r => r.m).map(([m, v]) => {
        const p = el("i"); p.style.height = (100 * v / max) + "%"; p.style.background = tCor(m); return p;
      })), texto("small", porAno ? k : br(k).slice(0, 5)));
    }));
    corpo = [cartao(texto("div", tFmt(tSoma(datado)), "numero"), grafico, ...tLegenda(tGrupos(datado, r => r.m), tSoma(datado)))];
  } else if (tAba === "Tipo de estudo") {
    corpo = [cartao(texto("div", tFmt(tSoma(lista)), "numero"), ...tPizza(tGrupos(lista, r => r.tipo || "Não definido")))];
  } else {
    const campo = (k, tipo, dica) => { const c = el("input", { type: tipo, placeholder: dica, value: tRasc[k] }); c.oninput = () => tRasc[k] = c.value; return c; };
    const materia = campo("m", "text", "Matéria"); materia.setAttribute("list", "tmaterias");
    const arq = el("input", { type: "file", accept: ".txt" });
    arq.onchange = () => arq.files[0].text().then(txt => {
      const r = tLerHistorico(txt);
      if (!r.length) return tErro({ message: "nenhum total reconhecido no arquivo." });
      // documento próprio: importar de novo substitui, sem duplicar
      return tBase.collection("tempo").doc("aprovado").set({ r });
    }).catch(tErro);
    const recentes = tLista.filter(r => !r.hist).sort((a, b) => b.t - a.t).slice(0, 10).map(r => {
      const x = botao("Excluir", () => { x.textContent = "Confirmar exclusão"; x.onclick = () => tBase.collection("tempo").doc(r.d.slice(0, 7)).set({ r: firebase.firestore.FieldValue.arrayRemove(r) }, { merge: true }).catch(tErro); }, "x");
      return el("div", { className: "linha topico" }, el("div", {}, texto("div", `${r.m} · ${tFmt(r.s)}`), texto("small", [br(r.d), r.top, r.tipo, r.q ? `${r.ac}/${r.q} acertos` : "", r.nota].filter(Boolean).join(" · "))), x);
    });
    corpo = [cartao(texto("div", tFmt(tSoma(lista)), "numero"), ...tPizza(tGrupos(lista, r => r.m))),
      cartao(texto("strong", "Lançar tempo manualmente"), campo("d", "date", ""), materia, el("datalist", { id: "tmaterias" }, ...tMaterias().map(m => el("option", { value: m }))),
        campo("h", "number", "Horas"), campo("min", "number", "Minutos"), botao("Lançar", () => {
          const v = Math.round((+tRasc.h || 0) * 3600 + (+tRasc.min || 0) * 60);
          if (!tRasc.d || !tRasc.m.trim() || v <= 0) return tErro({ message: "preencha data, matéria e tempo." });
          tGravar({ t: Date.now(), d: tRasc.d, m: tRasc.m.trim(), top: "", s: v }); tRasc = { d: tRasc.d, m: "", h: "", min: "" }; render();
        })),
      cartao(texto("strong", "Importar totais do Aprovado"), texto("small", "Entram só no período Total."), arq),
      cartao(texto("strong", "Últimos registros"), ...recentes)];
  }
  return [botoes(["Desempenho", "Linha do tempo", "Tempo de estudo", "Tipo de estudo"], tAba, v => tAba = v),
    botoes(["Dia", "Semana", "Mês", "Ano", "Total", "Período"], tPeriodo, v => tPeriodo = v),
    tPeriodo === "Período" ? el("div", { className: "linha" }, data(tDe, v => tDe = v), data(tAte, v => tAte = v)) : "", ...corpo];
};
TELAS.splice(1, 0, "Acompanhamento");
