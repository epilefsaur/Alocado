// ============================================================
// UPLOAD EM LOTES PARALELOS COM SPLIT-AND-RETRY
// ============================================================
window.Uploader = {

  async send(table, rows, callbacks = {}) {
    const { BATCH_SIZE, PARALLEL_BATCHES } = CONFIG;
    const total = rows.length;

    const queue = [];
    for (let i = 0; i < total; i += BATCH_SIZE) {
      queue.push(rows.slice(i, i + BATCH_SIZE));
    }

    let inserted  = 0;
    let errors    = 0;
    let processed = 0;
    let cursor    = 0;

    const reportProgress = () => {
      if (callbacks.onBatch) {
        callbacks.onBatch(processed, total, inserted, errors);
      }
    };

    const worker = async () => {
      while (true) {
        const myIndex = cursor++;
        if (myIndex >= queue.length) return;
        const batch = queue[myIndex];

        const result = await this._sendWithSplit(table, batch, callbacks);

        if (result.ok) inserted += batch.length;
        else           errors   += batch.length;
        processed += batch.length;
        reportProgress();
      }
    };

    const parallel = Math.min(PARALLEL_BATCHES, queue.length);
    const workers = [];
    for (let i = 0; i < parallel; i++) workers.push(worker());
    await Promise.all(workers);

    if (callbacks.onDone) callbacks.onDone(inserted, errors);
    return { inserted, errors };
  },

  async _sendWithSplit(table, batch, callbacks) {
    const { MIN_BATCH_SIZE, MAX_RETRIES } = CONFIG;

    let current = batch;

    while (true) {
      const result = await this._trySend(table, current, MAX_RETRIES, callbacks);
      if (result.ok) return { ok: true };

      if (current.length > MIN_BATCH_SIZE && this._isTimeout(result.error)) {
        const mid = Math.floor(current.length / 2);
        const left  = current.slice(0, mid);
        const right = current.slice(mid);

        if (callbacks.onLog) {
          callbacks.onLog(
            `Lote de ${current.length} estourou timeout — dividindo em ${left.length} + ${right.length}`,
            "error"
          );
        }

        const r1 = await this._sendWithSplit(table, left,  callbacks);
        const r2 = await this._sendWithSplit(table, right, callbacks);
        return { ok: r1.ok && r2.ok };
      }

      if (callbacks.onLog) {
        callbacks.onLog(
          `Lote de ${current.length} falhou definitivamente: ${result.error?.message || "erro desconhecido"}`,
          "error"
        );
      }
      return { ok: false, error: result.error };
    }
  },

  async _trySend(table, batch, maxRetries, callbacks) {
    let lastErr = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await SB.insertBatch(table, batch);
        return { ok: true };
      } catch (e) {
        lastErr = e;
        if (callbacks.onLog) {
          callbacks.onLog(
            `Tentativa ${attempt}/${maxRetries} falhou (lote ${batch.length}): ${e.message}`,
            "error"
          );
        }
        if (this._isTimeout(e)) break;
        await new Promise(r => setTimeout(r, 300 * attempt));
      }
    }
    return { ok: false, error: lastErr };
  },

  _isTimeout(err) {
    if (!err) return false;
    const code = err.code || err?.error?.code;
    const msg  = (err.message || "").toLowerCase();
    return code === "57014" || msg.includes("statement timeout") || msg.includes("timeout");
  }
};