export interface WuReceiptData {
  mtcn: string;
  myWu: string;
  points: string;
  agentName: string;
  agentStreet: string;
  agentCity: string;
  operatorId: string;
  txnDate: string;
  txnTime: string;
  timezone: string;
  senderName: string;
  senderAddress: string;
  senderPhone: string;
  receiverName: string;
  countryEn: string;
  countryEs: string;
  serviceEn: string;
  serviceEs: string;
  availableDate: string;
  payEn: string;
  payEs: string;
  amount: string;
  currency: string;
  fee: string;
  rate: string;
  destCurrency: string;
}

export const WU_SAMPLE: WuReceiptData = {
  mtcn: "123-456-7890",
  myWu: "123456789",
  points: "0",
  agentName: "PAYOMATIC CORP",
  agentStreet: "9726 SEAVIEW AVE",
  agentCity: "BROOKLYN, NY 11236 USA",
  operatorId: "1024",
  txnDate: "2026-12-03",
  txnTime: "12:30",
  timezone: "EST",
  senderName: "JOHN DOE",
  senderAddress: "120 MAIN ST, BROOKLYN, NY 11236",
  senderPhone: "7185550199",
  receiverName: "MARIA GARCIA",
  countryEn: "Ecuador",
  countryEs: "Ecuador",
  serviceEn: "MONEY IN MINUTES",
  serviceEs: "DINERO EN MINUTOS",
  availableDate: "2026-12-03",
  payEn: "Cash",
  payEs: "Dinero en efectivo",
  amount: "250.00",
  currency: "USD",
  fee: "0.00",
  rate: "1.0000",
  destCurrency: "USD",
};

const MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTHS_ES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

export function cleanWuAscii(str: string): string {
  return (str || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/®/g, "(R)")
    .replace(/[^\x20-\x7E\n]/g, " ");
}

export function wuBilingualDate(iso: string): string {
  const clean = (iso || "").trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  const dmyMatch = !isoMatch ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(clean) : null;
  if (!isoMatch && !dmyMatch) return "";
  const year = Number(isoMatch ? isoMatch[1] : dmyMatch![3]);
  const month = Number(isoMatch ? isoMatch[2] : dmyMatch![2]);
  const day = Number(isoMatch ? isoMatch[3] : dmyMatch![1]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  return `${MONTHS_EN[month - 1]} ${day}, ${year} / ${MONTHS_ES[month - 1]} ${day}, ${year}`;
}

export function wuBilingualTime(hhmm: string, zone: string): string {
  const match = /^(\d{1,2}):(\d{2})/.exec((hhmm || "").trim());
  if (!match) return "";
  let hour = Number(match[1]);
  const minute = match[2];
  if (hour > 23) return "";
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12;
  if (hour === 0) hour = 12;
  const code = (zone || "EST").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3) || "EST";
  return `${hour}:${minute} ${suffix} ${code}`;
}

export function wuMoney(raw: string): string {
  const cleaned = (raw || "").replace(/[^\d.]/g, "");
  if (!cleaned) return "0.00";
  const value = Number(cleaned);
  return Number.isFinite(value) ? value.toFixed(2) : "0.00";
}

export function wuRateText(raw: string): string {
  const cleaned = (raw || "").replace(/[^\d.]/g, "");
  if (!cleaned) return "1.0000";
  const value = Number(cleaned);
  return Number.isFinite(value) ? value.toFixed(4) : "1.0000";
}

export function wuCollectedTotal(amount: string, fee: string): string {
  const base = Number((amount || "0").replace(/[^\d.]/g, ""));
  const extra = Number((fee || "0").replace(/[^\d.]/g, ""));
  if (!Number.isFinite(base) || !Number.isFinite(extra)) return "0.00";
  return (base + extra).toFixed(2);
}

export function wuReceiverTotal(amount: string, fx: string): string {
  const base = Number((amount || "0").replace(/[^\d.]/g, ""));
  const rateValue = Number((fx || "1").replace(/[^\d.]/g, ""));
  if (!Number.isFinite(base) || !Number.isFinite(rateValue)) return "0.00";
  return (base * rateValue).toFixed(2);
}

export function formatWuMtcn(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "").slice(0, 10);
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return (raw || "").trim() || "XXX-XXX-XXXX";
}

export function mapFieldsToWuReceipt(v: Record<string, string>): WuReceiptData {
  const payRaw = v.payMethod || "";
  const [payEnSplit, payEsSplit] = payRaw.includes("|") ? payRaw.split("|") : ["", ""];
  return {
    mtcn: v.mtcn ?? WU_SAMPLE.mtcn,
    myWu: v.myWu ?? WU_SAMPLE.myWu,
    points: v.points ?? WU_SAMPLE.points,
    agentName: (v.agentName ?? WU_SAMPLE.agentName).toUpperCase(),
    agentStreet: (v.agentStreet ?? WU_SAMPLE.agentStreet).toUpperCase(),
    agentCity: (v.agentCity ?? WU_SAMPLE.agentCity).toUpperCase(),
    operatorId: v.operatorId ?? WU_SAMPLE.operatorId,
    txnDate: v.txnDate ?? WU_SAMPLE.txnDate,
    txnTime: v.txnTime ?? WU_SAMPLE.txnTime,
    timezone: (v.timezone ?? WU_SAMPLE.timezone).toUpperCase().slice(0, 3) || "EST",
    senderName: (v.senderName ?? WU_SAMPLE.senderName).toUpperCase(),
    senderAddress: (v.senderAddress ?? WU_SAMPLE.senderAddress).toUpperCase(),
    senderPhone: v.senderPhone ?? WU_SAMPLE.senderPhone,
    receiverName: (v.receiverName ?? WU_SAMPLE.receiverName).toUpperCase(),
    countryEn: v.countryEn ?? WU_SAMPLE.countryEn,
    countryEs: v.countryEs ?? WU_SAMPLE.countryEs,
    serviceEn: (v.serviceEn ?? WU_SAMPLE.serviceEn).toUpperCase(),
    serviceEs: (v.serviceEs ?? WU_SAMPLE.serviceEs).toUpperCase(),
    availableDate: v.availableDate || v.txnDate || WU_SAMPLE.availableDate,
    payEn: payEnSplit || v.payEn || WU_SAMPLE.payEn,
    payEs: payEsSplit || v.payEs || WU_SAMPLE.payEs,
    amount: wuMoney(v.amount ?? WU_SAMPLE.amount),
    currency: (v.currency ?? WU_SAMPLE.currency).replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "USD",
    fee: wuMoney(v.fee ?? WU_SAMPLE.fee),
    rate: wuRateText(v.rate ?? WU_SAMPLE.rate),
    destCurrency:
      (v.destCurrency ?? v.currency ?? WU_SAMPLE.destCurrency)
        .replace(/[^A-Za-z]/g, "")
        .slice(0, 3)
        .toUpperCase() || "USD",
  };
}
