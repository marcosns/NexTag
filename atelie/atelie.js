// Painel do luthier e equipe. As permissões são conferidas também no servidor.
"use strict";
let token = sessionStorage.getItem("atelie_token") || "";
let P = null;            // dados do painel
let aba = "etiquetas";
let filtro = "", statusFiltro = "";
let numeroAberto = null; // etiqueta em edição
let D = null;            // dados do instrumento aberto
const app = $("#app");
const PERFIS = { leitor: "Somente ver", editor: "Ver e editar", master: "Master (também exclui)", admin: "Administrador 3DI" };
const pode = n => P.usuario.nivel >= n;

// ── Utilidades ──
async function chamar(acao, dados = {}) {
  const r = await api(acao, { ...dados, token });
  if (!r.ok) { aviso(r.erro, true); if (r.sessao) sair(true); }
  return r;
}
function confirmar(texto) {
  const d = $("#confirma");
  $("#confirmaTxt").textContent = texto;
  return new Promise(res => {
    d.returnValue = "";
    d.querySelectorAll("button").forEach(b => b.onclick = () => d.close(b.value));
    d.onclose = () => res(d.returnValue === "sim");
    d.showModal();
  });
}
// Opções de uma lista suspensa (o valor já gravado nunca some)
const opcoes = (nome, grupo = "") => P.listas.filter(l => l.lista === nome && l.grupo === grupo).map(l => l.valor);
function suspensa(campoNome, rotulo, nomeLista, valor = "", grupo = "") {
  const itens = [...new Set([...opcoes(nomeLista, grupo), ...(valor ? [valor] : [])])];
  return lista(campoNome, rotulo, [["", "Selecione…"], ...itens.map(v => [v, v]), ...(pode(2) ? [["__novo", "+ Adicionar novo…"]] : [])], valor)
    .replace("<select ", `<select data-lista="${nomeLista}" data-grupo="${esc(grupo)}" `);
}
// Janela simples para digitar um texto
function perguntar(titulo) {
  return new Promise(res => {
    const d = document.createElement("dialog");
    d.innerHTML = `<form method="dialog"><h2>${esc(titulo)}</h2><input maxlength="120" required><div class="linha" style="margin-top:16px;justify-content:flex-end"><button type="button" class="btn claro">Cancelar</button><button class="btn" value="ok">Adicionar</button></div></form>`;
    document.body.appendChild(d);
    d.querySelector("button").onclick = () => d.close();
    d.onclose = () => { res(d.returnValue === "ok" ? d.querySelector("input").value.trim() : ""); d.remove(); };
    d.showModal();
  });
}
async function atualizarPainel() { const r = await chamar("painel"); if (r.ok) P = r; return r.ok; }
// Ao escolher "+ Adicionar novo", grava a opção e já a seleciona
function ligarSuspensas(aoMudar) {
  app.querySelectorAll("select[data-lista]").forEach(s => s.onchange = async () => {
    if (s.value === "__novo") {
      const valor = await perguntar("Nova opção");
      s.value = "";
      if (valor && (await chamar("salvarLista", { dados: { lista: s.dataset.lista, grupo: s.dataset.grupo, valor } })).ok) {
        await atualizarPainel();
        s.add(new Option(valor, valor), s.options.length - 1);
        s.value = valor;
      }
    }
    if (aoMudar) aoMudar(s);
  });
}

// Campos de formulário
const campo = (nome, rotulo, valor = "", extra = "") => `<div><label>${rotulo}<input name="${nome}" value="${esc(valor)}" ${extra}></label></div>`;
const area = (nome, rotulo, valor = "") => `<label>${rotulo}<textarea name="${nome}">${esc(valor)}</textarea></label>`;
const lista = (nome, rotulo, opcoes, valor) => `<div><label>${rotulo}<select name="${nome}">${opcoes.map(([v, t]) => `<option value="${esc(v)}"${v === valor ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label></div>`;
const marca = (nome, rotulo, sim) => `<label class="marca"><input type="checkbox" name="${nome}"${sim ? " checked" : ""}>${rotulo}</label>`;
const salvarBtn = t => pode(2) ? `<button class="btn cheio">${t}</button>` : "";
function valores(form) {
  const o = Object.fromEntries(new FormData(form));
  form.querySelectorAll("input[type=checkbox]").forEach(c => o[c.name] = c.checked);
  return o;
}
function aoEnviar(seletor, fn) {
  app.querySelectorAll(seletor).forEach(f => f.onsubmit = async ev => {
    ev.preventDefault();
    const b = f.querySelector("button:not([type=button])");
    if (b) b.disabled = true;
    try { await fn(valores(f), f); } finally { if (b) b.disabled = false; }
  });
}
const clique = (seletor, fn) => app.querySelectorAll(seletor).forEach(b => b.onclick = () => fn(b.dataset, b));

// ── Entrada ──
function telaLogin() {
  app.innerHTML = `<header class="topo"><small>NexTag</small><h1>Painel do ateliê</h1></header>
    <form class="cartao" id="fLogin">${campo("email", "E-mail", "", 'type="email" required autocomplete="username"')}
    ${campo("senha", "Senha", "", 'type="password" required autocomplete="current-password"')}
    <button class="btn cheio">Entrar</button><button type="button" class="btn claro cheio" id="esq">Esqueci minha senha</button></form>`;
  aoEnviar("#fLogin", async v => {
    const r = await api("entrar", v);
    if (!r.ok) return aviso(r.erro, true);
    token = r.token; sessionStorage.setItem("atelie_token", token);
    await carregar();
  });
  $("#esq").onclick = async () => {
    const email = $("#fLogin [name=email]").value.trim();
    if (!email) return aviso("Digite seu e-mail primeiro.", true);
    const r = await api("esqueci", { email });
    aviso(r.ok ? r.mensagem : r.erro, !r.ok);
  };
}
function sair(semServidor) {
  if (!semServidor) api("sair", { token });
  token = ""; P = null; numeroAberto = null; sessionStorage.removeItem("atelie_token");
  telaLogin();
}
async function carregar() {
  const r = await chamar("painel");
  if (!r.ok) { if (!r.sessao) telaLogin(); return; }
  P = r; await desenhar();
}

// ── Estrutura ──
async function desenhar() {
  if (numeroAberto) return telaInstrumento();
  const abas = [["etiquetas", "NFC ID", 1], ["pedidos", `Pedidos (${P.solicitacoes.length})`, 1], ["atelie", "Ateliê", 3], ["opcoes", "Opções", 2], ["usuarios", "Usuários", 3], ["historico", "Histórico", 3]].filter(a => pode(a[2]));
  app.innerHTML = `<header class="topo"><small>${esc(P.config.atelie_nome)}</small><h1>Painel</h1>${pode(4) ? "" : `<small>${esc(P.usuario.nome)}</small>`}</header>
    <nav class="abas">${abas.map(a => `<button data-a="${a[0]}" class="${aba === a[0] ? "on" : ""}">${a[1]}</button>`).join("")}<button id="sair">Sair</button></nav><div id="conteudo"><div class="cartao">Carregando…</div></div>`;
  clique(".abas [data-a]", d => { aba = d.a; desenhar(); });
  $("#sair").onclick = () => sair();
  await ({ etiquetas: telaEtiquetas, pedidos: telaPedidos, atelie: telaAtelie, opcoes: telaOpcoes, usuarios: telaUsuarios, historico: telaHistorico })[aba]();
}

// ── Etiquetas ──
function telaEtiquetas() {
  $("#conteudo").innerHTML = `<div class="cartao"><div class="duas"><div><label>Buscar<input id="busca" placeholder="NFC ID, tipo, nome ou série" value="${esc(filtro)}"></label></div>
      ${lista("st", "Situação", [["", "Todas"], ["estoque", "Em estoque"], ["em_uso", "Em uso"], ["anulada", "Anuladas"]], statusFiltro)}</div><div class="grade" id="grade"></div></div>
    ${pode(2) && !pode(4) ? `<form class="cartao" id="fPedir"><h2>Solicitar mais etiquetas</h2>${lista("quantidade", "Quantidade", [["10", "10"], ["50", "50"], ["100", "100"]], "10")}${campo("observacao", "Observação (opcional)")}<button class="btn cheio">Enviar pedido</button><div id="respPedido"></div></form>` : ""}
    ${pode(4) ? `<form class="cartao" id="fLote"><h2>Fornecer etiquetas (área 3DI)</h2>${campo("quantidade", "Quantidade (ex.: 10, 50 ou 100)", "10", 'type="number" min="1" max="200" required')}
      <button class="btn cheio">Gerar</button><button type="button" class="btn claro cheio" id="csv">Baixar lista de links (CSV)</button></form>` : ""}`;
  const grade = () => {
    const q = filtro.toLowerCase();
    const l = P.etiquetas.filter(e => (!statusFiltro || e.status === statusFiltro) &&
      [e.numero, e.instrumento?.tipo, e.instrumento?.nome, e.instrumento?.numero_serie].join(" ").toLowerCase().includes(q));
    $("#grade").innerHTML = l.map(e => `<button class="etq" data-n="${esc(e.numero)}"><b>NFC ID ${esc(e.numero)}</b>
      <span class="selo ${esc(e.instrumento?.situacao === "furtado" ? "furtado" : e.status)}">${e.instrumento?.situacao === "furtado" ? "furtado" : { estoque: "em estoque", em_uso: "em uso", anulada: "anulada" }[e.status]}</span>
      <div>${e.instrumento ? esc(e.instrumento.tipo + " · " + e.instrumento.numero_serie) : "sem instrumento"}</div></button>`).join("") || "<p>Nenhuma etiqueta.</p>";
    clique(".etq", d => { numeroAberto = d.n; telaInstrumento(); });
  };
  grade();
  $("#busca").oninput = e => { filtro = e.target.value; grade(); };
  $("[name=st]").onchange = e => { statusFiltro = e.target.value; grade(); };
  aoEnviar("#fPedir", async v => {
    if (!(await confirmar(`Pedir ${v.quantidade} etiquetas?`))) return;
    const r = await chamar("pedirEtiquetas", { quantidade: Number(v.quantidade), observacao: v.observacao });
    if (!r.ok) return;
    $("#respPedido").innerHTML = `<p style="margin-top:12px">${r.enviado ? "Pedido enviado por e-mail." : "O e-mail não saiu. Envie pelo WhatsApp."}</p><a class="btn zap cheio" target="_blank" rel="noopener" href="${esc(linkSeguro(r.whatsapp))}">Avisar pelo WhatsApp</a>`;
  });
  aoEnviar("#fLote", async v => {
    if (!(await confirmar(`Gerar ${v.quantidade} etiquetas novas?`))) return;
    if ((await chamar("gerarLote", { quantidade: Number(v.quantidade) })).ok) { aviso("Pacote gerado."); await carregar(); }
  });
  if ($("#csv")) $("#csv").onclick = () => baixar("etiquetas.csv", new Blob(["\ufeffnumero;lote;situacao;link\n" + P.etiquetas.map(e => `${e.numero};${e.lote};${e.status};${e.link}`).join("\n")], { type: "text/csv" }));
}
function baixar(nome, blob) {
  const l = document.createElement("a");
  l.href = URL.createObjectURL(blob); l.download = nome; l.click();
  setTimeout(() => URL.revokeObjectURL(l.href), 5000);
}

// ── Instrumento ──
async function telaInstrumento() {
  const e = P.etiquetas.find(x => x.numero === numeroAberto);
  const r = await chamar("instrumento", { numero: numeroAberto });
  if (!r.ok) return;
  D = r;
  const i = r.instrumento || { tipo: "Violino", origem: "construido", situacao: "normal", luthier: P.config.luthier_nome };
  const tem = !!r.instrumento;
  const marcadas = (i.madeiras || "").split(", ").filter(Boolean);
  const madeiras = [...new Set([...opcoes("madeira"), ...marcadas])];
  app.innerHTML = `<header class="topo"><small>${tem ? esc(i.nome || i.tipo) : "Novo instrumento"}</small><h1 class="nfcid">NFC ID ${esc(e.numero)}</h1></header>
    <nav class="abas"><button id="voltar">← Voltar</button><button id="ver">Ver como cliente</button><button id="copiar">Copiar link</button></nav>
    <form id="fInst">
      <div class="cartao"><h2>Instrumento</h2><div class="duas">
        ${suspensa("tipo", "Tipo de instrumento *", "tipo", i.tipo)}<div id="boxTam">${suspensa("tamanho", "Tamanho", "tamanho", i.tamanho, i.tipo)}</div>
        ${campo("numero_serie", "Número de série *", i.numero_serie, "required")}${campo("nome", "Nome do instrumento", i.nome)}
        ${campo("fabricante", "Fabricante", i.fabricante)}${campo("ano", "Ano", i.ano)}
        ${lista("origem", "Origem", [["construido", "Construído no ateliê"], ["reparado", "De outro fabricante / reparado"]], i.origem)}
        ${suspensa("luthier", "Luthier responsável", "luthier", i.luthier)}
        ${lista("situacao", "Situação", [["normal", "Normal"], ["furtado", "Furtado ou roubado"]], i.situacao)}</div></div>
      <div class="cartao"><h2>Construção</h2><div class="duas">
        ${suspensa("modelo", "Modelo de inspiração", "modelo", i.modelo)}${suspensa("verniz", "Verniz (tipo)", "verniz", i.verniz)}
        ${suspensa("cavalete", "Cavalete", "cavalete", i.cavalete)}${suspensa("montagem", "Montagem", "montagem", i.montagem)}</div>
        <label>Madeiras</label><div class="linha" id="boxMad">${madeiras.map(m => `<label class="marca"><input type="checkbox" data-madeira value="${esc(m)}"${marcadas.includes(m) ? " checked" : ""}>${esc(m)}</label>`).join("")}</div>
        ${pode(2) ? '<button type="button" class="btn claro" id="novaMad">+ Adicionar madeira</button>' : ""}
        ${area("materiais", "Outros materiais", i.materiais)}</div>
      <div class="cartao"><h2>História do instrumento</h2>${area("historia", "História", i.historia)}${area("inspiracao", "Inspiração da construção", i.inspiracao)}
        ${lista("lembrete_meses", "Lembrete de manutenção ao proprietário", [["", "Padrão do ateliê"], ["0", "Não enviar"], ["3", "A cada 3 meses"], ["6", "A cada 6 meses"], ["12", "A cada 12 meses"], ["24", "A cada 24 meses"]], i.lembrete_meses || "")}
        ${salvarBtn("Salvar instrumento")}
        ${tem && pode(3) ? '<button type="button" class="btn perigo cheio" id="excInst">Excluir dados deste NFC ID</button>' : ""}
        ${!tem && pode(4) ? `<button type="button" class="btn perigo cheio" id="anular">${e.status === "anulada" ? "Reativar etiqueta" : "Anular etiqueta"}</button>` : ""}</div></form>
    ${tem ? blocoDonos() + blocoManutencoes() + blocoArquivos() : '<div class="cartao suave">Salve o instrumento para liberar proprietário, manutenções e arquivos.</div>'}`;
  // Trocar o tipo troca as opções de tamanho
  const mudou = s => {
    if (s.dataset.lista !== "tipo") return;
    $("#boxTam").innerHTML = suspensa("tamanho", "Tamanho", "tamanho", "", s.value);
    ligarSuspensas(mudou);
  };
  ligarSuspensas(mudou);
  if ($("#novaMad")) $("#novaMad").onclick = async () => {
    const valor = await perguntar("Nova madeira");
    if (valor && (await chamar("salvarLista", { dados: { lista: "madeira", valor } })).ok) {
      await atualizarPainel();
      $("#boxMad").insertAdjacentHTML("beforeend", `<label class="marca"><input type="checkbox" data-madeira value="${esc(valor)}" checked>${esc(valor)}</label>`);
    }
  };
  if (!pode(2)) app.querySelectorAll("input,select,textarea").forEach(c => c.disabled = true);
  $("#voltar").onclick = () => { numeroAberto = null; carregar(); };
  $("#ver").onclick = () => window.open(e.link, "_blank", "noopener");
  $("#copiar").onclick = () => navigator.clipboard.writeText(e.link).then(() => aviso("Link copiado."), () => prompt("Copie o link:", e.link));
  const gravar = async (acao, dados, msg = "Salvo.") => {
    if (!(await chamar(acao, { numero: numeroAberto, ...dados })).ok) return false;
    aviso(msg);
    const p = await chamar("painel"); if (p.ok) { P = p; await telaInstrumento(); }
    return true;
  };
  aoEnviar("#fInst", v => {
    v.madeiras = [...app.querySelectorAll("[data-madeira]:checked")].map(c => c.value).join(", ");
    return gravar("salvarInstrumento", { dados: v });
  });
  aoEnviar(".fMan", (v, f) => gravar("salvarManutencao", { id: f.dataset.id, dados: v }));
  aoEnviar("#fTransf", async v => {
    if (D.proprietarios.some(d => !d.fim) && !(await confirmar("Encerrar o titular atual e registrar " + v.nome + "?"))) return;
    await gravar("transferir", { dados: v });
  });
  aoEnviar(".fDono", (v, f) => gravar("editarProprietario", { id: f.dataset.id, dados: v }));
  aoEnviar("#fArq", async (v, f) => {
    const arq = f.arquivo.files[0];
    const dados = { nome: v.nome, publico: v.publico, url: v.url };
    if (arq) {
      if (arq.size > 8 * 1024 * 1024) return aviso("Arquivo maior que 8 MB.", true);
      dados.mime = arq.type;
      dados.conteudo = await new Promise(res => { const l = new FileReader(); l.onload = () => res(l.result.split(",")[1]); l.readAsDataURL(arq); });
    } else if (!v.url) return aviso("Escolha um arquivo ou cole um link.", true);
    aviso("Enviando…");
    await gravar("enviarArquivo", dados);
  });
  clique("[data-publicar]", d => gravar("salvarArquivo", { id: d.publicar, publico: d.v === "sim" }));
  clique("[data-baixar]", async d => {
    const a = await chamar("baixarArquivo", { id: d.baixar });
    if (a.ok) baixar(a.nome + "." + a.mime.split("/")[1], new Blob([Uint8Array.from(atob(a.conteudo), c => c.charCodeAt(0))], { type: a.mime }));
  });
  clique("[data-excluir]", async d => {
    if (await confirmar("Deseja realmente excluir " + d.rotulo + "?")) await gravar("excluir", { tipo: d.excluir, id: d.id }, "Excluído.");
  });
  if ($("#excInst")) $("#excInst").onclick = async () => {
    if (await confirmar(`Deseja realmente excluir o instrumento da etiqueta ${numeroAberto}? Ela volta para o estoque.`)) await gravar("excluir", { tipo: "instrumento" }, "Excluído.");
  };
  if ($("#anular")) $("#anular").onclick = async () => {
    if (await confirmar("Confirma a mudança de situação desta etiqueta?")) await gravar("anularEtiqueta", {});
  };
}
const excluirBtn = (tipo, id, rotulo) => pode(3) ? `<button type="button" class="btn perigo" data-excluir="${tipo}" data-id="${esc(id)}" data-rotulo="${rotulo}">Excluir</button>` : "";
function formMan(m) {
  return `<form class="fMan" data-id="${esc(m.id || "")}"><div class="duas">${campo("data", "Data", m.data, 'type="date" required')}${campo("responsavel", "Responsável", m.responsavel)}</div>
    ${area("servico", "Serviço ou reparo *", m.servico)}${campo("pecas", "Peças trocadas", m.pecas)}${marca("publico", "Mostrar ao cliente", m.publico !== "nao")}${salvarBtn("Salvar manutenção")}</form>`;
}
function blocoManutencoes() {
  return `<div class="cartao"><h2>Manutenções</h2>${D.manutencoes.map(m => `<details class="item"><summary><b>${esc(dataBR(m.data))}</b> ${esc(m.servico.slice(0, 60))}</summary>${formMan(m)}<p>${excluirBtn("manutencao", m.id, "esta manutenção")}</p></details>`).join("")}
    ${pode(2) ? `<details class="item"><summary><b>+ Nova manutenção</b></summary>${formMan({ responsavel: P.usuario.nome })}</details>` : ""}</div>`;
}
function camposDono(d) {
  return `<div class="duas">${campo("nome", "Nome completo *", d.nome, "required")}${campo("documento", "Documento (opcional)", pode(2) ? d.documento : d.documento ? "•••" : "")}
    ${campo("email", "E-mail do proprietário", d.email, 'type="email"')}${campo("contato", "Telefone / WhatsApp", d.contato)}${campo("inicio", "Desde", d.inicio, 'type="date"')}</div>
    ${campo("observacao", "Observação interna", d.observacao)}${marca("aceita_lembrete", "Autoriza receber lembretes de manutenção por e-mail", d.aceita_lembrete === "sim")}
    ${marca("exibir_nome", "Mostrar o nome na linha do tempo pública (com autorização)", d.exibir_nome === "sim")}`;
}
function blocoDonos() {
  return `<div class="cartao"><h2>Proprietário</h2><p class="suave">Documento, e-mail e telefone nunca aparecem para quem lê a etiqueta.</p>${D.proprietarios.map(d => `<details class="item"><summary><b>${esc(d.nome)}</b> <span class="suave">${esc(dataBR(d.inicio))} até ${d.fim ? esc(dataBR(d.fim)) : "hoje"}</span></summary>
      <form class="fDono" data-id="${esc(d.id)}">${camposDono(d)}${campo("fim", "Até", d.fim, 'type="date"')}${salvarBtn("Corrigir dados")}</form><p>${excluirBtn("proprietario", d.id, "este proprietário do histórico")}</p></details>`).join("")}
    ${pode(2) ? `<details class="item"${D.proprietarios.length ? "" : " open"}><summary><b>+ Registrar proprietário ou transferência</b></summary><form id="fTransf">${camposDono({})}${salvarBtn("Registrar proprietário")}</form></details>` : ""}</div>`;
}
function blocoArquivos() {
  return `<div class="cartao"><h2>Fotos e documentos</h2>${D.arquivos.map(a => `<div class="item"><div class="linha"><b>${esc(a.nome)}</b><span class="selo">${a.publico === "sim" ? "público" : "interno"}</span></div><div class="linha">
      ${a.drive_id ? `<button type="button" class="btn claro" data-baixar="${esc(a.id)}">Baixar</button>` : `<a class="btn claro" target="_blank" rel="noopener" href="${esc(linkSeguro(a.url))}">Abrir</a>`}
      ${pode(2) ? `<button type="button" class="btn claro" data-publicar="${esc(a.id)}" data-v="${a.publico === "sim" ? "nao" : "sim"}">${a.publico === "sim" ? "Tornar interno" : "Mostrar ao cliente"}</button>` : ""}${excluirBtn("arquivo", a.id, "este arquivo")}</div></div>`).join("")}
    ${pode(2) ? `<form id="fArq" class="item">${campo("nome", "Nome do arquivo *", "", "required")}
      <label>Enviar PDF, imagem ou áudio (até 8 MB)<input type="file" name="arquivo" accept="application/pdf,image/jpeg,image/png,image/webp,audio/mpeg,audio/mp4,audio/wav"></label>
      ${campo("url", "ou cole um link (https://…)", "", 'type="url"')}${marca("publico", "Mostrar ao cliente", false)}<button class="btn cheio">Adicionar</button></form>` : ""}</div>`;
}

// ── Pedidos de transferência ──
function telaPedidos() {
  $("#conteudo").innerHTML = `<div class="cartao"><h2>Pedidos de troca de titular</h2><p class="suave">Confirme com o titular atual antes de aprovar.</p>${P.solicitacoes.map(s => `<div class="item">
    <b>Etiqueta ${esc(s.numero)}: ${esc(s.novo_nome)}</b><p>${esc(s.contato)}</p><p class="pre">${esc(s.mensagem)}</p><p class="suave">${esc(s.criada_em)}</p>
    ${pode(2) ? `<div class="linha"><button class="btn" data-r="${esc(s.id)}" data-v="sim">Aprovar</button><button class="btn perigo" data-r="${esc(s.id)}" data-v="nao">Recusar</button></div>` : ""}</div>`).join("") || "<p>Nenhum pedido pendente.</p>"}</div>`;
  clique("[data-r]", async d => {
    if (!(await confirmar(d.v === "sim" ? "Aprovar a troca de titular?" : "Recusar este pedido?"))) return;
    if ((await chamar("resolverSolicitacao", { id: d.r, aprovar: d.v === "sim" })).ok) { aviso("Pedido resolvido."); await carregar(); }
  });
}

// ── Dados do ateliê ──
function telaAtelie() {
  const c = P.config;
  const historia = nome => P.listas.find(l => l.lista === "luthier" && l.valor === nome)?.detalhe || "";
  $("#conteudo").innerHTML = `<form class="cartao" id="fAt"><h2>Dados mostrados ao cliente</h2><div class="duas">${campo("atelie_nome", "Nome do ateliê", c.atelie_nome)}
    ${suspensa("luthier_nome", "Nome do luthier", "luthier", c.luthier_nome)}${suspensa("whatsapp", "WhatsApp com DDD", "whatsapp", c.whatsapp)}${suspensa("email_contato", "E-mail de contato", "email", c.email_contato)}
    ${campo("instagram", "Instagram", c.instagram)}${campo("site", "Site (https://)", c.site)}</div>
    ${campo("endereco", "Endereço", c.endereco)}
    <h3>História do luthier</h3><p class="pre" id="bio"></p><p class="suave">Vem do nome selecionado. Para editar, use a aba Opções.</p>
    <h3>Avisos e lembretes</h3>${campo("email_avisos", "E-mail que recebe os avisos", c.email_avisos)}${lista("avisar_email", "Avisar a cada alteração", [["sim", "Sim"], ["nao", "Não, só registrar no histórico"]], c.avisar_email)}
    ${lista("lembrete_meses", "Sugerir manutenção ao proprietário", [["0", "Não enviar"], ["3", "A cada 3 meses"], ["6", "A cada 6 meses"], ["12", "A cada 12 meses"], ["24", "A cada 24 meses"]], c.lembrete_meses || "0")}
    <button class="btn cheio">Salvar</button></form>`;
  const bio = nome => $("#bio").textContent = historia(nome) || "Sem história cadastrada.";
  bio(c.luthier_nome);
  ligarSuspensas(s => { if (s.dataset.lista === "luthier") bio(s.value); });
  aoEnviar("#fAt", async v => { if ((await chamar("salvarAtelie", { dados: v })).ok) { aviso("Salvo."); await carregar(); } });
}

const TITULOS = { tipo: "Tipos de instrumento", tamanho: "Tamanhos", modelo: "Modelos de inspiração", madeira: "Madeiras", verniz: "Vernizes", cavalete: "Cavaletes", montagem: "Montagem", luthier: "Luthiers", whatsapp: "WhatsApp", email: "E-mails de contato" };
const abertas = new Set(); // listas que estavam abertas
function telaOpcoes() {
  const comTexto = { luthier: "Breve história", modelo: "Sobre este modelo" };
  const form = (nome, grupo, item = {}) => `<form class="fOp item" data-id="${esc(item.id || "")}" data-lista="${nome}" data-grupo="${esc(grupo)}">
    <div class="linha"><input name="valor" value="${esc(item.valor || "")}" placeholder="Nova opção" required style="flex:1;min-width:120px"><button class="btn">${item.id ? "Salvar" : "Adicionar"}</button>
    ${item.id && pode(3) ? `<button type="button" class="btn perigo" data-tirar="${esc(item.id)}" data-rotulo="${esc(item.valor)}">Excluir</button>` : ""}</div>
    ${comTexto[nome] ? area("detalhe", comTexto[nome], item.detalhe) : ""}</form>`;
  const corpo = (nome, grupo) => P.listas.filter(l => l.lista === nome && l.grupo === grupo).map(l => form(nome, grupo, l)).join("") + form(nome, grupo);
  const secao = (chave, titulo, html) => `<details class="cartao" data-k="${esc(chave)}"${abertas.has(chave) ? " open" : ""}><summary><h2 style="display:inline">${esc(titulo)}</h2></summary>${html}</details>`;
  $("#conteudo").innerHTML = `<p class="cartao suave">Renomear uma opção atualiza os instrumentos que já a usam.</p>` + Object.entries(TITULOS).map(([nome, titulo]) =>
    nome === "tamanho" ? opcoes("tipo").map(t => secao("tamanho" + t, "Tamanhos: " + t, corpo("tamanho", t))).join("") : secao(nome, titulo, corpo(nome, ""))).join("");
  app.querySelectorAll("details[data-k]").forEach(d => d.ontoggle = () => d.open ? abertas.add(d.dataset.k) : abertas.delete(d.dataset.k));
  const recarregar = async () => { if (await atualizarPainel()) telaOpcoes(); };
  aoEnviar(".fOp", async (v, f) => {
    if ((await chamar("salvarLista", { id: f.dataset.id, dados: { ...v, lista: f.dataset.lista, grupo: f.dataset.grupo } })).ok) { aviso("Salvo."); await recarregar(); }
  });
  clique("[data-tirar]", async d => {
    if (!(await confirmar(`Deseja realmente excluir a opção "${d.rotulo}"?`))) return;
    if ((await chamar("excluir", { tipo: "opcao", id: d.tirar })).ok) { aviso("Excluído."); await recarregar(); }
  });
}

// ── Usuários ──
async function telaUsuarios() {
  const r = await chamar("usuarios");
  if (!r.ok) return;
  const perfis = Object.entries(PERFIS).filter(([k]) => k !== "admin");
  const form = u => `<form class="fUsr" data-id="${esc(u.id || "")}"><div class="duas">${campo("nome", "Nome", u.nome, "required")}${campo("email", "E-mail", u.email, 'type="email" required')}${lista("perfil", "Permissão", perfis, u.perfil || "leitor")}</div>
    ${u.id ? marca("ativo", "Acesso ativo", u.ativo === "sim") : ""}<button class="btn cheio">${u.id ? "Salvar" : "Criar e enviar convite"}</button></form>`;
  $("#conteudo").innerHTML = `<div class="cartao"><h2>Usuários</h2>${r.usuarios.map(u => `<details class="item"><summary><b>${esc(u.nome)}</b> <span class="selo">${esc(PERFIS[u.perfil])}</span> <span class="suave">${u.ativo !== "sim" ? "desativado" : u.tem_senha ? "" : "aguardando senha"}</span></summary>${form(u)}
    <button type="button" class="btn claro cheio" data-convite="${esc(u.id)}">Enviar link de senha</button></details>`).join("")}<details class="item"><summary><b>+ Novo usuário</b></summary>${form({})}</details></div>`;
  aoEnviar(".fUsr", async (v, f) => {
    if (f.dataset.id && !v.ativo && !(await confirmar("Desativar o acesso de " + v.nome + "?"))) return;
    if ((await chamar("salvarUsuario", { id: f.dataset.id, dados: v })).ok) { aviso("Salvo."); await telaUsuarios(); }
  });
  clique("[data-convite]", async d => { if ((await chamar("convidar", { id: d.convite })).ok) aviso("Link enviado por e-mail."); });
}

// ── Histórico ──
async function telaHistorico() {
  const r = await chamar("historico");
  if (!r.ok) return;
  $("#conteudo").innerHTML = `<div class="cartao"><h2>Histórico de alterações</h2>${r.historico.map(h => `<div class="item"><b>${esc(h.acao)}</b> · ${esc(h.alvo)}<p class="suave">${esc(h.data)} · ${esc(h.usuario)}</p><p class="suave">${esc(h.detalhes)}</p></div>`).join("") || "<p>Nada ainda.</p>"}</div>`;
}

token ? carregar() : telaLogin();
