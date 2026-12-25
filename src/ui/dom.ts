type Child = Node | string | number | null | undefined | false;
type Props<K extends keyof HTMLElementTagNameMap> = Partial<Omit<HTMLElementTagNameMap[K], "style" | "dataset">> & {
  attrs?: Record<string, string>;
};

/** Creates an element. Text always becomes a text node, so nothing in a company file can turn into markup. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props<K> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const { attrs, ...rest } = props;
  const element = Object.assign(document.createElement(tag), rest);
  for (const [name, value] of Object.entries(attrs ?? {})) element.setAttribute(name, value);
  for (const child of children) if (child !== null && child !== undefined && child !== false) element.append(String(child) === child || typeof child === "number" ? document.createTextNode(String(child)) : child as Node);
  return element;
}

export function money(amount: number, currency: string): string {
  return new Intl.NumberFormat("en", { style: "currency", currency, trailingZeroDisplay: "stripIfInteger" } as Intl.NumberFormatOptions).format(amount);
}

export function date(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

let timer = 0;
export function toast(message: string): void {
  const box = document.querySelector<HTMLElement>("#toast")!;
  box.textContent = message;
  box.classList.add("show");
  clearTimeout(timer);
  timer = window.setTimeout(() => box.classList.remove("show"), 2600);
}

export async function copy(text: string, message: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Older browsers and pages without clipboard permission.
    const area = el("textarea", { value: text, className: "offscreen" });
    document.body.append(area);
    area.select();
    const worked = document.execCommand("copy");
    area.remove();
    if (!worked) return toast("Copying was blocked by the browser.");
  }
  toast(message);
}

export function download(name: string, type: string, content: string): void {
  const link = el("a", { href: URL.createObjectURL(new Blob([content], { type })), download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
