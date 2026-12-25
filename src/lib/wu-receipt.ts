import fs from "fs/promises";
import path from "path";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import {
  cleanWuAscii,
  formatWuMtcn,
  mapFieldsToWuReceipt,
  wuBilingualDate,
  wuBilingualTime,
  wuCollectedTotal,
  wuReceiverTotal,
  type WuReceiptData,
} from "./wu-format";

export { mapFieldsToWuReceipt };

function wrapTextWidth(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const cleaned = cleanWuAscii(text);
  const out: string[] = [];
  for (const para of cleaned.split(/\r?\n/)) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push("");
      continue;
    }
    let line = "";
    for (const w of words) {
      const candidate = line ? `${line} ${w}` : w;
      if (!line || (candidate.length <= 42 && font.widthOfTextAtSize(candidate, size) <= maxWidth)) {
        line = candidate;
      } else {
        out.push(line);
        line = w;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

async function loadPublicAsset(relPath: string): Promise<Buffer | null> {
  const candidates = [
    path.join(process.cwd(), "public", relPath),
    path.join(process.cwd(), relPath),
    path.join(process.cwd(), ".next", "static", "media", path.basename(relPath)),
  ];
  for (const file of candidates) {
    try {
      return await fs.readFile(file);
    } catch {
      /* try next */
    }
  }

  // Sur Vercel le dossier public n'est pas toujours lisible en runtime serverless.
  const bases = [
    process.env.NEXTAUTH_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "",
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "",
    "https://les-archives.vercel.app",
  ].filter(Boolean) as string[];

  for (const base of bases) {
    try {
      const url = `${base.replace(/\/$/, "")}/${relPath.replace(/^\//, "")}`;
      const res = await fetch(url, { cache: "force-cache" });
      if (!res.ok) continue;
      const ab = await res.arrayBuffer();
      if (ab.byteLength > 0) return Buffer.from(ab);
    } catch {
      /* try next base */
    }
  }
  console.error("[wu-receipt] asset introuvable:", relPath);
  return null;
}

/**
 * Génère le PDF thermique 80 mm Western Union fidèle (sans aucune mention spécimen / filigrane).
 */
export async function wuReceiptPdfBytes(data: WuReceiptData): Promise<Uint8Array> {
  const mm = 72 / 25.4;
  const pageW = 80 * mm;
  const left = 4 * mm;
  const right = pageW - 4 * mm;
  const center = pageW / 2;
  const maxW = right - left;

  const finalDoc = await PDFDocument.create();
  const fNorm = await finalDoc.embedFont(StandardFonts.Helvetica);
  const fBold = await finalDoc.embedFont(StandardFonts.HelveticaBold);
  const fBI = await finalDoc.embedFont(StandardFonts.HelveticaBoldOblique);

  const [logoBytes, custSigBytes, agentSigBytes] = await Promise.all([
    loadPublicAsset("templates/wu/western-union-mark.png"),
    loadPublicAsset("templates/wu/customer-signature-demo.png"),
    loadPublicAsset("templates/wu/agent-signature-demo.png"),
  ]);

  const logoImg = logoBytes ? await finalDoc.embedPng(logoBytes).catch(() => null) : null;
  const custImg = custSigBytes ? await finalDoc.embedPng(custSigBytes).catch(() => null) : null;
  const agentImg = agentSigBytes ? await finalDoc.embedPng(agentSigBytes).catch(() => null) : null;

  type Op = (page: ReturnType<PDFDocument["addPage"]>, pageH: number) => void;
  const ops: Op[] = [];
  let yMm = 6;

  const addText = (
    text: string,
    xPt: number,
    topMm: number,
    size: number,
    f: PDFFont,
    align: "left" | "center" | "right" = "left"
  ) => {
    const clean = cleanWuAscii(text);
    const w = f.widthOfTextAtSize(clean, size);
    const drawX = align === "center" ? xPt - w / 2 : align === "right" ? xPt - w : xPt;
    ops.push((page, pageH) => {
      page.drawText(clean, { x: drawX, y: pageH - topMm * mm, size, font: f, color: rgb(0, 0, 0) });
    });
  };

  const line = (text: string, size = 9, f: PDFFont = fNorm, gapMm = 4) => {
    const wrapped = wrapTextWidth(text, f, size, maxW);
    for (const l of wrapped) {
      addText(l, left, yMm, size, f);
      yMm += gapMm;
    }
  };

  const lockedLine = (text: string, size = 9, f: PDFFont = fNorm, gapMm = 4) => {
    addText(text, left, yMm, size, f);
    yMm += gapMm;
  };

  const logoTopMm = yMm;
  ops.push((page, pageH) => {
    const logoW = 56 * mm;
    const logoH = 13 * mm;
    const logoX = (pageW - logoW) / 2;
    const logoY = pageH - (logoTopMm * mm + logoH);
    if (logoImg) {
      page.drawImage(logoImg, { x: logoX, y: logoY, width: logoW, height: logoH });
    } else {
      // Fallback si le logo n'a pas pu être chargé
      page.drawRectangle({ x: logoX, y: logoY, width: logoW, height: logoH, color: rgb(0.1, 0.1, 0.1) });
      page.drawText("WESTERN UNION", {
        x: logoX + 4,
        y: logoY + logoH / 2 - 3,
        size: 8,
        font: fBold,
        color: rgb(1, 0.85, 0),
      });
    }
  });
  yMm += 19;

  addText("RECEIPT / RECIBO", center, yMm, 11, fBold, "center");
  yMm += 4;
  addText("Thank You / Gracias", center, yMm, 9, fNorm, "center");
  yMm += 7;

  lockedLine("TRACKING NUMBER (MTCN) /", 11, fBI);
  lockedLine("NRO. DE CONTROL DE ENVIO", 11, fBI);
  line(formatWuMtcn(data.mtcn), 11, fBI, 5);
  yMm += 1;
  lockedLine("FOR CUSTOMER SERVICE, PLEASE CALL/PARA", 8.5, fNorm, 4);
  lockedLine("OBTENER ATENCION AL CLIENTE, LLAME", 8.5, fNorm, 4);
  line("1-800-325-6000", 9, fNorm, 5);
  yMm += 1;
  lockedLine(`My WU(R): ${(data.myWu || "").trim() || "XXXXXXXXX"}`);
  lockedLine(`Total Points/Puntos totales: ${(data.points || "").trim() || "0"}`, 9, fNorm, 5);
  line(data.agentName || "PAYOMATIC CORP");
  line(data.agentStreet || "9726 SEAVIEW AVE");
  line(data.agentCity || "BROOKLYN, NY 11236 USA", 9, fNorm, 6);
  lockedLine("Money Transfer / Transferencia de dinero", 8.5);
  lockedLine(`${data.payEn || "Cash"} / ${data.payEs || "Dinero en efectivo"}`, 8.5, fNorm, 5);

  lockedLine(`Operator ID/N. del Operador: ${(data.operatorId || "").trim() || "XXXX"}`, 9, fNorm, 5);
  const boxTopMm = yMm - 3.5;
  yMm = boxTopMm + 3.5;
  const innerLeft = left + 1 * mm;
  const innerW = maxW - 2 * mm;

  const write = (text: string, gapMm = 5) => {
    const wrapped = wrapTextWidth(text, fNorm, 9, innerW);
    for (const l of wrapped) {
      addText(l, innerLeft, yMm, 9, fNorm);
      yMm += wrapped.length > 1 ? 4 : gapMm;
    }
  };
  const writeLocked = (text: string, size = 9, gapMm = 5) => {
    addText(text, innerLeft, yMm, size, fNorm);
    yMm += Math.max(gapMm, 5);
  };

  writeLocked("Date of Transactions/Fecha de las transacciones", 8);
  writeLocked(wuBilingualDate(data.txnDate) || "Month D, YYYY / Mes D, YYYY", 8.5);
  yMm += 1.5;
  writeLocked("Time of Transactions/Hora de las transacciones", 8);
  writeLocked(wuBilingualTime(data.txnTime, data.timezone) || "H:MM AM TZ", 8.5);
  yMm += 1.5;
  write("Sender / Remitente");
  write((data.senderName || "").trim() || "PRENOM NOM");
  writeLocked((data.senderAddress || "").trim() || "NUMERO RUE, VILLE, ETAT CODE", 8.5);
  write((data.senderPhone || "").trim() || "XXXXXXXXXX");
  yMm += 1.5;
  write("Receiver / Destinatario");
  write((data.receiverName || "").trim() || "PRENOM NOM");
  yMm += 2;
  writeLocked("Expected Foreign Country Payout Location /", 8.5);
  writeLocked("Localidad de pago esperado en pais extranjero", 8);
  write(
    data.countryEn.trim() || data.countryEs.trim()
      ? `${data.countryEn.trim() || "..."} / ${data.countryEs.trim() || "..."}`
      : "Country / Pais"
  );
  yMm += 2;
  writeLocked("Service Type / Tipo de servicio");
  writeLocked(
    data.serviceEn.trim() || data.serviceEs.trim()
      ? `${data.serviceEn.trim()}/${data.serviceEs.trim()}`
      : "MONEY IN MINUTES/DINERO EN MINUTOS",
    8.5
  );
  yMm += 1;
  writeLocked("Date Available in Receiver's Country /");
  writeLocked("Fecha de disponibilidad en el pais del destinatario", 8);
  writeLocked(wuBilingualDate(data.availableDate || data.txnDate) || "Month D, YYYY / Mes D, YYYY", 8.5);
  yMm += 2;

  const currency = data.currency || "USD";
  const dest = data.destCurrency || currency;
  const labelW = innerW - 31 * mm;
  const valueRight = right - 1 * mm;
  const row = (label: string, value: string) => {
    const labelLines = wrapTextWidth(label, fNorm, 9, labelW);
    for (let i = 0; i < labelLines.length; i++) {
      addText(labelLines[i], innerLeft, yMm + i * 4, 9, fNorm);
    }
    addText(value, valueRight, yMm, 9.5, fBold, "right");
    yMm += Math.max(labelLines.length * 4, 4.4);
  };

  row("Transfer Amount /", `${data.amount || "0.00"} ${currency}`);
  writeLocked("Monto de la transferencia", 8.5);
  row("Transfer Fee / Cargo por transferencia", `${data.fee || "0.00"} ${currency}`);
  row("Total / Total", `${wuCollectedTotal(data.amount, data.fee)} ${currency}`);
  row("Exchange Rate / Tipo de cambio", data.rate || "1.0000");
  row("Total to Receiver / Total al destinatario", `${wuReceiverTotal(data.amount, data.rate)} ${dest}`);

  const boxBottomMm = yMm + 2;
  ops.push((page, pageH) => {
    page.drawRectangle({
      x: left,
      y: pageH - boxBottomMm * mm,
      width: maxW,
      height: (boxBottomMm - boxTopMm) * mm,
      borderColor: rgb(0, 0, 0),
      borderWidth: 0.3 * mm,
    });
  });

  yMm += 6;
  const legalEn = wrapTextWidth(
    "This receipt is subject to the money-transfer terms and the privacy notice given at the time of the transaction. Keep it for your records.",
    fNorm,
    8.5,
    maxW
  );
  for (const l of legalEn) {
    addText(l, left, yMm, 8.5, fNorm);
    yMm += 3.6;
  }
  yMm += 1.5;
  const legalEs = wrapTextWidth(
    "Este recibo esta sujeto a los terminos del servicio de transferencia y al aviso de privacidad entregados en el momento de la operacion. Conservelo para sus registros.",
    fNorm,
    8.5,
    maxW
  );
  for (const l of legalEs) {
    addText(l, left, yMm, 8.5, fNorm);
    yMm += 3.6;
  }

  const custTopMm = yMm + 4;
  yMm += 10;
  const agentTopMm = yMm + 4;
  yMm += 10;

  const pageH = Math.max(155 * mm, (yMm + 6) * mm);
  const finalPage = finalDoc.addPage([pageW, pageH]);
  for (const op of ops) op(finalPage, pageH);

  const drawSigRow = (label: string, img: typeof custImg, topMm: number) => {
    const boxW = 16 * mm;
    const boxH = 6 * mm;
    const lblW = maxW - boxW - 4 * mm;
    const lblLines = wrapTextWidth(label, fNorm, 8.5, lblW);
    for (let i = 0; i < lblLines.length; i++) {
      const clean = cleanWuAscii(lblLines[i]);
      finalPage.drawText(clean, {
        x: left,
        y: pageH - (topMm + 3.5 + i * 3.6) * mm,
        size: 8.5,
        font: fNorm,
        color: rgb(0, 0, 0),
      });
    }
    const boxX = right - boxW;
    const bottomY = pageH - (topMm + 6) * mm;
    if (img) {
      const scale = Math.min(boxW / img.width, boxH / img.height);
      const iw = img.width * scale;
      const ih = img.height * scale;
      finalPage.drawImage(img, {
        x: boxX + (boxW - iw) / 2,
        y: bottomY + (boxH - ih) / 2,
        width: iw,
        height: ih,
      });
    }
    finalPage.drawLine({
      start: { x: boxX, y: bottomY },
      end: { x: right, y: bottomY },
      thickness: 0.2 * mm,
      color: rgb(0, 0, 0),
    });
  };

  drawSigRow("Customer Signature / Firma del cliente", custImg, custTopMm);
  drawSigRow("Agent Signature / Firma del agente", agentImg, agentTopMm);

  return finalDoc.save();
}
