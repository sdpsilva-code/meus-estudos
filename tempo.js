// Cronômetro e histórico de tempo: pertencem à conta, não ao edital
let tLista = [], tBase, tParar, tPeriodo = "Semana", tRel = { m: "", top: "", acc: 0, ini: 0 }, tRasc = { d: "", m: "", h: "", min: "" };
try { tRel = JSON.parse(localStorage.getItem("relogio")) || tRel; } catch (e) {}
const tGuardar = () => { try { localStorage.setItem("relogio", JSON.stringify(tRel)); } catch (e) {} };
const tSeg = () => Math.floor(tRel.acc + (tRel.ini ? (Date.now() - tRel.ini) / 1000 : 0));
const tFmt = s => `${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, "0")}m ${String(s % 60).padStart(2, "0")}s`;
const tErro = e => document.getElementById("aviso").textContent = "Tempo: " + e.message;
const tSoma = l => l.reduce((a, r) => a + r.s, 0);
const tMaterias = () => [...new Set([...conta.editais.flatMap(e => e.disciplinas.map(d => d.nome)), ...tLista.map(r => r.m), "Simulados", "Redação"])].sort();
const tCor = m => `hsl(${tMaterias().indexOf(m) * 137 % 360} 70% 52%)`;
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
    if (s > 0) tGravar({ t: Date.now(), d: tRel.inicio || dia(), m: tRel.m, top: tRel.top, s });
    tRel = { m: tRel.m, top: tRel.top, acc: 0, ini: 0 }; tGuardar(); tDesenharBarra();
  }) : "";
  tBarra.replaceChildren(sel("Matéria", tMaterias(), tRel.m, v => { tRel.m = v; tRel.top = ""; }),
    sel("Tópico", disc ? disc.topicos.map(t => t.nome) : [], tRel.top, v => tRel.top = v), visor, alternar, salvarT);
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
    if (tela === "Tempo" && !/INPUT|SELECT/.test(document.activeElement.tagName)) render();
  }, tErro);
});

views.Tempo = () => {
  const ano = dia().slice(0, 4);
  let chaves, chave, rotulo;
  if (tPeriodo === "Semana" || tPeriodo === "Mês") {
    const n = tPeriodo === "Semana" ? 7 : 30;
    chaves = Array.from({ length: n }, (_, i) => dia(i - n + 1)); chave = r => r.d; rotulo = k => k.slice(8);
  } else if (tPeriodo === "Ano") {
    chaves = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, "0")}`); chave = r => r.d.slice(0, 7); rotulo = k => k.slice(5);
  } else {
    chaves = [...new Set(tLista.map(r => r.d.slice(0, 4)))].sort(); chave = r => r.d.slice(0, 4); rotulo = k => k;
  }
  const lista = tLista.filter(r => chaves.includes(chave(r)));
  const porM = l => Object.entries(l.reduce((a, r) => (a[r.m] = (a[r.m] || 0) + r.s, a), {})).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...chaves.map(k => tSoma(lista.filter(r => chave(r) === k))));
  const grafico = el("div", { className: "grafico" }, ...chaves.map(k => {
    const l = lista.filter(r => chave(r) === k);
    const col = el("div", { className: "col", title: tFmt(tSoma(l)) }, ...porM(l).map(([m, s]) => {
      const p = el("i"); p.style.height = (100 * s / max) + "%"; p.style.background = tCor(m); return p;
    }));
    return el("div", { className: "dia" }, col, texto("small", rotulo(k)));
  }));
  const legenda = porM(lista).map(([m, s]) => {
    const bola = el("span", { className: "bola" }); bola.style.background = tCor(m);
    return el("div", { className: "linha topico" }, el("span", {}, bola, m), texto("span", `${tFmt(s)} (${Math.round(100 * s / tSoma(lista))}%)`));
  });
  const campo = (k, tipo, dica) => { const c = el("input", { type: tipo, placeholder: dica, value: tRasc[k] }); c.oninput = () => tRasc[k] = c.value; return c; };
  const materia = campo("m", "text", "Matéria"); materia.setAttribute("list", "tmaterias");
  const manual = cartao(texto("strong", "Lançar tempo manualmente"), campo("d", "date", ""), materia,
    el("datalist", { id: "tmaterias" }, ...tMaterias().map(m => el("option", { value: m }))),
    campo("h", "number", "Horas"), campo("min", "number", "Minutos"),
    botao("Lançar", () => {
      const s = Math.round((+tRasc.h || 0) * 3600 + (+tRasc.min || 0) * 60);
      if (!tRasc.d || !tRasc.m.trim() || s <= 0) return tErro({ message: "preencha data, matéria e tempo." });
      tGravar({ t: Date.now(), d: tRasc.d, m: tRasc.m.trim(), top: "", s }); tRasc = { d: tRasc.d, m: "", h: "", min: "" }; render();
    }));
  const recentes = [...tLista].sort((a, b) => b.t - a.t).slice(0, 10).map(r => {
    const x = botao("Excluir", () => { x.textContent = "Confirmar exclusão"; x.onclick = () => tBase.collection("tempo").doc(r.d.slice(0, 7)).set({ r: firebase.firestore.FieldValue.arrayRemove(r) }, { merge: true }).catch(tErro); }, "x");
    return el("div", { className: "linha topico" }, el("div", {}, texto("div", `${r.m} · ${tFmt(r.s)}`), texto("small", br(r.d) + (r.top ? " · " + r.top : ""))), x);
  });
  return [
    el("div", { className: "linha" }, ...["Semana", "Mês", "Ano", "Total"].map(p => botao(p, () => { tPeriodo = p; render(); }, p === tPeriodo ? "sel" : ""))),
    cartao(texto("div", tFmt(tSoma(lista)), "numero"), grafico, ...legenda),
    manual, cartao(texto("strong", "Últimos registros"), ...recentes)
  ];
};
TELAS.splice(1, 0, "Tempo");
