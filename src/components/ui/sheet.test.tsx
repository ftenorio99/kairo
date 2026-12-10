import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useRef, useState } from "react";
import { describe, expect, it } from "vitest";

import { Sheet } from "./sheet";

function Harness() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        Abrir painel
      </button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Editar item"
        finalFocus={triggerRef}
      >
        <p>Conteúdo do painel</p>
      </Sheet>
    </>
  );
}

// SPEC-114, CA4: botão explícito Fechar no cabeçalho com separador border-b e retorno de foco.
describe("Sheet", () => {
  it("mostra cabeçalho com separador e botão Fechar que fecha e devolve o foco", async () => {
    render(<Harness />);

    const trigger = screen.getByRole("button", { name: "Abrir painel" });
    fireEvent.click(trigger);

    const dialog = await screen.findByRole("dialog", { name: "Editar item" });
    const title = screen.getByText("Editar item");
    expect(title.parentElement).toHaveClass("border-b", "pb-3");

    const close = screen.getByRole("button", { name: "Fechar" });
    expect(dialog).toContainElement(close);
    fireEvent.click(close);

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Editar item" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  // SPEC-133, CA6: o Esc fecha o painel pelo próprio Drawer, sem listener novo.
  it("fecha com Esc e devolve o foco", async () => {
    render(<Harness />);

    const trigger = screen.getByRole("button", { name: "Abrir painel" });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Editar item" });

    fireEvent.keyDown(dialog, { key: "Escape" });

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Editar item" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
