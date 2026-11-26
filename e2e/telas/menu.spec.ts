import { expect, test, type Page, type TestInfo } from "@playwright/test";

async function shot(
  page: Page,
  testInfo: TestInfo,
  screen: string,
  state: string,
) {
  await page.screenshot({
    path: `screenshots/${screen}--${state}--${testInfo.project.name}.png`,
    fullPage: true,
  });
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-01-15T10:00:00-03:00"));
});

test("menu padrao", async ({ page }, testInfo) => {
  await page.goto("/mes");
  await expect(
    page.getByRole("heading", { level: 1, name: /de \d{4}$/i }),
  ).toBeVisible();
  await shot(page, testInfo, "menu", "padrao");
});
