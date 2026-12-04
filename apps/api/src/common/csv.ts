/** Tách CSV có trường đặt trong ngoặc kép (dấu phẩy, "" là một dấu "). */
export function splitCsvLine(line: string): string[] {
  const cells: string[] = [''];
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch !== '"') cells[cells.length - 1] += ch;
      else if (line[i + 1] === '"') cells[cells.length - 1] += line[++i];
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') cells.push('');
    else cells[cells.length - 1] += ch;
  }
  return cells.map((c) => c.trim());
}
