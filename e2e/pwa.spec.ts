import { expect, test } from "@playwright/test";

// SPEC-24: arquivos do PWA, registro do service worker e aviso sem internet (ADR 0009).

const OFFLINE_MESSAGE =
  "Sem conexão com a internet. As mudanças não serão salvas até ela voltar.";

test.describe("sem sessão", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  // CA7: o Chrome busca estes arquivos sem passar pelo login.
  test("o manifesto, o service worker e os ícones respondem sem redirecionar", async ({
    request,
  }) => {
    const manifest = await request.get("/manifest.webmanifest", {
      maxRedirects: 0,
    });
    expect(manifest.status()).toBe(200);
    expect(manifest.headers()["content-type"]).toContain(
      "application/manifest+json",
    );
    const { icons } = (await manifest.json()) as { icons: { src: string }[] };
    expect(icons).toHaveLength(3);

    for (const { src } of icons) {
      const icon = await request.get(src, { maxRedirects: 0 });
      expect(icon.status(), src).toBe(200);
      expect(icon.headers()["content-type"]).toBe("image/png");
    }

    const sw = await request.get("/sw.js", { maxRedirects: 0 });
    expect(sw.status()).toBe(200);
    expect(sw.headers()["content-type"]).toContain("javascript");
    expect(sw.headers()["cache-control"]).toBe(
      "no-cache, no-store, must-revalidate",
    );
  });
});

test.describe("sem sessão, no login", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  // CA10: o aviso também aparece no /login, que não tem o layout das telas logadas.
  test("mostra o aviso sem internet", async ({ page, context }) => {
    await page.goto("/login");
    await context.setOffline(true);
    await expect(
      page.getByRole("status").filter({ hasText: OFFLINE_MESSAGE }),
    ).toBeVisible();
    await context.setOffline(false);
  });
});

// CA8.
test("a página liga o manifesto com credenciais, o tema e o service worker", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "crossorigin",
    "use-credentials",
  );
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  // SPEC-73, CA8: uma meta theme-color por esquema de cores.
  const themeColors = page.locator('meta[name="theme-color"]');
  await expect(themeColors).toHaveCount(2);
  expect(
    await themeColors.evaluateAll((metas) =>
      metas.map((meta) => [
        meta.getAttribute("media"),
        meta.getAttribute("content"),
      ]),
    ),
  ).toEqual([
    ["(prefers-color-scheme: light)", "#2563EB"],
    ["(prefers-color-scheme: dark)", "#0F172A"],
  ]);
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    "content",
    /viewport-fit=cover/,
  );

  const registration = await page.evaluate(async () => {
    const ready = await navigator.serviceWorker.ready;
    return { scope: ready.scope, script: ready.active?.scriptURL };
  });
  expect(registration).toEqual({
    scope: new URL("/", page.url()).href,
    script: new URL("/sw.js", page.url()).href,
  });
});

// CA10.
test("mostra o aviso quando a conexão cai e o tira quando ela volta", async ({
  page,
  context,
}) => {
  await page.goto("/tarefas");
  const notice = page.getByRole("status").filter({ hasText: OFFLINE_MESSAGE });
  await expect(notice).toHaveCount(0);

  await context.setOffline(true);
  await expect(notice).toBeVisible();

  await context.setOffline(false);
  await expect(notice).toHaveCount(0);
});
