// ============================================================
// ALOCAÇÃO SEM VENDA (chama RPCs do Supabase)
// ============================================================
window.AlocacaoSemVenda = {
  async preparar() {
    const { data, error } = await SB.client.rpc("alocacao_sem_venda_preparar");
    if (error) throw error;
    return data;
  },

  async limpar() {
    const { error } = await SB.client.rpc("alocacao_sem_venda_limpar");
    if (error) throw error;
  },

    async executar(onProgress) {
    let rodada = 0;
    let totalInseridos = 0;
    let finalizado = false;
    let totalPares = null;
    let tentativasConsecutivasErro = 0;
    let pLoteAtual = 500;

    while (!finalizado) {
      rodada++;
      const t0 = performance.now();

      let data, error;
      try {
        const res = await SB.client.rpc("alocacao_sem_venda_executar", {
          p_lote: pLoteAtual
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

        if (ehTimeout && pLoteAtual > 50) {
          const novoLote = Math.max(50, Math.floor(pLoteAtual / 2));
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

        console.error("[aloc-sv] RPC falhou:", JSON.stringify(error, null, 2));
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
        finalizado,
        pLoteAtual,
        segundos: ((performance.now() - t0) / 1000).toFixed(1)
      });

      if ((data.inseridos || 0) === 0 && !finalizado) {
        finalizado = true;
      }
    }

    return { totalInseridos };
  },

  async resumo() {
    const { count } = await SB.client
      .from("saldo_alocado_sem_venda")
      .select("*", { count: "exact", head: true });
    return count || 0;
  }
};