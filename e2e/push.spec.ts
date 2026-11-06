import { expect, test, type Page } from "@playwright/test";

// SPEC-25, CA9 e CA10: a tela de ajustes ativa, mantém e desativa as notificações. O
// Chromium do Playwright não recebe push de verdade, então a permissão e o PushManager são
// simulados antes da página carregar; a inscrição falsa fica no localStorage para
// sobreviver ao recarregamento. O servidor de teste tem um par VAPID gerado na hora
// (playwright.config.ts).

const ACTIVE = "As notificações estão ativas neste aparelho.";
const INACTIVE = "As notificações estão desativadas neste aparelho.";
const BLOCKED =
  "As notificações estão bloqueadas neste navegador. Libere nas configurações do site e recarregue a página.";

async function simulatePush(page: Page, permission: NotificationPermission) {
  await page.addInitScript((initial) => {
    const PERMISSION = "e2e:push-permission";
    const SUBSCRIPTION = "e2e:push-subscription";
    if (!localStorage.getItem(PERMISSION)) {
      localStorage.setItem(PERMISSION, initial);
    }

    Object.defineProperty(Notification, "permission", {
      configurable: true,
      get: () => localStorage.getItem(PERMISSION),
    });
    Notification.requestPermission = async () => {
      if (localStorage.getItem(PERMISSION) === "default") {
        localStorage.setItem(PERMISSION, "granted");
      }
      return localStorage.getItem(PERMISSION) as NotificationPermission;
    };

    type Stored = { endpoint: string; key: number[] };

    function fake(stored: Stored) {
      return {
        endpoint: stored.endpoint,
        options: {
          userVisibleOnly: true,
          applicationServerKey: new Uint8Array(stored.key).buffer,
        },
        toJSON: () => ({
          endpoint: stored.endpoint,
          expirationTime: null,
          keys: { p256dh: "p256dh-e2e", auth: "auth-e2e" },
        }),
        unsubscribe: async () => {
          localStorage.removeItem(SUBSCRIPTION);
          return true;
        },
      };
    }

    PushManager.prototype.getSubscription = async function () {
      const raw = localStorage.getItem(SUBSCRIPTION);
      return raw
        ? (fake(JSON.parse(raw)) as unknown as PushSubscription)
        : null;
    };
    PushManager.prototype.subscribe = async function (options) {
      const key = options?.applicationServerKey as Uint8Array;
      const stored: Stored = {
        endpoint: `https://push.e2e.invalid/${crypto.randomUUID()}`,
        key: Array.from(key),
      };
      localStorage.setItem(SUBSCRIPTION, JSON.stringify(stored));
      return fake(stored) as unknown as PushSubscription;
    };
  }, permission);
}

function notifications(page: Page) {
  return page.getByRole("region", { name: "Notificações" });
}

test("ativa, mantém depois de recarregar e desativa as notificações neste aparelho", async ({
  page,
}) => {
  await simulatePush(page, "default");
  await page.goto("/ajustes");
  const section = notifications(page);

  await expect(section.getByText(INACTIVE)).toBeVisible();
  await expect(
    section.getByText("Aparelhos com notificações ativas: 0"),
  ).toBeVisible();

  await section
    .getByRole("button", { name: "Ativar notificações neste aparelho" })
    .click();
  await expect(section.getByText(ACTIVE)).toBeVisible();
  await expect(
    section.getByText("Aparelhos com notificações ativas: 1"),
  ).toBeVisible();
  await expect(
    section.getByRole("button", { name: "Enviar notificação de teste" }),
  ).toBeVisible();

  await page.reload();
  await expect(section.getByText(ACTIVE)).toBeVisible();
  await expect(
    section.getByText("Aparelhos com notificações ativas: 1"),
  ).toBeVisible();

  await section
    .getByRole("button", { name: "Desativar neste aparelho" })
    .click();
  await expect(section.getByText(INACTIVE)).toBeVisible();
  await expect(
    section.getByText("Aparelhos com notificações ativas: 0"),
  ).toBeVisible();

  await page.reload();
  await expect(section.getByText(INACTIVE)).toBeVisible();
});

test("com a permissão negada, mostra o bloqueio e nenhum botão de ativar", async ({
  page,
}) => {
  await simulatePush(page, "denied");
  await page.goto("/ajustes");
  const section = notifications(page);

  await expect(section.getByText(BLOCKED)).toBeVisible();
  await expect(section.getByRole("button")).toHaveCount(0);
});

test("o item Ajustes da navegação abre a tela", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Ajustes" })
    .click();
  await expect(page).toHaveURL("/ajustes");
  await expect(
    page.getByRole("heading", { level: 1, name: "Ajustes" }),
  ).toBeVisible();
});

test.describe("sem sessão", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("/ajustes redireciona para o login", async ({ page }) => {
    await page.goto("/ajustes");
    await expect(page).toHaveURL(/\/login$/);
  });
});
