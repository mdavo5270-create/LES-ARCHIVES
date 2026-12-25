export interface TemplateTableColumn {
  key: string;
  label: string;
  type?: "text" | "number";
}

export interface TemplateField {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "select" | "table" | "signature";
  required?: boolean;
  placeholder?: string;
  options?: string[]; // pour select
  columns?: TemplateTableColumn[]; // pour table
  defaultValue?: string;
}

export interface TemplateLayout {
  renderer?: "standard" | "bcp-ticket" | "wu-receipt" | "acte-donation";
  headerTitle?: string;
  headerSubtitle?: string;
  referencePrefix?: string;
  bodyTemplate?: string;
  footerText?: string;
  showSignature?: boolean;
  signatureLeftLabel?: string;
  signatureRightLabel?: string;
  allowCustomClauses?: boolean;
}

export interface CreditPackageDisplay {
  id: string;
  amountFcfa: number;
  credits: number;
}
