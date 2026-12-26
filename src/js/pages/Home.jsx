import React from "react";
import { PageHeader } from "../components/PageHeader";
import { Link } from "react-router-dom";
import "../../css/Home.css";
import CaseOpFixeEmpty from "../components/HomeComponents/CaseOpFixeEmpty";
import CaseShowRaV from "../components/HomeComponents/CaseShowRaV";
import { useOperationsFixes } from "../hooks/useOperationsFixes";
import { SavingsCapacitySection } from "../components/FinancialGoals/SavingsCapacitySection";
import { SimulationControls } from "../components/Simulation/SimulationControls";
import { EnvelopeSection } from "../components/Envelopes/EnvelopeSection";
import { ExpensesByCategoryCard } from "../components/HomeBudget/ExpensesByCategoryCard";
import { HOME_CURRENCY, useHomeCategoryExpenses } from "../hooks/useHomeBudget";
import { MonthEndPrompt } from "../components/MonthEnd/MonthEndPrompt";
import "../../css/BudgetForecast.css";
const HomeExpensesWithoutFixedOperations = () => {
  const expenses = useHomeCategoryExpenses();
  return <ExpensesByCategoryCard section={expenses} currency={HOME_CURRENCY} />;
};
function Home() {
  const { hasFixedOperations, fixedOperationsSettled } = useOperationsFixes();

  return (
    <main className="atelier-home">
      <PageHeader eyebrow="Mon budget" title="Accueil">
        Votre budget, vos enveloppes et votre épargne au même endroit.
      </PageHeader>
      <MonthEndPrompt />
      <SimulationControls />
      {hasFixedOperations ? (
        <CaseShowRaV>
          <EnvelopeSection />
        </CaseShowRaV>
      ) : (
        <>
          <CaseOpFixeEmpty />
          {fixedOperationsSettled && <HomeExpensesWithoutFixedOperations />}
          <EnvelopeSection />
        </>
      )}
      <SavingsCapacitySection />
      <Link className="home-forecast-link" to="/prochains-mois">
        Voir les prochains mois
      </Link>
    </main>
  );
}

export default Home;
