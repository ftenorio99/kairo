import { describe, expect, it } from "vitest";

import { someTask } from "@/app/agenda/fixtures";

import { groupSizes, moveWithinGroup } from "./reorder";

describe("grupos de arrasto com prioridade (#175)", () => {
  const tasks = [
    someTask({ id: "a1", priority: "high" }),
    someTask({ id: "a2", priority: "high" }),
    someTask({ id: "m1" }),
    someTask({ id: "m2" }),
  ];

  it("separa o mesmo vencimento por prioridade", () => {
    expect([...groupSizes(tasks).values()]).toEqual([2, 2]);
  });

  it("move só entre as da mesma prioridade", () => {
    const move = moveWithinGroup(tasks, "m2", 0);
    expect(move?.tasks.map((task) => task.id)).toEqual([
      "a1",
      "a2",
      "m2",
      "m1",
    ]);
    expect(move?.input).toEqual({
      id: "m2",
      targetId: "m1",
      placement: "before",
    });
    expect(moveWithinGroup(tasks, "m1", 2)).toBeNull();
  });
});
