// Usuário dos testes de ponta a ponta. Não é segredo: só existe no banco kairo_e2e.
export const E2E_USER = {
  email: "e2e@kairo.test",
  name: "E2E",
  password: "senha-de-teste-e2e",
};

// Sessão do usuário de teste, salva pelo projeto `auth` (e2e/auth.setup.ts) e usada
// pelos outros testes. Fica fora do git.
export const AUTH_FILE = "playwright/.auth/user.json";
