// ============================================================
// APP — UI, NAVEGAÇÃO, EVENTOS E ORQUESTRAÇÃO
// ============================================================
const $ = (id) => document.getElementById(id);

const state = {
  estoque:           { file: null },
  mapa:              { file: null },
  estoque_sem_venda: { file: null },
  comex:             { file: null }
};

// -------------------- NAVEGAÇÃO --------------------
function switchView(viewName) {
  document.querySelectorAll(".view").forEach((el) => {
    el.hidden = el.id !== "view-" + viewName;
  });
  document.querySelectorAll(".nav-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.view === viewName);
  });

  if (viewName === "saldo-alocado" && window.Saldo?.recarregar) {
    window.Saldo.recarregar();
  }
  if (viewName === "alocacao-ordem" && window.Ordem?.recarregar) {
    window.Ordem.recarregar();
  }
}

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});

// -------------------- LOG --------------------
function log(msg, type = "") {
  const el = $("log");
  if (!el) return;
  const now = new Date().toLocaleTimeString("pt-BR");
  const line = document.createElement("div");
  line.className = "log-line";
  line.innerHTML = `<span class="log-time">${now}</span><span class="log-msg ${type}">${msg}</span>`;
  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

// -------------------- KPIs --------------------
async function refreshKpi(tableKey) {
  const table = CONFIG.TABLES[tableKey];
  try {
    const [total, last] = await Promise.all([
      SB.count(table),
      SB.lastInsert(table)
    ]);

    $(`kpi-${tableKey}-total`).textContent = total.toLocaleString("pt-BR");

    if (last) {
      const d = new Date(last);
      $(`kpi-${tableKey}-update`).textContent =
        d.toLocaleString("pt-BR", {
          day: "2-digit", month: "2-digit", year: "numeric",
          hour: "2-digit", minute: "2-digit"
        });
    } else {
      $(`kpi-${tableKey}-update`).textContent = "sem dados";
    }
  } catch (e) {
    $(`kpi-${tableKey}-total`).textContent = "erro";
    $(`kpi-${tableKey}-update`).textContent = "—";
    log(`Falha ao consultar ${table}: ${e.message}`, "error");
  }
}

// -------------------- PROGRESSO --------------------
function resetProgress(tableKey) {
  $(`progress-${tableKey}-card`).hidden = false;
  $(`progress-${tableKey}-fill`).style.width = "0%";
  $(`progress-${tableKey}-status`).textContent = "em andamento";
  $(`stat-${tableKey}-ok`).textContent    = "0";
  $(`stat-${tableKey}-err`).textContent   = "0";
  $(`stat-${tableKey}-speed`).textContent = "0/s";
  $(`stat-${tableKey}-eta`).textContent   = "—";
  $(`stat-${tableKey}-pct`).textContent   = "0%";
}

function updateProgress(tableKey, done, total, ok, err, startTime) {
  const pct = total ? (done / total) * 100 : 0;
  $(`progress-${tableKey}-fill`).style.width = pct.toFixed(2) + "%";
  $(`stat-${tableKey}-ok`).textContent    = ok.toLocaleString("pt-BR");
  $(`stat-${tableKey}-err`).textContent   = err.toLocaleString("pt-BR");
  $(`stat-${tableKey}-pct`).textContent   = pct.toFixed(1) + "%";

  const elapsed = (Date.now() - startTime) / 1000;
  const speed   = elapsed > 0 ? done / elapsed : 0;
  $(`stat-${tableKey}-speed`).textContent = Math.round(speed).toLocaleString("pt-BR") + "/s";

  if (speed > 0 && done < total) {
    $(`stat-${tableKey}-eta`).textContent = formatDuration((total - done) / speed);
  } else if (done >= total) {
    $(`stat-${tableKey}-eta`).textContent = "—";
  }
}

function formatDuration(sec) {
  if (sec < 60) return Math.round(sec) + "s";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

// -------------------- MODAL --------------------
function confirmModal(title, message) {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `
      <div class="modal">
        <h3>${title}</h3>
        <p>${message}</p>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-act="cancel">Cancelar</button>
          <button class="btn btn-danger" data-act="ok">Confirmar</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    backdrop.addEventListener("click", (e) => {
      const act = e.target.dataset.act;
      if (act === "ok")     { backdrop.remove(); resolve(true); }
      if (act === "cancel") { backdrop.remove(); resolve(false); }
    });
  });
}

// -------------------- ZERAR --------------------
async function zerarTabela(tableKey, opts = {}) {
  const table = CONFIG.TABLES[tableKey];
  const silent = !!opts.silent;

  if (!silent) {
    const ok = await confirmModal(
      `Zerar ${table}`,
      `Isso vai remover TODOS os registros da tabela "${table}". Essa ação não pode ser desfeita.`
    );
    if (!ok) return false;
  }

  log(`Zerando tabela "${table}"...`);
  try {
    const total = await SB.clearTable(table, (chunk, acc) => {
      if (acc % 10000 === 0 || chunk < CONFIG.DELETE_CHUNK) {
        log(`  removidos ${acc.toLocaleString("pt-BR")} de ${table}...`);
      }
    });
    log(`Tabela "${table}" zerada. Total removido: ${total.toLocaleString("pt-BR")}`, "ok");
    await refreshKpi(tableKey);
    return true;
  } catch (e) {
    log(`Erro ao zerar ${table}: ${e.message}`, "error");
    return false;
  }
}

// -------------------- IMPORTAR --------------------
async function importar(tableKey, opts = {}) {
  const table = CONFIG.TABLES[tableKey];
  const { clearBefore = false } = opts;
  const s = state[tableKey];

  if (!s.file) return;

  const btnImport = $(`btn-importar-${tableKey}`);
  const btnZerar  = $(`btn-zerar-${tableKey}`);
  btnImport.disabled = true;
  if (btnZerar) btnZerar.disabled = true;

  if (clearBefore) {
    const ok = await zerarTabela(tableKey, { silent: true });
    if (!ok) {
      btnImport.disabled = false;
      if (btnZerar) btnZerar.disabled = false;
      return;
    }
  }

  log(`Lendo "${s.file.name}" (${table})...`);
  let rows;
  try {
    rows = await Parser.readFile(s.file, tableKey, (pct) => {
      $(`progress-${tableKey}-card`).hidden = false;
      $(`progress-${tableKey}-status`).textContent = "lendo arquivo";
      $(`progress-${tableKey}-fill`).style.width = pct + "%";
      $(`stat-${tableKey}-pct`).textContent = pct + "%";
    });
  } catch (e) {
    log(`Falha ao ler planilha: ${e.message}`, "error");
    btnImport.disabled = false;
    if (btnZerar) btnZerar.disabled = false;
    return;
  }

  log(`Planilha lida: ${rows.length.toLocaleString("pt-BR")} linhas.`);

  if (rows.length === 0) {
    log("Nenhuma linha encontrada na planilha.", "error");
    btnImport.disabled = false;
    if (btnZerar) btnZerar.disabled = false;
    return;
  }

  resetProgress(tableKey);
  log(`Enviando ${rows.length.toLocaleString("pt-BR")} linhas em lotes de ${CONFIG.BATCH_SIZE.toLocaleString("pt-BR")} (${CONFIG.PARALLEL_BATCHES} paralelos)...`);
  const startTime = Date.now();

  await Uploader.send(table, rows, {
    onBatch: (done, total, ok, err) => updateProgress(tableKey, done, total, ok, err, startTime),
    onLog:   (msg, type) => log(`  [${table}] ${msg}`, type),
    onDone:  (ok, err) => {
      $(`progress-${tableKey}-status`).textContent = "concluído";
      $(`progress-${tableKey}-fill`).style.width = "100%";
      log(`${table} · importação concluída — Inseridos: ${ok.toLocaleString("pt-BR")} | Erros: ${err.toLocaleString("pt-BR")}`,
          err > 0 ? "error" : "ok");
    }
  });

  await refreshKpi(tableKey);

  btnImport.disabled = false;
  if (btnZerar) btnZerar.disabled = false;
}

// -------------------- ALOCAÇÃO --------------------
function logAloc(msg, type = "") { log("[aloc] " + msg, type); }

$("btn-preparar").addEventListener("click", async () => {
  $("aloc-status").textContent = "checando";
  logAloc("Verificando pendências e populando fila de alocação (pode levar alguns segundos)…");
  try {
    const r = await Alocacao.preparar();
    logAloc(
      `removidos=${r.removidos} · fila_total=${r.fila_total} · ` +
      `alocados atuais=${r.total_alocado_atual} · ` +
      `estoque total=${r.total_estoque} · estoque sem alocação=${r.total_estoque_nao_alocado}`,
      "ok"
    );
    $("aloc-total").textContent = r.total_alocado_atual.toLocaleString("pt-BR");
    $("aloc-status").textContent = "pronto";
  } catch (e) {
    logAloc("Erro na preparação: " + e.message, "error");
    $("aloc-status").textContent = "erro";
  }
});

$("btn-alocar").addEventListener("click", async () => {
  const ok = await confirmModal(
    "Executar alocação",
    "O processo pode levar alguns minutos. Pode ser interrompido e retomado depois."
  );
  if (!ok) return;

  $("btn-alocar").disabled = true;
  $("btn-preparar").disabled = true;
  $("btn-limpar-aloc").disabled = true;
  $("aloc-status").textContent = "executando";
  $("aloc-fill").style.width = "0%";

  const t0 = performance.now();
  let inseridos = 0;

  try {
    logAloc("Preparando fila (calculando matches)…");
    const prep = await Alocacao.preparar();
    logAloc(
      `Fila pronta: ${prep.fila_total} matches · ` +
      `${prep.total_estoque_nao_alocado} caixas sem alocação · ` +
      `${prep.total_alocado_atual} já alocadas.`,
      "ok"
    );

    await Alocacao.executar(({ rodada, inseridos: ins, totalInseridos, pendentes, segundos, erro }) => {
      if (erro) {
        logAloc(`rodada ${rodada} erro: ${erro} (retentando…)`, "error");
        return;
      }
      inseridos = totalInseridos;
      $("aloc-rodadas").textContent   = rodada.toString();
      $("aloc-inseridos").textContent = inseridos.toLocaleString("pt-BR");
      $("aloc-tempo").textContent     = segundos + "s";
      // Barra de progresso: usa pendentes se disponível
      if (pendentes !== undefined && prep.fila_total > 0) {
        const pct = Math.min(99, ((prep.fila_total - pendentes) / prep.fila_total) * 100);
        $("aloc-fill").style.width = pct + "%";
      } else {
        $("aloc-fill").style.width = Math.min(95, rodada * 2) + "%";
      }
      logAloc(`rodada ${rodada} · +${ins} inseridos · ${segundos}s` + (pendentes !== undefined ? ` · ${pendentes} pendentes` : ""));
    });

    $("aloc-fill").style.width = "100%";
    $("aloc-status").textContent = "concluído";

    const total = await Alocacao.resumo();
    $("aloc-total").textContent = total.toLocaleString("pt-BR");

    const tempo = ((performance.now() - t0) / 1000).toFixed(1);
    logAloc(`Alocação finalizada. Inseridos: ${inseridos} · Tempo total: ${tempo}s`, "ok");
  } catch (e) {
    logAloc("Erro na alocação: " + e.message, "error");
    $("aloc-status").textContent = "erro";
  } finally {
    $("btn-alocar").disabled = false;
    $("btn-preparar").disabled = false;
    $("btn-limpar-aloc").disabled = false;
  }
});

$("btn-limpar-aloc").addEventListener("click", async () => {
  const ok = await confirmModal(
    "Limpar alocação",
    "Isso apaga TODAS as alocações de saldo_alocado E a fila de alocação. O estoque não é alterado."
  );
  if (!ok) return;
  try {
    await Alocacao.limpar();
    logAloc("Alocação e fila apagadas.", "ok");
    $("aloc-total").textContent = "0";
    $("aloc-fill").style.width = "0%";
  } catch (e) {
    logAloc("Erro ao limpar: " + e.message, "error");
  }
});


// -------------------- ALOCAÇÃO SEM VENDA --------------------
function logAlocSV(msg, type = "") { log("[aloc-sv] " + msg, type); }

$("btn-preparar-sv").addEventListener("click", async () => {
  $("aloc-sv-status").textContent = "checando";
  logAlocSV("Verificando pendências…");
  try {
    const r = await AlocacaoSemVenda.preparar();
    logAlocSV(
      `removidos=${r.removidos} · alocados sem venda atuais=${r.total_sem_venda_atual}`,
      "ok"
    );
    $("aloc-sv-total").textContent = r.total_sem_venda_atual.toLocaleString("pt-BR");
    $("aloc-sv-status").textContent = "pronto";
  } catch (e) {
    logAlocSV("Erro na preparação: " + e.message, "error");
    $("aloc-sv-status").textContent = "erro";
  }
});

$("btn-alocar-sv").addEventListener("click", async () => {
  const ok = await confirmModal(
    "Executar alocação sem venda",
    "Isso aloca as caixas que sobraram. Rode apenas depois de rodar a alocação normal."
  );
  if (!ok) return;

  $("btn-alocar-sv").disabled = true;
  $("btn-preparar-sv").disabled = true;
  $("btn-limpar-aloc-sv").disabled = true;
  $("aloc-sv-status").textContent = "executando";
  $("aloc-sv-fill").style.width = "0%";

  const t0 = performance.now();
  let inseridos = 0;

  try {
    const prep = await AlocacaoSemVenda.preparar();
    logAlocSV(`Sem venda atuais: ${prep.total_sem_venda_atual}.`, "ok");

    await AlocacaoSemVenda.executar(({ rodada, inseridos: ins, totalInseridos, segundos, erro }) => {
      if (erro) {
        logAlocSV(`rodada ${rodada} erro: ${erro} (retentando…)`, "error");
        return;
      }
      inseridos = totalInseridos;
      $("aloc-sv-rodadas").textContent   = rodada.toString();
      $("aloc-sv-inseridos").textContent = inseridos.toLocaleString("pt-BR");
      $("aloc-sv-tempo").textContent     = segundos + "s";
      $("aloc-sv-fill").style.width = Math.min(95, rodada * 2) + "%";
      logAlocSV(`rodada ${rodada} · +${ins} inseridos · ${segundos}s`);
    });

    $("aloc-sv-fill").style.width = "100%";
    $("aloc-sv-status").textContent = "concluído";

    const total = await AlocacaoSemVenda.resumo();
    $("aloc-sv-total").textContent = total.toLocaleString("pt-BR");

    const tempo = ((performance.now() - t0) / 1000).toFixed(1);
    logAlocSV(`Alocação sem venda finalizada. Inseridos: ${inseridos} · Tempo total: ${tempo}s`, "ok");
  } catch (e) {
    logAlocSV("Erro na alocação sem venda: " + e.message, "error");
    $("aloc-sv-status").textContent = "erro";
  } finally {
    $("btn-alocar-sv").disabled = false;
    $("btn-preparar-sv").disabled = false;
    $("btn-limpar-aloc-sv").disabled = false;
  }
});

$("btn-limpar-aloc-sv").addEventListener("click", async () => {
  const ok = await confirmModal(
    "Limpar alocação sem venda",
    "Isso apaga TODAS as alocações de saldo_alocado_sem_venda."
  );
  if (!ok) return;
  try {
    await AlocacaoSemVenda.limpar();
    logAlocSV("Alocação sem venda apagada.", "ok");
    $("aloc-sv-total").textContent = "0";
    $("aloc-sv-fill").style.width = "0%";
  } catch (e) {
    logAlocSV("Erro ao limpar: " + e.message, "error");
  }
});


// -------------------- EVENTOS · IMPORTAÇÃO --------------------
$("btn-zerar-estoque").addEventListener("click", () => zerarTabela("estoque"));
$("btn-zerar-mapa").addEventListener("click",    () => zerarTabela("mapa"));
$("btn-zerar-estoque_sem_venda").addEventListener("click", () => zerarTabela("estoque_sem_venda"));
$("btn-zerar-comex").addEventListener("click", () => zerarTabela("comex"));

$("file-estoque").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (!f) return;
  state.estoque.file = f;
  $("file-estoque-name").textContent = f.name + " · " + (f.size / 1024 / 1024).toFixed(2) + " MB";
  $("btn-importar-estoque").disabled = false;
  log(`Arquivo selecionado (estoque): ${f.name}`);
});

$("file-mapa").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (!f) return;
  state.mapa.file = f;
  $("file-mapa-name").textContent = f.name + " · " + (f.size / 1024 / 1024).toFixed(2) + " MB";
  $("btn-importar-mapa").disabled = false;
  log(`Arquivo selecionado (mapa): ${f.name}`);
});

$("file-estoque_sem_venda").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (!f) return;
  state.estoque_sem_venda.file = f;
  $("file-estoque_sem_venda-name").textContent = f.name + " · " + (f.size / 1024 / 1024).toFixed(2) + " MB";
  $("btn-importar-estoque_sem_venda").disabled = false;
  log(`Arquivo selecionado (estoque sem venda): ${f.name}`);
});

$("file-comex").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (!f) return;
  state.comex.file = f;
  $("file-comex-name").textContent = f.name + " · " + (f.size / 1024 / 1024).toFixed(2) + " MB";
  $("btn-importar-comex").disabled = false;
  log(`Arquivo selecionado (comex): ${f.name}`);
});

$("btn-importar-estoque").addEventListener("click", () => importar("estoque"));
$("btn-importar-mapa").addEventListener("click",    () => importar("mapa", { clearBefore: true }));
$("btn-importar-estoque_sem_venda").addEventListener("click", () => importar("estoque_sem_venda"));
$("btn-importar-comex").addEventListener("click", () => importar("comex", { clearBefore: true }));

// -------------------- INIT --------------------
(async function init() {
  log("Sistema iniciado.");
  await Promise.all([
    refreshKpi("estoque"),
    refreshKpi("mapa"),
    refreshKpi("estoque_sem_venda"),
    refreshKpi("comex")
  ]);
})();