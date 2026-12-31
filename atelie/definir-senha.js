"use strict";
const codigo = new URLSearchParams(location.search).get("codigo");
history.replaceState(null, "", location.pathname); // tira o código da barra de endereço
$("#f").onsubmit = async ev => {
  ev.preventDefault();
  if ($("#s1").value !== $("#s2").value) return aviso("As senhas não são iguais.", true);
  const r = await api("definirSenha", { codigo, senha: $("#s1").value });
  if (!r.ok) return aviso(r.erro, true);
  $("#f").innerHTML = '<h2>Senha definida</h2><a class="btn cheio" href="atelie.html">Entrar no painel</a>';
};
