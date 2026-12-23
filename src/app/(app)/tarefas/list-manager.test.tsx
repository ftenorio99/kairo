import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  archiveList,
  countListTasks,
  createList,
  deleteList,
  renameList,
  unarchiveList,
} from "@/app/actions/lists";
import type { TaskList } from "@/lib/lists/types";

import { ListManager, orphanMessage } from "./list-manager";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/app/actions/lists", () => ({
  createList: vi.fn(),
  renameList: vi.fn(),
  deleteList: vi.fn(),
  countListTasks: vi.fn(),
  archiveList: vi.fn(),
  unarchiveList: vi.fn(),
}));

const create = vi.mocked(createList);
const rename = vi.mocked(renameList);
const remove = vi.mocked(deleteList);
const count = vi.mocked(countListTasks);
const archive = vi.mocked(archiveList);
const unarchive = vi.mocked(unarchiveList);

const ARQUIVADA = (name: string): TaskList => ({
  ...CASA,
  id: `a-${name}`,
  name,
  archivedAt: new Date(),
});

const CASA: TaskList = {
  id: "l1",
  name: "Casa",
  createdAt: new Date(),
  updatedAt: new Date(),
  archivedAt: null,
};

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

// O aviso de confirmação aparece um instante antes de a transição acabar, com os
// botões ainda desabilitados: espera habilitar para o clique não ser ignorado.
async function clickWhenEnabled(name: string) {
  const button = screen.getByRole("button", { name });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

describe("orphanMessage", () => {
  it("concorda com a quantidade", () => {
    expect(orphanMessage(0)).toBe("Nenhuma tarefa vai ficar sem lista.");
    expect(orphanMessage(1)).toBe("1 tarefa vai ficar sem lista.");
    expect(orphanMessage(3)).toBe("3 tarefas vão ficar sem lista.");
  });
});

async function openPanel() {
  click("Gerenciar listas");
  return screen.findByRole("dialog", { name: "Gerenciar listas" });
}

describe("ListManager", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("começa fechado num botão discreto e abre o painel com a mensagem de vazio sem listas", async () => {
    render(<ListManager lists={[]} />);

    expect(
      screen.getByRole("button", { name: "Gerenciar listas" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Gerenciar listas" }),
    ).not.toBeInTheDocument();

    await openPanel();
    expect(screen.getByText("Nenhuma lista criada.")).toBeInTheDocument();
  });

  it("cria uma lista e limpa o campo", async () => {
    create.mockResolvedValue({ ok: true, data: CASA });
    render(<ListManager lists={[]} />);
    await openPanel();

    fireEvent.change(screen.getByLabelText("Nova lista"), {
      target: { value: "Casa" },
    });
    click("Criar lista");

    await waitFor(() => expect(create).toHaveBeenCalledWith({ name: "Casa" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Nova lista")).toHaveValue(""),
    );
  });

  it("mostra o erro do nome embaixo do campo e mantém o que foi digitado", async () => {
    create.mockResolvedValue({
      ok: false,
      errors: { name: ["Já existe uma lista com esse nome."] },
    });
    render(<ListManager lists={[CASA]} />);
    await openPanel();

    const field = screen.getByLabelText("Nova lista");
    fireEvent.change(field, { target: { value: "casa" } });
    click("Criar lista");

    await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));
    expect(
      screen.getByText("Já existe uma lista com esse nome."),
    ).toHaveAttribute("id", field.getAttribute("aria-describedby"));
    expect(field).toHaveValue("casa");
  });

  it("tira o erro do nome ao digitar de novo", async () => {
    create.mockResolvedValue({
      ok: false,
      errors: { name: ["Já existe uma lista com esse nome."] },
    });
    render(<ListManager lists={[CASA]} />);
    await openPanel();

    const field = screen.getByLabelText("Nova lista");
    fireEvent.change(field, { target: { value: "casa" } });
    click("Criar lista");
    await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));

    fireEvent.change(field, { target: { value: "casa nova" } });
    expect(field).not.toHaveAttribute("aria-invalid");
    expect(
      screen.queryByText("Já existe uma lista com esse nome."),
    ).not.toBeInTheDocument();
  });

  it("renomeia no próprio item e volta à leitura", async () => {
    rename.mockResolvedValue({ ok: true, data: { ...CASA, name: "Lar" } });
    render(<ListManager lists={[CASA]} />);
    await openPanel();

    for (const label of ["Renomear", "Excluir"]) {
      const button = screen.getByRole("button", { name: label });
      expect(button).toHaveAttribute("aria-label", label);
      expect(button).toHaveAttribute("title", label);
      expect(button).toHaveTextContent("");
      expect(button.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }

    click("Renomear");
    const field = screen.getByLabelText("Nome da lista");
    expect(field).toHaveValue("Casa");
    fireEvent.change(field, { target: { value: "Lar" } });
    click("Salvar");

    await waitFor(() =>
      expect(rename).toHaveBeenCalledWith({ id: "l1", name: "Lar" }),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText("Nome da lista")).not.toBeInTheDocument(),
    );
  });

  it("cancelar a renomeação não chama a action", async () => {
    render(<ListManager lists={[CASA]} />);
    await openPanel();

    click("Renomear");
    click("Cancelar");

    expect(rename).not.toHaveBeenCalled();
    expect(screen.getByText("Casa")).toBeInTheDocument();
  });

  it("mostra a contagem antes de confirmar e só exclui ao confirmar", async () => {
    count.mockResolvedValue({ ok: true, data: 2 });
    remove.mockResolvedValue({ ok: true, data: CASA });
    render(<ListManager lists={[CASA]} />);
    await openPanel();

    click("Excluir");

    expect(
      await screen.findByText("2 tarefas vão ficar sem lista."),
    ).toBeInTheDocument();
    expect(count).toHaveBeenCalledWith("l1");
    expect(remove).not.toHaveBeenCalled();

    await clickWhenEnabled("Confirmar exclusão");

    await waitFor(() => expect(remove).toHaveBeenCalledWith("l1"));
    expect(push).not.toHaveBeenCalled();
  });

  it("volta para Todas ao excluir a lista do filtro ativo", async () => {
    count.mockResolvedValue({ ok: true, data: 0 });
    remove.mockResolvedValue({ ok: true, data: CASA });
    render(<ListManager lists={[CASA]} activeListId="l1" />);
    await openPanel();

    click("Excluir");
    await screen.findByText("Nenhuma tarefa vai ficar sem lista.");
    await clickWhenEnabled("Confirmar exclusão");

    await waitFor(() => expect(push).toHaveBeenCalledWith("/tarefas"));
  });

  it("cancelar a exclusão não chama deleteList", async () => {
    count.mockResolvedValue({ ok: true, data: 1 });
    render(<ListManager lists={[CASA]} />);
    await openPanel();

    click("Excluir");
    await screen.findByText("1 tarefa vai ficar sem lista.");
    await clickWhenEnabled("Cancelar");

    expect(remove).not.toHaveBeenCalled();
    expect(
      screen.queryByText("1 tarefa vai ficar sem lista."),
    ).not.toBeInTheDocument();
  });

  it("CA1: Arquivar arquiva na hora, sem confirmação", async () => {
    archive.mockResolvedValue({ ok: true, data: CASA });
    render(<ListManager lists={[CASA]} />);
    await openPanel();

    expect(screen.getByRole("button", { name: "Arquivar" })).toHaveAttribute(
      "title",
      "Arquivar",
    );
    click("Arquivar");

    await waitFor(() => expect(archive).toHaveBeenCalledWith("l1"));
    expect(push).not.toHaveBeenCalled();
  });

  it("CA5: volta para Todas ao arquivar a lista do filtro ativo", async () => {
    archive.mockResolvedValue({ ok: true, data: CASA });
    render(<ListManager lists={[CASA]} activeListId="l1" />);
    await openPanel();

    click("Arquivar");

    await waitFor(() => expect(push).toHaveBeenCalledWith("/tarefas"));
  });

  it("CA2: a seção Arquivadas só existe com arquivadas, em ordem alfabética, com Desarquivar e Excluir", async () => {
    unarchive.mockResolvedValue({ ok: true, data: CASA });
    const { rerender } = render(<ListManager lists={[CASA]} />);
    await openPanel();
    expect(screen.queryByText("Arquivadas")).not.toBeInTheDocument();

    rerender(
      <ListManager lists={[CASA, ARQUIVADA("viagem"), ARQUIVADA("Banco")]} />,
    );

    expect(screen.getByText("Arquivadas")).toBeInTheDocument();
    const section = screen.getByText("Arquivadas").closest("section")!;
    expect(
      Array.from(section.querySelectorAll("li p")).map((p) => p.textContent),
    ).toEqual(["Banco", "viagem"]);
    expect(
      within(section).getAllByRole("button", { name: "Desarquivar" }),
    ).toHaveLength(2);
    expect(
      within(section).queryByRole("button", { name: "Renomear" }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(section).getAllByRole("button", { name: "Desarquivar" })[0],
    );
    await waitFor(() => expect(unarchive).toHaveBeenCalledWith("a-Banco"));
  });

  it("CA2: só com arquivadas, mostra 'Nenhuma lista criada.' e a seção; excluir confirma com a contagem", async () => {
    count.mockResolvedValue({ ok: true, data: 2 });
    render(<ListManager lists={[ARQUIVADA("Banco")]} />);
    await openPanel();

    expect(screen.getByText("Nenhuma lista criada.")).toBeInTheDocument();
    click("Excluir");

    expect(
      await screen.findByText("2 tarefas vão ficar sem lista."),
    ).toBeInTheDocument();
  });

  it("mostra o erro da action como alerta no item", async () => {
    count.mockResolvedValue({
      ok: false,
      errors: { id: ["Lista não encontrada."] },
    });
    render(<ListManager lists={[CASA]} />);
    await openPanel();

    click("Excluir");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Lista não encontrada.",
    );
  });

  it("mostra o erro genérico quando a action lança", async () => {
    count.mockRejectedValue(new Error("rede"));
    render(<ListManager lists={[CASA]} />);
    await openPanel();

    click("Excluir");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível salvar. Tente de novo.",
    );
  });
});
