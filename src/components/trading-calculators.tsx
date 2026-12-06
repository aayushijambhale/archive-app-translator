import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowDownRight, CircleHelp } from "lucide-react";
import { calculateAdvanced, formatCurrency, type AdvancedCalculatorId } from "@/lib/trading";

type CalculatorDefinition = {
  id: AdvancedCalculatorId;
  title: string;
  description: string;
  fields: { name: string; label: string; type?: string; defaultValue?: string; required?: boolean; hint?: string }[];
  options?: { name: string; label: string; values: { value: string; label: string }[]; defaultValue: string }[];
};

const definitions: CalculatorDefinition[] = [
  { id: "risk-reward", title: "Risk-to-reward", description: "Compare planned profit to the stop-defined loss.", fields: [{ name: "entry", label: "Entry" }, { name: "stop", label: "Stop loss" }, { name: "target", label: "Target" }, { name: "quantity", label: "Quantity" }, { name: "multiplier", label: "Multiplier", defaultValue: "1" }, { name: "capital", label: "Capital (optional)", required: false }], options: [{ name: "side", label: "Position side", defaultValue: "buy", values: [{ value: "buy", label: "Buy / long" }, { value: "sell", label: "Sell / short" }] }] },
  { id: "fees-estimate", title: "Brokerage & charges", description: "Estimate round-trip charges using your own fee schedule.", fields: [{ name: "entry", label: "Entry price" }, { name: "exit", label: "Exit price" }, { name: "quantity", label: "Quantity" }, { name: "multiplier", label: "Contract multiplier", defaultValue: "1" }, { name: "brokerage_percent", label: "Brokerage (% of turnover)", defaultValue: "0" }, { name: "exchange_percent", label: "Exchange / other (% of turnover)", defaultValue: "0" }, { name: "transaction_tax_percent", label: "Transaction tax (% of turnover)", defaultValue: "0" }, { name: "stamp_percent", label: "Stamp duty (% of turnover)", defaultValue: "0" }, { name: "tax_on_fees_percent", label: "Tax on brokerage + exchange (%)", defaultValue: "0" }] },
  { id: "break-even", title: "Break-even", description: "Price after the fees you enter are covered.", fields: [{ name: "entry", label: "Entry price" }, { name: "quantity", label: "Quantity" }, { name: "multiplier", label: "Multiplier", defaultValue: "1" }, { name: "fees", label: "Total fees", defaultValue: "0" }], options: [{ name: "side", label: "Position side", defaultValue: "buy", values: [{ value: "buy", label: "Buy / long" }, { value: "sell", label: "Sell / short" }] }] },
  { id: "leverage", title: "Leverage & margin", description: "Separate notional exposure from estimated initial margin.", fields: [{ name: "price", label: "Price" }, { name: "quantity", label: "Quantity" }, { name: "multiplier", label: "Multiplier", defaultValue: "1" }, { name: "leverage", label: "Leverage" }] },
  { id: "compounding", title: "Compounding", description: "Illustrate a fixed return over a chosen number of periods.", fields: [{ name: "capital", label: "Starting capital" }, { name: "rate_percent", label: "Rate per period (%)" }, { name: "periods", label: "Periods", type: "number", hint: "Whole number, up to 10,000" }] },
  { id: "profit-target", title: "Profit target", description: "Set a price target from your stop distance.", fields: [{ name: "entry", label: "Entry price" }, { name: "stop", label: "Stop price" }, { name: "reward_multiple", label: "Reward multiple" }, { name: "multiplier", label: "Multiplier", defaultValue: "1" }], options: [{ name: "side", label: "Position side", defaultValue: "buy", values: [{ value: "buy", label: "Buy / long" }, { value: "sell", label: "Sell / short" }] }] },
  { id: "trailing-stop", title: "Trailing stop", description: "Tighten a stop without widening it.", fields: [{ name: "price", label: "Latest price" }, { name: "distance", label: "Trail distance" }, { name: "current_stop", label: "Current stop (optional)", required: false }], options: [{ name: "side", label: "Position side", defaultValue: "buy", values: [{ value: "buy", label: "Buy / long" }, { value: "sell", label: "Sell / short" }] }] },
  { id: "options-pnl", title: "Options expiry payoff", description: "Intrinsic-value payoff at expiry; not a live option price.", fields: [{ name: "strike", label: "Strike" }, { name: "premium", label: "Premium" }, { name: "underlying", label: "Underlying at expiry" }, { name: "quantity", label: "Quantity" }, { name: "multiplier", label: "Multiplier", defaultValue: "1" }], options: [{ name: "option_type", label: "Option type", defaultValue: "CE", values: [{ value: "CE", label: "Call (CE)" }, { value: "PE", label: "Put (PE)" }] }, { name: "side", label: "Position side", defaultValue: "buy", values: [{ value: "buy", label: "Buy / long" }, { value: "sell", label: "Sell / short" }] }] },
  { id: "futures-pnl", title: "Futures P&L", description: "Calculate a price-difference result after entered fees.", fields: [{ name: "entry", label: "Entry price" }, { name: "exit", label: "Exit price" }, { name: "quantity", label: "Quantity" }, { name: "multiplier", label: "Multiplier", defaultValue: "1" }, { name: "fees", label: "Fees", defaultValue: "0" }], options: [{ name: "side", label: "Position side", defaultValue: "buy", values: [{ value: "buy", label: "Buy / long" }, { value: "sell", label: "Sell / short" }] }] },
  { id: "crypto-liquidation", title: "Crypto liquidation estimate", description: "A simplified isolated-margin approximation.", fields: [{ name: "entry", label: "Entry price" }, { name: "leverage", label: "Leverage" }, { name: "maintenance_margin_percent", label: "Maintenance margin (%)", defaultValue: "0.5" }], options: [{ name: "side", label: "Position side", defaultValue: "buy", values: [{ value: "buy", label: "Long" }, { value: "sell", label: "Short" }] }, { name: "margin_mode", label: "Margin mode", defaultValue: "linear", values: [{ value: "linear", label: "Linear" }, { value: "inverse", label: "Inverse" }] }] },
  { id: "portfolio-risk", title: "Portfolio risk", description: "Compare open risk with capital.", fields: [{ name: "capital", label: "Capital" }, { name: "open_risk", label: "Total open risk" }] },
  { id: "drawdown", title: "Maximum drawdown", description: "Find the largest peak-to-trough decline from a series.", fields: [{ name: "equity_points", label: "Equity values", type: "text", hint: "Comma-separated, e.g. 100000, 103000, 99000" }] },
];

export function TradingCalculators({ defaults }: { defaults: Partial<Record<string, string>> }) {
  const [selected, setSelected] = useState<AdvancedCalculatorId>("risk-reward");
  const [values, setValues] = useState<Record<string, string>>({});
  const definition = definitions.find((item) => item.id === selected);
  if (!definition) return null;
  const activeDefinition: CalculatorDefinition = definition;
  const initialValues: Record<string, string> = {};
  for (const [key, value] of Object.entries(defaults)) {
    if (value !== undefined) initialValues[key] = value;
  }
  for (const field of activeDefinition.fields) {
    if (field.defaultValue) initialValues[field.name] = field.defaultValue;
  }
  const currentValues = { ...initialValues, ...values };
  const readyToCalculate = activeDefinition.fields.every((field) => field.required === false || Boolean(currentValues[field.name]?.trim()));
  let result: ReturnType<typeof calculateAdvanced> | null = null;
  let error = "";
  if (readyToCalculate) {
    try {
      result = calculateAdvanced(selected, currentValues);
    } catch (reason) {
      error = reason instanceof Error ? reason.message : "Check your values.";
    }
  }
  return (
    <div className="grid gap-6 xl:grid-cols-[250px_minmax(0,1fr)]">
      <nav aria-label="Calculator list" className="grid gap-1 self-start border-t border-border pt-4 sm:grid-cols-2 xl:grid-cols-1">
        {definitions.map((item) => <Button key={item.id} type="button" variant="ghost" onClick={() => { setSelected(item.id); setValues({}); }} aria-current={selected === item.id ? "page" : undefined} className="flex min-h-10 justify-between gap-3 rounded-md px-3 text-left text-sm text-muted-foreground hover:bg-secondary hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-foreground"><span>{item.title}</span><ArrowDownRight size={14} className={selected === item.id ? "text-primary" : "opacity-40"} /></Button>)}
      </nav>
      <section className="min-w-0 border-t border-border pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-lg font-semibold">{activeDefinition.title}</h3><p className="mt-1 text-sm text-muted-foreground">{activeDefinition.description}</p></div><Badge variant="outline">Instant calculation</Badge></div>
        <div className="mt-6 grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
          {activeDefinition.options?.map((option) => <label key={option.name} className="grid gap-1.5 text-sm"><span className="font-medium">{option.label}</span><select value={currentValues[option.name] ?? option.defaultValue} onChange={(event) => setValues({ ...values, [option.name]: event.target.value })} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">{option.values.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>)}
          {activeDefinition.fields.map((field) => <label key={field.name} className="grid gap-1.5 text-sm"><span className="font-medium">{field.label}</span><Input type={field.type ?? "number"} min={field.type === "text" ? undefined : "0"} step="any" required={field.required !== false} value={currentValues[field.name] ?? ""} placeholder={field.type === "text" ? "100000, 103000, 99000" : undefined} onChange={(event) => setValues({ ...values, [field.name]: event.target.value })} />{field.hint && <span className="text-xs text-muted-foreground">{field.hint}</span>}</label>)}
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2"><Button type="button" variant="ghost" onClick={() => setValues({})}>Clear inputs</Button></div>
        {error && <p role="alert" className="mt-5 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        {!readyToCalculate && !error && <p className="mt-5 text-sm text-muted-foreground">Enter the required values to see a result.</p>}
        {result && <div aria-live="polite" className="mt-6 border-t border-border pt-5"><div className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">{result.results.map((item) => <div key={item.label} className="py-3"><p className="text-xs text-muted-foreground">{item.label}</p><p className={`mono-value mt-2 text-xl font-medium ${item.value > 0 && /profit|p&l|payoff|capital/i.test(item.label) ? "text-positive" : item.value < 0 ? "text-negative" : "text-foreground"}`}>{formatResult(item.value, item.format)}</p></div>)}</div>{result.disclaimer && <p className="mt-3 flex items-start gap-2 border-t border-border pt-3 text-xs leading-5 text-muted-foreground"><CircleHelp size={14} className="mt-0.5 shrink-0" />{result.disclaimer}</p>}</div>}
      </section>
    </div>
  );
}

function formatResult(value: number, format: "currency" | "number" | "percent" | "ratio") {
  if (format === "currency") return formatCurrency(value);
  if (format === "percent") return `${value.toFixed(2)}%`;
  if (format === "ratio") return `${value.toFixed(2)} : 1`;
  return value === 1 ? "Yes" : value === 0 ? "No" : new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(value);
}