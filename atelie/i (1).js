// Página que o cliente vê ao aproximar o celular da etiqueta (somente leitura)
"use strict";
const codigo = (new URLSearchParams(location.search).get("t") || "").toUpperCase();
let F = null;

const zap = (numero, msg) => {
  let n = String(numero || "").replace(/\D/g, "");
  if (n.length === 10 || n.length === 11) n = "55" + n; // número brasileiro sem código do país
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(msg)}` : "";
};
const btnZap = (texto, msg) => {
  const url = zap(F.atelie.whatsapp, msg);
  return url ? `<a class="btn zap cheio" target="_blank" rel="noopener" href="${esc(url)}">${texto}</a>` : "";
};
const identidade = () => `${F.instrumento.tipo}, nº de série ${F.instrumento.numero_serie}`;
const par = (rotulo, v) => v ? `<dt>${rotulo}</dt><dd>${esc(v)}</dd>` : "";
const bloco = (titulo, v) => v ? `<h3>${titulo}</h3><p class="pre">${esc(v)}</p>` : "";

// Cada botão do menu abre uma destas seções
const SECOES = {
  historia: ["História", () => {
    const i = F.instrumento;
    return bloco("Sobre este instrumento", i.historia) + bloco("Inspiração da construção", i.inspiracao) +
      bloco("Modelo de inspiração: " + esc(i.modelo), i.modelo_detalhe) || "<p>Ainda não há história registrada.</p>";
  }],
  dados: ["Dados", () => {
    const i = F.instrumento;
    return `<h2>Dados do instrumento</h2><dl>${par("Tipo", i.tipo)}${par("Tamanho", i.tamanho)}${par("Nome", i.nome)}${par("Nº de série", i.numero_serie)}${par("Fabricante", i.fabricante)}${par("Ano", i.ano)}${par("No ateliê", i.origem === "construido" ? "Construído aqui" : "Atendido aqui")}${par("Luthier", i.luthier)}</dl>
      <h3>Construção</h3><dl>${par("Modelo de inspiração", i.modelo)}${par("Madeiras", i.madeiras)}${par("Verniz", i.verniz)}${par("Cavalete", i.cavalete)}${par("Montagem", i.montagem)}</dl>${bloco("Outros materiais", i.materiais)}`;
  }],
  manutencoes: ["Manutenções", () => `<h2>Histórico de manutenção</h2>` + (F.manutencoes.map(m => `<div class="item"><b>${esc(dataBR(m.data))}</b><p class="pre">${esc(m.servico)}</p>${m.pecas ? `<p class="suave">Peças: ${esc(m.pecas)}</p>` : ""}${m.responsavel ? `<p class="suave">Por ${esc(m.responsavel)}</p>` : ""}</div>`).join("") || "<p>Nenhuma manutenção registrada.</p>")],
  donos: ["Linha do tempo", () => `<h2>Titulares deste instrumento</h2>` + (F.proprietarios.map((d, n) => `<div class="item"><b>${esc(d.nome || "Titular " + (F.proprietarios.length - n))}</b><p class="suave">${esc(dataBR(d.inicio))} até ${d.fim ? esc(dataBR(d.fim)) : "hoje"}</p></div>`).join("") || "<p>Nenhum titular registrado.</p>")],
  arquivos: ["Fotos e documentos", () => {
    const fotos = F.arquivos.filter(a => a.tipo === "imagem" && a.drive_id);
    const resto = F.arquivos.filter(a => !fotos.includes(a));
    return `<h2>Fotos e documentos</h2><div class="fotos">${fotos.map(a => `<a target="_blank" rel="noopener" href="${esc(linkSeguro(a.url))}"><img loading="lazy" alt="${esc(a.nome)}" src="https://drive.google.com/thumbnail?id=${encodeURIComponent(a.drive_id)}&sz=w400"></a>`).join("")}</div>` +
      resto.map(a => `<div class="item"><a class="btn claro" target="_blank" rel="noopener" href="${esc(linkSeguro(a.url))}">${esc(a.nome)}</a></div>`).join("") +
      (F.arquivos.length ? "" : "<p>Nenhum arquivo publicado.</p>");
  }],
  luthier: ["O luthier", () => `<h2>${esc(F.atelie.luthier_nome)}</h2><p class="pre">${esc(F.atelie.luthier_historia || "Em breve.")}</p>`],
  contato: ["Contato", contato],
  titular: ["Trocar titular", () => F.furtado ? "<p>Transferência bloqueada. Fale com o ateliê.</p>" :
    `<h2>Trocar titular</h2><p class="suave">O pedido é analisado pelo ateliê. A troca só vale depois da aprovação.</p>
     <form id="fTit"><label for="tn">Nome do novo titular</label><input id="tn" required maxlength="100">
     <label for="tc">WhatsApp ou e-mail do novo titular</label><input id="tc" required maxlength="100">
     <label for="tm">Mensagem (opcional)</label><textarea id="tm" maxlength="500"></textarea>
     <label class="marca"><input type="checkbox" id="ta" required>Autorizo o ateliê a guardar estes dados para registrar a titularidade do instrumento.</label>
     <button class="btn cheio">Enviar pedido</button></form>`]
};

function contato() {
  const a = F.atelie;
  const insta = a.instagram.replace(/^@|^https?:\/\/(www\.)?instagram\.com\/|\/.*$/g, "");
  return `<h2>${esc(a.atelie_nome)}</h2><dl>${par("Endereço", a.endereco)}${par("E-mail", a.email_contato)}</dl>
    ${btnZap("Falar no WhatsApp", "Olá! Escaneei a etiqueta do " + (F.instrumento ? identidade() : "ateliê") + ".")}
    ${insta ? `<a class="btn claro cheio" target="_blank" rel="noopener" href="https://instagram.com/${encodeURIComponent(insta)}">Instagram</a>` : ""}
    ${/^https:/.test(a.site) ? `<a class="btn claro cheio" target="_blank" rel="noopener" href="${esc(a.site)}">Site</a>` : ""}
    <button class="btn claro cheio" id="vcf">Salvar contato</button>`;
}
function salvarContato() {
  const a = F.atelie, v = s => String(s || "").replace(/[\r\n]+/g, " ").replace(/([,;\\])/g, "\\$1");
  const txt = ["BEGIN:VCARD", "VERSION:3.0", `FN:${v(a.luthier_nome)}`, `ORG:${v(a.atelie_nome)}`, `TEL:${v(a.whatsapp)}`, `EMAIL:${v(a.email_contato)}`, "END:VCARD"].join("\r\n");
  const l = document.createElement("a");
  l.href = URL.createObjectURL(new Blob([txt], { type: "text/vcard" }));
  l.download = "luthier.vcf";
  l.click();
}

function abrir(chave) {
  document.querySelectorAll(".menu button").forEach(b => { b.classList.toggle("on", b.dataset.s === chave); b.setAttribute("aria-pressed", b.dataset.s === chave); });
  const s = $("#secao");
  s.hidden = false;
  s.innerHTML = SECOES[chave][1]();
  if ($("#vcf")) $("#vcf").onclick = salvarContato;
  if ($("#fTit")) $("#fTit").onsubmit = pedir;
  s.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function pedir(ev) {
  ev.preventDefault();
  const botao = ev.target.querySelector("button");
  botao.disabled = true;
  const nome = $("#tn").value.trim();
  const r = await api("pedirTransferencia", { codigo, nome, contato: $("#tc").value.trim(), mensagem: $("#tm").value.trim(), aceite: $("#ta").checked });
  botao.disabled = false;
  if (!r.ok) return aviso(r.erro, true);
  $("#secao").innerHTML = `<h2>Pedido registrado</h2><p>Avise o luthier para agilizar a aprovação.</p>${btnZap("Avisar pelo WhatsApp", `Olá! Pedi a troca de titular do ${identidade()} para ${nome}.`)}`;
}

function mostrar() {
  const app = $("#app");
  const a = F.atelie || {};
  const topo = titulo => `<header class="topo"><small>${esc(a.atelie_nome)}</small><h1>${esc(titulo)}</h1></header>`;
  if (F.situacao === "invalida") { app.innerHTML = '<div class="cartao"><h2>Etiqueta não reconhecida</h2><p>Confira o link ou fale com o ateliê.</p></div>'; return; }
  if (F.situacao === "livre") { app.innerHTML = topo("NFC ID " + F.numero) + `<div class="cartao"><p>Ainda não há instrumento registrado nesta etiqueta.</p></div><div class="cartao">${contato()}</div>`; $("#vcf").onclick = salvarContato; return; }
  const i = F.instrumento, ult = F.manutencoes[0];
  document.title = `${i.tipo} ${i.numero_serie} | ${a.atelie_nome}`;
  app.innerHTML = topo(i.nome || i.tipo) +
    (F.furtado ? '<div class="cartao alerta" role="alert"><h2>Instrumento com registro de furto</h2><p>Se você está com ele, fale com o ateliê.</p></div>' : "") +
    `<div class="cartao"><span class="selo">NFC ID ${esc(F.numero)}</span><p class="suave">${esc([i.tipo, i.tamanho.split(" (")[0]].filter(Boolean).join(" "))} · nº de série</p><h2>${esc(i.numero_serie)}</h2>
      <h3>Última manutenção</h3>${ult ? `<p><b>${esc(dataBR(ult.data))}</b></p><p class="pre">${esc(ult.servico)}</p>` : "<p>Nenhuma registrada.</p>"}
      ${btnZap("Agendar manutenção", `Olá! Quero agendar uma manutenção para o ${identidade()}.`)}</div>
    <nav class="menu">${Object.entries(SECOES).map(([k, s]) => `<button data-s="${k}" aria-pressed="false">${s[0]}</button>`).join("")}</nav>
    <section class="cartao" id="secao" hidden></section>`;
  app.querySelectorAll(".menu button").forEach(b => b.onclick = () => abrir(b.dataset.s));
}

(async () => {
  const r = codigo ? await api("ficha", { codigo }) : { ok: true, situacao: "invalida" };
  if (!r.ok) { $("#app").innerHTML = `<div class="cartao"><p>${esc(r.erro)}</p><button class="btn cheio" onclick="location.reload()">Tentar de novo</button></div>`; return; }
  F = r; mostrar();
})();
