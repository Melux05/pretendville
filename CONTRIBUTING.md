# Move your company into Pretendville

You don't need to know how to code. You need a free [GitHub account](https://github.com/signup), a funny idea and about five minutes.

## The easy way

1. Go to [the town](https://melux05.github.io/pretendville/) and press **Build your company**.
2. Fill in the form. Your building changes in town while you do. If something is missing, the form tells you what.
3. Press **Submit**. GitHub opens in a new tab with your file already filled in. If GitHub says you need to fork the repository, press the green button. That gives you your own copy to work in.
4. Press **Commit changes** (or **Propose changes**), and then **Create pull request**. A pull request is a way of saying "here is my company, please let it in".
5. A check runs on your file. A green mark means it is ready. After someone merges it, your building appears in town within a few minutes.

If the file is empty when GitHub opens, go back to the form, press **Copy file**, and paste it into the big text box on GitHub.

## If the check turns red

Don't worry, nothing is broken. Open the **Files changed** tab in your pull request. The message tells you what to fix, for example:

> founded: The founding year must be a year from 1000 to 2026, without quotes.

Open your file, press the pencil, correct it and commit again. The check runs again by itself.

## What makes a good company

- **Make it up.** No real people, companies, addresses or brands. All companies in the data are fictional. Real ones are clearly marked landmarks in `landmarks/`, added only by the maintainer, so please don't send pull requests for those.
- **Be warm.** Laugh with people, not at them. Skip national stereotypes.
- **Be believable.** Use prices that make sense in the city and currency you picked.
- **Write in English**, short and natural.
- **One quirk is enough.** The best ones could almost be true.

## Writing the file by hand

Add a file in `companies/`. The file name is the name of the company in lowercase, with hyphens instead of spaces: `the-sleepy-teapot.json`.

```json
{
  "fictional": true,
  "name": "The Sleepy Teapot",
  "industry": "Tea house",
  "city": "Tallinn",
  "country": "Estonia",
  "currency": "EUR",
  "taxRate": 24,
  "founded": 2012,
  "story": "It began with a kettle that refused to stop singing. The neighbors came to complain and stayed for tea.",
  "quirk": "The kettle has a fan club, and the fan club has a newsletter.",
  "contributor": "your-github-username",
  "building": {
    "type": "cafe",
    "color": "#7bd389",
    "roofColor": "#7a3e9d",
    "floors": 2,
    "signSymbol": "coffee"
  },
  "staff": [
    { "name": "Pip Marlowe", "role": "Chief Kettle Officer" }
  ],
  "services": [
    { "name": "Afternoon tea", "unit": "person", "price": 18.5 }
  ]
}
```

| Field | Rule |
| --- | --- |
| `fictional` | Always `true` |
| `currency` | Three letters, such as `EUR`, `USD` or `KES` |
| `taxRate` | Percent. Write `25` for 25% |
| `contributor` | Your GitHub username, without @ |
| `building.type` | `shop`, `cafe`, `townhouse`, `workshop`, `factory`, `tower`, `barn` or `greenhouse` |
| `building.color`, `roofColor` | A color code such as `#ff8a5c` |
| `building.floors` | 1 to 8 |
| `building.signSymbol` | `anchor`, `bicycle`, `book`, `bread`, `camera`, `clock`, `coffee`, `computer`, `drop`, `fish`, `flower`, `gear`, `hammer`, `heart`, `icecream`, `key`, `leaf`, `lightning`, `music`, `paintbrush`, `paw`, `pizza`, `rocket`, `scissors`, `star`, `sun`, `truck`, `umbrella` or `wrench` |
| `staff`, `services` | 1 to 8 of each |

Customers, quotes, work orders, invoices, email, phone and registration number are created for you.

If you have Node.js, `npm run validate` runs the same check on your computer.
