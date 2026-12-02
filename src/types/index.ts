export interface TemplateField {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "select";
  required?: boolean;
  placeholder?: string;
  options?: string[]; // pour select
}

export interface CreditPackageDisplay {
  id: string;
  amountFcfa: number;
  credits: number;
}
