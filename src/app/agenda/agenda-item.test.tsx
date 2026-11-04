import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { completeTask, reopenTask } from "@/app/actions/tasks";

import { AgendaItem } from "./agenda-item";
import { someEvent, someTask } from "./fixtures";

vi.mock("@/app/actions/tasks", () => ({
  completeTask: vi.fn(),
  reopenTask: vi.fn(),
}));

const complete = vi.mocked(completeTask);
const reopen = vi.mocked(reopenTask);

function renderItem(item: Parameters<typeof AgendaItem>[0]["item"]) {
  return render(
    <ul>
      <AgendaItem item={item} />
    </ul>,
  );
}

describe("AgendaItem", () => {
  beforeEach(() => {
    complete.mockReset();
    reopen.mockReset();
  });

  it("mostra o rótulo, o título e o local de um evento, sem caixa", () => {
    renderItem({
      kind: "event",
      key: "event:e1:2026-11-10",
      event: someEvent({ location: "Rua A, 10" }),
      timeLabel: "a partir das 22:00",
    });

    expect(screen.getByText("a partir das 22:00")).toBeInTheDocument();
    expect(screen.getByText("Dentista")).toBeInTheDocument();
    expect(screen.getByText("Rua A, 10")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("conclui uma tarefa aberta pela caixa", async () => {
    complete.mockResolvedValue({ ok: true, data: someTask() });
    renderItem({
      kind: "task",
      key: "task:t1:2026-11-10",
      task: someTask(),
      timeLabel: "09:30",
    });

    expect(screen.getByText("09:30")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Concluir Pagar a conta" }),
    );

    await waitFor(() => expect(complete).toHaveBeenCalledWith("t1"));
    expect(reopen).not.toHaveBeenCalled();
  });

  it("reabre uma tarefa concluída, que aparece tachada", async () => {
    reopen.mockResolvedValue({ ok: true, data: someTask() });
    renderItem({
      kind: "task",
      key: "task:t1:2026-11-10",
      task: someTask({ completedAt: new Date() }),
      timeLabel: null,
    });

    expect(screen.getByText("Pagar a conta")).toHaveClass("line-through");
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Reabrir Pagar a conta" }),
    );

    await waitFor(() => expect(reopen).toHaveBeenCalledWith("t1"));
  });

  it("mostra o erro da action como alerta", async () => {
    complete.mockResolvedValue({
      ok: false,
      errors: { id: ["Tarefa não encontrada."] },
    });
    renderItem({
      kind: "task",
      key: "task:t1:2026-11-10",
      task: someTask(),
      timeLabel: null,
    });

    fireEvent.click(screen.getByRole("checkbox"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Tarefa não encontrada.",
    );
  });

  it("mostra a mensagem de falha quando a action lança", async () => {
    complete.mockRejectedValue(new Error("fora do ar"));
    renderItem({
      kind: "task",
      key: "task:t1:2026-11-10",
      task: someTask(),
      timeLabel: null,
    });

    fireEvent.click(screen.getByRole("checkbox"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível salvar. Tente de novo.",
    );
  });
});
