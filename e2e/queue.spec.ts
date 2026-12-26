import { devices, expect, test, type Page } from "@playwright/test";
import { Client } from "pg";

const client = new Client("postgresql://postgres:postgres@localhost:54329/queue_test");
test.beforeAll(() => client.connect());
test.afterAll(() => client.end());
test.beforeEach(async ({ page }) => {
  await client.query('DELETE FROM "Ticket"');
  await page.goto("/");
});

async function addWalkIn(page: Page, name: string, service = "haircut") {
  await page.getByLabel("Customer name").fill(name);
  await page.getByLabel("Service").selectOption(service);
  await page.getByRole("button", { name: "Add to queue" }).click();
  await expect(page.getByTestId("queue").getByText(name)).toBeVisible();
}
const tokens = (page: Page) => page.getByTestId("queue").locator("tbody tr td:nth-child(2)");

test("walk-ins are added, called in order and finished", async ({ page }) => {
  await expect(page.getByText("No customers yet today")).toBeVisible();
  await addWalkIn(page, "Lamia Test");
  await addWalkIn(page, "Karim Test", "beard-trim");
  await expect(tokens(page)).toHaveText(["W1", "W2"]);
  await expect(page.getByTestId("queue").locator("tbody tr").nth(1)).toContainText("30 min");

  await page.getByRole("button", { name: "Call W1" }).click();
  await expect(page.getByTestId("current-token")).toHaveText("W1");
  await page.getByRole("button", { name: "Finish and call W2" }).click();
  await expect(page.getByTestId("current-token")).toHaveText("W2");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByText("The chair is free and nobody is waiting.")).toBeVisible();
  await expect(page.getByText("0 waiting, 2 served today")).toBeVisible();
});

test("the sample day shows the rules at work", async ({ page }) => {
  await page.getByRole("button", { name: "Load sample day" }).click();
  await expect(page.getByTestId("current-token")).toHaveText("W2");
  await expect(tokens(page)).toHaveCount(4);
  await expect(page.getByTestId("queue").getByText("Came late")).toBeVisible();
  // The strip shows the forecast in time order, including bookings still to arrive.
  await expect(page.getByTestId("day-ahead")).toHaveAccessibleName(/^W2 now.*A2 about.*W4 about.*A4 about.*W5 about.*A3 about.*A5 about/);
  const label = await page.getByRole("button", { name: /^Finish and call/ }).innerText();
  await page.getByRole("button", { name: /^Finish and call/ }).click();
  await expect(page.getByTestId("current-token")).toHaveText(label.replace("Finish and call", "").trim());
});

test("an appointment is booked, checked in and goes ahead of a walk-in", async ({ page }) => {
  const soon = new Date(Date.now() + 5 * 60_000);
  const time = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  test.skip(time(soon) < time(new Date()), "The booking would fall after midnight in Dhaka.");

  await addWalkIn(page, "Walk Test");
  await page.locator("#add").getByText("Appointment", { exact: true }).click();
  await page.getByLabel("Customer name").fill("Booked Test");
  await page.getByLabel("Time today").fill(time(soon));
  await page.getByRole("button", { name: "Book appointment" }).click();
  await expect(page.getByTestId("booked")).toContainText("A1 Booked Test");
  await expect(page.getByRole("button", { name: "Call W1" })).toBeVisible();

  await page.getByRole("button", { name: "A1 is here" }).click();
  await expect(page.getByRole("button", { name: "Call A1" })).toBeVisible();
  await expect(page.getByText(/Called early\. The next walk-in would make this appointment about/)).toBeVisible();
  await expect(tokens(page)).toHaveText(["A1", "W1"]);
});

test("a missing name is explained and focused", async ({ page }) => {
  await page.getByRole("button", { name: "Add to queue" }).click();
  await expect(page.locator("#add-error")).toHaveText("Enter the customer's name.");
  await expect(page.getByLabel("Customer name")).toBeFocused();
});

test("a second screen cannot call twice", async ({ page, context }) => {
  await addWalkIn(page, "First Test");
  await addWalkIn(page, "Second Test");
  const other = await context.newPage();
  await other.goto("/");
  // Hold back the other screen's refresh, so it still shows the old queue.
  await other.route("**/api/staff", (route) => route.abort());
  await page.getByRole("button", { name: "Call W1" }).click();
  await expect(page.getByTestId("current-token")).toHaveText("W1");
  await other.getByRole("button", { name: "Call W1" }).click();
  await expect(other.getByText("W1 has already been called on another screen.")).toBeVisible();
  await expect(other.getByText(/Not updating/)).toBeVisible();
  await expect(tokens(page)).toHaveText(["W2"]);
});

test("the customer's phone and the public board follow along without names", async ({ page, browser }) => {
  await addWalkIn(page, "Ahead Test");
  await addWalkIn(page, "Phone Test");
  await expect(page.getByTestId("ticket-card")).toContainText("W2");
  const link = await page.getByRole("link", { name: "Open the customer's page" }).getAttribute("href");

  const phone = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  await phone.goto(link!);
  await expect(phone.getByText("You are 2nd in line")).toBeVisible();
  await expect(phone.getByText("30 min", { exact: true })).toBeVisible();
  const board = await (await browser.newContext()).newPage();
  await board.goto("/board");
  await expect(board.getByRole("row")).toHaveCount(3);
  for (const screen of [phone, board]) expect(await screen.content()).not.toContain("Test");

  await page.getByRole("button", { name: "Call W1" }).click();
  await expect(phone.getByText("You are next")).toBeVisible({ timeout: 8_000 });
  await page.getByRole("button", { name: "Finish and call W2" }).click();
  await expect(phone.getByText("It is your turn")).toBeVisible({ timeout: 8_000 });
  await expect(board.getByText("W2")).toBeVisible({ timeout: 8_000 });
});

test("a missed customer can return, and a bad link is explained", async ({ page }) => {
  await addWalkIn(page, "Gone Test");
  await page.getByRole("button", { name: "W1 left" }).click();
  await page.getByRole("button", { name: "Return W1 to queue" }).click();
  await expect(tokens(page)).toHaveText(["W1"]);
  expect((await page.goto("/t/not-a-real-ticket"))?.status()).toBe(404);
  await expect(page.getByText("This ticket link does not work")).toBeVisible();
});

test("on a phone, staff can add and call, and every control is big enough to tap", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"], baseURL: "http://localhost:3100" });
  const phone = await context.newPage();
  await phone.goto("/");
  const add = phone.getByRole("button", { name: "Add customer" });
  await expect(add).toBeInViewport();
  await expect(phone.getByLabel("Customer name")).toBeHidden();
  await add.tap();
  const small = await phone.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("a, button, select, summary, .cells label, .field")]
      .filter((e) => e.offsetHeight > 0 && e.offsetHeight < 44).map((e) => `${e.innerText} ${e.offsetHeight}`));
  expect(small).toEqual([]);

  await phone.getByLabel("Customer name").fill("Phone Desk Test");
  await phone.getByRole("button", { name: "Add to queue" }).tap();
  await expect(phone.getByTestId("ticket-card")).toBeInViewport();
  await expect(phone.getByLabel("Customer name")).toBeHidden();
  const link = await phone.getByRole("link", { name: "Open the customer's page" }).getAttribute("href");
  await phone.getByRole("button", { name: "Call W1" }).tap();
  await expect(phone.getByTestId("current-token")).toHaveText("W1");

  await phone.goto(link!);
  await expect(phone.locator(".slip")).toHaveClass(/slip-now/);
  await context.close();
});

test("a booked customer who is not here yet sees an estimated wait", async ({ page }) => {
  await page.getByRole("button", { name: "Load sample day" }).click();
  await page.getByRole("button", { name: "QR code for A5" }).click();
  await page.goto((await page.getByRole("link", { name: "Open the customer's page" }).getAttribute("href"))!);
  await expect(page.getByText(/You are booked for/)).toBeVisible();
  await expect(page.locator("dl")).toContainText(/Estimated wait\s*2 h/);
});

test("the customer page slip matches the kind of booking", async ({ page }) => {
  await page.getByRole("button", { name: "Load sample day" }).click();
  for (const [token, kind] of [["W4", /slip-walk-in/], ["A2", /slip-appointment/]] as const) {
    await page.goto("/");
    await page.getByRole("button", { name: `QR code for ${token}` }).click();
    await page.goto((await page.getByRole("link", { name: "Open the customer's page" }).getAttribute("href"))!);
    await expect(page.locator(".slip")).toHaveClass(kind);
  }
});

test("no screen scrolls sideways on a small phone, even with long names", async ({ page }) => {
  await page.getByRole("button", { name: "Load sample day" }).click();
  await expect(page.getByTestId("current-token")).toBeVisible();
  await client.query(`UPDATE "Ticket" SET "customerName" = $1 WHERE status <> 'COMPLETED'`, ["Mohammadabdurrahmanchowdhurybinabdullahalmamunurrashidkhanje"]);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/", "/board"]) {
    await page.goto(path);
    expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth))).toBeLessThanOrEqual(320);
  }
});
