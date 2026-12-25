/** What a company file looks like, and the rules it has to follow. Used by the scripts and by the form. */

export const BUILDING_TYPES = [
  "shop", "cafe", "townhouse", "workshop", "factory", "tower", "barn", "greenhouse",
] as const;

export const SIGN_SYMBOLS = [
  "anchor", "bicycle", "book", "bread", "camera", "clock", "coffee", "computer", "drop", "fish",
  "flower", "gear", "hammer", "heart", "icecream", "key", "leaf", "lightning", "music", "paintbrush",
  "paw", "pizza", "rocket", "scissors", "star", "sun", "truck", "umbrella", "wrench",
] as const;

export type BuildingType = (typeof BUILDING_TYPES)[number];
export type SignSymbol = (typeof SIGN_SYMBOLS)[number];

export interface Building {
  type: BuildingType;
  color: string;
  roofColor: string;
  floors: number;
  signSymbol: SignSymbol;
}
export interface Staff { name: string; role: string }
export interface Service { name: string; unit: string; price: number }

export interface CompanyFile {
  fictional: true;
  name: string;
  industry: string;
  city: string;
  country: string;
  currency: string;
  /** Percent, so 25 means 25%. */
  taxRate: number;
  founded: number;
  story: string;
  quirk: string;
  /** GitHub username. */
  contributor: string;
  building: Building;
  staff: Staff[];
  services: Service[];
}

export interface Issue { path: string; message: string }

/** All generated paperwork is written as if today were this date, so the data never changes by itself. */
export const DATA_DATE = "2026-12-01";
export const MAX_FLOORS = 8;

export const LIMITS = {
  name: 32, industry: 40, city: 40, country: 40, story: 400, quirk: 200,
  staffName: 40, staffRole: 50, serviceName: 50, serviceUnit: 20, rows: 8,
} as const;

const currencies = new Set(Intl.supportedValuesOf("currency"));

/** Number of decimals a currency uses: 2 for EUR, 0 for JPY. */
export function currencyDecimals(currency: string): number {
  return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

export function slugify(name: string): string {
  return name
    .replace(/&/g, " and ")
    .replace(/ß/g, "ss").replace(/[øØ]/g, "o").replace(/[æÆ]/g, "ae").replace(/[łŁ]/g, "l")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const isSlug = (text: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(text) && text.length <= 60;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Returns every problem found, in plain language. An empty list means the company is ready to move in. */
export function validateCompany(data: unknown): Issue[] {
  const issues: Issue[] = [];
  const fail = (path: string, message: string) => { issues.push({ path, message }); };

  if (!isObject(data)) {
    fail("", "The file must contain one company, written between { and }.");
    return issues;
  }

  const onlyKnown = (object: Json, known: string[], prefix: string) => {
    for (const key of Object.keys(object)) {
      if (!known.includes(key)) fail(prefix + key, `"${key}" is not a known field. Remove it or check the spelling.`);
    }
  };
  const text = (object: Json, key: string, prefix: string, label: string, max: number, min = 1) => {
    const value = object[key];
    if (typeof value !== "string" || value.trim() === "") fail(prefix + key, `${label} is missing.`);
    else if (value.trim().length < min) fail(prefix + key, `${label} is too short. Write at least ${min} characters.`);
    else if (value.length > max) fail(prefix + key, `${label} is too long (${value.length} characters). The limit is ${max}.`);
  };
  const oneOf = (object: Json, key: string, prefix: string, label: string, list: readonly string[]) => {
    if (!list.includes(object[key] as string)) fail(prefix + key, `${label} must be one of: ${list.join(", ")}.`);
  };
  const rows = (key: string, label: string, check: (row: Json, prefix: string) => void) => {
    const list = data[key];
    if (!Array.isArray(list) || list.length === 0) return fail(key, `Add at least one ${label}.`);
    if (list.length > LIMITS.rows) fail(key, `Too many entries. The limit is ${LIMITS.rows}.`);
    list.forEach((row, i) => {
      if (isObject(row)) check(row, `${key}.${i}.`);
      else fail(`${key}.${i}`, `Each ${label} must be written between { and }.`);
    });
  };

  onlyKnown(data, [
    "fictional", "name", "industry", "city", "country", "currency", "taxRate", "founded",
    "story", "quirk", "contributor", "building", "staff", "services",
  ], "");
  if (data.fictional !== true) fail("fictional", 'Every company needs the line "fictional": true.');
  text(data, "name", "", "The company name", LIMITS.name, 2);
  if (typeof data.name === "string" && data.name.trim() && !isSlug(slugify(data.name))) {
    fail("name", "The company name needs at least one letter from A to Z or a number, so that it can become a file name.");
  }
  text(data, "industry", "", "The industry", LIMITS.industry);
  text(data, "city", "", "The city", LIMITS.city);
  text(data, "country", "", "The country", LIMITS.country);
  text(data, "story", "", "The story", LIMITS.story, 20);
  text(data, "quirk", "", "The quirk", LIMITS.quirk, 5);

  const currency = data.currency;
  const currencyOk = typeof currency === "string" && currencies.has(currency);
  if (!currencyOk) fail("currency", "The currency must be a three letter code in capitals, such as EUR, USD or KES.");

  const tax = data.taxRate;
  if (typeof tax !== "number" || !(tax >= 0 && tax <= 50)) {
    fail("taxRate", "The tax rate must be a number from 0 to 50, without quotes or a percent sign. Write 25 for 25%.");
  } else if (tax > 0 && tax < 1) {
    fail("taxRate", `The tax rate is written in percent. Did you mean ${+(tax * 100).toFixed(3)}?`);
  } else if (+tax.toFixed(3) !== tax) fail("taxRate", "Use at most three decimals in the tax rate.");

  const founded = data.founded;
  const latest = Number(DATA_DATE.slice(0, 4));
  if (!Number.isInteger(founded) || (founded as number) < 1000 || (founded as number) > latest) {
    fail("founded", `The founding year must be a year from 1000 to ${latest}, without quotes.`);
  }
  if (typeof data.contributor !== "string" || !/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(data.contributor)) {
    fail("contributor", "Write your GitHub username, without the @ sign.");
  }

  const building = data.building;
  if (!isObject(building)) fail("building", "The building is missing.");
  else {
    onlyKnown(building, ["type", "color", "roofColor", "floors", "signSymbol"], "building.");
    oneOf(building, "type", "building.", "The building type", BUILDING_TYPES);
    oneOf(building, "signSymbol", "building.", "The sign symbol", SIGN_SYMBOLS);
    for (const key of ["color", "roofColor"]) {
      if (typeof building[key] !== "string" || !/^#[0-9a-f]{6}$/i.test(building[key])) {
        fail(`building.${key}`, "Colors are written like #ff8844: a # followed by six characters, 0 to 9 or a to f.");
      }
    }
    const floors = building.floors;
    if (!Number.isInteger(floors) || (floors as number) < 1 || (floors as number) > MAX_FLOORS) {
      fail("building.floors", `Floors must be a whole number from 1 to ${MAX_FLOORS}, without quotes.`);
    }
  }

  rows("staff", "staff member", (row, prefix) => {
    onlyKnown(row, ["name", "role"], prefix);
    text(row, "name", prefix, "The staff name", LIMITS.staffName);
    text(row, "role", prefix, "The role", LIMITS.staffRole);
  });
  rows("services", "service", (row, prefix) => {
    onlyKnown(row, ["name", "unit", "price"], prefix);
    text(row, "name", prefix, "The service name", LIMITS.serviceName);
    text(row, "unit", prefix, "The unit (hour, piece, month)", LIMITS.serviceUnit);
    const price = row.price;
    if (typeof price !== "number" || !(price > 0 && price <= 1e9)) {
      fail(`${prefix}price`, "The price must be a number above 0, without quotes, spaces or currency signs.");
    } else if (currencyOk) {
      const decimals = currencyDecimals(currency);
      if (+price.toFixed(decimals) !== price) {
        fail(`${prefix}price`, decimals === 0
          ? `Prices in ${currency} have no decimals.`
          : `Prices in ${currency} can have at most ${decimals} decimals.`);
      }
    }
  });
  return issues;
}
