// Funções usadas por todas as páginas
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const linkSeguro = u => /^https:\/\//i.test(u || "") ? u : "#";
const dataBR = d => /^\d{4}-\d{2}-\d{2}/.test(d || "") ? d.slice(0, 10).split("-").reverse().join("/") : (d || "");

// Chama o Apps Script por POST. "text/plain" evita a verificação extra (preflight) do navegador.
async function api(acao, dados = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 60000);
  try {
    const r = await fetch(window.CONFIG.API_URL, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ acao, ...dados }), signal: ctrl.signal
    });
    return await r.json();
  } catch (e) {
    return { ok: false, erro: "Sem resposta do servidor. Verifique a conexão." };
  } finally { clearTimeout(t); }
}

function aviso(msg, erro) {
  let el = $("#aviso");
  if (!el) { el = document.createElement("div"); el.id = "aviso"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = msg;
  el.className = "ver" + (erro ? " erro" : "");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.className = "", 3500);
}

// Assinatura no rodapé de todas as páginas
document.body.insertAdjacentHTML("beforeend", '<footer class="rodape">Desenvolvido por <a href="mailto:3di.printer3d@gmail.com">3DI Printer 3D</a></footer>');
