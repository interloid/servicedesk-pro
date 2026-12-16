import { chromium } from "playwright";
const S = "/tmp/claude-1001/s/580741533009/scratchpad";
const BASE = "http://localhost:3001";
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
});
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await ctx.newPage();
const errors: string[] = [];
page.on(
  "console",
  (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)),
);
page.on("pageerror", (e) =>
  errors.push("pageerror " + e.message.slice(0, 200)),
);

await page.goto(BASE + "/login");
await page
  .getByRole("button", { name: "Sign in to the demo as Agent" })
  .click();
await page.waitForURL(/\/home/, { timeout: 60000 });
await page.goto(BASE + "/cedar/tickets/a81422a3-d66a-4d5d-bab3-06072e820635");

// 1. Triage: made on first visit to a new ticket.
const triage = page.getByRole("region", { name: "AI triage suggestion" });
await triage
  .getByRole("button", { name: "Accept" })
  .waitFor({ timeout: 60000 });
console.log("triage card:", (await triage.innerText()).replace(/\n+/g, " | "));

// 2. Summarize.
await page.getByRole("button", { name: "Summarize" }).click();
const summary = page.getByRole("region", { name: "AI summary of this ticket" });
await summary.waitFor({ timeout: 60000 });
console.log("summary:", (await summary.innerText()).replace(/\n+/g, " | "));

// 3. Suggest reply: fills the composer, sends nothing.
const before = await page
  .locator("text=Conversation")
  .locator("..")
  .innerText();
await page.getByRole("button", { name: "Suggest reply" }).click();
await page
  .getByText("Nothing is sent until you press Send.")
  .waitFor({ timeout: 60000 });
const draft = await page.locator("textarea").inputValue();
console.log("composer draft:", JSON.stringify(draft));
await page.waitForTimeout(3000);
const after = await page.locator("text=Conversation").locator("..").innerText();
console.log(
  "conversation count unchanged:",
  before === after,
  "|",
  after.replace(/\n/g, " "),
);
await page.screenshot({ path: S + "/assist-ticket.png" });

// 4. Accept the triage suggestion with one click.
await triage.getByRole("button", { name: "Accept" }).click();
await page.getByText("Suggestion applied").waitFor({ timeout: 30000 });
await page.waitForTimeout(1500);
console.log(
  "header chips:",
  (await page.locator("header").first().innerText())
    .split("\n")
    .slice(0, 4)
    .join(" | "),
);
console.log("triage card gone:", (await triage.count()) === 0);
await page.screenshot({ path: S + "/assist-accepted.png" });

// 5. Reload: the stored suggestion is not asked for again.
await page.reload();
await page.waitForTimeout(3000);
console.log(
  "after reload, triage card shown:",
  await page.getByRole("region", { name: "AI triage suggestion" }).count(),
);
console.log("console errors:", errors);
await browser.close();
