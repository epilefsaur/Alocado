// ============================================================
// LEITURA DE XLSX/XLS + NORMALIZAÇÃO DE DADOS
// ============================================================
window.Parser = {

  // tableKey: "estoque" | "mapa" | "estoque_sem_venda"
    async readFile(file, tableKey, onProgress) {
    const buffer = await this._readAsArrayBuffer(file, onProgress);
    const wb = XLSX.read(buffer, {
  type: "array",
  cellDates: false,
  raw: true,
  cellNF: false,        // não processar formatos numéricos
  cellHTML: false,      // não processar HTML
  cellFormula: false,   // não processar fórmulas
  cellStyles: false,    // não processar estilos
  sheetStubs: false,
  dense: true           // modo otimizado de armazenamento
});
    const sheetName = wb.SheetNames[0];
    const sheet = wb.Sheets[sheetName];

    const rows = XLSX.utils.sheet_to_json(sheet, {
      defval: null,
      raw: true,
      blankrows: false
    });

    const cfg = this._cfg(tableKey);

    // Normaliza as chaves de cada linha (remove espaços/tabs nas pontas
    // e colapsa espaços internos), para casar com o COLUMN_MAP_*
    const normalizedRows = rows.map((r) => {
      const out = {};
      for (const [k, v] of Object.entries(r)) {
        out[this._key(k)] = v;
      }
      return out;
    });

    return normalizedRows.map((row) => this._normalize(row, cfg, tableKey));
  },

  // Chave canônica para comparar cabeçalho da planilha com o do COLUMN_MAP
  _key(s) {
    if (s === null || s === undefined) return "";
    return String(s)
      .replace(/\u00A0/g, " ")     // NBSP -> espaço normal
      .replace(/\s+/g, " ")        // colapsa espaços/tabs/quebras em 1 espaço
      .trim()
      .toLowerCase();
  },

   _cfg(tableKey) {
    if (tableKey === "estoque") {
      return {
        map: COLUMN_MAP_ESTOQUE,
        numeric: NUMERIC_COLS_ESTOQUE,
        date: DATE_COLS_ESTOQUE
      };
    }
    if (tableKey === "mapa") {
      return {
        map: COLUMN_MAP_MAPA,
        numeric: NUMERIC_COLS_MAPA,
        date: DATE_COLS_MAPA
      };
    }
    if (tableKey === "estoque_sem_venda") {
      return {
        map: COLUMN_MAP_ESV,
        numeric: NUMERIC_COLS_ESV,
        date: DATE_COLS_ESV
      };
    }
    if (tableKey === "comex") {
      return {
        map: COLUMN_MAP_COMEX,
        numeric: NUMERIC_COLS_COMEX,
        date: DATE_COLS_COMEX
      };
    }
    throw new Error("tableKey inválido: " + tableKey);
  },

  _readAsArrayBuffer(file, onProgress) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onprogress = (e) => {
        if (onProgress && e.lengthComputable) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
      reader.onload  = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(file);
    });
  },

    _normalize(row, cfg, tableKey) {
    const out = {};

    // Pré-computa mapa canônico: "chave normalizada" -> "coluna no banco"
    const canonMap = {};
    for (const [header, column] of Object.entries(cfg.map)) {
      canonMap[this._key(header)] = column;
    }

    for (const [canonKey, column] of Object.entries(canonMap)) {
      let val = row[canonKey];
      if (val === undefined || val === null) { out[column] = null; continue; }

      if (typeof val === "string") {
        val = val.trim();
        if (val === "") { out[column] = null; continue; }
      }

      if (cfg.numeric.has(column)) {
        out[column] = this._toNumberBR(val);
      } else if (cfg.date.has(column)) {
        out[column] = this._toDate(val);
      } else {
        out[column] = typeof val === "string" ? val : String(val);
      }
    }

    // Estoque simples: normalização do cabeçalho "Sta." (mapa)
    if (tableKey === "mapa" && out["Sta"] === undefined && row["sta."] !== undefined) {
      out["Sta"] = row["sta."];
    }
    // fallback geral para o "Sta." mesmo após lowercase
    if (tableKey === "mapa" && (out["Sta"] === undefined || out["Sta"] === null)) {
      const alt = row[this._key("Sta.")];
      if (alt !== undefined && alt !== null) out["Sta"] = String(alt);
    }

    // Estoque sem venda: extrai "Codigo" da "Descricao_do_Item" e limpa a descrição
    if (tableKey === "estoque_sem_venda") {
      this._splitCodigoESV(out);
    }

    return out;
  },

  // Extrai o código da descrição e remove o trecho "- Código: X" da descrição
  _splitCodigoESV(out) {
    const desc = out["Descricao_do_Item"];
    if (!desc || typeof desc !== "string") {
      out["Codigo"] = null;
      return;
    }

    const m = desc.match(ESV_CODIGO_REGEX);
    if (m) {
      const num = parseInt(m[1], 10);
      out["Codigo"] = isFinite(num) ? num : null;
      // remove o trecho casado + o "- " que costuma vir antes
      out["Descricao_do_Item"] = desc
        .replace(ESV_CODIGO_REGEX, "")
        .replace(/\s*-\s*$/, "")
        .trim();
      if (out["Descricao_do_Item"] === "") out["Descricao_do_Item"] = null;
    } else {
      out["Codigo"] = null;
      out["Descricao_do_Item"] = desc.trim();
    }
  },

  // Aceita "28.000,00", "1,45", "1000", "1.234", "1234.56", ""
  _toNumberBR(val) {
    if (val === null || val === undefined) return null;
    if (typeof val === "number") return isFinite(val) ? val : null;

    let s = String(val).trim();
    if (s === "") return null;

    const hasComma   = s.includes(",");
    const hasDot     = s.includes(".");
    const lastComma  = s.lastIndexOf(",");
    const lastDot    = s.lastIndexOf(".");

    if (hasComma && hasDot && lastComma > lastDot) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else if (hasComma && hasDot && lastDot > lastComma) {
      s = s.replace(/,/g, "");
    } else if (hasDot && !hasComma) {
      const parts = s.split(".");
      const last  = parts[parts.length - 1];
      if (parts.length > 1 && last.length === 3) {
        s = s.replace(/\./g, "");
      }
    } else if (hasComma && !hasDot) {
      const parts = s.split(",");
      const last  = parts[parts.length - 1];
      if (parts.length > 1 && last.length === 3) {
        s = s.replace(/,/g, "");
      } else {
        s = s.replace(",", ".");
      }
    }

    const n = Number(s);
    return isFinite(n) ? n : null;
  },

  _toDate(val) {
    if (val === null || val === undefined || val === "") return null;

    if (typeof val === "number") {
      const ms = (val - 25569) * 86400 * 1000;
      const d = new Date(ms);
      return isNaN(d) ? null : d.toISOString();
    }

    const s = String(val).trim();
    const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (!m) return null;
    const [, dd, mm, yyyy, hh = "00", mi = "00", ss = "00"] = m;
    const d = new Date(`${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}`);
    return isNaN(d) ? null : d.toISOString();
  }
};