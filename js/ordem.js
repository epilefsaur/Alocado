// ============================================================
// TELA · ALOCAÇÃO POR ORDEM — Tabela dinâmica plana (drill)
// ============================================================
(function () {

    const DIMENSOES = [
    { key: "status",             label: "Status" },
    { key: "local_carregamento", label: "Local Carregamento" },
    { key: "ordem",              label: "Ordem" },
    { key: "codigo_item",        label: "Código Item" },
    { key: "obs_producao",       label: "Obs. Produção" }
  ];

        const METRICAS = {
    alocado:    { label: "Saldo em Estoque", tipo: "num" },
    delta:      { label: "Saldo faltante para carregar", tipo: "num" },
    solicitado: { label: "Solicitado", tipo: "num" },
    programado: { label: "Programado", tipo: "num" }
  };

  const state = {
    filtros: { status: [], locais: [], ordens: [], itens: [] },
    filtrosDisponiveis: { status: [], locais: [], ordens: [], itens: [] },
    cache: new Map(),
    expandidos: new Set(),
    metricasAtivas: [],
    subtotaisAtivos: new Set()
  };

  // ------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------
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
    if (state.filtros.status.length > 0) f.status = state.filtros.status;
    if (state.filtros.locais.length > 0) f.locais = state.filtros.locais;
    if (state.filtros.ordens.length > 0) f.ordens = state.filtros.ordens;
    if (state.filtros.itens.length  > 0) f.itens  = state.filtros.itens;
    return f;
  }

  function fmtNum(n, tipo) {
    if (n === null || n === undefined) return "—";
    const v = Number(n);
    if (!isFinite(v)) return "—";
    if (tipo === "int") return Math.round(v).toLocaleString("pt-BR");
    if (tipo === "brl") return "R$ " + Math.round(v).toLocaleString("pt-BR");
    return v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function logSafe(msg, type) {
    if (typeof window.log === "function") window.log(msg, type);
    else console.log("[ordem]", msg);
  }

  // ------------------------------------------------------------------
  // RPCs
  // ------------------------------------------------------------------
  async function rpcFiltros() {
    const { data, error } = await SB.client.rpc("rpc_ordem_filtros");
    if (error) throw error;
    return data || {};
  }

  async function rpcDrill(nivel, pai, filtros) {
    const ck = cacheKey(nivel, pai, filtros);
    if (state.cache.has(ck)) return state.cache.get(ck);
    const { data, error } = await SB.client.rpc("rpc_ordem_drill", {
      p_nivel: nivel, p_pai: pai || {}, p_filtros: filtros || {}
    });
    if (error) throw error;
    const result = data || [];
    state.cache.set(ck, result);
    return result;
  }

  async function rpcSubtotal(nivel, no, filtros) {
    const { data, error } = await SB.client.rpc("rpc_ordem_subtotal", {
      p_nivel: nivel, p_pai: no || {}, p_filtros: filtros || {}
    });
    if (error) throw error;
    return data || {};
  }

  async function rpcSubtotaisListar() {
    const { data, error } = await SB.client.rpc("rpc_ordem_subtotais_listar");
    if (error) throw error;
    return data || [];
  }
  async function rpcSubtotaisSet(nivel, ativo) {
    const { error } = await SB.client.rpc("rpc_ordem_subtotais_set", { p_nivel: nivel, p_ativo: ativo });
    if (error) throw error;
  }

  async function rpcMetricasListar() {
    const { data, error } = await SB.client.rpc("rpc_ordem_metricas_listar");
    if (error) throw error;
    return data || [];
  }
  async function rpcMetricasSet(chave, ativo) {
    const { error } = await SB.client.rpc("rpc_ordem_metricas_set", { p_chave: chave, p_ativo: ativo });
    if (error) throw error;
  }

  // ------------------------------------------------------------------
  // HEADER
  // ------------------------------------------------------------------
  function renderHeader() {
    const tr = document.getElementById("ordem-drill-thead-row");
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
    thAdd.innerHTML = `<button type="button" class="btn-add-metrica" id="ordem-btn-add-metrica">+</button>`;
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
        state.cache.clear();
        await carregarRaiz();
      } catch (err) {
        logSafe("[ordem] erro subtotal: " + err.message, "error");
      }
    });
  }

  function bindCabecalho() {
    const thead = document.getElementById("ordem-drill-thead-row");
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
        state.cache.clear();
        await carregarRaiz();
      } catch (err) {
        logSafe("[ordem] erro métrica: " + err.message, "error");
      }
    });
  }
  function bindBotaoMetricas() {
    const thead = document.getElementById("ordem-drill-thead-row");
    thead.addEventListener("click", (e) => {
      if (e.target.id === "ordem-btn-add-metrica") abrirMenuMetricas(e);
    });
  }

  // ------------------------------------------------------------------
  // RENDERIZAÇÃO
  // ------------------------------------------------------------------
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
        // ADICIONADO: data-label para o mobile
        td.setAttribute("data-label", dim.label);

        const info = rastro[i - 1];
        const expandidoNesteNivel = ancestraisExpandidos.has(dim.key);

        if (expandidoNesteNivel && info && !info.jaMostrouToggle && v !== null && v !== undefined && v !== "") {
          info.jaMostrouToggle = true;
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
        // ADICIONADO: data-label para o mobile
        const tdNivel = criarTdNivel(chaveAtual, {
          ehToggle: ehToggleLinha,
          expandido,
          ancestral: false
        });
        tdNivel.setAttribute("data-label", DIMENSOES[i - 1].label);
        tr.appendChild(tdNivel);
      } else {
        const tdVazia = criarTdNivel(null, { vazio: true });
        // ADICIONADO: data-label para o mobile
        tdVazia.setAttribute("data-label", DIMENSOES[i - 1].label);
        tr.appendChild(tdVazia);
      }
    }

    for (const m of state.metricasAtivas) {
      const td = document.createElement("td");
      td.className = "col-num";
      td.textContent = fmtNum(valores[m.chave], m.tipo);
      // ADICIONADO: data-label para o mobile
      td.setAttribute("data-label", m.label); 
      tr.appendChild(td);
    }

    const tdAdd = document.createElement("td");
    tdAdd.className = "col-add";
    tr.appendChild(tdAdd);

    return tr;
  }

  async function renderTabelaPlana() {
    const tbody = document.getElementById("ordem-drill-body");
    const filtros = filtrosParaRPC();

    const gruposN1 = await rpcDrill(1, {}, filtros);
    if (!gruposN1 || gruposN1.length === 0) {
      tbody.innerHTML = "";
      document.getElementById("ordem-drill-empty").hidden = false;
      document.getElementById("ordem-drill-empty").textContent = "Nenhum resultado para os filtros selecionados.";
      return;
    }
    document.getElementById("ordem-drill-empty").hidden = true;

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
          else fragment.appendChild(tr);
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

    tbody.replaceChildren(fragment);

    ajustarColunasMobile();

  }

  // ------------------------------------------------------------------
  // Clique
  // ------------------------------------------------------------------
  async function onClickTabela(e) {
    const toggleAncestral = e.target.closest(".drill-toggle-ancestral");
    const toggleEl = e.target.closest(".drill-toggle");
    const alvo = toggleAncestral || toggleEl;
    if (!alvo) return;

    const wrapper = document.querySelector("#view-alocacao-ordem .drill-wrapper");
    if (wrapper) {
      wrapper.style.transition = "opacity 0.08s ease";
      wrapper.style.opacity = "0.5";
    }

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
      if (wrapper) wrapper.style.opacity = "1";

      justarColunasMobile();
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
    const empty = document.getElementById("ordem-drill-empty");
    empty.hidden = true;

    try {
      await renderTabelaPlana();
    } catch (e) {
      const tbody = document.getElementById("ordem-drill-body");
      tbody.replaceChildren();
      empty.hidden = false;
      empty.textContent = "Erro: " + (e.message || e);
      console.error(e);
      logSafe("[ordem] Erro: " + (e.message || e), "error");
    }
  }

  // ------------------------------------------------------------------
  // Multi-selects
  // ------------------------------------------------------------------
  function renderMultiSelect(idBase, campo, opcoes, placeholderTodos) {
    const dropdown = document.getElementById(`ordem-flt-${idBase}-dropdown`);
    dropdown.innerHTML = "";
    if (!opcoes || opcoes.length === 0) {
      dropdown.innerHTML = `<div style="padding:10px;font-size:12px;color:var(--gold);">Nenhum</div>`;
      return;
    }
    for (const op of opcoes) {
      const checked = state.filtros[campo].includes(op) ? "checked" : "";
      const label = document.createElement("label");
      label.className = "multi-select-op";
      label.innerHTML = `
        <input type="checkbox" value="${String(op).replace(/"/g, "&quot;")}" ${checked}>
        <span>${op}</span>`;
      dropdown.appendChild(label);
    }
    dropdown.querySelectorAll("input[type=checkbox]").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.filtros[campo] = Array.from(
          dropdown.querySelectorAll("input[type=checkbox]:checked")
        ).map((c) => c.value);

        const txt = document.getElementById(`ordem-flt-${idBase}-text`);
        const sel = state.filtros[campo];
        txt.textContent = sel.length === 0
          ? placeholderTodos
          : (sel.length === 1 ? sel[0] : `${sel.length} selecionados`);
      });
    });
  }

  function toggleDropdown(idBase, force) {
    const dd = document.getElementById(`ordem-flt-${idBase}-dropdown`);
    dd.hidden = force !== undefined ? !force : !dd.hidden;
  }

  function bindMultiSelect(idBase) {
    document.getElementById(`ordem-flt-${idBase}-btn`).addEventListener("click", (e) => {
      e.stopPropagation();
      // Fecha os outros
      ["status", "local", "ordem", "item"].forEach((k) => {
        if (k !== idBase) toggleDropdown(k, false);
      });
      toggleDropdown(idBase);
    });
  }

  function renderFiltros() {
    renderMultiSelect("status", "status", state.filtrosDisponiveis.status, "Todos");
    renderMultiSelect("local",  "locais", state.filtrosDisponiveis.locais, "Todos");
    renderMultiSelect("ordem",  "ordens", state.filtrosDisponiveis.ordens, "Todas");
    renderMultiSelect("item",   "itens",  state.filtrosDisponiveis.itens,  "Todos");
  }

  // ------------------------------------------------------------------
  // Init
  // ------------------------------------------------------------------
  function bindFiltros() {
    bindMultiSelect("status");
    bindMultiSelect("local");
    bindMultiSelect("ordem");
    bindMultiSelect("item");

    document.addEventListener("click", (e) => {
      ["status", "local", "ordem", "item"].forEach((k) => {
        const wrap = document.getElementById(`ordem-flt-${k}`);
        if (wrap && !wrap.contains(e.target)) toggleDropdown(k, false);
      });
    });

    document.getElementById("ordem-btn-aplicar-filtros").addEventListener("click", () => {
      state.cache.clear();
      state.expandidos.clear();
      carregarRaiz();
    });
  }

  function bindTabela() {
    const tbody = document.getElementById("ordem-drill-body");
    tbody.addEventListener("click", onClickTabela);
  }

  async function init() {

    if (!document.getElementById("ordem-drill-table")) return;
    if (window.__ordemInitDone) { await recarregarTudo(); return; }
    window.__ordemInitDone = true;
    bindFiltros();
    bindTabela();
    bindCabecalho();
    bindBotaoMetricas();
     bindExportar(); 
    try {
      const f = await rpcFiltros();
      state.filtrosDisponiveis = {
        status: f.status || [],
        locais: f.locais || [],
        ordens: f.ordens || [],
        itens:  f.itens  || []
      };
    } catch (e) { console.warn(e); }
    renderFiltros();
    await recarregarTudo();
  }

  async function recarregarTudo() {
    await carregarMetricasAtivas();
    await carregarSubtotaisAtivos();
    renderHeader();
    await carregarRaiz();
  }

    // ------------------------------------------------------------------
  // EXPORTAR PARA EXCEL
  // ------------------------------------------------------------------
    // ------------------------------------------------------------------
  // EXPORTAR PARA EXCEL (TODOS OS NÍVEIS)
  // ------------------------------------------------------------------
    // ------------------------------------------------------------------
  // EXPORTAR PARA EXCEL (BUSCA DIRETA E RÁPIDA)
  // ------------------------------------------------------------------
  async function exportarExcel() {
    const btn = document.getElementById("ordem-btn-exportar");
    const textoOriginal = btn.innerHTML;
    btn.innerHTML = "Gerando...";
    btn.disabled = true;

    try {
      // 1. Pega os filtros ativos na tela
      const filtros = filtrosParaRPC();
      
      // 2. Monta a query buscando direto na view vw_ordem
      let query = SB.client.from('vw_ordem').select('*');

      // Aplica os filtros (se houver)
      if (filtros.status && filtros.status.length > 0) {
        query = query.in('status', filtros.status);
      }
      if (filtros.locais && filtros.locais.length > 0) {
        query = query.in('local_carregamento', filtros.locais);
      }
      if (filtros.ordens && filtros.ordens.length > 0) {
        query = query.in('ordem', filtros.ordens);
      }
      if (filtros.itens && filtros.itens.length > 0) {
        query = query.in('codigo_item', filtros.itens);
      }

      // Executa a busca no Supabase (isso é rápido, traz tudo de uma vez)
      const { data, error } = await query;

      if (error) throw error;

      if (!data || data.length === 0) {
        alert("Nenhum dado encontrado para exportar.");
        return;
      }

      // 3. Ordena os dados igual à tela para o Excel ficar organizado
      data.sort((a, b) => {
        // Primeiro por Status (alfabético)
        if (a.status !== b.status) return a.status.localeCompare(b.status);
        // Depois por Local (alfabético)
        if (a.local_carregamento !== b.local_carregamento) return (a.local_carregamento || '').localeCompare(b.local_carregamento || '');
        // Depois por Ordem
        return (a.ordem || '').localeCompare(b.ordem || '');
      });

      // 4. Monta o cabeçalho do Excel
      const headers = [
        "Status", 
        "Local Carregamento", 
        "Ordem", 
        "Código Item", 
        "Obs. Produção"
      ];
      
      // Adiciona as métricas ativas no cabeçalho
      state.metricasAtivas.forEach(m => {
        headers.push(m.label);
      });

      // 5. Monta as linhas do Excel
      const rows = data.map(row => {
        const arr = [
          row.status || '',
          row.local_carregamento || '',
          row.ordem || '',
          row.codigo_item || '',
          row.obs_producao || ''
        ];
        
        // Adiciona os valores das métricas convertidos para número
        state.metricasAtivas.forEach(m => {
          arr.push(row[m.chave] !== undefined && row[m.chave] !== null ? Number(row[m.chave]) : 0);
        });
        
        return arr;
      });

      // 6. Gera o arquivo e faz o download
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      
      // Ajusta a largura das colunas
      ws['!cols'] = headers.map((h, i) => {
        return { wch: i < 5 ? 25 : 15 };
      });

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Alocacao Completa");

      const dataAtual = new Date().toISOString().split('T')[0];
      XLSX.writeFile(wb, `Alocacao_Ordem_Completa_${dataAtual}.xlsx`);

    } catch (error) {
      console.error("Erro ao exportar Excel:", error);
      alert("Ocorreu um erro ao gerar o arquivo Excel. Verifique o console.");
    } finally {
      btn.innerHTML = textoOriginal;
      btn.disabled = false;
    }
  }

    function ajustarColunasMobile() {
    // Só executa se for mobile (largura da tela menor que 768px)
    if (window.innerWidth > 768) return;

    const table = document.getElementById("ordem-drill-table");
    if (!table) return;

    // 1. Remove a classe mobile-hide de tudo primeiro
    table.querySelectorAll('.mobile-hide').forEach(el => el.classList.remove('mobile-hide'));

    const numCols = table.querySelectorAll('thead th').length;
    const colunasComDados = new Array(numCols).fill(false);

    // 2. Varre o corpo da tabela para ver quais colunas têm dados
    const rows = table.querySelectorAll('tbody tr');
    
    // Se não houver nenhuma linha (tudo fechado), não esconde nada
    if (rows.length === 0) return;

    rows.forEach(tr => {
      Array.from(tr.children).forEach((td, index) => {
        const text = td.innerText.trim();
        // Se a célula tiver texto e não for só o ícone do toggle, a coluna tem dados
        if (text !== "" && text !== "▶" && text !== "—") {
          colunasComDados[index] = true;
        }
      });
    });

    // 3. Esconde as colunas que não têm NENHUM dado visível
    for (let i = 0; i < numCols; i++) {
      if (!colunasComDados[i]) {
        // Esconde o cabeçalho
        const th = table.querySelector(`thead th:nth-child(${i + 1})`);
        if (th) th.classList.add('mobile-hide');

        // Esconde as células daquela coluna em todas as linhas
        table.querySelectorAll(`tbody td:nth-child(${i + 1})`).forEach(td => {
          td.classList.add('mobile-hide');
        });
      }
    }
  }

  function bindExportar() {
    const btn = document.getElementById("ordem-btn-exportar");
    if (btn) {
      btn.addEventListener("click", exportarExcel);
    }
  }

  window.Ordem = { init, recarregar: recarregarTudo };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

})();