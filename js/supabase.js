// ============================================================
// CLIENTE SUPABASE + OPERAÇÕES GENÉRICAS
// ============================================================
const sb = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);

window.SB = {
  client: sb,

  async count(table) {
    const { count, error } = await sb
      .from(table)
      .select("*", { count: "exact", head: true });
    if (error) throw error;
    return count || 0;
  },

  async insertBatch(table, rows) {
    const { error } = await sb.from(table).insert(rows);
    if (error) throw error;
    return rows.length;
  },

  async fetchIds(table, limit) {
    const { data, error } = await sb.from(table).select("id").limit(limit);
    if (error) throw error;
    return data.map(r => r.id);
  },

  async deleteIds(table, ids) {
    const { error } = await sb.from(table).delete().in("id", ids);
    if (error) throw error;
    return ids.length;
  },

  // Limpa tabela em blocos. onProgress(chunkDeletado, totalAcumulado)
  async clearTable(table, onProgress) {
    let total = 0;
    while (true) {
      const ids = await this.fetchIds(table, CONFIG.DELETE_CHUNK);
      if (ids.length === 0) break;
      await this.deleteIds(table, ids);
      total += ids.length;
      if (onProgress) onProgress(ids.length, total);
    }
    return total;
  },

async lastInsert(table) {
    const { data, error } = await sb
      .from(table)
      .select("created_at")
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) throw error;
    if (!data || data.length === 0) return null;
    return data[0].created_at;
  }

};

