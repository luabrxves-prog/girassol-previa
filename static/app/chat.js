/* DesceAí — atendimento automático do site.
   Respostas prontas (portaria/duvidas.py), sem inteligência artificial e sem enviar nada a servidor:
   o que o visitante digita só é usado aqui, para achar a resposta, e no texto do WhatsApp se ele escolher falar com a gente. */
(function () {
  "use strict";
  var botao = document.getElementById("chat-abrir");
  var painel = document.getElementById("chat-painel");
  var fonte = document.getElementById("dados-chat");
  if (!botao || !painel || !fonte) return;

  var dados = JSON.parse(fonte.textContent);
  var lista = painel.querySelector("#chat-mensagens");
  var form = painel.querySelector("#chat-form");
  var campo = painel.querySelector("#chat-texto");
  var zapRodape = painel.querySelector("#chat-zap");
  var zapBase = botao.getAttribute("data-whatsapp");
  var calmo = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var iniciado = false;

  var porId = {};
  dados.duvidas.forEach(function (d) { porId[d.id] = d; });
  var nomeTema = {};
  dados.temas.forEach(function (t) { nomeTema[t.id] = t.nome; });

  // ---------- Texto: sem acento, minúsculo, só letras e números ----------
  function normalizar(s) {
    return (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  }
  var VAZIAS = " a o as os e de da do das dos em no na nos nas um uma para por com sem que se ou meu minha seu sua isso esse essa como qual quais tem ter e eh voces voce vcs ja nao sim mais muito pode posso preciso precisa ".split(" ");
  function termos(s) {
    return normalizar(s).split(" ").filter(function (p) { return p.length > 2 && VAZIAS.indexOf(p) === -1; });
  }
  // Índice de cada dúvida: palavras-chave (peso maior) e palavras da pergunta
  dados.duvidas.forEach(function (d) {
    d._chaves = d.palavras.map(normalizar);
    d._termos = termos(d.pergunta);
  });

  function procurar(texto) {
    var alvo = " " + normalizar(texto) + " ";
    var meus = termos(texto);
    var notas = dados.duvidas.map(function (d) {
      var nota = 0, parecidas = {};
      d._chaves.forEach(function (c) {
        if (!c) return;
        if (alvo.indexOf(" " + c + " ") !== -1) { nota += c.indexOf(" ") !== -1 ? 4 : 3; return; }   // palavra ou frase inteira
        // Mesma palavra com outra terminação ("cadastro", "cadastrei"): conta uma vez por palavra digitada
        if (c.indexOf(" ") !== -1 || c.length < 5) return;
        meus.forEach(function (m) {
          if (m.length >= 5 && !parecidas[m] && m.slice(0, 5) === c.slice(0, 5)) { parecidas[m] = true; nota += 2; }
        });
      });
      meus.forEach(function (m) { if (d._termos.indexOf(m) !== -1) nota += 1; });
      return { d: d, nota: nota };
    }).filter(function (x) { return x.nota >= 2; });
    notas.sort(function (a, b) { return b.nota - a.nota; });
    return notas;
  }

  // ---------- Mensagens na tela ----------
  function rolar() { lista.scrollTop = lista.scrollHeight; }
  // Depois de uma resposta, mostra a pergunta e o começo da resposta (e não só o fim da lista)
  function rolarAte(el) { if (el) lista.scrollTop = Math.max(0, el.offsetTop - 12); }

  function balao(texto, quem) {
    var p = document.createElement("p");
    p.className = "chat-msg " + (quem === "eu" ? "chat-eu" : "chat-bot");
    p.textContent = texto;
    lista.appendChild(p);
    rolar();
    return p;
  }

  function opcoes(itens) {
    var div = document.createElement("div");
    div.className = "chat-opcoes";
    itens.forEach(function (it) {
      var el;
      if (it.href) {
        el = document.createElement("a");
        el.href = it.href;
        if (it.fora) { el.target = "_blank"; el.rel = "noopener"; }
      } else {
        el = document.createElement("button");
        el.type = "button";
        el.addEventListener("click", it.acao);
      }
      el.className = "chat-opcao" + (it.classe ? " " + it.classe : "");
      el.textContent = it.texto;
      div.appendChild(el);
    });
    lista.appendChild(div);
    rolar();
  }

  // O bot "pensa" um instante, para a resposta não aparecer junto com a pergunta
  function responder(fn) {
    if (calmo) { fn(); return; }
    var digitando = document.createElement("p");
    digitando.className = "chat-msg chat-bot chat-digitando";
    digitando.setAttribute("aria-hidden", "true");
    digitando.innerHTML = "<span></span><span></span><span></span>";
    lista.appendChild(digitando);
    rolar();
    setTimeout(function () { digitando.remove(); fn(); }, 450);
  }

  function linkZap(texto) {
    return zapBase ? zapBase + "?text=" + encodeURIComponent(texto) : null;
  }

  // ---------- Fluxo da conversa ----------
  function menuTemas(titulo) {
    if (titulo) balao(titulo, "bot");
    opcoes(dados.temas.map(function (t) {
      return { texto: t.nome, acao: function () { abrirTema(t.id); } };
    }));
  }

  function abrirTema(id) {
    var q = balao(nomeTema[id], "eu");
    responder(function () {
      balao("Escolha a sua dúvida sobre " + nomeTema[id].toLowerCase() + ":", "bot");
      var itens = dados.duvidas.filter(function (d) { return d.tema === id; }).map(function (d) {
        return { texto: d.pergunta, acao: function () { mostrar(d.id, true); } };
      });
      itens.push({ texto: "Outros assuntos", classe: "chat-voltar", acao: function () { voltar(); } });
      opcoes(itens);
      rolarAte(q);
    });
  }

  function voltar() {
    balao("Outros assuntos", "eu");
    responder(function () { menuTemas("Sobre o que você quer saber?"); });
  }

  function mostrar(id, comoPergunta) {
    var d = porId[id];
    var q = comoPergunta ? balao(d.pergunta, "eu") : null;
    responder(function () {
      var r = balao(d.resposta, "bot");
      var mesmas = dados.duvidas.filter(function (x) { return x.tema === d.tema && x.id !== d.id; }).slice(0, 3);
      var itens = mesmas.map(function (x) { return { texto: x.pergunta, acao: function () { mostrar(x.id, true); } }; });
      if (d.id === "demonstracao" || d.id === "valor") {
        itens.unshift({ texto: "Solicitar demonstração", classe: "chat-destaque", href: painel.querySelector(".chat-demo").getAttribute("href") });
      }
      itens.push({ texto: "Outros assuntos", classe: "chat-voltar", acao: function () { voltar(); } });
      opcoes(itens);
      rolarAte(q || r);
    });
  }

  var SAUDACOES = ["oi", "ola", "bom dia", "boa tarde", "boa noite", "eai", "e ai", "opa", "hello", "oie"];
  var OBRIGADO = ["obrigado", "obrigada", "valeu", "vlw", "brigado", "agradeco", "ok obrigado"];

  function perguntaLivre(texto) {
    var q = balao(texto, "eu");
    var n = normalizar(texto);
    responder(function () {
      if (SAUDACOES.indexOf(n) !== -1) { menuTemas("Olá! Escolha um assunto ou escreva sua dúvida."); return; }
      if (OBRIGADO.indexOf(n) !== -1) { menuTemas("Por nada! Se quiser, veja outros assuntos:"); return; }
      var achados = procurar(texto);
      if (!achados.length) {
        balao("Não encontrei uma resposta pronta para isso. Fale com a gente no WhatsApp: a sua pergunta já vai escrita.", "bot");
        var itens = [];
        var zap = linkZap("Olá! Tenho uma dúvida sobre a DesceAí: " + texto);
        if (zap) itens.push({ texto: "Perguntar no WhatsApp", classe: "chat-destaque", href: zap, fora: true });
        itens.push({ texto: "Ver os assuntos", classe: "chat-voltar", acao: function () { voltar(); } });
        opcoes(itens);
        return;
      }
      var melhor = achados[0].d;
      balao(melhor.resposta, "bot");
      var parecidas = achados.slice(1, 3).filter(function (x) { return x.nota >= achados[0].nota - 2; });
      var itens2 = parecidas.map(function (x) { return { texto: x.d.pergunta, acao: function () { mostrar(x.d.id, true); } }; });
      if (melhor.id === "demonstracao" || melhor.id === "valor") {
        itens2.unshift({ texto: "Solicitar demonstração", classe: "chat-destaque", href: painel.querySelector(".chat-demo").getAttribute("href") });
      }
      var zap2 = linkZap("Olá! Tenho uma dúvida sobre a DesceAí: " + texto);
      if (zap2) itens2.push({ texto: "Não era isso: falar no WhatsApp", href: zap2, fora: true });
      itens2.push({ texto: "Outros assuntos", classe: "chat-voltar", acao: function () { voltar(); } });
      opcoes(itens2);
      rolarAte(q);
    });
  }

  // ---------- Abrir e fechar ----------
  function abrir(idDuvida) {
    painel.hidden = false;
    botao.setAttribute("aria-expanded", "true");
    document.body.classList.add("chat-aberto");
    if (!iniciado) {
      iniciado = true;
      balao("Olá! Este é o atendimento automático da DesceAí. Escolha um assunto ou escreva sua dúvida.", "bot");
      menuTemas();
    }
    if (idDuvida && porId[idDuvida]) mostrar(idDuvida, true);
    // No celular, não abre o teclado sozinho
    if (window.matchMedia("(min-width: 601px)").matches) campo.focus(); else painel.focus();
  }

  function fechar() {
    painel.hidden = true;
    botao.setAttribute("aria-expanded", "false");
    document.body.classList.remove("chat-aberto");
    botao.focus();
  }

  botao.setAttribute("aria-expanded", "false");
  botao.addEventListener("click", function (e) { e.preventDefault(); abrir(); });
  painel.querySelector("#chat-fechar").addEventListener("click", fechar);
  painel.addEventListener("keydown", function (e) { if (e.key === "Escape") fechar(); });
  document.addEventListener("click", function (e) {
    var gatilho = e.target.closest("[data-abrir-chat]");
    if (gatilho) { e.preventDefault(); abrir(gatilho.getAttribute("data-abrir-chat")); }
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var texto = campo.value.trim();
    if (!texto) return;
    campo.value = "";
    perguntaLivre(texto.slice(0, 200));
  });

  // O WhatsApp do rodapé leva a última pergunta escrita, se houver
  if (zapRodape) {
    zapRodape.addEventListener("click", function () {
      var minhas = lista.querySelectorAll(".chat-eu");
      var ultima = minhas.length ? minhas[minhas.length - 1].textContent : "";
      var ehTema = dados.temas.some(function (t) { return t.nome === ultima; }) || ultima === "Outros assuntos";
      if (ultima && !ehTema && zapBase) {
        zapRodape.href = linkZap("Olá! Tenho uma dúvida sobre a DesceAí: " + ultima);
      }
    });
  }
})();
