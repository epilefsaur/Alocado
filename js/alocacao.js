// ============================================================
// ORQUESTRAÇÃO DA ALOCAÇÃO (chama RPCs do Supabase)
// ============================================================
window.Alocacao = {
  async preparar() {
    const { data, error } = await SB.client.rpc("alocacao_preparar");
    if (error) throw error;
    return data;
  },

  async limpar() {
    const { error } = await SB.client.rpc("alocacao_limpar");
    if (error) throw error;
  },

  // Executa em loop até finalizar. onProgress({rodada, processados, inseridos, totalInseridos, pendentes, finalizado, segundos})
  async executar(onProgress) {
    let rodada = 0;
    let totalInseridos = 0;
    let finalizado = false;
    let totalPares = null;
    let tentativasConsecutivasErro = 0;
    let pLoteAtual = 50;   // começa com 50 (auto-ajuste reduz se der timeout)

    while (!finalizado) {
      rodada++;
      const t0 = performance.now();

      let data, error;
      try {
        const res = await SB.client.rpc("alocacao_executar", {
          p_lote: pLoteAtual   // ✅ CORRIGIDO: usa o lote dinâmico, não hardcoded
        });
        data = res.data;
        error = res.error;
      } catch (e) {
        error = e;
      }

      if (error) {
        tentativasConsecutivasErro++;
        const ehTimeout = (error.code === "57014") ||
                          (error.message || "").toLowerCase().includes("timeout");

        if (ehTimeout && pLoteAtual > 5) {
          // reduz o lote pela metade (mínimo 5) e tenta de novo
          const novoLote = Math.max(5, Math.floor(pLoteAtual / 2));
          if (onProgress) onProgress({
            rodada,
            erro: `[57014] Timeout com p_lote=${pLoteAtual}. Reduzindo para ${novoLote}…`,
            totalInseridos,
            segundos: ((performance.now() - t0) / 1000).toFixed(1)
          });
          pLoteAtual = novoLote;
          tentativasConsecutivasErro = 0;
          await new Promise(r => setTimeout(r, 500));
          continue;
        }

        console.error("[aloc] RPC falhou:", JSON.stringify(error, null, 2));
        if (onProgress) onProgress({
          rodada,
          erro: `[${error.code || "?"}] ${error.message || String(error)}`,
          totalInseridos,
          segundos: ((performance.now() - t0) / 1000).toFixed(1)
        });

        if (tentativasConsecutivasErro >= 5) throw error;
        await new Promise(r => setTimeout(r, 2000 * tentativasConsecutivasErro));
        continue;
      }

      tentativasConsecutivasErro = 0;
      totalInseridos += data.inseridos || 0;
      if (data.total_pares !== undefined) totalPares = data.total_pares;
      finalizado = !!data.finalizado;

      if (onProgress) onProgress({
        rodada,
        processados: data.processados,
        inseridos: data.inseridos,
        totalInseridos,
        totalPares,
        pendentes: data.pendentes,   // ✅ NOVO: a RPC nova retorna pendentes
        finalizado,
        pLoteAtual,
        segundos: ((performance.now() - t0) / 1000).toFixed(1)
      });

      // Salvaguarda: se não inseriu nada E ainda tem pendentes, algo travou.
      // Evita loop infinito.
      if ((data.inseridos || 0) === 0 && !finalizado) {
        // Se há pendentes mas nada foi processado, provavelmente é conflito
        // (ON CONFLICT DO NOTHING) — a fila tem linhas que já existem em saldo_alocado.
        // Nesse caso, forçamos finalizado para não loopar.
        if (data.pendentes && data.pendentes > 0) {
          console.warn("[aloc] Nenhum inserido mas há pendentes. Marcando como finalizado.", data);
        }
        finalizado = true;
      }
    }

    return { totalInseridos };
  },

  async resumo() {
    const { count } = await SB.client
      .from("saldo_alocado")
      .select("*", { count: "exact", head: true });
    return count || 0;
  }
};