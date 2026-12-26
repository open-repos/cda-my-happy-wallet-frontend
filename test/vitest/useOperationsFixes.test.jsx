import React from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useOperationsFixes } from "../../src/js/hooks/useOperationsFixes";

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  state: {},
}));

vi.mock("react-redux", () => ({
  useDispatch: () => mocks.dispatch,
  useSelector: (selector) => selector(mocks.state),
}));

vi.mock("../../src/js/slices/operationsFixes/operationsFixesSlice", () => ({
  chargesApi: () => ({ type: "operationsFixes/charges" }),
  revenusApi: () => ({ type: "operationsFixes/revenus" }),
}));

const HookHarness = () => {
  const { hasFixedOperations, fixedOperationsSettled } = useOperationsFixes();
  return (
    <output>
      {fixedOperationsSettled ? "loaded" : "loading"}:
      {hasFixedOperations ? "ready" : "empty"}
    </output>
  );
};

afterEach(() => {
  cleanup();
  mocks.dispatch.mockReset();
});

describe("useOperationsFixes", () => {
  it("waits for the current reads even when fixed operations are cached", async () => {
    const incomes = Promise.withResolvers();
    mocks.dispatch
      .mockResolvedValueOnce(undefined)
      .mockReturnValueOnce(incomes.promise);
    mocks.state = {
      operationsFixes: {
        charges: { data: [{ id: 1 }], isError: false, isSuccess: true },
        revenus: { data: [{ id: 2 }], isError: false, isSuccess: true },
        isLoading: false,
      },
    };

    render(<HookHarness />);

    expect(screen.getByText("loading:empty")).toBeInTheDocument();
    await act(async () => incomes.resolve());
    await waitFor(() => {
      expect(screen.getByText("loaded:ready")).toBeInTheDocument();
    });
    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: "operationsFixes/charges",
    });
    expect(mocks.dispatch).toHaveBeenCalledWith({
      type: "operationsFixes/revenus",
    });
  });

  it("keeps the empty state for empty operation arrays", async () => {
    mocks.state = {
      operationsFixes: {
        charges: { data: [], isError: false, isSuccess: true },
        revenus: { data: [], isError: false, isSuccess: true },
        isLoading: false,
      },
    };

    render(<HookHarness />);

    await waitFor(() => {
      expect(screen.getByText("loaded:empty")).toBeInTheDocument();
    });
  });
});
