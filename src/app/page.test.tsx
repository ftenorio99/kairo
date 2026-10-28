import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Home from "@/app/page";

describe("página inicial", () => {
  it("mostra o nome kairo como título principal", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { level: 1, name: "kairo" }),
    ).toBeInTheDocument();
  });
});
