import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Home from "../../src/js/pages/Home";
vi.mock("../../src/js/components/Envelopes/EnvelopeSection", () => ({
  EnvelopeSection: () => <div>Envelope cards</div>,
}));

const mocks = vi.hoisted(() => ({
  useOperationsFixes: vi.fn(),
}));
vi.mock(
  "../../src/js/components/FinancialGoals/SavingsCapacitySection",
  () => ({
    SavingsCapacitySection: () => <div>Capacity overview</div>,
  })
);

vi.mock("../../src/js/hooks/useOperationsFixes", () => ({
  useOperationsFixes: mocks.useOperationsFixes,
}));

vi.mock("../../src/js/hooks/useHomeBudget", () => ({
  HOME_CURRENCY: "EUR",
  useHomeCategoryExpenses: () => ({ status: "success", data: [] }),
}));

vi.mock("../../src/js/components/HomeComponents/CaseOpFixeEmpty", () => ({
  default: () => <div>Empty operations state</div>,
}));

vi.mock("../../src/js/components/HomeComponents/CaseShowRaV", () => ({
  default: ({ children }) => <div>Available reste à vivre{children}</div>,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Home", () => {
  it("renders the empty state when no fixed operation exists", () => {
    mocks.useOperationsFixes.mockReturnValue({
      hasFixedOperations: false,
      fixedOperationsSettled: true,
    });

    render(<Home />, { wrapper: MemoryRouter });

    expect(screen.getByText("Empty operations state")).toBeInTheDocument();
    expect(
      screen.getByRole("article", {
        name: "Mes dépenses du mois par catégories",
      })
    ).toBeInTheDocument();
    expect(screen.getByText("Envelope cards")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Voir les prochains mois" })
    ).toHaveAttribute("href", "/prochains-mois");
    expect(
      screen.queryByText("Available reste à vivre")
    ).not.toBeInTheDocument();
  });

  it("renders the reste à vivre state when operations exist", () => {
    mocks.useOperationsFixes.mockReturnValue({
      hasFixedOperations: true,
      fixedOperationsSettled: true,
    });

    render(<Home />, { wrapper: MemoryRouter });

    expect(screen.getByText("Available reste à vivre")).toBeInTheDocument();
    expect(screen.getByText("Envelope cards")).toBeInTheDocument();
    expect(
      screen.queryByText("Empty operations state")
    ).not.toBeInTheDocument();
  });

  it("waits for fixed operations before showing the standalone expense chart", () => {
    mocks.useOperationsFixes.mockReturnValue({
      hasFixedOperations: false,
      fixedOperationsSettled: false,
    });

    render(<Home />, { wrapper: MemoryRouter });

    expect(screen.getByText("Empty operations state")).toBeInTheDocument();
    expect(
      screen.queryByRole("article", {
        name: "Mes dépenses du mois par catégories",
      })
    ).not.toBeInTheDocument();
  });
});
