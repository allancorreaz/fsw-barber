// Escrita de CSV, sem banco, para poder testar.

/** Texto que o Excel leria como fórmula ganha um apóstrofo na frente. */
function cell(value: unknown) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+([.,]\d+)?$/.test(text))
    text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** ";" e BOM, para o Excel em português abrir em colunas. */
export function toCsv(columns: string[], rows: unknown[][]) {
  return `\uFEFF${[columns, ...rows].map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;
}

export function csvResponse(filename: string, body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^\w-]/g, "_")}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
