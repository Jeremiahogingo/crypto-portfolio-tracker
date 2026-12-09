// src/app/(dashboard)/portfolio/page.tsx
//
// Portfolio page — server wrapper.
//
// Adds transaction fetch alongside holdings. Both come from the same
// portfolio, so passing them to PortfolioView together keeps the page
// render to one round-trip.
//
// Transaction history is fetched in bounded, owner-scoped pages.

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/get-current-user";
import {
  getDefaultPortfolio,
  getHoldings,
  getTransactions,
} from "@/lib/portfolio/queries";
import PortfolioView from "@/components/portfolio/PortfolioView";

export const dynamic = "force-dynamic";

interface PortfolioPageProps {
  searchParams: Promise<{
    transactionsPage?: string | string[];
  }>;
}

export default async function PortfolioPage({
  searchParams,
}: PortfolioPageProps) {
  const params = await searchParams;
  const rawPage = Array.isArray(params.transactionsPage)
    ? params.transactionsPage[0]
    : params.transactionsPage;
  const parsedPage = rawPage ? Number(rawPage) : 1;
  const requestedPage =
    Number.isSafeInteger(parsedPage) && parsedPage > 0
      ? parsedPage
      : 1;

  const session = await getCurrentUser();
  if (!session) redirect("/login");

  const portfolio = await getDefaultPortfolio();
  if (!portfolio) redirect("/onboarding");

  const [holdings, transactionPage] = await Promise.all([
    getHoldings(portfolio.id),
    getTransactions(portfolio.id, requestedPage),
  ]);

  return (
    <PortfolioView
      initialHoldings={holdings}
      initialTransactions={transactionPage.items}
      transactionPage={{
        page: transactionPage.page,
        totalPages: transactionPage.totalPages,
        totalItems: transactionPage.totalItems,
      }}
      portfolioName={portfolio.name}
    />
  );
}