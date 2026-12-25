import type { CompanyDetail, CompanyIndex } from "../../shared/generate.ts";

export const apiUrl = (path: string) => new URL(`api/${path}`, document.baseURI).href;

async function get<T>(path: string): Promise<T> {
  const response = await fetch(apiUrl(path));
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response.json() as Promise<T>;
}

export const loadIndex = () => get<CompanyIndex>("companies.json");

const details = new Map<string, Promise<CompanyDetail>>();
export function loadCompany(slug: string): Promise<CompanyDetail> {
  let detail = details.get(slug);
  if (!detail) {
    detail = get<CompanyDetail>(`companies/${slug}.json`);
    detail.catch(() => details.delete(slug));
    details.set(slug, detail);
  }
  return detail;
}

/** All paperwork as one table, one row per document. */
export function toCsv(company: CompanyDetail): string {
  const cell = (value: string | number | null) => {
    if (typeof value === "number") return String(value);
    // Keeps spreadsheets from reading a name as a formula.
    const text = /^[=+\-@\t\r]/.test(value ?? "") ? `'${value}` : value ?? "";
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = (list: { service: string; quantity: number }[]) => list.map((line) => `${line.quantity} x ${line.service}`).join("; ");
  const rows: (string | number | null)[][] = [
    ["company", "document", "id", "customer", "customer_slug", "date", "due_or_valid_until", "closed_date", "status", "description", "subtotal", "tax_rate", "tax", "total", "currency", "balance_due"],
    ...company.quotes.map((q) => [company.name, "quote", q.id, q.customer.name, q.customer.slug, q.issueDate, q.validUntil, q.decidedDate, q.status, lines(q.lines), q.subtotal, q.taxRate, q.tax, q.total, q.currency, null]),
    ...company.workOrders.map((w) => {
      const quote = company.quotes.find((q) => q.id === w.quoteId)!;
      return [company.name, "work_order", w.id, w.customer.name, w.customer.slug, w.scheduledDate, null, w.completedDate, w.status, lines(w.lines), quote.subtotal, quote.taxRate, quote.tax, w.total, w.currency, null];
    }),
    ...company.invoices.map((v) => [company.name, "invoice", v.id, v.customer.name, v.customer.slug, v.issueDate, v.dueDate, v.paidDate, v.status, lines(v.lines), v.subtotal, v.taxRate, v.tax, v.total, v.currency, v.balanceDue]),
  ];
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
