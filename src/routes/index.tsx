import { createFileRoute } from "@tanstack/react-router";
import { TradingBookApp } from "@/components/trading-book-app";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Trading Book Pro | Trade Journal" },
      {
        name: "description",
        content: "Track trades, review realized performance, and calculate position risk.",
      },
      { property: "og:title", content: "Trading Book Pro | Trade Journal" },
      {
        property: "og:description",
        content: "A private trade journal and risk workspace for active traders.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return <TradingBookApp />;
}
