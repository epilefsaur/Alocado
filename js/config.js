// ============================================================
// CONFIGURAÇÃO DO PROJETO
// ============================================================
window.CONFIG = {
  SUPABASE_URL: "https://nruwontxfiihlaocnlfg.supabase.co",
  SUPABASE_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5ydXdvbnR4ZmlpaGxhb2NubGZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwMzUzMTcsImV4cCI6MjEwNjYxMTMxN30.nCQKPWUmZcZg2JEA7CSvNWWIvcJDF-_vS2FDrSHPMbY",

  TABLES: {
  estoque: "estoque",
  mapa: "mapa",
  estoque_sem_venda: "estoque_sem_venda",
  comex: "comex"
},

  // Performance
  BATCH_SIZE: 2000,
  PARALLEL_BATCHES: 3,
  MIN_BATCH_SIZE: 100,
  MAX_RETRIES: 3,
  DELETE_CHUNK: 1000
};

// ============================================================
// MAPEAMENTO · ESTOQUE
// chave = cabeçalho da planilha | valor = coluna no banco
// ============================================================
window.COLUMN_MAP_ESTOQUE = {
  "des_tipo_negocio":            "des_tipo_negocio",
  "empresa":                     "empresa",
  "num_registro_geral":          "num_registro_geral",
  "num_ponto":                   "num_ponto",
  "cod_pessoa_empresa":          "cod_pessoa_empresa",
  "cod_item":                    "cod_item",
  "des_resumida_item_venda":     "des_resumida_item_venda",
  "des_item_venda":              "des_item_venda",
  "conservacao":                 "conservacao",
  "qtd_item_pc_cx":              "qtd_item_pc_cx",
  "qtd_item_kg":                 "qtd_item_kg",
  "qtd_item_kg_bruto":           "qtd_item_kg_bruto",
  "dta_abate":                   "dta_abate",
  "dta_producao":                "dta_producao",
  "dta_validade":                "dta_validade",
  "cd_rastreabilidade":          "cd_rastreabilidade",
  "cod_deposito":                "cod_deposito",
  "des_resumida":                "des_resumida",
  "des_categoria":               "des_categoria",
  "cod_empresa_estoque":         "cod_empresa_estoque",
  "ind_status_apontamento":      "ind_status_apontamento",
  "ind_entrada_saida_op":        "ind_entrada_saida_op",
  "numero_pallet":               "numero_pallet",
  "mercado":                     "mercado",
  "dias_prod":                   "dias_prod",
  "num_ordem_producao":          "num_ordem_producao",
  "num_documento":               "num_documento",
  "cod_serie_documento":         "cod_serie_documento",
  "nf_remessa":                  "nf_remessa",
  "cod_emitente":                "cod_emitente",
  "seq_emitente":                "seq_emitente",
  "Emissao_NF":                  "emissao_nf",
  "dias_emissao_nf":             "dias_emissao_nf",
  "dta_recebimento":             "dta_recebimento",
  "primeira_nf":                 "primeira_nf",
  "cod_serie_documento2":        "cod_serie_documento2",
  "primeira_empresa_emitente":   "primeira_empresa_emitente",
  "des_sub_grupo_comercial":     "des_sub_grupo_comercial",
  "des_categoria_comercial":     "des_categoria_comercial",
  "des_familia_comercial":       "des_familia_comercial",
  "desc_causa":                  "desc_causa",
  "desc_motivo":                 "desc_motivo",
  "desc_destino":                "desc_destino",
  "observacao":                  "observacao",
  "dta_apontamento":             "dta_apontamento",
  "dta_entrada_bloqueado":       "dta_entrada_bloqueado",
  "valor_unitario":              "valor_unitario",
  "valor_total":                 "valor_total",
  "dias_vencimento":             "dias_vencimento",
  "status_vencimento":           "status_vencimento",
  "Tipo_Op":                     "tipo_op",
  "ind_status_rg":               "ind_status_rg",
  "ind_status_apontamento2":     "ind_status_apontamento2",
  "num_sif":                     "num_sif",
  "sif_abate":                   "sif_abate"
};

window.NUMERIC_COLS_ESTOQUE = new Set([
  "qtd_item_pc_cx","qtd_item_kg","qtd_item_kg_bruto",
  "valor_unitario","valor_total","dias_prod",
  "dias_emissao_nf","dias_vencimento"
]);

window.DATE_COLS_ESTOQUE = new Set([
  "dta_abate","dta_producao","dta_validade","emissao_nf",
  "dta_recebimento","dta_apontamento","dta_entrada_bloqueado"
]);

// ============================================================
// MAPEAMENTO · MAPA
// Cabeçalhos com espaços/acentos/pontos -> versão "limpa"
// que casa EXATAMENTE com as colunas criadas em sql/mapa.sql
// ============================================================
window.COLUMN_MAP_MAPA = {
  "Ordem":                      "Ordem",
  "Sta.":                       "Sta",
  "Data de abertura do pedido": "Data_de_abertura_do_pedido",
  "Cod. Cliente":               "Cod_Cliente",
  "Cliente":                    "Cliente",
  "Visto":                      "Visto",
  "DIF":                        "DIF",
  "Data Embarque":              "Data_Embarque",
  "Código Item":                "Codigo_Item",
  "Descrição do Item":          "Descricao_do_Item",
  "Descrição Depósito":         "Descricao_Deposito",
  "Vlr. Unit. Item":            "Vlr_Unit_Item",
  "Vlr. Unit. Item (FOB)":      "Vlr_Unit_Item_FOB",
  "Solicitado (KG)":            "Solicitado_KG",
  "Alocado Kg (CPT)":           "Alocado_Kg_CPT",
  "Alocado Kg (Planta)":        "Alocado_Kg_Planta",
  "Saldo a Produzir":           "Saldo_a_Produzir",
  "Saldo Dispon. (CPT)":        "Saldo_Dispon_CPT",
  "Saldo Dispon. (PLANTA)":     "Saldo_Dispon_PLANTA",
  "Saldo Geral. (CPT)":         "Saldo_Geral_CPT",
  "Saldo Geral. (PLANTA)":      "Saldo_Geral_PLANTA",
  "Comprometido (CPT)":         "Comprometido_CPT",
  "Comprometido (PLANTA)":      "Comprometido_PLANTA",
  "Saldo SemVenda (CPT)":       "Saldo_SemVenda_CPT",
  "Boarding Program":           "Boarding_Program",
  "Observação PCP":             "Observacao_PCP",
  "País":                       "Pais",
  "Código Empresa":             "Codigo_Empresa",
  "Núm. Pedido":                "Num_Pedido",
  "Seq. Item":                  "Seq_Item",
  "CD Venda":                   "CD_Venda",
  "Código Depósito":            "Codigo_Deposito",
  "Qtd. Pc. Cx Produzida":      "Qtd_Pc_Cx_Produzida",
  "Núm. Pedido Comex":          "Num_Pedido_Comex",
  "Obs. Produção":              "Obs_Producao",
  "Sifado":                     "Sifado",
  "Shipment":                   "Shipment",
  "Data Inicio Entrega":        "Data_Inicio_Entrega",
  "Data Fim Entrega":           "Data_Fim_Entrega",
  "Porto Chegada":              "Porto_Chegada",
  "Grupo Corte Choice":         "Grupo_Corte_Choice"
};

window.NUMERIC_COLS_MAPA = new Set([
  "Vlr_Unit_Item","Vlr_Unit_Item_FOB",
  "Solicitado_KG","Alocado_Kg_CPT","Alocado_Kg_Planta",
  "Saldo_a_Produzir","Saldo_Dispon_CPT","Saldo_Dispon_PLANTA",
  "Saldo_Geral_CPT","Saldo_Geral_PLANTA",
  "Comprometido_CPT","Comprometido_PLANTA",
  "Saldo_SemVenda_CPT","Qtd_Pc_Cx_Produzida"
]);

window.DATE_COLS_MAPA = new Set([
  "Data_de_abertura_do_pedido","Data_Embarque",
  "Data_Inicio_Entrega","Data_Fim_Entrega"
]);

// ============================================================
// MAPEAMENTO · ESTOQUE_SEM_VENDA
// ============================================================
window.COLUMN_MAP_ESV = {
  "Descrição do Item":  "Descricao_do_Item",   // vai ser pós-processada (remove "- Código: X")
  "Nome Empresa":       "Nome_Empresa",
  "Descricao Deposito": "Descricao_Deposito",
  "Tipo Estoque":       "Tipo_Estoque",
  "Estoque KG":         "Estoque_KG",
  "Mapa KG":            "Mapa_KG",
  "S. Venda KG":        "S_Venda_KG",
  "Saldo":              "Saldo",
  "Marca":              "Marca",
  "Cod.Empresa":        "Cod_Empresa",
  "Cód. Dep.":          "Cod_Dep"
};

window.NUMERIC_COLS_ESV = new Set([
  "Estoque_KG","Mapa_KG","S_Venda_KG","Saldo"
]);

window.DATE_COLS_ESV = new Set([]);
// (nenhuma data nessa tabela)

// Coluna "Codigo" é extraída da Descrição — tratada à parte no parser.
window.ESV_CODIGO_REGEX = /-?\s*C[óo]digo:\s*(\d+)\s*$/i;


// ============================================================
// MAPEAMENTO · COMEX
// ============================================================
window.COLUMN_MAP_COMEX = {
  "Embarque na Planta":             "Embarque_na_Planta",
  "Ordem ":                         "Ordem",
  "Replicar":                       "Replicar",
  "X":                              "X",
  "Status Embarque Navio":          "Status_Embarque_Navio",
  "Perda Embarque":                 "Perda_Embarque",
  "Local Carregamento":             "Local_Carregamento",
  "Descrição":                      "Descricao",
  "Qtde. Total da Ordem":           "Qtde_Total_da_Ordem",
  "Porto de Saida":                 "Porto_de_Saida",
  "Porto de Chegada":               "Porto_de_Chegada",
  "Companhia (Transporte)":         "Companhia_Transporte",
  "Navio Programado":               "Navio_Programado",
  "Delivery Term":                  "Delivery_Term",
  "Frete Marítimo/Aéreo":           "Frete_Maritimo_Aereo",
  "Ordem de Complemento":           "Ordem_de_Complemento",
  "Origina Complemento":            "Origina_Complemento",
  "Booking":                        "Booking",
  "Tipo de Embarque":               "Tipo_de_Embarque",
  "Num. Viagem":                    "Num_Viagem",
  "Status Booking":                 "Status_Booking",
  "Cod. Scenario":                  "Cod_Scenario",
  "Agrupar Booking":                "Agrupar_Booking",
  "Ordem Bloqueada":                "Ordem_Bloqueada",
  "Nome do Cliente":                "Nome_do_Cliente",
  "Nome do Cliente Comex":          "Nome_do_Cliente_Comex",
  "Cliente de Entrega":             "Cliente_de_Entrega",
  "País de Destino":                "Pais_de_Destino",
  "completar_carga":                "completar_carga",
  "Embarcado":                      "Embarcado",
  "Temperatura":                    "Temperatura",
  "Shipment":                       "Shipment",
  "Consignee":                      "Consignee",
  "Status Pedido":                  "Status_Pedido",
  "Navio Realizado":                "Navio_Realizado",
  "Draft":                          "Draft",
  "Dline Embarque":                 "Dline_Embarque",
  "Data ETA":                       "Data_ETA",
  "Modalidade do Frete":            "Modalidade_do_Frete",
  "Transportador Terrestre":        "Transportador_Terrestre",
  "Placa da Carreta":               "Placa_da_Carreta",
  "Dat.Retirada Container":         "Dat_Retirada_Container",
  "Data Programação":               "Data_Programacao",
  "Dat. Programação Original":      "Dat_Programacao_Original",
  "Historico do Pagto.":            "Historico_do_Pagto",
  "Observação Comercial":           "Observacao_Comercial",
  "Forma de Pagamento":             "Forma_de_Pagamento",
  "Vlr. Pedido":                    "Vlr_Pedido",
  "Qtd.Dias Transporte":            "Qtd_Dias_Transporte",
  "Frete Terrestre":                "Frete_Terrestre",
  "Valor da Carga":                 "Valor_da_Carga",
  "Id.Autorização":                 "Id_Autorizacao",
  "Atualizar":                      "Atualizar",
  "Cod. Destino Origem":            "Cod_Destino_Origem",
  "Destino Origem":                 "Destino_Origem",
  "Dat.Fatura":                     "Dat_Fatura",
  "Data Abertura Pedido":           "Data_Abertura_Pedido",
  "Dta. Prev. Inicio Embarque":     "Dta_Prev_Inicio_Embarque",
  "Dta. Prev. Fim Embarque":        "Dta_Prev_Fim_Embarque",
  "Dta. Cadastro Embarque":         "Dta_Cadastro_Embarque",
  "Data Entrega Embarque":          "Data_Entrega_Embarque",
  "Data Redex":                     "Data_Redex",
  "Data Saída Navio":               "Data_Saida_Navio",
  "Data Despacho":                  "Data_Despacho",
  "Data ETA Destino":               "Data_ETA_Destino",
  "Data Retirada Destino":          "Data_Retirada_Destino",
  "Num.Autor":                      "Num_Autor",
  "Val.Adiatamento":                "Val_Adiatamento",
  "%Embq.":                         "Pct_Embq",
  "Carregamento na Planta":         "Carregamento_na_Planta",
  "Data Documentação":              "Data_Documentacao",
  "Fatura":                         "Fatura",
  "Container":                      "Container",
  "TipoPedido":                     "TipoPedido",
  "PesoPedido":                     "PesoPedido",
  "Motorista":                      "Motorista",
  "PesoNF":                         "PesoNF",
  "DUA":                            "DUA",
  "Despachante":                    "Despachante",
  "Valor Seguro Maritimo":          "Valor_Seguro_Maritimo",
  "Grupo Comercial":                "Grupo_Comercial",
  "Dta. Doc. Prontos":              "Dta_Doc_Prontos",
  "Observação":                     "Observacao",
  "Data Courier":                   "Data_Courier",
  "Nro. Courier":                   "Nro_Courier",
  "Courier":                        "Courier",
  "Motivo Alt. Veículo de Transporte": "Motivo_Alt_Veiculo_de_Transporte",
  "Global Accounts?":               "Global_Accounts",
  "Área Alteração Data":            "Area_Alteracao_Data",
  "Motivo Alteração Data":          "Motivo_Alteracao_Data",
  "SubMotivo Alteração Data":       "SubMotivo_Alteracao_Data"
};

window.NUMERIC_COLS_COMEX = new Set([
  "Qtde_Total_da_Ordem",
  "Frete_Maritimo_Aereo",
  "Vlr_Pedido",
  "Qtd_Dias_Transporte",
  "Frete_Terrestre",
  "Valor_da_Carga",
  "Val_Adiatamento",
  "Pct_Embq",
  "PesoPedido",
  "PesoNF",
  "Valor_Seguro_Maritimo"
]);

window.DATE_COLS_COMEX = new Set([
  "Embarque_na_Planta",
  "Data_ETA",
  "Dat_Retirada_Container",
  "Data_Programacao",
  "Dat_Programacao_Original",
  "Dat_Fatura",
  "Data_Abertura_Pedido",
  "Dta_Prev_Inicio_Embarque",
  "Dta_Prev_Fim_Embarque",
  "Dta_Cadastro_Embarque",
  "Data_Entrega_Embarque",
  "Data_Redex",
  "Data_Saida_Navio",
  "Data_Despacho",
  "Data_ETA_Destino",
  "Data_Retirada_Destino",
  "Data_Documentacao",
  "Dta_Doc_Prontos",
  "Data_Courier"
]);