// ============================================================
// TELA · SALDO ALOCADO — Tabela dinâmica plana (estilo Excel)
// ============================================================
(function () {

  const DIMENSOES = [
    { key: "empresa",                 label: "Empresa" },
    { key: "mercado",                 label: "Mercado" },
    { key: "des_familia_comercial",   label: "Família Comercial" },
    { key: "cod_item",                label: "Código Item" },
    { key: "des_resumida_item_venda", label: "Descrição Item" },
    { key: "num_sif",                 label: "Núm. SIF" },
    { key: "num_ordem_producao",      label: "Ordem Produção" },
    { key: "cod_deposito",            label: "Código Depósito" },
    { key: "cod_emitente",            label: "Empresa Origem" },
    { key: "dias_prod",               label: "Dias Produção" }
  ];

  const METRICAS = {
    qtd_item_kg:       { label: "Qtd KG",        tipo: "num" },
    qtd_item_pc_cx:    { label: "Qtd Pç/Cx",     tipo: "num" },
    qtd_item_kg_bruto: { label: "Qtd KG Bruto",  tipo: "num" },
    qtd_caixas:        { label: "Caixas",        tipo: "int" },
    custo_armazenagem: { label: "Custo Armazenagem", tipo: "brl" },
    valor_total:       { label: "Valor do Produto",  tipo: "brl" } 
  };

  const state = {
    filtros: { situacao: "", sem_venda: "", categorias: [] },
    categoriasDisponiveis: [],
    cache: new Map(),
    expandidos: new Set(),      // paths que estão expandidos
    metricasAtivas: [],
    subtotaisAtivos: new Set()
  };

  // ------------------------------------------------------------------
  // Helpers de path
  // ------------------------------------------------------------------
  function keyDoPath(paiObj) {
    const chaves = Object.keys(paiObj).sort();
    return chaves.map(k => `${k}=${paiObj[k] ?? ""}`).join("|");
  }

  function pathDoNo(pai, nivel, chave) {
    const partes = [];
    for (let i = 1; i < nivel; i++) {
      const k = DIMENSOES[i - 1].key;
      partes.push(`${k}=${pai[k] ?? ""}`);
    }
    partes.push(`${DIMENSOES[nivel - 1].key}=${chave === null || chave === undefined ? "" : chave}`);
    return partes.join("|");
  }

  function noComChave(pai, nivel, chave) {
    const n = { ...(pai || {}) };
    n[DIMENSOES[nivel - 1].key] = chave === "" ? null : chave;
    return n;
  }

  function cacheKey(nivel, pai, filtros) {
    return JSON.stringify({ n: nivel, p: pai || {}, f: filtros || {} });
  }

  function filtrosParaRPC() {
    const f = {};
    if (state.filtros.situacao) f.situacao = state.filtros.situacao;
    if (state.filtros.sem_venda) f.sem_venda = state.filtros.sem_venda;
    if (state.filtros.categorias.length > 0) f.categorias = state.filtros.categorias;
    return f;
  }

    function fmtNum(n, tipo) {
    if (n === null || n === undefined) return "—";
    const v = Number(n);
    if (!isFinite(v)) return "—";
    if (tipo === "int") return Math.round(v).toLocaleString("pt-BR");
    if (tipo === "brl") {
      return "R$ " + Math.round(v).toLocaleString("pt-BR");
    }
    return v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function logSafe(msg, type) {
    if (typeof window.log === "function") window.log(msg, type);
    else console.log("[saldo]", msg);
  }

  // ------------------------------------------------------------------
  // RPCs
  // ------------------------------------------------------------------
  async function rpcCategorias() {
    const { data, error } = await SB.client.rpc("rpc_saldo_categorias");
    if (error) throw error;
    return data || [];
  }

  async function rpcDrill(nivel, pai, filtros) {
    const ck = cacheKey(nivel, pai, filtros);
    if (state.cache.has(ck)) return state.cache.get(ck);
    const { data, error } = await SB.client.rpc("rpc_saldo_drill", {
      p_nivel: nivel, p_pai: pai || {}, p_filtros: filtros || {}
    });
    if (error) throw error;
    const result = data || [];
    state.cache.set(ck, result);
    return result;
  }

  async function rpcSubtotal(nivel, no, filtros) {
    const { data, error } = await SB.client.rpc("rpc_saldo_subtotal", {
      p_nivel: nivel, p_pai: no || {}, p_filtros: filtros || {}
    });
    if (error) throw error;
    return data || {};
  }

  async function rpcSubtotaisListar() {
    const { data, error } = await SB.client.rpc("rpc_subtotais_listar");
    if (error) throw error;
    return data || [];
  }
  async function rpcSubtotaisSet(nivel, ativo) {
    const { error } = await SB.client.rpc("rpc_subtotais_set", { p_nivel: nivel, p_ativo: ativo });
    if (error) throw error;
  }

  async function rpcMetricasListar() {
    const { data, error } = await SB.client.rpc("rpc_metricas_listar");
    if (error) throw error;
    return data || [];
  }
  async function rpcMetricasSet(chave, ativo) {
    const { error } = await SB.client.rpc("rpc_metricas_set", { p_chave: chave, p_ativo: ativo });
    if (error) throw error;
  }

  // ------------------------------------------------------------------
  // HEADER
  // ------------------------------------------------------------------
  function renderHeader() {
    const tr = document.getElementById("drill-thead-row");
    tr.innerHTML = "";
    for (let i = 0; i < DIMENSOES.length; i++) {
      const th = document.createElement("th");
      th.className = "col-drill";
      th.dataset.nivel = String(i + 1);
      const dim = DIMENSOES[i];
      const temSub = state.subtotaisAtivos.has(i + 1);
      th.innerHTML = `<span>${dim.label}</span>${temSub ? `<span class="th-subtotal-mark">Σ</span>` : ""}`;
      tr.appendChild(th);
    }
    for (const m of state.metricasAtivas) {
      const th = document.createElement("th");
      th.className = "col-num";
      th.textContent = m.label;
      tr.appendChild(th);
    }
    const thAdd = document.createElement("th");
    thAdd.className = "col-add";
    thAdd.innerHTML = `<button type="button" class="btn-add-metrica" id="btn-add-metrica">+</button>`;
    tr.appendChild(thAdd);
  }

  // ------------------------------------------------------------------
  // MENUS DE CONTEXTO
  // ------------------------------------------------------------------
  let menuContextoEl = null;
  function fecharMenuContexto() {
    if (menuContextoEl) { menuContextoEl.remove(); menuContextoEl = null; }
  }
  function abrirMenuContexto(e, nivel) {
    e.preventDefault();
    fecharMenuContexto();
    const ativo = state.subtotaisAtivos.has(nivel);
    const menu = document.createElement("div");
    menu.className = "ctx-menu";
    menu.style.left = e.pageX + "px";
    menu.style.top  = e.pageY + "px";
    menu.innerHTML = ativo
      ? `<button type="button" data-act="remove">Remover subtotal</button>`
      : `<button type="button" data-act="add">Adicionar subtotal</button>`;
    document.body.appendChild(menu);
    menuContextoEl = menu;
    menu.addEventListener("click", async (ev) => {
  const act = ev.target.dataset.act;
  if (!act) return;
  try {
    if (act === "add") {
      await rpcSubtotaisSet(nivel, true);
      state.subtotaisAtivos.add(nivel);
    } else {
      await rpcSubtotaisSet(nivel, false);
      state.subtotaisAtivos.delete(nivel);
    }
    fecharMenuContexto();
    renderHeader();
    state.cache.clear();     // 👈 ADICIONE ISSO
    await carregarRaiz();
  } catch (err) {
    logSafe("[saldo] erro subtotal: " + err.message, "error");
  }
});
  }

  function bindCabecalho() {
    const thead = document.getElementById("drill-thead-row");
    thead.addEventListener("contextmenu", (e) => {
      const th = e.target.closest("th");
      if (!th || !th.dataset.nivel) return;
      abrirMenuContexto(e, Number(th.dataset.nivel));
    });
    document.addEventListener("click", (e) => {
      if (menuContextoEl && !menuContextoEl.contains(e.target)) fecharMenuContexto();
    });
  }

  async function abrirMenuMetricas(e) {
    e.stopPropagation();
    fecharMenuContexto();
    const todas = await rpcMetricasListar();
    const ativasChaves = new Set(state.metricasAtivas.map(m => m.chave));
    const menu = document.createElement("div");
    menu.className = "ctx-menu";
    menu.style.left = e.pageX + "px";
    menu.style.top  = e.pageY + "px";
    menu.innerHTML = todas.map(t => {
      const ativo = ativasChaves.has(t.chave);
      const def = METRICAS[t.chave];
      return `<button type="button" data-chave="${t.chave}" data-ativo="${ativo}">
        <span class="ctx-check">${ativo ? "✓" : ""}</span>${def ? def.label : t.chave}
      </button>`;
    }).join("");
    document.body.appendChild(menu);
    menuContextoEl = menu;
    menu.addEventListener("click", async (ev) => {
  const btn = ev.target.closest("button[data-chave]");
  if (!btn) return;
  const chave = btn.dataset.chave;
  const ativo = btn.dataset.ativo === "true";
  try {
    await rpcMetricasSet(chave, !ativo);
    fecharMenuContexto();
    await carregarMetricasAtivas();
    renderHeader();
    state.cache.clear();     // 👈 ADICIONE ISSO
    await carregarRaiz();
  } catch (err) {
    logSafe("[saldo] erro métrica: " + err.message, "error");
  }
});
  }
  function bindBotaoMetricas() {
    const thead = document.getElementById("drill-thead-row");
    thead.addEventListener("click", (e) => {
      if (e.target.id === "btn-add-metrica") abrirMenuMetricas(e);
    });
  }

  // ==================================================================
  // RENDERIZAÇÃO — PLANO/FLAT (opção A)
  // ==================================================================

  // Cria uma célula de nível. Se `valor` for null/undefined, deixa vazia.
  // Se `ehToggle`, mostra o ▶/▼ clicável com estado controlado.
  // `classeAncestral` aplica o cinza (para valores herdados).
  function criarTdNivel(valor, opcoes = {}) {
    const { ehToggle = false, expandido = false, ancestral = false, vazio = false } = opcoes;
    const td = document.createElement("td");
    td.className = "col-drill";
    if (vazio) { td.innerHTML = ""; return td; }
    if (ancestral) td.classList.add("col-drill-ancestral");

    const label = (valor === null || valor === undefined || valor === "") ? "" : valor;

    if (ehToggle && label !== "") {
      td.innerHTML = `
        <div class="drill-label">
          <span class="drill-toggle ${expandido ? "open" : ""}">▶</span>
          <span>${label}</span>
        </div>`;
    } else if (label !== "") {
      td.innerHTML = `<div class="drill-label"><span class="drill-toggle-empty"></span><span>${label}</span></div>`;
    } else {
      td.innerHTML = "";
    }
    return td;
  }


  // `ancestraisExpandidos`: Set com keys dos níveis que estão expandidos
  // `rastro`: array de { key, valor, jaMostrouToggle } — um por ancestral
  //           (do nível 1 até o nível atual - 1). Serve para saber
  //           se aquela linha é a primeira do bloco daquele ancestral.
  function renderFolha(nivelAtual, pai, chaveAtual, valores, ehToggleLinha, expandido, ancestraisExpandidos, rastro) {
    const tr = document.createElement("tr");
    tr.className = "nivel-" + nivelAtual;
    tr.dataset.nivel = String(nivelAtual);
    tr.dataset.chave = chaveAtual === null || chaveAtual === undefined ? "" : String(chaveAtual);
    tr.dataset.pai   = JSON.stringify(pai || {});
    tr.dataset.path  = pathDoNo(pai, nivelAtual, chaveAtual);

    for (let i = 1; i <= DIMENSOES.length; i++) {
      if (i < nivelAtual) {
        const dim = DIMENSOES[i - 1];
        const v = pai[dim.key];
        const td = document.createElement("td");
        td.className = "col-drill col-drill-ancestral";

        // Olha o rastro daquele nível: se está expandido E é a primeira
        // vez que aquele valor aparece (na ordem das linhas), mostra ▼.
        const info = rastro[i - 1]; // { key, valor, jaMostrouToggle }
        const expandidoNesteNivel = ancestraisExpandidos.has(dim.key);

        if (expandidoNesteNivel && info && !info.jaMostrouToggle && v !== null && v !== undefined && v !== "") {
          // Primeira linha do bloco: mostra ▼ e marca
          info.jaMostrouToggle = true;

          // Reconstrói o path do ancestral para fechar
          const p = {};
          for (let j = 1; j < i; j++) {
            p[DIMENSOES[j - 1].key] = pai[DIMENSOES[j - 1].key];
          }
          const pathFechar = pathDoNo(p, i, v);

          td.innerHTML = `
            <div class="drill-label">
              <span class="drill-toggle open drill-toggle-ancestral" data-path-close="${pathFechar}">▶</span>
              <span>${v}</span>
            </div>`;
        } else {
          td.innerHTML = `<div class="drill-label"><span class="drill-toggle-empty"></span><span>${v ?? ""}</span></div>`;
        }
        tr.appendChild(td);
      } else if (i === nivelAtual) {
        tr.appendChild(criarTdNivel(chaveAtual, {
          ehToggle: ehToggleLinha,
          expandido,
          ancestral: false
        }));
      } else {
        tr.appendChild(criarTdNivel(null, { vazio: true }));
      }
    }

    for (const m of state.metricasAtivas) {
      const td = document.createElement("td");
      td.className = "col-num";
      td.textContent = fmtNum(valores[m.chave], m.tipo);
      tr.appendChild(td);
    }

    const tdAdd = document.createElement("td");
    tdAdd.className = "col-add";
    tr.appendChild(tdAdd);

    return tr;
  }

  // Renderiza as folhas do nível `nivel` sob o pai `pai`.
  // Retorna o anchor após a última linha inserida.
  async function renderNivel(nivel, pai, anchorEl, parentEl, filtros) {
    const grupos = await rpcDrill(nivel, pai, filtros);
    if (!grupos || grupos.length === 0) return anchorEl;

    const ehUltimoNivel = (nivel >= DIMENSOES.length);

    for (const g of grupos) {
      const no = noComChave(pai, nivel, g.chave);
      const path = pathDoNo(pai, nivel, g.chave);
      const expandido = state.expandidos.has(path);

      if (expandido && !ehUltimoNivel) {
        // Este nó está aberto: NÃO renderizamos a linha dele.
        // Renderizamos os filhos direto.
        anchorEl = await renderNivel(nivel + 1, no, anchorEl, parentEl, filtros);

        // Subtotal (se ativado nesse nível) — aparece após todos os filhos
        if (state.subtotaisAtivos.has(nivel)) {
          const valores = await rpcSubtotal(nivel, no, filtros);
          const subTr = document.createElement("tr");
          subTr.className = "nivel-" + nivel + " linha-subtotal";
          for (let i = 1; i <= DIMENSOES.length; i++) {
            const td = document.createElement("td");
            td.className = "col-drill";
            if (i === nivel) {
              td.innerHTML = `<div class="drill-label"><span class="subtotal-label">${g.chave ?? "(vazio)"} Total</span></div>`;
            } else if (i < nivel) {
              const k = DIMENSOES[i - 1].key;
              const v = pai[k];
              td.classList.add("col-drill-ancestral");
              td.innerHTML = `<div class="drill-label"><span class="drill-toggle-empty"></span><span>${v ?? ""}</span></div>`;
            } else {
              td.innerHTML = "";
            }
            subTr.appendChild(td);
          }
          for (const m of state.metricasAtivas) {
            const td = document.createElement("td");
            td.className = "col-num subtotal-value";
            td.textContent = fmtNum(valores[m.chave], m.tipo);
            subTr.appendChild(td);
          }
          const tdAdd = document.createElement("td");
          tdAdd.className = "col-add";
          subTr.appendChild(tdAdd);
          anchorEl.after(subTr);
          anchorEl = subTr;
        }
      } else {
        // Este nó está fechado (ou é o último nível): renderiza a folha.
        const tr = renderFolha(nivel, pai, g.chave, g, !ehUltimoNivel, false);
        if (anchorEl) anchorEl.after(tr);
        else parentEl.appendChild(tr);
        anchorEl = tr;
      }
    }
    return anchorEl;
  }

      async function renderTabelaPlana() {
    const tbody = document.getElementById("drill-body");
    const filtros = filtrosParaRPC();

    // Verifica se há dados
    const gruposN1 = await rpcDrill(1, {}, filtros);
    if (!gruposN1 || gruposN1.length === 0) {
      tbody.innerHTML = "";
      document.getElementById("drill-empty").hidden = false;
      document.getElementById("drill-empty").textContent = "Nenhum resultado para os filtros selecionados.";
      return;
    }
    document.getElementById("drill-empty").hidden = true;

    // 👇 TUDO é construído dentro desse fragment (fora do DOM real)
    const fragment = document.createDocumentFragment();

    async function achatar(nivel, pai, anchorEl, ancestraisExpandidos, rastro) {
      const grupos = await rpcDrill(nivel, pai, filtros);
      if (!grupos || grupos.length === 0) return anchorEl;

      const ehUltimoNivel = (nivel >= DIMENSOES.length);

      for (const g of grupos) {
        const no = noComChave(pai, nivel, g.chave);
        const path = pathDoNo(pai, nivel, g.chave);
        const expandido = state.expandidos.has(path);

        const rastroLocal = rastro.map(r => ({ ...r }));

        if (!expandido || ehUltimoNivel) {
          const tr = renderFolha(
            nivel, pai, g.chave, g,
            !ehUltimoNivel,
            expandido,
            ancestraisExpandidos,
            rastroLocal
          );

          if (anchorEl) anchorEl.after(tr);
          else fragment.appendChild(tr);   // 👈 fragment em vez de tbody
          anchorEl = tr;
        } else {
          const novoRastro = rastroLocal;
          novoRastro[nivel - 1] = {
            key: DIMENSOES[nivel - 1].key,
            valor: g.chave,
            jaMostrouToggle: false
          };

          const novosAncestrais = new Set(ancestraisExpandidos);
          novosAncestrais.add(DIMENSOES[nivel - 1].key);

          anchorEl = await achatar(nivel + 1, no, anchorEl, novosAncestrais, novoRastro);

          if (state.subtotaisAtivos.has(nivel)) {
            const valores = await rpcSubtotal(nivel, no, filtros);
            const subTr = document.createElement("tr");
            subTr.className = "nivel-" + nivel + " linha-subtotal";
            for (let i = 1; i <= DIMENSOES.length; i++) {
              const td = document.createElement("td");
              td.className = "col-drill";
              if (i === nivel) {
                td.innerHTML = `<div class="drill-label"><span class="subtotal-label">${g.chave ?? "(vazio)"} Total</span></div>`;
              } else if (i < nivel) {
                const k = DIMENSOES[i - 1].key;
                const v = pai[k];
                td.classList.add("col-drill-ancestral");
                td.innerHTML = `<div class="drill-label"><span class="drill-toggle-empty"></span><span>${v ?? ""}</span></div>`;
              } else {
                td.innerHTML = "";
              }
              subTr.appendChild(td);
            }
            for (const m of state.metricasAtivas) {
              const td = document.createElement("td");
              td.className = "col-num subtotal-value";
              td.textContent = fmtNum(valores[m.chave], m.tipo);
              subTr.appendChild(td);
            }
            const tdAdd = document.createElement("td");
            tdAdd.className = "col-add";
            subTr.appendChild(tdAdd);

            if (anchorEl) anchorEl.after(subTr);
            else fragment.appendChild(subTr);
            anchorEl = subTr;
          }
        }
      }
      return anchorEl;
    }

    await achatar(1, {}, null, new Set(), []);

    // Grand Total
    const grand = await rpcSubtotal(0, {}, filtros);
    const grandTr = document.createElement("tr");
    grandTr.className = "grand-total-row";
    const tdLabel = document.createElement("td");
    tdLabel.className = "col-drill";
    tdLabel.colSpan = DIMENSOES.length;
    tdLabel.innerHTML = `<div class="grand-total-label">Grand Total</div>`;
    grandTr.appendChild(tdLabel);
    for (const m of state.metricasAtivas) {
      const td = document.createElement("td");
      td.className = "col-num grand-total-value";
      td.textContent = fmtNum(grand[m.chave], m.tipo);
      grandTr.appendChild(td);
    }
    const tdAdd = document.createElement("td");
    tdAdd.className = "col-add";
    grandTr.appendChild(tdAdd);
    fragment.appendChild(grandTr);

    // 👇 UM único reflow: apaga + adiciona o fragment de uma vez
    tbody.replaceChildren(fragment);
  }

  // ------------------------------------------------------------------
  // Clique
  // ------------------------------------------------------------------
   async function onClickTabela(e) {
    const toggleAncestral = e.target.closest(".drill-toggle-ancestral");
    const toggleEl = e.target.closest(".drill-toggle");
    const alvo = toggleAncestral || toggleEl;
    if (!alvo) return;

    // ---------- NOVO ----------
    const wrapper = document.querySelector(".drill-wrapper");
    if (wrapper) {
      wrapper.style.transition = "opacity 0.08s ease";
      wrapper.style.opacity = "0.5";
    }
    // --------------------------

    try {
      if (toggleAncestral) {
        const pathFechar = toggleAncestral.dataset.pathClose;
        if (pathFechar) {
          state.expandidos.delete(pathFechar);
          for (const p of Array.from(state.expandidos)) {
            if (p.startsWith(pathFechar + "|")) state.expandidos.delete(p);
          }
          await renderTabelaPlana();
        }
        return;
      }

      const tr = toggleEl.closest("tr");
      if (!tr || !tr.dataset.path) return;

      const path = tr.dataset.path;
      if (state.expandidos.has(path)) {
        state.expandidos.delete(path);
        for (const p of Array.from(state.expandidos)) {
          if (p.startsWith(path + "|")) state.expandidos.delete(p);
        }
      } else {
        state.expandidos.add(path);
      }

      await renderTabelaPlana();
    } finally {
      // ---------- NOVO ----------
      if (wrapper) wrapper.style.opacity = "1";
      // --------------------------
    }
  }

  // ------------------------------------------------------------------
  // Config
  // ------------------------------------------------------------------
  async function carregarMetricasAtivas() {
    const todas = await rpcMetricasListar();
    state.metricasAtivas = todas
      .filter(t => t.ativo)
      .map(t => ({
        chave: t.chave,
        label: METRICAS[t.chave]?.label || t.chave,
        tipo: METRICAS[t.chave]?.tipo || "num"
      }));
  }
  async function carregarSubtotaisAtivos() {
    const niveis = await rpcSubtotaisListar();
    state.subtotaisAtivos = new Set(niveis);
  }

    async function carregarRaiz() {
    // Não mexe no DOM aqui: o renderTabelaPlana já faz replaceChildren(fragment)
    // de uma vez só, sem flicker.
    const empty = document.getElementById("drill-empty");
    empty.hidden = true;   // esconde o placeholder enquanto carrega

    try {
      await renderTabelaPlana();
    } catch (e) {
      const tbody = document.getElementById("drill-body");
      tbody.replaceChildren();
      empty.hidden = false;
      empty.textContent = "Erro: " + (e.message || e);
      console.error(e);
      logSafe("[saldo] Erro: " + (e.message || e), "error");
    }
  }

  // ------------------------------------------------------------------
  // Categorias
  // ------------------------------------------------------------------
  function renderCategorias() {
    const dropdown = document.getElementById("flt-categoria-dropdown");
    dropdown.innerHTML = "";
    if (state.categoriasDisponiveis.length === 0) {
      dropdown.innerHTML = `<div style="padding:10px;font-size:12px;color:var(--gold);">Nenhuma categoria</div>`;
      return;
    }
    for (const cat of state.categoriasDisponiveis) {
      const id = "cat-" + btoa(unescape(encodeURIComponent(String(cat)))).replace(/=/g, "");
      const checked = state.filtros.categorias.includes(cat) ? "checked" : "";
      const op = document.createElement("label");
      op.className = "multi-select-op";
      op.innerHTML = `
        <input type="checkbox" value="${String(cat).replace(/"/g, "&quot;")}" id="${id}" ${checked}>
        <span>${cat}</span>`;
      dropdown.appendChild(op);
    }
    dropdown.querySelectorAll("input[type=checkbox]").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.filtros.categorias = Array.from(
          dropdown.querySelectorAll("input[type=checkbox]:checked")
        ).map((c) => c.value);
        const txt = document.getElementById("flt-categoria-text");
        txt.textContent = state.filtros.categorias.length === 0
          ? "Todas"
          : (state.filtros.categorias.length === 1
              ? state.filtros.categorias[0]
              : `${state.filtros.categorias.length} selecionadas`);
      });
    });
  }
  function toggleDropdownCategorias(force) {
    const dd = document.getElementById("flt-categoria-dropdown");
    dd.hidden = force !== undefined ? !force : !dd.hidden;
  }

  // ------------------------------------------------------------------
  // Init
  // ------------------------------------------------------------------
  function bindFiltros() {
    document.getElementById("flt-situacao").addEventListener("change", (e) => { state.filtros.situacao = e.target.value; });
    document.getElementById("flt-sem-venda").addEventListener("change", (e) => { state.filtros.sem_venda = e.target.value; });
    document.getElementById("flt-categoria-btn").addEventListener("click", (e) => { e.stopPropagation(); toggleDropdownCategorias(); });
    document.addEventListener("click", (e) => {
      const wrap = document.getElementById("flt-categoria");
      if (wrap && !wrap.contains(e.target)) toggleDropdownCategorias(false);
    });
    document.getElementById("btn-aplicar-filtros").addEventListener("click", () => {
      state.expandidos.clear();
      carregarRaiz();
    });
  }
  function bindTabela() {
    const tbody = document.getElementById("drill-body");
    tbody.addEventListener("click", onClickTabela);
  }

  async function init() {
    if (window.__saldoInitDone) { await recarregarTudo(); return; }
    window.__saldoInitDone = true;
    bindFiltros(); bindTabela(); bindCabecalho(); bindBotaoMetricas();
    try { state.categoriasDisponiveis = await rpcCategorias(); } catch (e) { console.warn(e); }
    renderCategorias();
    await recarregarTudo();
  }
  async function recarregarTudo() {
    await carregarMetricasAtivas();
    await carregarSubtotaisAtivos();
    renderHeader();
    await carregarRaiz();
  }

  window.Saldo = { init, recarregar: recarregarTudo };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

})();