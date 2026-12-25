import "@fontsource-variable/overpass";
import "./style.css";
import styrke from "../landmarks/styrke.json";
import type { CompanyIndex } from "../shared/generate.ts";
import { STYRKE_COLOR } from "./town/buildings.ts";
import { Town } from "./town/town.ts";
import { loadCompany, loadIndex } from "./ui/api.ts";
import { el, money } from "./ui/dom.ts";
import { createForm } from "./ui/form.ts";
import { renderCompany, renderLandmark } from "./ui/panel.ts";

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const panel = find("#panel");
const stage = find("#town");
const mobile = matchMedia("(max-width: 760px)");

function start({ companies }: CompanyIndex) {
  const bySlug = new Map(companies.map((company) => [company.slug, company]));
  const town = new Town(stage, find("#tags"), companies, styrke.name);
  find("#population").textContent = `Pop. ${companies.length} made-up companies`;

  let mode: "none" | "company" | "landmark" | "form" = "none";
  let opener: HTMLElement | null = null;
  town.insets = () => {
    if (mode === "none") return { top: 0, right: 0, bottom: 0 };
    const { width, height } = panel.getBoundingClientRect();
    return mobile.matches ? { top: 72, right: 0, bottom: height } : { top: 24, right: width + 16, bottom: 0 };
  };

  const show = (next: typeof mode) => {
    if (mode === "form" && next !== "form") town.hidePreview();
    if (mode === "none") opener = document.activeElement as HTMLElement | null;
    mode = next;
    panel.hidden = next === "none";
    document.body.dataset.mode = next;
  };
  const close = () => {
    show("none");
    town.home();
    opener?.focus?.();
  };
  const openCompany = (slug: string) => {
    const company = bySlug.get(slug);
    if (!company) return;
    show("company");
    renderCompany(panel, company, openCompany, close);
    town.focus(slug);
    panel.querySelector("h2")?.focus({ preventScroll: true });
  };
  const openLandmark = () => {
    show("landmark");
    renderLandmark(panel, styrke, STYRKE_COLOR, close);
    town.focusLandmark();
    panel.querySelector("h2")?.focus({ preventScroll: true });
  };
  const form = createForm({
    taken: { slugs: new Set(bySlug.keys()), names: new Set([...companies, styrke].map(({ name }) => name.toLowerCase())) },
    change: (name, building) => town.showPreview(name, building),
    close,
    sent: () => town.celebratePreview(),
  });
  const openForm = () => {
    if (mode === "form") return;
    show("form");
    form.open(panel);
    town.focusPreview();
    panel.querySelector("h2")?.focus({ preventScroll: true });
  };

  town.onSelect = openCompany;
  town.onLandmark = openLandmark;
  town.onEmptyPlot = openForm;
  find("#build").onclick = openForm;
  addEventListener("keydown", (event) => { if (event.key === "Escape" && mode !== "none") close(); });

  // Every few seconds, two companies do business.
  const pairs = companies.flatMap((company) => company.customers.map((customer): [string, string] => [company.slug, customer]));
  const pick = <T>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
  const trade = async () => {
    if (document.hidden || town.deliveriesOnTheRoad >= (mobile.matches ? 2 : 4)) return;
    const options = Array.from({ length: 5 }, () => pick(pairs)).filter((pair) => pair !== undefined);
    const pair = town.nearestPair(options);
    if (!pair) return;
    const [from, to] = pair;
    const { quotes, invoices, workOrders, currency } = await loadCompany(from);
    const kinds = [["Invoice", invoices], ["Invoice", invoices], ["Quote", quotes], ["Work order", workOrders]] as const;
    const [kind, papers] = pick([...kinds])!;
    const paper = pick([...papers].filter((entry) => entry.customer.slug === to));
    if (!paper) return;
    town.deliver(from, to, el("div", { className: "tag tag-trade" },
      el("strong", {}, `${kind} ${money(paper.total, currency)}`),
      el("span", {}, `to ${bySlug.get(to)!.name}`)));
  };
  const loop = () => trade().catch(() => {}).finally(() => setTimeout(loop, 3200));
  setTimeout(loop, 700);
}

// The name boards are painted with the web font, so give it a brief head start.
const font = Promise.race([document.fonts.load('800 40px "Overpass Variable"'), new Promise((done) => setTimeout(done, 1200))]);
Promise.all([loadIndex(), font.catch(() => {})])
  .then(([index]) => start(index))
  .catch((error: unknown) => {
    console.error(error);
    stage.append(el("p", { className: "sorry" }, "The town could not be drawn. It needs a browser with WebGL and a working connection. The data is still available at api/companies.json."));
  });
