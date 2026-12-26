// Leitura dos arquivos CSV de importação. Sem banco aqui, para poder testar.

export const IMPORT_TYPES = [
  "servicos",
  "profissionais",
  "horarios",
  "produtos",
  "insumos",
  "planos",
  "folgas",
  "liberacao",
  "entradas",
  "assinantes",
  "caixa",
] as const;
export type ImportType = (typeof IMPORT_TYPES)[number];

export const MAX_ROWS = 500;
export const MAX_BYTES = 200_000;

type Template = {
  label: string;
  hint: string;
  columns: string[];
  rows: string[][];
};

// A ordem importa: profissionais, insumos e planos citam nomes de serviços.
export const TEMPLATES: Record<ImportType, Template> = {
  servicos: {
    label: "Serviços",
    hint: "Duração em minutos, de 5 a 480.",
    columns: ["nome", "descricao", "preco", "duracao_min"],
    rows: [
      ["Corte máquina e tesoura", "Corte completo", "40,00", "30"],
      ["Barba", "Toalha quente e navalha", "30,00", "30"],
      ["Corte + barba", "Combo", "65,00", "60"],
      ["Sobrancelha", "Na navalha", "15,00", "15"],
      ["Pigmentação", "Cabelo ou barba", "35,00", "30"],
    ],
  },
  profissionais: {
    label: "Profissionais",
    hint: "Em servicos, separe os nomes com | (barra vertical).",
    columns: ["nome", "email", "telefone", "servicos"],
    rows: [
      [
        "João Silva",
        "",
        "24999990001",
        "Corte máquina e tesoura|Barba|Corte + barba",
      ],
      [
        "Pedro Santos",
        "",
        "24999990002",
        "Corte máquina e tesoura|Sobrancelha|Pigmentação",
      ],
    ],
  },
  horarios: {
    label: "Jornada da equipe",
    hint: "Dia: dom, seg, ter, qua, qui, sex ou sab. Uma linha por período.",
    columns: ["profissional", "dia", "inicio", "fim"],
    rows: ["João Silva", "Pedro Santos"].flatMap((name) =>
      ["seg", "ter", "qua", "qui", "sex", "sab"].flatMap((day) => [
        [name, day, "09:00", "12:00"],
        [name, day, "13:00", "19:00"],
      ]),
    ),
  },
  produtos: {
    label: "Produtos e insumos",
    hint: "Tipo: venda ou insumo. Insumo não precisa de preço.",
    columns: [
      "nome",
      "tipo",
      "unidade",
      "preco",
      "custo",
      "estoque",
      "estoque_minimo",
    ],
    rows: [
      ["Pomada modeladora", "venda", "un", "35,00", "18,00", "20", "5"],
      ["Óleo para barba", "venda", "un", "30,00", "14,00", "12", "4"],
      ["Cerveja long neck", "venda", "un", "10,00", "5,50", "48", "12"],
      ["Refrigerante lata", "venda", "un", "6,00", "3,00", "36", "12"],
      ["Lâmina descartável", "insumo", "un", "", "0,60", "200", "50"],
      ["Espuma de barbear", "insumo", "ml", "", "0,05", "1000", "300"],
    ],
  },
  insumos: {
    label: "Insumos por serviço",
    hint: "Quanto cada atendimento gasta. Baixa sozinho ao concluir.",
    columns: ["servico", "produto", "quantidade"],
    rows: [
      ["Barba", "Lâmina descartável", "1"],
      ["Barba", "Espuma de barbear", "15"],
      ["Corte + barba", "Lâmina descartável", "1"],
    ],
  },
  planos: {
    label: "Planos de assinatura",
    hint: "Atendimentos vazio = ilimitado. Separe os serviços com |.",
    columns: [
      "nome",
      "descricao",
      "preco",
      "atendimentos_por_ciclo",
      "servicos",
    ],
    rows: [
      [
        "Cabelo em dia",
        "2 cortes por mês",
        "70,00",
        "2",
        "Corte máquina e tesoura",
      ],
      [
        "Completo",
        "Corte e barba à vontade",
        "120,00",
        "",
        "Corte máquina e tesoura|Barba|Corte + barba",
      ],
    ],
  },
  folgas: {
    label: "Folgas e bloqueios",
    hint: "Datas como 31/12/2030 08:00.",
    columns: ["profissional", "inicio", "fim", "motivo"],
    rows: [["João Silva", "24/12/2030 08:00", "26/12/2030 19:00", "Natal"]],
  },
  liberacao: {
    label: "Horários liberados na agenda",
    hint: "Dia como 31/12/2030. Uma linha por período.",
    columns: ["profissional", "dia", "inicio", "fim"],
    rows: [
      ["João Silva", "02/01/2030", "09:00", "12:00"],
      ["Pedro Santos", "02/01/2030", "13:00", "19:00"],
    ],
  },
  entradas: {
    label: "Entradas de estoque (compras)",
    hint: "Cada linha soma no estoque. Não envie o mesmo arquivo duas vezes.",
    columns: ["produto", "quantidade", "observacao"],
    rows: [["Pomada modeladora", "10", "Compra do mês"]],
  },
  assinantes: {
    label: "Assinaturas pagas no balcão",
    hint: "O cliente precisa já ter conta. Quem já tem assinatura ativa é ignorado.",
    columns: ["email", "plano", "meses"],
    rows: [["cliente@exemplo.com", "Cabelo em dia", "1"]],
  },
  caixa: {
    label: "Lançamentos do caixa",
    hint: "Tipo: entrada ou saida. Precisa de um caixa aberto.",
    columns: ["tipo", "valor", "descricao"],
    rows: [["saida", "25,00", "Compra de café"]],
  },
};

export function isImportType(value: string): value is ImportType {
  return (IMPORT_TYPES as readonly string[]).includes(value);
}

/** CSV do modelo: ";" e BOM, para o Excel em português abrir em colunas. */
export function templateCsv(type: ImportType) {
  const { columns, rows } = TEMPLATES[type];
  const cell = (value: string) =>
    /[";\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
  return `\uFEFF${[columns, ...rows].map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}

/** "31/12/2030" ou "2030-12-31" vira "2030-12-31". Null se não existir. */
export function parseDay(value: string) {
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const day = br ? `${br[3]}-${br[2]}-${br[1]}` : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day)
    ? day
    : null;
}

/** UTF-8, ou Windows-1252 (o "CSV" comum do Excel no Brasil). */
export function decodeFile(bytes: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export type Row = { line: number; values: Record<string, string> };

export function parseCsv(type: ImportType, input: string): Row[] {
  const source = input.replace(/^\uFEFF/, "").replaceAll("\u0000", "");
  const header = source.split(/\r?\n/, 1)[0] ?? "";
  const delimiter =
    header.split(";").length >= header.split(",").length ? ";" : ",";

  const table: Array<{ line: number; cells: string[] }> = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const endRow = () => {
    cells.push(cell.trim());
    if (cells.some(Boolean)) table.push({ line: start, cells });
    cells = [];
    cell = "";
  };
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === "\n") line++;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (char === '"' && !cell.trim()) quoted = true;
    else if (char === delimiter) {
      cells.push(cell.trim());
      cell = "";
    } else if (char === "\n") {
      endRow();
      start = line;
    } else if (char !== "\r") cell += char;
  }
  endRow();

  const [first, ...body] = table;
  const names = (first?.cells ?? []).map((name) => name.toLowerCase());
  const { columns, label } = TEMPLATES[type];
  const missing = columns.filter((column) => !names.includes(column));
  if (missing.length)
    throw new Error(
      `Colunas faltando no arquivo de ${label}: ${missing.join(", ")}. Use o modelo.`,
    );
  if (!body.length)
    throw new Error("O arquivo não tem nenhuma linha de dados.");
  if (body.length > MAX_ROWS)
    throw new Error(`Envie no máximo ${MAX_ROWS} linhas por arquivo.`);

  return body.map((row) => ({
    line: row.line,
    values: Object.fromEntries(
      columns.map((column) => [column, row.cells[names.indexOf(column)] ?? ""]),
    ),
  }));
}

/** Aceita "40", "40,00", "1.200,50" e "40.5". Retorna null se não for número. */
export function parseNumber(value: string) {
  let text = value.replace(/^R\$/i, "").replace(/\s/g, "");
  if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : null;
}
