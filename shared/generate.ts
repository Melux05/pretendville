/**
 * Turns the company files into a town of paperwork. Everything is derived from the slugs:
 * quote -> work order -> invoice, so amounts, dates and statuses always agree with each other.
 */
import { currencyDecimals, DATA_DATE, type CompanyFile, type Service, type Staff } from "./company.ts";
import { createRng, hash } from "./random.ts";

export interface CompanyRef { slug: string; name: string }
export interface Line { service: string; unit: string; quantity: number; unitPrice: number; amount: number }
interface Money { lines: Line[]; currency: string; subtotal: number; taxRate: number; tax: number; total: number }

export interface Quote extends Money {
  id: string; customer: CompanyRef; issueDate: string; validUntil: string; decidedDate: string | null;
  status: "sent" | "accepted" | "declined" | "expired";
}
export interface WorkOrder {
  id: string; quoteId: string; customer: CompanyRef; assignedTo: string;
  scheduledDate: string; completedDate: string | null;
  status: "scheduled" | "in_progress" | "completed"; lines: Line[]; currency: string; total: number;
}
export interface Invoice extends Money {
  id: string; quoteId: string; workOrderId: string; customer: CompanyRef;
  issueDate: string; dueDate: string; paidDate: string | null;
  status: "sent" | "paid" | "overdue"; amountPaid: number; balanceDue: number;
}
interface Contact { registrationNumber: string; email: string; phone: string }

export interface CompanySummary extends Omit<CompanyFile, "staff" | "services">, Contact {
  slug: string; customers: string[]; url: string;
}
export interface CompanyDetail extends Omit<CompanyFile, "staff">, Contact {
  slug: string; dataDate: string;
  staff: (Staff & { email: string })[];
  customers: (CompanyRef & { industry: string; city: string; country: string; email: string })[];
  quotes: Quote[]; workOrders: WorkOrder[]; invoices: Invoice[];
}
export interface CompanyIndex { fictional: true; dataDate: string; count: number; companies: CompanySummary[] }

const DAY = 86_400_000;
const today = Date.parse(DATA_DATE) / DAY;
const iso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
const number = (prefix: string, index: number) => `${prefix}-${String(index + 1).padStart(4, "0")}`;

function contact(slug: string): Contact {
  const digits = String(hash(`${slug}:registration`) % 1_000_000).padStart(6, "0");
  const line = String(100 + (hash(`${slug}:phone`) % 100)).padStart(4, "0");
  return { registrationNumber: `FAKE-${digits}`, email: `${slug}@example.com`, phone: `+1 202-555-${line}` };
}

function staffEmail(name: string, slug: string): string {
  const plain = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "");
  return `${plain || `staff.${hash(name) % 1000}`}.${slug}@example.com`;
}

/** Every company ranks the others in its own fixed order, so a newcomer barely changes who trades with whom. */
function pickCustomers(slug: string, all: string[]): string[] {
  const amount = 4 + (hash(`${slug}:customers`) % 4);
  return all
    .filter((other) => other !== slug)
    .map((other) => ({ other, rank: hash(`${slug}>${other}`) }))
    .sort((a, b) => a.rank - b.rank || (a.other < b.other ? -1 : 1))
    .slice(0, amount)
    .map(({ other }) => other);
}

function paperwork(slug: string, company: CompanyFile, customers: CompanyRef[]) {
  const quotes: Quote[] = [];
  const workOrders: WorkOrder[] = [];
  const invoices: Invoice[] = [];
  if (customers.length === 0) return { quotes, workOrders, invoices };

  const rng = createRng(`${slug}:paperwork`);
  const { currency, taxRate, services, staff } = company;
  // All arithmetic happens in whole cents (or whole yen), so nothing drifts.
  const scale = 10 ** currencyDecimals(currency);
  const dearest = Math.max(...services.map((service) => service.price));

  const makeLines = (): Line[] => {
    const pool = [...services];
    const amount = Math.min(pool.length, rng.pick([1, 1, 2, 2, 3]));
    return Array.from({ length: amount }, () => {
      const service = pool.splice(rng.int(0, pool.length - 1), 1)[0] as Service;
      // Cheap things are bought in larger numbers than expensive ones.
      const share = service.price / dearest;
      const quantity = share < 0.08 ? rng.int(4, 24) : share < 0.35 ? rng.int(1, 8) : rng.int(1, 2);
      const cents = Math.round(service.price * scale) * quantity;
      return { service: service.name, unit: service.unit, quantity, unitPrice: service.price, amount: cents / scale };
    });
  };
  const makeMoney = (): Money => {
    const lines = makeLines();
    const subtotal = lines.reduce((sum, line) => sum + Math.round(line.amount * scale), 0);
    const tax = Math.round((subtotal * Math.round(taxRate * 1000)) / 100_000);
    return { lines, currency, subtotal: subtotal / scale, taxRate, tax: tax / scale, total: (subtotal + tax) / scale };
  };

  const issueDays = Array.from({ length: rng.int(14, 20) }, (_, i) => today - (i < 3 ? rng.int(100, 220) : rng.int(2, 300)))
    .sort((a, b) => a - b);
  const jobs: { quote: Quote; decided: number }[] = [];
  issueDays.forEach((issued, i) => {
    const validUntil = issued + 30;
    const decided = issued + rng.int(1, 14);
    const mood = rng.next();
    let status: Quote["status"];
    if (mood < 0.76) status = decided <= today ? "accepted" : "sent";
    else if (mood < 0.9) status = decided <= today ? "declined" : "sent";
    else status = validUntil < today ? "expired" : "sent";
    const answered = status === "accepted" || status === "declined";
    const quote: Quote = {
      id: number("QUO", i), customer: customers[i % customers.length]!, issueDate: iso(issued), validUntil: iso(validUntil),
      decidedDate: answered ? iso(decided) : null, status, ...makeMoney(),
    };
    quotes.push(quote);
    if (status === "accepted") jobs.push({ quote, decided });
  });

  const bills: { order: WorkOrder; quote: Quote; issued: number }[] = [];
  jobs
    .map((job) => ({ ...job, start: job.decided + rng.int(2, 18) }))
    .sort((a, b) => a.start - b.start)
    .forEach(({ quote, start }, i) => {
      const end = start + rng.int(0, 4);
      const status = end <= today ? "completed" : start <= today ? "in_progress" : "scheduled";
      const order: WorkOrder = {
        id: number("WO", i), quoteId: quote.id, customer: quote.customer, assignedTo: rng.pick(staff).name,
        scheduledDate: iso(start), completedDate: status === "completed" ? iso(end) : null, status,
        lines: quote.lines, currency, total: quote.total,
      };
      workOrders.push(order);
      const issued = end + rng.int(0, 3);
      if (status === "completed" && issued <= today) bills.push({ order, quote, issued });
    });

  bills
    .sort((a, b) => a.issued - b.issued)
    .forEach(({ order, quote, issued }, i) => {
      const due = issued + rng.pick([14, 30, 30]);
      const paid = Math.max(issued + 1, due + rng.int(-12, 5));
      const isPaid = rng.chance(0.86) && paid <= today;
      const { lines, subtotal, tax, total } = quote;
      invoices.push({
        id: number("INV", i), quoteId: quote.id, workOrderId: order.id, customer: quote.customer,
        issueDate: iso(issued), dueDate: iso(due), paidDate: isPaid ? iso(paid) : null,
        status: isPaid ? "paid" : due < today ? "overdue" : "sent",
        lines, currency, subtotal, taxRate, tax, total,
        amountPaid: isPaid ? total : 0, balanceDue: isPaid ? 0 : total,
      });
    });
  return { quotes, workOrders, invoices };
}

export function generateTown(files: Map<string, CompanyFile>): { index: CompanyIndex; details: CompanyDetail[] } {
  const slugs = [...files.keys()].sort();
  const companies: CompanySummary[] = [];
  const details: CompanyDetail[] = [];
  for (const slug of slugs) {
    const company = files.get(slug)!;
    const { fictional, staff, services, ...about } = company;
    const customers = pickCustomers(slug, slugs);
    companies.push({ slug, fictional, ...about, ...contact(slug), customers, url: `companies/${slug}.json` });
    details.push({
      slug, fictional, dataDate: DATA_DATE, ...about, ...contact(slug),
      staff: staff.map((person) => ({ ...person, email: staffEmail(person.name, slug) })),
      services,
      customers: customers.map((other) => {
        const { name, industry, city, country } = files.get(other)!;
        return { slug: other, name, industry, city, country, email: contact(other).email };
      }),
      ...paperwork(slug, company, customers.map((other) => ({ slug: other, name: files.get(other)!.name }))),
    });
  }
  return { index: { fictional: true, dataDate: DATA_DATE, count: companies.length, companies }, details };
}
