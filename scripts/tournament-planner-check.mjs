import fs from "node:fs";
import { chromium } from "playwright";
const email = process.env.QA_ADMIN_EMAIL;
const password = process.env.QA_ADMIN_PASSWORD;
if (!email || !password) throw new Error("Set QA_ADMIN_EMAIL and QA_ADMIN_PASSWORD.");

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto("http://localhost:3001/login");
await page.getByLabel("Email address").fill(email);
await page.getByLabel("Password").fill(password);
await page.getByRole("button", { name: /sign in/i }).click();
await page.waitForURL("http://localhost:3001/");
await page.goto("http://localhost:3001/voyages/luminara_13260727", { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Create tournament" }).click();
const dialog = page.getByRole("dialog");
await dialog.getByLabel("Player capacity").fill("16");
async function expectPlanner(expectedValues) {
  const plannerText = (await dialog.textContent())?.replace(/\s+/g, "");
  for (const expected of expectedValues) {
    if (!plannerText?.includes(expected.replace(/\s+/g, "")))
      throw new Error(`Planner is missing expected summary: ${expected}`);
  }
}
await expectPlanner(["8Teams", "7Matches", "140 minPlay time", "0/7Allocated", "ONE COURT", "20 minutes per match"]);
await dialog.getByLabel("Competition").selectOption("competitive_singles");
await dialog.getByLabel("Player capacity").fill("6");
await expectPlanner(["6Teams", "5Matches", "100 minPlay time"]);
await dialog.getByLabel("Competition").selectOption("competitive_doubles");
await dialog.getByLabel("Player capacity").fill("16");
await dialog.getByRole("button", { name: "Add session", exact: true }).click();
if (await dialog.getByLabel("Matches").first().inputValue() !== "4")
  throw new Error("The first session did not default to all quarterfinal matches.");
await dialog.getByLabel("Matches").first().selectOption("2");
await dialog.getByRole("button", { name: "Add session", exact: true }).click();
if (await dialog.getByLabel("Matches").nth(1).inputValue() !== "2")
  throw new Error("The split session did not retain the two remaining quarterfinals.");
await dialog.getByRole("button", { name: "Add session", exact: true }).click();
await dialog.getByRole("button", { name: "Add session", exact: true }).click();
if (await dialog.getByLabel("Matches").nth(2).inputValue() !== "2")
  throw new Error("The allocator did not advance to semifinals.");
if (await dialog.getByLabel("Matches").nth(3).inputValue() !== "1")
  throw new Error("The allocator did not advance to the final.");
const lockedStages = await dialog.locator("label").filter({ hasText: "Set by bracket order" }).allTextContents();
if (lockedStages.length !== 4 || !lockedStages[0]?.includes("Quarterfinals") || !lockedStages[1]?.includes("Quarterfinals") || !lockedStages[2]?.includes("Semifinals") || !lockedStages[3]?.includes("Final"))
  throw new Error("Session stages are not locked in bracket order.");
if (await dialog.locator("label").filter({ hasText: "Set by bracket order" }).locator("select").count())
  throw new Error("A stage dropdown is still available.");
const voyageDays = dialog.getByLabel("Voyage day");
const firstDayId = await voyageDays.first().locator("option").first().getAttribute("value");
const laterDayId = await voyageDays.nth(1).locator("option").nth(2).getAttribute("value");
if (!firstDayId || !laterDayId) throw new Error("Not enough voyage days to test chronological restrictions.");
await voyageDays.nth(1).selectOption(laterDayId);
if (await voyageDays.nth(2).locator(`option[value="${firstDayId}"]`).count())
  throw new Error("A later session can still select a voyage day earlier than its predecessor.");
if (await voyageDays.nth(2).inputValue() !== laterDayId)
  throw new Error("Following sessions were not moved forward after choosing a later voyage day.");
await expectPlanner(["7/7Allocated", "4/4 matches allocated", "2/2 matches allocated", "1/1 matches allocated"]);
fs.mkdirSync(new URL("../artifacts", import.meta.url), { recursive: true });
await dialog.screenshot({ path: "artifacts/tournament-planner-desktop.png" });
await page.setViewportSize({ width: 390, height: 844 });
await dialog.getByText("Bracket allocation").scrollIntoViewIfNeeded();
const overflow = await dialog.evaluate((element) => element.scrollWidth > element.clientWidth + 1);
if (overflow) throw new Error("Tournament planner overflows horizontally on mobile.");
await dialog.evaluate((element) => { element.scrollTop = element.scrollHeight - element.clientHeight; });
await page.screenshot({ path: "artifacts/tournament-planner-mobile.png" });
await browser.close();
console.log("Tournament planner UI check passed: calculations, staged allocation, desktop, and mobile.");
