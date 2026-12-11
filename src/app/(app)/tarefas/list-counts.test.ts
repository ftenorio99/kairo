import { beforeEach, describe, expect, it, vi } from "vitest";

import { getOpenCountsByList } from "@/app/actions/tasks";

import { loadListCounts } from "./list-counts";

vi.mock("@/app/actions/tasks", () => ({ getOpenCountsByList: vi.fn() }));

// #147, CA8: a contagem do filtro de listas.
describe("loadListCounts", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("devolve as contagens da leitura", async () => {
    vi.mocked(getOpenCountsByList).mockResolvedValue({ l1: 3 });

    expect(await loadListCounts()).toEqual({ l1: 3 });
  });

  it("uma falha na leitura vira contagem vazia, sem derrubar a página", async () => {
    vi.mocked(getOpenCountsByList).mockRejectedValue(
      new Error("banco fora do ar"),
    );

    expect(await loadListCounts()).toEqual({});
  });
});
