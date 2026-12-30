import { calendarContent } from "../../src/js/utils/calendarContent";
import {
  categoryPageWithHierarchy,
  fuel,
} from "../fixtures/categoryHierarchy.mjs";
import React from "react";
import {
  cleanup,
  fireEvent,
  render as renderComponent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import Calendrier from "../../src/js/pages/Calendrier";
import { useBudgetCalendar } from "../../src/js/hooks/useBudgetCalendar";
import { useMonthlyEvents } from "../../src/js/hooks/useMonthlyEvents";
import { captureLiveRegions, expectAnnouncedIn } from "./liveRegions";

vi.mock("../../src/js/hooks/useBudgetCalendar", () => ({
  useBudgetCalendar: vi.fn(),
}));
vi.mock("../../src/js/hooks/useMonthlyEvents", () => ({
  useMonthlyEvents: vi.fn(),
}));

const month = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
}).format(new Date());
// The fixture month follows the clock: theoretical expectations are derived
// from its length with the server rule (base ÷ days, truncated to the cent).
const monthDays = new Date(
  Date.UTC(...month.split("-").map(Number), 0)
).getUTCDate();
const euros = (cents) => (cents / 100).toFixed(2).replace(".", ",");
const dailyShare = Math.trunc(120000 / monthDays);
const previousMonth = (() => {
  const date = new Date(`${month}-01T00:00:00.000Z`);
  date.setUTCMonth(date.getUTCMonth() - 1);
  return date.toISOString().slice(0, 7);
})();

const summary = (overrides = {}) => ({
  month,
  currency: "EUR",
  status: "OPEN",
  revision: 1,
  correctedAt: null,
  balanceStatus: "POSITIVE",
  fixedIncome: "2000.00",
  fixedExpense: "800.00",
  base: "1200.00",
  carryIn: "-120.00",
  carryFromMonth: previousMonth,
  actualIncome: "0.00",
  actualExpense: "40.00",
  monthResult: "1160.00",
  realRemaining: "1040.00",
  remainingDays: 10,
  realDailyAllowance: "104.00",
  unresolvedEvents: 1,
  forecast: {
    plannedIncome: "0.00",
    plannedExpense: "300.00",
    goalSavings: "150.00",
    forecastRemaining: "590.00",
    prudentDailyAllowance: "59.00",
    unresolvedCount: 1,
    overdueCount: 1,
  },
  days: [
    {
      date: `${month}-02`,
      income: "0.00",
      expense: "40.00",
      realRemaining: "1040.00",
      plannedIncome: "0.00",
      plannedExpense: "0.00",
      plannedCount: 0,
      forecastRemaining: "890.00",
      dailyRemaining: "17.00",
    },
    {
      date: `${month}-03`,
      income: "0.00",
      expense: "60.00",
      realRemaining: "980.00",
      plannedIncome: "0.00",
      plannedExpense: "0.00",
      plannedCount: 0,
      forecastRemaining: "830.00",
      dailyRemaining: "-4.00",
    },
  ],
  ...overrides,
});
const occurrence = {
  eventId: 8,
  occurrenceDate: `${month}-01`,
  title: "Loyer",
  amount: "300.00",
  currency: "EUR",
  kind: "DEPENSE",
  overdue: true,
};

const actions = {
  retry: vi.fn(),
  loadMoreOperations: vi.fn(),
  createOperation: vi.fn().mockResolvedValue(true),
  realizeOccurrence: vi.fn().mockResolvedValue(true),
  cancelOccurrence: vi.fn().mockResolvedValue(true),
};

const state = (overrides = {}) => {
  const result = {
    summary: summary(),
    summaryStatus: "success",
    pending: [occurrence],
    categories: [
      { id: 3, name: "Logement", color: "#275DAD", icon: "solid:house" },
    ],
    operations: [
      {
        id: 1,
        title: "Courses",
        amount: "40.00",
        currency: "EUR",
        type: "DEPENSE",
        operationDate: `${month}-02`,
        categoryId: 3,
      },
    ],
    operationsMeta: { limit: 20, hasNext: false, nextCursor: null },
    operationsStatus: "success",
    mutationStatus: "idle",
    message: { tone: "info", text: "" },
    ...actions,
    ...overrides,
  };
  result.content = calendarContent({
    operations: result.operations,
    occurrences: result.pending.map((o) => ({ ...o, id: o.eventId })),
    resolutions: [],
    today: `${month}-28`,
  });
  return result;
};

const text = (element) => element.textContent.replace(/\s/g, " ");
const render = (ui) => renderComponent(ui, { wrapper: MemoryRouter });

beforeEach(() => {
  Object.values(actions).forEach((action) => action.mockClear());
  window.localStorage.clear();
  useBudgetCalendar.mockReturnValue(state());
  useMonthlyEvents.mockReturnValue({ occurrences: [] });
});
afterEach(cleanup);

describe("budget calendar page", () => {
  it("keeps the creation trigger focusable during a background refresh, but blocks duplicate writes", () => {
    const events = {
      occurrences: [],
      status: "success",
      mutationStatus: "idle",
      message: "",
    };
    useMonthlyEvents.mockReturnValue(events);
    const { rerender } = render(<Calendrier />);
    const add = screen.getByRole("button", {
      name: "Ajouter un événement prévu",
    });
    add.focus();
    useMonthlyEvents.mockReturnValue({ ...events, status: "loading" });
    rerender(<Calendrier />);
    expect(add).not.toBeDisabled();
    expect(add).toHaveFocus();

    useMonthlyEvents.mockReturnValue({
      ...events,
      status: "loading",
      mutationStatus: "loading",
    });
    rerender(<Calendrier />);
    expect(add).toBeDisabled();
  });
  it("announces an event load error and disables its creation action", async () => {
    useMonthlyEvents.mockReturnValue({
      occurrences: [],
      status: "error",
      mutationStatus: "idle",
      message: "Les événements n’ont pas pu être chargés.",
    });
    render(<Calendrier />);
    fireEvent.click(
      screen.getByRole("button", { name: /reste à vivre du jour 17,00/ })
    );
    expect(
      screen.getByRole("button", { name: "Ajouter un événement prévu" })
    ).toBeDisabled();
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("alert")
          .some(
            (region) =>
              region.textContent === "Les événements n’ont pas pu être chargés."
          )
      ).toBe(true)
    );
  });
  it("creates a recurring planned event on the selected day and refreshes the budget", async () => {
    const createEvent = vi.fn().mockResolvedValue(true);
    useMonthlyEvents.mockReturnValue({
      occurrences: [],
      status: "success",
      mutationStatus: "idle",
      message: "",
      createEvent,
    });
    render(<Calendrier />);
    fireEvent.click(
      screen.getByRole("button", { name: /reste à vivre du jour 17,00/ })
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Ajouter un événement prévu" })
    );
    expect(screen.getByLabelText("Date de début")).toHaveValue(`${month}-02`);
    fireEvent.change(screen.getByLabelText("Titre"), {
      target: { value: "Assurance trimestrielle" },
    });
    fireEvent.change(screen.getByLabelText(/^Montant/), {
      target: { value: "80.00" },
    });
    fireEvent.change(screen.getByLabelText("Récurrence"), {
      target: { value: "TRIMESTRIELLE" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(createEvent).toHaveBeenCalledWith({
        title: "Assurance trimestrielle",
        amount: "80.00",
        currency: "EUR",
        kind: "DEPENSE",
        startDate: `${month}-02`,
        recurrence: "TRIMESTRIELLE",
        endDate: null,
      })
    );
    expect(actions.retry).toHaveBeenCalled();
  });
  it("shows the carry on its own named line and explains it", () => {
    render(<Calendrier />);
    const real = screen
      .getByRole("heading", { name: "Reste réel" })
      .closest("article");
    const carryRow = within(real)
      .getByText(/^Report d/)
      .closest("div");
    expect(text(carryRow)).toMatch(/[−-]120,00 €/);
    expect(text(real)).toMatch(/Résultat du mois\s*\+1 160,00 €/);
    expect(text(real)).toMatch(/Le déficit d.* est déduit de ce mois/);
    const forecast = screen
      .getByRole("heading", { name: "Reste prévisionnel" })
      .closest("article");
    expect(text(forecast)).toMatch(/Épargne pour vos objectifs\s*[−-]150,00 €/);
    expect(text(forecast)).toMatch(/1 événement en retard/);
  });

  it("hides the carry line for the first tracked month", () => {
    useBudgetCalendar.mockReturnValue(
      state({ summary: summary({ carryFromMonth: null, carryIn: "0.00" }) })
    );
    render(<Calendrier />);
    expect(screen.queryByText(/^Report d/)).not.toBeInTheDocument();
  });

  it("presents a corrected closed month as a balance", () => {
    useBudgetCalendar.mockReturnValue(
      state({
        summary: summary({
          status: "CLOSED",
          forecast: null,
          remainingDays: 0,
          correctedAt: "2026-10-11T08:00:00.000Z",
        }),
      })
    );
    render(<Calendrier />);
    expect(
      screen.getByRole("heading", { name: /^Bilan d/ })
    ).toBeInTheDocument();
    expect(screen.getByText("Positif")).toBeInTheDocument();
    // Plusieurs régions de statut : la page garde aussi sa région live (#151).
    expect(
      screen
        .getAllByRole("status")
        .some((element) =>
          /Bilan corrigé le 11 octobre 2026/.test(element.textContent)
        )
    ).toBe(true);
    expect(
      screen.getByText(/1 événement de ce mois n’a pas été traité/)
    ).toBeInTheDocument();
  });

  it("explains future months and recovers from errors", () => {
    useBudgetCalendar.mockReturnValue(
      state({ summary: null, summaryStatus: "future" })
    );
    const { rerender } = render(<Calendrier />);
    expect(
      screen.getByText(/sera calculé à l’ouverture du mois/)
    ).toBeInTheDocument();
    useBudgetCalendar.mockReturnValue(
      state({ summary: null, summaryStatus: "error" })
    );
    rerender(<Calendrier />);
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(actions.retry).toHaveBeenCalledTimes(1);
  });

  it("switches day contents between markers, expenses and forecast", () => {
    render(<Calendrier />);
    const day = screen.getByRole("button", { name: /dépenses 40,00/ });
    expect(within(day).queryByText(/−40/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Dépenses"));
    expect(day).toHaveTextContent("−40");
    expect(window.localStorage.getItem("mhw.calendar.mode")).toBe("expenses");
    fireEvent.click(screen.getByLabelText("Prévisionnel"));
    expect(day).toHaveTextContent("17");
    expect(day).not.toHaveTextContent("890");
    fireEvent.click(
      screen.getByRole("button", { name: "Masquer les montants" })
    );
    expect(day).not.toHaveTextContent("17");
  });

  it("shows the cumulative daily remaining in forecast cells and explains it (#379)", () => {
    window.localStorage.setItem("mhw.calendar.mode", "forecast");
    render(<Calendrier />);
    const day = screen.getByRole("button", {
      name: new RegExp(
        `reste à vivre du jour 17,00\\s*€ sur ${euros(
          dailyShare * 2
        )}\\s*€ théorique`
      ),
    });
    expect(day).toHaveTextContent("17");
    expect(day.getAttribute("aria-label")).not.toMatch(/reste prévisionnel/);
    // A negative value carries its minus sign, not only a colour.
    const negative = screen.getByRole("button", {
      name: /reste à vivre du jour [−-]4,00/,
    });
    const value = negative.querySelector(".budget-day__value");
    expect(value.textContent).toMatch(/^[−-]4$/);
    expect(value).toHaveClass("budget-amount--negative");

    expect(screen.queryByText(/^Reste à vivre du jour :/)).toBeNull();
    fireEvent.click(day);
    const explanation = screen.getByText(/^Reste à vivre du jour :/);
    expect(explanation).toHaveTextContent(
      `Reste à vivre du jour : 17,00 € / ${euros(dailyShare * 2)} € théorique`
    );
    expect(explanation).toHaveTextContent(
      `Le théorique cumule votre part quotidienne (${euros(
        dailyShare
      )} € × 2 jours) ; le reste à vivre du jour en retire les dépenses et y ajoute les entrées saisies ou prévues jusqu’à cette date.`
    );
  });

  it("uses the server daily share and the full base on the last day", () => {
    window.localStorage.setItem("mhw.calendar.mode", "forecast");
    const lastDate = `${month}-${String(monthDays).padStart(2, "0")}`;
    // 1000,00 € n'est divisible par aucune longueur de mois : part tronquée.
    const share = Math.trunc(100000 / monthDays) / 100;
    useBudgetCalendar.mockReturnValue(
      state({
        summary: summary({
          base: "1000.00",
          days: [
            { ...summary().days[0] },
            {
              ...summary().days[1],
              date: lastDate,
              dailyRemaining: "900.00",
            },
          ],
        }),
      })
    );
    render(<Calendrier />);

    const banner = screen.getByRole("note", {
      name: "Repère théorique du calendrier",
    });
    expect(banner).toHaveTextContent(
      new RegExp(`part du jour\\s*${share.toFixed(2).replace(".", ",")}\\s*€`)
    );
    const second = screen.getByRole("button", {
      name: new RegExp(
        `reste à vivre du jour 17,00\\s*€ sur ${(share * 2)
          .toFixed(2)
          .replace(".", ",")}\\s*€ théorique`
      ),
    });
    expect(second).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", {
        name: /reste à vivre du jour 900,00\s*€ sur 1\s000,00\s*€ théorique/,
      })
    );
    expect(screen.getByText(/^Reste à vivre du jour :/)).toHaveTextContent(
      /Le théorique vaut votre socle complet du mois ; le reste à vivre/
    );
  });

  it("shows the theoretical month and daily share above forecast mode", () => {
    window.localStorage.setItem("mhw.calendar.mode", "forecast");
    render(<Calendrier />);

    const banner = screen.getByRole("note", {
      name: "Repère théorique du calendrier",
    });
    expect(banner).toHaveTextContent(/Théorique\s*1\s200,00\s*€/);
    expect(banner).toHaveTextContent(`part du jour ${euros(dailyShare)} €`);
  });

  it("labels each operation with its category and icon", async () => {
    render(<Calendrier />);
    const row = screen.getByText("Courses").closest("tr");
    expect(within(row).getByText("Logement")).toBeInTheDocument();
    // Icône décorative, dessinée dans la couleur de la catégorie.
    const icon = await waitFor(() => {
      const svg = row.querySelector("svg[aria-hidden='true']");
      expect(svg).not.toBeNull();
      return svg;
    });
    expect(icon).toHaveStyle({ color: "#275DAD" });
  });

  it("announces the summary and operations in live regions mounted beforehand (#164)", async () => {
    const { rerender } = render(<Calendrier />);
    const captured = captureLiveRegions();

    // Un autre mois n'a encore rien affiché : son chargement est annoncé.
    useBudgetCalendar.mockReturnValue(
      state({ summaryStatus: "loading", operationsStatus: "loading" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Mois suivant" }));
    rerender(<Calendrier />);
    await expectAnnouncedIn(captured, "status", "Calcul de votre budget…");
    await expectAnnouncedIn(captured, "status", "Chargement des éléments…");

    useBudgetCalendar.mockReturnValue(
      state({ summaryStatus: "error", operationsStatus: "error" })
    );
    rerender(<Calendrier />);
    await expectAnnouncedIn(
      captured,
      "alert",
      "Votre budget n’a pas pu être calculé."
    );
    await expectAnnouncedIn(
      captured,
      "alert",
      "Les éléments n’ont pas pu être chargés."
    );
  });

  it("announces only the outcome of a mutation, not the refresh that follows it (#171)", async () => {
    // Premier chargement, puis données affichées, comme le hook réel.
    useBudgetCalendar.mockReturnValue(
      state({ summaryStatus: "loading", operationsStatus: "loading" })
    );
    const { rerender } = render(<Calendrier />);
    const captured = captureLiveRegions();
    useBudgetCalendar.mockReturnValue(state());
    rerender(<Calendrier />);

    // Actualisation pendant l'enregistrement : aucun chargement annoncé.
    useBudgetCalendar.mockReturnValue(
      state({
        mutationStatus: "loading",
        summaryStatus: "loading",
        operationsStatus: "loading",
      })
    );
    rerender(<Calendrier />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    for (const region of screen.getAllByRole("status"))
      expect(region).toHaveTextContent(/^$/);

    // Succès rendu dans le même lot que le rechargement relancé par
    // invalidate() : les vrais hooks renvoient alors "loading".
    useBudgetCalendar.mockReturnValue(
      state({
        mutationStatus: "success",
        summaryStatus: "loading",
        operationsStatus: "loading",
        message: { tone: "success", text: "Opération ajoutée." },
      })
    );
    rerender(<Calendrier />);
    await expectAnnouncedIn(captured, "status", "Opération ajoutée.");
    await new Promise((resolve) => setTimeout(resolve, 20));
    for (const region of screen.getAllByRole("status")) {
      expect(region).not.toHaveTextContent("Calcul de votre budget…");
      expect(region).not.toHaveTextContent("Chargement des éléments…");
    }
  });

  it("filters the list by day and returns to the whole month", () => {
    render(<Calendrier />);
    expect(
      screen.getByRole("heading", { name: /^Éléments de / })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /dépenses 40,00/ }));
    expect(useBudgetCalendar).toHaveBeenLastCalledWith(month, `${month}-02`);
    fireEvent.click(screen.getByRole("button", { name: "Tout le mois" }));
    expect(useBudgetCalendar).toHaveBeenLastCalledWith(month, null);
  });

  it("converts an occurrence to a subcategory selected by its full path", async () => {
    useBudgetCalendar.mockReturnValue(
      state({ categories: categoryPageWithHierarchy.data })
    );
    render(<Calendrier />);
    fireEvent.click(screen.getByRole("button", { name: /^Convertir Loyer/ }));
    fireEvent.click(screen.getByRole("combobox", { name: "Catégorie" }));
    const option = await screen.findByRole("option", {
      name: "Transport › Carburant",
    });
    expect(option.querySelector(".category-emoji")).toHaveTextContent("⛽");
    fireEvent.click(option);
    fireEvent.click(
      screen.getByRole("button", { name: "Enregistrer l’opération" })
    );
    await vi.waitFor(() =>
      expect(actions.realizeOccurrence).toHaveBeenCalledWith(
        expect.objectContaining(occurrence),
        expect.objectContaining({ categoryId: fuel.id })
      )
    );
  });

  it("converts an overdue occurrence with adjustable values, or cancels it", async () => {
    render(<Calendrier />);
    expect(
      screen.getByRole("heading", { name: "À traiter (1)" })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Convertir Loyer/ }));
    fireEvent.change(screen.getByLabelText(/^Montant/), {
      target: { value: "287.90" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Enregistrer l’opération" })
    );
    await vi.waitFor(() =>
      expect(actions.realizeOccurrence).toHaveBeenCalledWith(
        expect.objectContaining(occurrence),
        {
          categoryId: 3,
          title: "Loyer",
          amount: "287.90",
          operationDate: `${month}-01`,
        }
      )
    );
    fireEvent.click(screen.getByRole("button", { name: /^Annuler Loyer/ }));
    expect(actions.cancelOccurrence).not.toHaveBeenCalled();
    const confirmation = screen.getByRole("alertdialog", {
      name: /Annuler l’échéance/,
    });
    fireEvent.click(
      within(confirmation).getByRole("button", { name: "Annuler l’échéance" })
    );
    await vi.waitFor(() =>
      expect(actions.cancelOccurrence).toHaveBeenCalledWith(
        expect.objectContaining(occurrence)
      )
    );
  });
});
