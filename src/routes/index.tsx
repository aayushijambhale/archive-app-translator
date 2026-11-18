import { createFileRoute } from "@tanstack/react-router";
import { TradingBookApp } from "@/components/trading-book-app";

export const Route = createFileRoute("/")({
  head: () => ({
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap",
      },
    ],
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
