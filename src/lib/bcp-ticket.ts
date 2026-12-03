/** Ticket thermique BCP : 40 colonnes, format 80 mm Courier (porté depuis D:\15 MILLIONS\BCP\src\lib\ticket.ts). */

export const BCP_COLS = 40;

export interface BcpTicketData {
  date: string;
  time: string;
  terminal: string;
  operation: string;
  card: string;
  account1: string;
  account2: string;
  amount: string;
  beneficiary: string;
  sequence: string;
  arqc: string;
}

export const BCP_SAMPLE: BcpTicketData = {
  date: "2026-11-27",
  time: "12:10:13",
  terminal: "C194504",
  operation: "3092",
  card: "455788++++++8208",
  account1: "19415039827043",
  account2: "19470246384041",
  amount: "1000",
  beneficiary: "ALCANTARA ZEGARRA JOSE LUIS",
  sequence: "000031010",
  arqc: "339510366B6BFA17",
};

const ACCOUNT_LABEL = "CTA. AHORROS S/ NRO:";
const SOL_COL = 13;

export function thermal(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^\x20-\x7E]/g, "");
}

export function formatTicketDate(iso: string): string {
  const clean = (iso || "").trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1].slice(2)}`;
  const dmyMatch = /^(\d{2})\/(\d{2})\/(\d{2,4})$/.exec(clean);
  if (dmyMatch) return `${dmyMatch[1]}/${dmyMatch[2]}/${dmyMatch[3].slice(-2)}`;
  return thermal(clean).replace(/[^\d/]/g, "").slice(0, 8);
}

export function formatTicketTime(value: string): string {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec((value || "").trim());
  if (!match) return thermal(value || "").replace(/[^\d:]/g, "").slice(0, 8);
  const hh = match[1].padStart(2, "0");
  const ss = (match[3] ?? "00").padStart(2, "0");
  return `${hh}:${match[2]}:${ss}`;
}

export function formatAmount(raw: string): string {
  const cleaned = (raw || "").replace(/\s/g, "").replace(/,/g, "");
  if (!cleaned) return "";
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return "";
  const [ints, dec] = Math.abs(n).toFixed(2).split(".");
  const grouped = ints.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${n < 0 ? "-" : ""}${grouped}.${dec}`;
}

export function formatTerminal(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "").slice(0, 6);
  if (!digits) return "";
  return `C${digits.padStart(6, "0")}`;
}

export function formatOperation(raw: string): string {
  return (raw || "").replace(/\D/g, "").slice(0, 6);
}

export function formatCard(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.length >= 10) return `${digits.slice(0, 6)}++++++${digits.slice(-4)}`;
  const masked = thermal(raw || "").replace(/[^0-9+]/g, "");
  return /^\d{6}\+{6}\d{4}$/.test(masked) ? masked : masked.slice(0, 16);
}

export function formatAccount(raw: string): string {
  return (raw || "").replace(/\D/g, "").slice(0, 14);
}

export function formatName(raw: string): string {
  return thermal(raw || "").replace(/\s+/g, " ").trim().slice(0, 30);
}

export function formatSequence(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "").slice(0, 9);
  return digits ? digits.padStart(9, "0") : "";
}

export function formatArqc(raw: string): string {
  return thermal(raw || "").replace(/[^0-9A-F]/g, "").slice(0, 16);
}

function fitRight(left: string, right: string): string {
  const l = left.trim();
  const r = right.trim();
  if (!r) return l.slice(0, BCP_COLS);
  if (l.length + 1 + r.length >= BCP_COLS) {
    const keep = Math.max(0, BCP_COLS - r.length - 1);
    const cut = l.slice(0, keep).trimEnd();
    return `${cut}${cut ? " " : ""}${r}`.slice(0, BCP_COLS);
  }
  return l + " ".repeat(BCP_COLS - l.length - r.length) + r;
}

function writeAt(chars: string[], col: number, text: string) {
  for (let i = 0; i < text.length && col + i < BCP_COLS; i += 1) {
    if (col + i >= 0) chars[col + i] = text[i] ?? " ";
  }
}

function fechaLine(date: string, time: string, terminal: string): string {
  const d = `FECHA: ${formatTicketDate(date)}`;
  const h = `HORA: ${formatTicketTime(time)}`;
  const c = formatTerminal(terminal);
  const chars = Array.from({ length: BCP_COLS }, () => " ");
  writeAt(chars, 0, d);
  if (c) writeAt(chars, BCP_COLS - c.length, c);
  const gapStart = Math.min(d.length + 1, BCP_COLS - 1);
  const gapEnd = c ? BCP_COLS - c.length - 1 : BCP_COLS - 1;
  const room = gapEnd - gapStart + 1;
  const col = gapStart + Math.max(0, Math.floor((room - h.length) / 2));
  if (col + h.length < (c ? BCP_COLS - c.length : BCP_COLS)) writeAt(chars, col, h);
  else writeAt(chars, gapStart, h);
  return chars.join("").trimEnd();
}

function accountLine(raw: string): string {
  const num = formatAccount(raw);
  if (!num) return ACCOUNT_LABEL;
  return fitRight(ACCOUNT_LABEL, num);
}

function amountLine(raw: string): string {
  const chars = Array.from({ length: BCP_COLS }, () => " ");
  writeAt(chars, SOL_COL, "S/");
  const amt = formatAmount(raw);
  if (amt) writeAt(chars, BCP_COLS - amt.length, amt);
  return chars.join("").trimEnd();
}

export function mapFieldsToBcpTicket(fieldValues: Record<string, string>): BcpTicketData {
  return {
    date: fieldValues.date ?? BCP_SAMPLE.date,
    time: fieldValues.time ?? BCP_SAMPLE.time,
    terminal: fieldValues.terminal ?? BCP_SAMPLE.terminal,
    operation: fieldValues.operation ?? BCP_SAMPLE.operation,
    card: fieldValues.card ?? BCP_SAMPLE.card,
    account1: fieldValues.account1 ?? BCP_SAMPLE.account1,
    account2: fieldValues.account2 ?? BCP_SAMPLE.account2,
    amount: fieldValues.amount ?? BCP_SAMPLE.amount,
    beneficiary: fieldValues.beneficiary ?? BCP_SAMPLE.beneficiary,
    sequence: fieldValues.sequence ?? BCP_SAMPLE.sequence,
    arqc: fieldValues.arqc ?? BCP_SAMPLE.arqc,
  };
}

/** Grille exacte 40 colonnes du ticket BCP. */
export function bcpTicketLines(ticket: BcpTicketData): string[] {
  const name = formatName(ticket.beneficiary);
  const arqc = formatArqc(ticket.arqc);
  const sequence = formatSequence(ticket.sequence);
  return [
    fitRight("", "BCP"),
    "PARA MAYOR INFORMACION:",
    "CONSULTA POR TELEFONO: (01)311-9898",
    "VISITE POR INTERNET: WWW.VIABCP.COM",
    "",
    fechaLine(ticket.date, ticket.time, ticket.terminal),
    fitRight(`OPE.: ${formatOperation(ticket.operation)}`, `TARJETA: ${formatCard(ticket.card)}`),
    "",
    "TRANSFERENCIA O/CTA ---*",
    accountLine(ticket.account1),
    accountLine(ticket.account2),
    amountLine(ticket.amount),
    `CLIENTE: ${name}`.trimEnd(),
    "",
    "TRANSACCION VISA CHIP",
    sequence,
    arqc ? `ARQC ${arqc}` : "ARQC",
    "",
    "-".repeat(BCP_COLS),
    "RED DE CAJEROS AUTOMATICOS BCP",
  ];
}

function pdfEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** Page thermique 80 mm, police Courier intégrée, fidèle colonne pour colonne à l'aperçu. */
export function bcpTicketPdfBytes(ticket: BcpTicketData): Uint8Array {
  const lines = bcpTicketLines(ticket);
  const mm = 72 / 25.4;
  const pageW = 80 * mm;
  const marginX = 4.2 * mm;
  const marginY = 7 * mm;
  const usable = pageW - marginX * 2;
  const fontSize = usable / (BCP_COLS * 0.6);
  const leading = 5.15 * mm;
  const pageH = marginY * 2 + lines.length * leading;
  const startX = marginX;
  const startY = pageH - marginY - fontSize;

  let stream = "BT\n";
  stream += `/F1 ${fontSize.toFixed(2)} Tf\n`;
  stream += `${leading.toFixed(2)} TL\n`;
  stream += `${startX.toFixed(2)} ${startY.toFixed(2)} Td\n`;
  lines.forEach((line, index) => {
    const text = pdfEscape(line);
    stream += index === 0 ? `(${text}) Tj\n` : `T* (${text}) Tj\n`;
  });
  stream += "ET\n";

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Contents 5 0 R /Resources << /Font << /F1 4 0 R >> >> >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];

  const encoder = new TextEncoder();
  let out = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((body, index) => {
    offsets[index + 1] = encoder.encode(out).length;
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = encoder.encode(out).length;
  out += `xref\n0 ${objects.length + 1}\n`;
  out += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return encoder.encode(out);
}
