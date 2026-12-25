import type { CompanyDetail, CompanySummary, Line } from "../../shared/generate.ts";
import { apiUrl, loadCompany, toCsv } from "./api.ts";
import { copy, date, download, el, money, toast } from "./dom.ts";

const STATUS: Record<string, string> = {
  paid: "good", accepted: "good", completed: "good", overdue: "bad", declined: "bad", expired: "dull", sent: "wait", scheduled: "wait", in_progress: "wait",
};
const badge = (status: string) => el("span", { className: `badge ${STATUS[status] ?? "dull"}` }, status.replace("_", " "));
const describe = (lines: Line[]) => lines.map((line) => `${line.quantity} × ${line.service}`).join(", ");

function paper(id: string, customer: string, status: string, total: string, text: string, dates: string) {
  return el("li", { className: "paper" },
    el("div", { className: "paper-top" }, el("span", { className: "paper-id" }, id), badge(status), el("strong", {}, total)),
    el("div", {}, customer),
    el("div", { className: "dim" }, text),
    el("div", { className: "dim" }, dates),
  );
}

/** Fills the side panel with everything about one company. */
export function renderCompany(root: HTMLElement, summary: CompanySummary, open: (slug: string) => void, close: () => void): void {
  const body = el("div", { className: "panel-body", tabIndex: 0 }, el("p", { className: "dim" }, "Opening the filing cabinet..."));
  const tabs = el("div", { className: "tabs", attrs: { role: "tablist", "aria-label": "Company details" } });
  const actions = el("div", { className: "actions" });
  const closeButton = el("button", { type: "button", className: "close", onclick: close, attrs: { "aria-label": "Close" } }, "×");
  const roof = el("div", { className: "roof" });
  roof.style.setProperty("--roof", summary.building.roofColor);
  roof.style.setProperty("--wall", summary.building.color);
  root.replaceChildren(
    roof,
    el("header", { className: "panel-head" },
      el("div", {},
        el("h2", { tabIndex: -1 }, summary.name),
        el("p", {}, `${summary.industry} in ${summary.city}, ${summary.country}. Since ${summary.founded}.`)),
      closeButton),
    tabs, body, actions,
  );

  loadCompany(summary.slug).then((company) => {
    if (!body.isConnected) return;
    fill(company, tabs, body, open);
    const file = company.slug;
    actions.append(
      el("button", { type: "button", onclick: () => download(`${file}.json`, "application/json", JSON.stringify(company, null, 2) + "\n") }, "Download JSON"),
      el("button", { type: "button", onclick: () => download(`${file}.csv`, "text/csv;charset=utf-8", toCsv(company)) }, "Download CSV"),
      el("button", { type: "button", onclick: () => void copy(apiUrl(`companies/${file}.json`), "API link copied") }, "Copy API link"),
    );
  }).catch(() => {
    body.replaceChildren(el("p", {}, "The filing cabinet is stuck. Check your connection and click the building again."));
    toast("Could not load this company.");
  });
}

function fill(company: CompanyDetail, tabs: HTMLElement, body: HTMLElement, open: (slug: string) => void) {
  const section = (title: string, ...children: Node[]) => el("section", {}, el("h3", {}, title), ...children);
  const list = (items: Node[], empty: string) => (items.length ? el("ul", { className: "list" }, ...items) : el("p", { className: "dim" }, empty));
  const newest = <T>(items: T[]) => [...items].reverse();
  const { currency } = company;

  const views: [string, () => Node[]][] = [
    ["About", () => [
      el("p", { className: "story" }, company.story),
      el("p", { className: "quirk" }, company.quirk),
      section("Services", list(company.services.map((s) => el("li", { className: "row" }, el("span", {}, s.name), el("span", {}, el("strong", {}, money(s.price, currency)), el("span", { className: "dim" }, ` per ${s.unit}`)))), "")),
      section("Staff", list(company.staff.map((s) => el("li", { className: "row" }, el("span", {}, s.name), el("span", { className: "dim" }, s.role))), "")),
      section("Details", list(([
        ["Tax rate", `${company.taxRate}%`], ["Registration", company.registrationNumber], ["Email", company.email], ["Phone", company.phone],
      ] as const).map(([k, v]) => el("li", { className: "row" }, el("span", { className: "dim" }, k), el("span", {}, v))), "")),
      el("p", { className: "dim" }, "Entirely fictional. Built by ", el("a", { href: `https://github.com/${encodeURIComponent(company.contributor)}`, target: "_blank", rel: "noopener" }, `@${company.contributor}`), "."),
    ]],
    ["Customers", () => [list(company.customers.map((c) => el("li", {}, el("button", { type: "button", className: "customer", onclick: () => open(c.slug) }, el("strong", {}, c.name), el("span", { className: "dim" }, `${c.industry}, ${c.city}`)))), "No customers yet. The town is young.")]],
    ["Quotes", () => [list(newest(company.quotes).map((q) => paper(q.id, q.customer.name, q.status, money(q.total, currency), describe(q.lines), `Sent ${date(q.issueDate)}, valid until ${date(q.validUntil)}`)), "No quotes yet.")]],
    ["Invoices", () => [list(newest(company.invoices).map((v) => paper(v.id, v.customer.name, v.status, money(v.total, currency), `${describe(v.lines)}. Includes ${money(v.tax, currency)} tax.`, v.paidDate ? `Sent ${date(v.issueDate)}, paid ${date(v.paidDate)}` : `Sent ${date(v.issueDate)}, due ${date(v.dueDate)}`)), "No invoices yet.")]],
    ["Work orders", () => [list(newest(company.workOrders).map((w) => paper(w.id, w.customer.name, w.status, money(w.total, currency), describe(w.lines), `${w.assignedTo}, ${w.completedDate ? `done ${date(w.completedDate)}` : `planned ${date(w.scheduledDate)}`}`)), "No work orders yet.")]],
  ];
  body.id = "panel-view";
  body.setAttribute("role", "tabpanel");
  const buttons = views.map(([title, draw], i) => el("button", {
    type: "button", attrs: { role: "tab", "aria-controls": "panel-view" },
    onclick: () => show(i, draw),
    onkeydown: (event) => {
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      const next = buttons[(i + step + buttons.length) % buttons.length]!;
      next.click();
      next.focus();
    },
  }, title));
  const show = (index: number, draw: () => Node[]) => {
    buttons.forEach((button, i) => {
      button.setAttribute("aria-selected", String(i === index));
      button.tabIndex = i === index ? 0 : -1;
    });
    buttons[index]!.scrollIntoView({ block: "nearest", inline: "nearest" });
    body.setAttribute("aria-label", views[index]![0]);
    body.replaceChildren(...draw());
    body.scrollTop = 0;
  };
  tabs.replaceChildren(...buttons);
  show(0, views[0]![1]);
}
