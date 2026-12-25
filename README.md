# Pretendville

[![The town of Pretendville seen from above](public/town.jpg)](https://melux05.github.io/pretendville/)

**[Visit the town](https://melux05.github.io/pretendville/)**

Pretendville is a living 3D town of fictional companies from all over the world. Each one has a story, a staff, prices, customers, quotes, work orders and invoices that add up. Use them as realistic data in your demos and tests, or build a company of your own and watch it get a building in town.

All companies in the data are fictional. No real people, no real companies, no keys and no sign-up.

A real company can only stand in town as a landmark. Landmarks are clearly marked as real, live in [`landmarks/`](landmarks), are added only by the maintainer, and are never part of the data, the trades or the population. Today there is one: Styrke, a startup co-founded by the creator of Pretendville.

## Use the data

The API is a set of static JSON files, open to any website.

| File | What you get |
| --- | --- |
| [`api/companies.json`](https://melux05.github.io/pretendville/api/companies.json) | Every company in short form |
| `api/companies/<slug>.json` | One company with staff, services, customers, quotes, work orders and invoices |

```js
const api = "https://melux05.github.io/pretendville/api";

const { companies } = await fetch(`${api}/companies.json`).then((r) => r.json());
console.log(companies.map((c) => `${c.name}, ${c.city}`));

const bakery = await fetch(`${api}/companies/midnight-crumb-society.json`).then((r) => r.json());
const overdue = bakery.invoices.filter((invoice) => invoice.status === "overdue");
console.log(`${bakery.name} is waiting for ${overdue.length} late payment(s).`);
```

Good to know:

- Amounts are plain numbers in the currency of the seller. `taxRate` is in percent.
- Every invoice points to its work order, and every work order to its quote.
- The paperwork is dated as if today were `dataDate`, and the same company files always give the same data. A new company in town can change who trades with whom.
- Emails end in `example.com`, phone numbers run from +1 202-555-0100 to +1 202-555-0199, and registration numbers look like `FAKE-000123`.

## Add your company

1. Open [the town](https://melux05.github.io/pretendville/) and press **Build your company**.
2. Fill in the form and press **Submit**. GitHub opens with your file ready.
3. Press **Commit changes** and create the pull request. Once it is merged, your building is in town.

No code needed. [CONTRIBUTING.md](CONTRIBUTING.md) walks you through it.

## Run it yourself

You need Node.js 22.18 or later.

```bash
npm install
npm run dev
```

One fictional company is one file in [`companies/`](companies). `npm run build` checks the files, generates the API and builds the site into `dist/`.

## License

[MIT](LICENSE)
