import { BUILDING_TYPES, currencyDecimals, DATA_DATE, LIMITS, MAX_FLOORS, SIGN_SYMBOLS, slugify, validateCompany, type Building, type BuildingType, type CompanyFile, type SignSymbol } from "../../shared/company.ts";
import { copy, el, toast } from "./dom.ts";

const NEW_FILE = "https://github.com/Melux05/pretendville/new/main/companies";
/** GitHub refuses very long addresses. */
const MAX_URL = 7800;

const TYPE_LABELS: Record<BuildingType, string> = {
  shop: "Shop", cafe: "Cafe", townhouse: "Townhouse", workshop: "Workshop", factory: "Factory", tower: "Tower", barn: "Barn", greenhouse: "Greenhouse",
};
const SYMBOL_LABELS: Record<SignSymbol, string> = {
  anchor: "⚓ Anchor", bicycle: "🚲 Bicycle", book: "📖 Book", bread: "🍞 Bread", camera: "📷 Camera", clock: "🕐 Clock", coffee: "☕ Coffee", computer: "💻 Computer", drop: "💧 Drop", fish: "🐟 Fish",
  flower: "🌸 Flower", gear: "⚙️ Gear", hammer: "🔨 Hammer", heart: "❤️ Heart", icecream: "🍦 Ice cream", key: "🔑 Key", leaf: "🍃 Leaf", lightning: "⚡ Lightning", music: "🎵 Music", paintbrush: "🖌️ Paintbrush",
  paw: "🐾 Paw", pizza: "🍕 Pizza", rocket: "🚀 Rocket", scissors: "✂️ Scissors", star: "⭐ Star", sun: "☀️ Sun", truck: "🚚 Truck", umbrella: "☂️ Umbrella", wrench: "🔧 Wrench",
};
const WALLS = ["#ff8a5c", "#ffd166", "#7bd389", "#4fc3d9", "#6c8ae4", "#c792ea", "#ff8fb1", "#f4f1e8"];
const ROOFS = ["#e63946", "#f4a024", "#2a9d6f", "#1f7a8c", "#38467f", "#7a3e9d", "#7f5539", "#3a4260"];
const any = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;

export interface Form {
  /** Draws the form into the panel. What the visitor has typed is kept between visits. */
  open(root: HTMLElement): void;
}

export function createForm(hooks: {
  taken: { slugs: Set<string>; names: Set<string> };
  change: (name: string, building: Building) => void;
  close: () => void;
  sent: () => void;
}): Form {
  const building: Building = { type: any(BUILDING_TYPES), color: any(WALLS), roofColor: any(ROOFS), floors: 2, signSymbol: "star" };
  const errors = new Map<string, HTMLElement>();
  let counter = 0;

  /** A labeled field with room for an error message. `path` matches the paths used by the validator. */
  const field = (label: string, path: string, input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, hint = "") => {
    const id = `field-${counter++}`;
    input.id = id;
    input.dataset.path = path;
    const error = el("span", { className: "error", id: `${id}-error` });
    input.setAttribute("aria-describedby", error.id);
    errors.set(path, error);
    return el("div", { className: "field" }, el("label", { htmlFor: id }, label), hint ? el("span", { className: "hint" }, hint) : null, input, error);
  };
  const text = (max: number, placeholder: string) => el("input", { type: "text", maxLength: max, placeholder, autocomplete: "off" });
  const area = (max: number, placeholder: string, rows: number) => el("textarea", { maxLength: max, placeholder, rows });
  const numeric = (placeholder: string, value = "") => el("input", { type: "text", inputMode: "decimal", placeholder, value, autocomplete: "off" });

  const name = text(LIMITS.name, "The Sleepy Teapot");
  const industry = text(LIMITS.industry, "Tea house");
  const city = text(LIMITS.city, "Tallinn");
  const country = text(LIMITS.country, "Estonia");
  const names = new Intl.DisplayNames("en", { type: "currency" });
  const currency = el("select", {}, ...Intl.supportedValuesOf("currency").map((code) => el("option", { value: code }, `${code} ${names.of(code) ?? ""}`)));
  currency.value = "EUR";
  const taxRate = numeric("20", "20");
  const founded = numeric("2012");
  const story = area(LIMITS.story, "How it started, and what makes it lovable.", 4);
  const quirk = area(LIMITS.quirk, "One odd little habit.", 2);
  const contributor = text(39, "octocat");

  // The building comes first, because watching it grow is the fun part.
  const update = () => hooks.change(name.value.trim(), { ...building });
  const types = el("div", { className: "chips", attrs: { role: "radiogroup", "aria-label": "Building type" } }, ...BUILDING_TYPES.map((type) => {
    const input = el("input", { type: "radio", name: "building-type", value: type, checked: type === building.type, onchange: () => { building.type = type; update(); } });
    return el("label", { className: "chip" }, input, el("span", {}, TYPE_LABELS[type]));
  }));
  const colors = (label: string, key: "color" | "roofColor", palette: string[]) => {
    const custom = el("input", { type: "color", value: building[key], attrs: { "aria-label": `${label}, any color` } });
    const swatches = palette.map((color) => {
      const swatch = el("button", { type: "button", className: "swatch", attrs: { "aria-label": `${label} ${color}` }, onclick: () => pick(color) });
      swatch.style.background = color;
      swatch.dataset.color = color;
      return swatch;
    });
    const pick = (color: string) => {
      building[key] = color;
      custom.value = color;
      for (const swatch of swatches) swatch.setAttribute("aria-pressed", String(swatch.dataset.color === color));
      update();
    };
    for (const swatch of swatches) swatch.setAttribute("aria-pressed", String(swatch.dataset.color === building[key]));
    custom.oninput = () => pick(custom.value);
    return el("div", { className: "field" }, el("span", { className: "label" }, label), el("div", { className: "swatches" }, ...swatches, custom));
  };
  const floorCount = el("output", {}, String(building.floors));
  const floors = el("input", { type: "range", min: "1", max: String(MAX_FLOORS), value: String(building.floors), id: "floors", oninput: () => { building.floors = Number(floors.value); floorCount.textContent = floors.value; update(); } });
  const symbol = el("select", { onchange: () => { building.signSymbol = symbol.value as SignSymbol; update(); } }, ...SIGN_SYMBOLS.map((key) => el("option", { value: key }, SYMBOL_LABELS[key])));
  symbol.value = building.signSymbol;
  name.oninput = update;

  // Rows that can be added and removed.
  interface Row { element: HTMLElement; inputs: HTMLInputElement[] }
  const rowList = (key: string, title: string, addLabel: string, make: () => [string, string, HTMLInputElement][], start: number) => {
    const rows: Row[] = [];
    const holder = el("div", { className: "rows" });
    const add = el("button", { type: "button", className: "add", onclick: () => { append(); rows.at(-1)!.inputs[0]!.focus(); } }, addLabel);
    const refresh = () => {
      add.hidden = rows.length >= LIMITS.rows;
      for (const path of [...errors.keys()]) if (path.startsWith(`${key}.`)) errors.delete(path);
      rows.forEach((row, i) => row.inputs.forEach((input) => {
        input.dataset.path = `${key}.${i}.${input.dataset.key}`;
        errors.set(input.dataset.path, row.element.querySelector(`#${input.id}-error`)!);
      }));
      holder.classList.toggle("single", rows.length === 1);
    };
    const append = () => {
      const parts = make();
      const row: Row = { inputs: parts.map(([, , input]) => input), element: el("div", { className: `row-fields ${key}` }) };
      row.element.append(...parts.map(([label, part, input]) => { input.dataset.key = part; return field(label, `new.${part}`, input); }),
        el("button", { type: "button", className: "remove", attrs: { "aria-label": `Remove this ${title}` }, onclick: () => { rows.splice(rows.indexOf(row), 1); row.element.remove(); refresh(); } }, "×"));
      rows.push(row);
      holder.append(row.element);
      refresh();
    };
    for (let i = 0; i < start; i++) append();
    return { rows, element: el("div", {}, holder, add) };
  };
  const staff = rowList("staff", "person", "Add a person", () => [
    ["Name", "name", text(LIMITS.staffName, "Pip Marlowe")], ["Role", "role", text(LIMITS.staffRole, "Chief Kettle Officer")],
  ], 1);
  const services = rowList("services", "service", "Add a service", () => [
    ["Service", "name", text(LIMITS.serviceName, "Afternoon tea")], ["Per", "unit", text(LIMITS.serviceUnit, "person")], ["Price", "price", numeric("18.50")],
  ], 1);

  const amount = (value: string): number => (value.trim() === "" ? NaN : Number(value.trim().replace(/\s/g, "").replace(",", ".")));

  const collect = (): CompanyFile => ({
    fictional: true,
    name: name.value.trim(),
    industry: industry.value.trim(),
    city: city.value.trim(),
    country: country.value.trim(),
    currency: currency.value,
    taxRate: amount(taxRate.value),
    founded: amount(founded.value),
    story: story.value.trim().replace(/\s+/g, " "),
    quirk: quirk.value.trim().replace(/\s+/g, " "),
    contributor: contributor.value.trim().replace(/^@/, ""),
    building: { ...building },
    staff: staff.rows.map(({ inputs: [a, b] }) => ({ name: a!.value.trim(), role: b!.value.trim() })),
    services: services.rows.map(({ inputs: [a, b, c] }) => ({ name: a!.value.trim(), unit: b!.value.trim(), price: amount(c!.value) })),
  });

  const form = el("form", { noValidate: true, className: "panel-body" });

  /** Checks everything with the same rules as the pull request check. */
  const finish = (): { file: string; content: string } | null => {
    const company = collect();
    const issues = validateCompany(company);
    const slug = slugify(company.name);
    if (hooks.taken.slugs.has(slug) || hooks.taken.names.has(company.name.toLowerCase())) issues.unshift({ path: "name", message: "This name already has a building in town. Pick another one." });
    for (const error of errors.values()) error.textContent = "";
    for (const input of form.querySelectorAll("[aria-invalid]")) input.removeAttribute("aria-invalid");
    let first: HTMLElement | null = null;
    for (const { path, message } of issues) {
      const error = errors.get(path);
      if (error && !error.textContent) error.textContent = message;
      const input = form.querySelector<HTMLElement>(`[data-path="${path}"]`);
      input?.setAttribute("aria-invalid", "true");
      if (input && (!first || input.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING)) first = input;
    }
    if (issues.length > 0) {
      first?.focus();
      first?.scrollIntoView({ block: "center" });
      toast(issues.length === 1 ? "One thing left to fix" : `${issues.length} things left to fix`);
      return null;
    }
    return { file: `${slug}.json`, content: JSON.stringify(company, null, 2) + "\n" };
  };

  const after = el("div", { className: "after", hidden: true, attrs: { role: "status" } });
  form.onsubmit = (event) => {
    event.preventDefault();
    const result = finish();
    if (!result) return;
    const url = `${NEW_FILE}?filename=${encodeURIComponent(result.file)}&value=${encodeURIComponent(result.content)}`;
    after.hidden = false;
    if (url.length > MAX_URL) {
      // Too long to send along, so the visitor pastes it instead.
      void copy(result.content, "File copied. Paste it on GitHub.");
      window.open(`${NEW_FILE}?filename=${encodeURIComponent(result.file)}`, "_blank", "noopener");
      after.textContent = "Your file is long, so it was copied instead. Paste it into the empty box on GitHub, then press Commit changes.";
    } else {
      window.open(url, "_blank", "noopener");
      after.textContent = "GitHub opened in a new tab with your file. Press Commit changes there, then Create pull request. If the tab is empty, use Copy file and paste.";
    }
    hooks.sent();
  };
  const copyFile = () => {
    const result = finish();
    if (result) void copy(result.content, `Copied. Save it as companies/${result.file}`);
  };

  const pair = (...children: Node[]) => el("div", { className: "pair" }, ...children);
  const group = (title: string, ...children: Node[]) => el("fieldset", {}, el("legend", {}, title), ...children);
  form.append(
    group("Building",
      field("Company name", "name", name), types,
      colors("Walls", "color", WALLS), colors("Roof and sign", "roofColor", ROOFS),
      pair(el("div", { className: "field" }, el("label", { htmlFor: "floors" }, "Floors ", floorCount), floors), field("Rooftop symbol", "building.signSymbol", symbol))),
    group("Company",
      field("Industry", "industry", industry), pair(field("City", "city", city), field("Country", "country", country)),
      pair(field("Currency", "currency", currency), field("Sales tax, %", "taxRate", taxRate)),
      field("Founded", "founded", founded),
      field("Story", "story", story, "Two or three warm sentences. Keep it made up."), field("Quirk", "quirk", quirk)),
    group("Staff", staff.element),
    group("Services", services.element),
    group("You", field("GitHub username", "contributor", contributor, "Shown on your building.")),
  );
  const submit = el("button", { type: "submit", className: "primary", attrs: { form: "company-form" } }, "Submit");
  form.id = "company-form";
  const actions = el("div", { className: "actions" }, after, submit, el("button", { type: "button", onclick: copyFile }, "Copy file"));
  form.addEventListener("input", (event) => {
    const input = event.target as HTMLElement;
    if (input.getAttribute("aria-invalid")) {
      input.removeAttribute("aria-invalid");
      const error = errors.get(input.dataset.path ?? "");
      if (error) error.textContent = "";
    }
  });
  founded.title = `A year up to ${DATA_DATE.slice(0, 4)}`;
  currency.addEventListener("change", () => {
    const whole = currencyDecimals(currency.value) === 0;
    for (const { inputs } of services.rows) inputs[2]!.placeholder = whole ? "1800" : "18.50";
  });

  return {
    open(root) {
      const head = el("header", { className: "panel-head" },
        el("div", {}, el("h2", { tabIndex: -1 }, "Build your company"), el("p", {}, "Your building goes up on a free plot while you type.")),
        el("button", { type: "button", className: "close", onclick: hooks.close, attrs: { "aria-label": "Close" } }, "×"));
      root.replaceChildren(el("div", { className: "roof hazard" }), head, form, actions);
      update();
    },
  };
}
