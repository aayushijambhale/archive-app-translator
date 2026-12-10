import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TradingCalculators } from "@/components/trading-calculators";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  Download,
  Filter,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import {
  calculatePositionSize,
  calculateTrade,
  formatCurrency,
  segmentLabel,
  summarizeTrades,
  type JournalRecord,
  type TradeRecord,
  type TradeSegment,
} from "@/lib/trading";
import { buildTradingReport, csvFromSheet, escapeReportHtml } from "@/lib/trading-reports";

type Screen = "overview" | "trades" | "journal" | "analytics" | "risk" | "calculators" | "settings";
type UserIdentity = { id: string; email: string | undefined };

function formValue(values: Record<string, string>, key: string) {
  return values[key] ?? "";
}

const NAV_ITEMS: { id: Screen; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "trades", label: "Trade book", icon: ArrowLeftRight },
  { id: "journal", label: "Journal", icon: BookOpen },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "risk", label: "Risk & tools", icon: ShieldCheck },
  { id: "calculators", label: "Calculators", icon: SlidersHorizontal },
  { id: "settings", label: "Settings", icon: SlidersHorizontal },
];

const SEGMENTS: { value: TradeSegment; label: string }[] = [
  { value: "equity_cash", label: "Equity cash" },
  { value: "futures_options", label: "Futures & options" },
  { value: "crypto_spot", label: "Crypto spot" },
  { value: "crypto_futures", label: "Crypto futures" },
];

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

export function TradingBookApp() {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserIdentity | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [screen, setScreen] = useState<Screen>("overview");
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [journals, setJournals] = useState<JournalRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState("");
  const [segmentFilter, setSegmentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [tradeSearch, setTradeSearch] = useState("");
  const [settings, setSettings] = useState({ startingCapital: "", maxRiskPercent: "1", maxDailyLoss: "" });
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [tradeDialogOpen, setTradeDialogOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (active) {
        setUser(data.user ? { id: data.user.id, email: data.user.email ?? undefined } : null);
        setAuthReady(true);
      }
    }).catch(() => {
      if (active) setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setUser(session?.user ? { id: session.user.id, email: session.user.email ?? undefined } : null);
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setTrades([]);
      setJournals([]);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void Promise.all([
      supabase.from("trades").select("*, trade_executions(*)").order("entry_at", { ascending: false }),
      supabase.from("trading_journals").select("*").order("created_at", { ascending: false }),
      supabase.from("trading_risk_settings").select("*").maybeSingle(),
    ]).then(([tradeResult, journalResult, settingsResult]) => {
      if (!active) return;
      if (tradeResult.error) throw tradeResult.error;
      if (journalResult.error) throw journalResult.error;
      setTrades((tradeResult.data ?? []) as unknown as TradeRecord[]);
      setJournals((journalResult.data ?? []) as unknown as JournalRecord[]);
      if (settingsResult.data) {
        setSettings({
          startingCapital: String(settingsResult.data.starting_capital),
          maxRiskPercent: String(settingsResult.data.max_risk_percent),
          maxDailyLoss: settingsResult.data.max_daily_loss == null ? "" : String(settingsResult.data.max_daily_loss),
        });
      }
    }).catch((error: unknown) => {
      if (active) toast.error(error instanceof Error ? error.message : "Could not load your trading records.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [user]);

  const summary = useMemo(() => summarizeTrades(trades), [trades]);
  const filteredTrades = useMemo(() => trades.filter((trade) => {
    const matchesSegment = segmentFilter === "all" || trade.segment === segmentFilter;
    const matchesStatus = statusFilter === "all" || trade.status === statusFilter;
    const needle = tradeSearch.trim().toLowerCase();
    const matchesSearch = !needle || [trade.symbol, trade.trade_code, trade.strategy, trade.broker_name]
      .some((field) => field?.toLowerCase().includes(needle));
    return matchesSegment && matchesStatus && matchesSearch;
  }), [trades, segmentFilter, statusFilter, tradeSearch]);

  async function refreshRecords() {
    if (!user) return;
    const [tradeResult, journalResult] = await Promise.all([
      supabase.from("trades").select("*, trade_executions(*)").order("entry_at", { ascending: false }),
      supabase.from("trading_journals").select("*").order("created_at", { ascending: false }),
    ]);
    if (tradeResult.error) throw tradeResult.error;
    if (journalResult.error) throw journalResult.error;
    setTrades((tradeResult.data ?? []) as unknown as TradeRecord[]);
    setJournals((journalResult.data ?? []) as unknown as JournalRecord[]);
  }

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthNotice("");
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) {
          setAuthNotice("Check your email to confirm your account, then sign in.");
        } else {
          toast.success("Your account is ready.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We could not sign you in.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function sendPasswordReset() {
    const value = email.trim();
    if (!value) {
      toast.error("Enter your email address first.");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(value, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) toast.error(error.message);
    else toast.success("Password reset link sent. Check your inbox.");
  }

  async function handleSocialSignIn(provider: "google" | "lovable") {
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin });
    if (result.error) toast.error(result.error.message);
  }

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) toast.error(error.message);
    setUser(null);
  }

  async function createTrade(values: Record<string, string>) {
    if (!user) throw new Error("Sign in to add a trade.");
    const entryPrice = formValue(values, "entry_price");
    const quantity = formValue(values, "quantity");
    if (!entryPrice || !quantity) throw new Error("Enter an entry price and quantity.");
    const parsed = {
      trade_code: formValue(values, "trade_code").trim() || `TB-${Date.now().toString().slice(-8)}`,
      segment: formValue(values, "segment"),
      symbol: formValue(values, "symbol").trim().toUpperCase(),
      instrument_name: formValue(values, "instrument_name"),
      exchange: formValue(values, "exchange").trim().toUpperCase(),
      broker_name: formValue(values, "broker_name").trim(),
      side: formValue(values, "side"),
      product: formValue(values, "product"),
      lot_size: formValue(values, "lot_size") || "1",
      contract_multiplier: formValue(values, "contract_multiplier") || "1",
      leverage: formValue(values, "leverage"),
      entry_at: formValue(values, "entry_at") ? new Date(formValue(values, "entry_at")).toISOString() : new Date().toISOString(),
      stop_loss: formValue(values, "stop_loss"),
      target_price: formValue(values, "target_price"),
      capital_allocated: formValue(values, "capital_allocated"),
      strategy: formValue(values, "strategy").trim(),
      notes: formValue(values, "notes").trim(),
    };
    const { error } = await supabase.rpc("create_trade_with_entry", {
      p_trade: parsed,
      p_quantity: Number(quantity),
      p_price: Number(entryPrice),
      p_fees: Number(formValue(values, "entry_fees") || 0),
    });
    if (error) throw error;
    await refreshRecords();
    toast.success("Trade added to your book.");
  }

  async function addExit(tradeId: string, values: Record<string, string>) {
    const quantity = formValue(values, "quantity");
    const price = formValue(values, "price");
    if (!quantity || !price) throw new Error("Enter an exit price and quantity.");
    const exitReason = formValue(values, "exit_reason");
    const { error } = await supabase.rpc("record_trade_exit", {
      p_trade_id: tradeId,
      p_quantity: Number(quantity),
      p_price: Number(price),
      p_fees: Number(formValue(values, "fees") || 0),
      p_executed_at: formValue(values, "executed_at") ? new Date(formValue(values, "executed_at")).toISOString() : new Date().toISOString(),
      ...(exitReason ? { p_exit_reason: exitReason } : {}),
    });
    if (error) throw error;
    await refreshRecords();
    toast.success("Exit recorded; original executions are preserved.");
  }

  async function addEntry(tradeId: string, values: Record<string, string>) {
    if (!user) throw new Error("Sign in to add an entry fill.");
    const quantity = formValue(values, "quantity");
    const price = formValue(values, "price");
    if (!quantity || !price) throw new Error("Enter an entry price and quantity.");
    const { error } = await supabase.from("trade_executions").insert({
      user_id: user.id,
      trade_id: tradeId,
      kind: "entry",
      quantity: Number(quantity),
      price: Number(price),
      fees: Number(formValue(values, "fees") || 0),
      executed_at: formValue(values, "executed_at") ? new Date(formValue(values, "executed_at")).toISOString() : new Date().toISOString(),
    });
    if (error) throw error;
    await refreshRecords();
    toast.success("Entry fill added; earlier executions remain unchanged.");
  }

  async function deleteTrade(tradeId: string) {
    if (!user || !window.confirm("Delete this trade and its linked records? The change will remain in the audit history.")) return;
    const { error } = await supabase.from("trades").delete().eq("id", tradeId).eq("user_id", user.id);
    if (error) toast.error(error.message);
    else {
      await refreshRecords();
      toast.success("Trade removed.");
    }
  }

  async function updateTrade(tradeId: string, updates: Record<string, string>) {
    if (!user) throw new Error("Sign in to edit a trade.");
    const { error } = await supabase.from("trades").update({
      stop_loss: formValue(updates, "stop_loss") ? Number(formValue(updates, "stop_loss")) : null,
      target_price: formValue(updates, "target_price") ? Number(formValue(updates, "target_price")) : null,
      strategy: formValue(updates, "strategy").trim() || null,
      notes: formValue(updates, "notes").trim() || null,
      broker_name: formValue(updates, "broker_name").trim() || null,
    }).eq("id", tradeId).eq("user_id", user.id);
    if (error) throw error;
    await refreshRecords();
    toast.success("Trade details updated.");
  }

  async function createJournal(values: Record<string, string>) {
    if (!user) throw new Error("Sign in to add a journal entry.");
    const { error } = await supabase.from("trading_journals").insert({
      user_id: user.id,
      trade_id: formValue(values, "trade_id") || null,
      entry_reasoning: formValue(values, "entry_reasoning").trim() || null,
      strategy_note: formValue(values, "strategy_note").trim() || null,
      market_conditions: formValue(values, "market_conditions").trim() || null,
      timeframe: formValue(values, "timeframe").trim() || null,
      setup_quality: formValue(values, "setup_quality") ? Number(formValue(values, "setup_quality")) : null,
      emotional_state: formValue(values, "emotional_state").trim() || null,
      lessons: formValue(values, "lessons").trim() || null,
      tags: formValue(values, "tags").trim() || null,
    });
    if (error) throw error;
    await refreshRecords();
    toast.success("Journal entry saved.");
  }

  async function deleteJournal(journalId: string) {
    if (!user || !window.confirm("Delete this journal entry?")) return;
    const { error } = await supabase.from("trading_journals").delete().eq("id", journalId).eq("user_id", user.id);
    if (error) toast.error(error.message);
    else {
      await refreshRecords();
      toast.success("Journal entry removed.");
    }
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setSettingsBusy(true);
    const { error } = await supabase.from("trading_risk_settings").upsert({
      user_id: user.id,
      starting_capital: Number(settings.startingCapital || 0),
      max_risk_percent: Number(settings.maxRiskPercent || 1),
      max_daily_loss: settings.maxDailyLoss ? Number(settings.maxDailyLoss) : null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    setSettingsBusy(false);
    if (error) toast.error(error.message);
    else toast.success("Risk preferences saved.");
  }

  function exportTrades() {
    const sheet = buildTradingReport(trades, journals).sheets.find((item) => item.name === "Trade history");
    if (!sheet) return;
    downloadReport(new Blob([csvFromSheet(sheet)], { type: "text/csv;charset=utf-8" }), "trading-book-executions.csv");
  }

  async function exportExcel() {
    try {
      const { default: ExcelJS } = await import("exceljs");
      const report = buildTradingReport(trades, journals);
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Trading Book Pro";
      workbook.created = new Date();
      for (const definition of report.sheets) {
        const worksheet = workbook.addWorksheet(definition.name);
        worksheet.columns = definition.headers.map((header, index) => ({
          header,
          key: `column_${index + 1}`,
          width: Math.min(Math.max(header.length + 2, 14), 30),
        }));
        worksheet.addRows(definition.rows);
        worksheet.getRow(1).font = { bold: true };
        worksheet.views = [{ state: "frozen", ySplit: 1 }];
      }
      const buffer = await workbook.xlsx.writeBuffer();
      const bytes = new Uint8Array(buffer);
      const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      downloadReport(new Blob([arrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "trading-book-report.xlsx");
      toast.success("Excel workbook downloaded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the Excel workbook.");
    }
  }

  function printStatement() {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Allow pop-ups to open the printable statement.");
      return;
    }
    const report = buildTradingReport(trades, journals);
    const summarySheet = report.sheets.find((sheet) => sheet.name === "Portfolio summary");
    const historySheet = report.sheets.find((sheet) => sheet.name === "Trade history");
    if (!summarySheet || !historySheet) {
      printWindow.close();
      toast.error("Could not prepare the statement.");
      return;
    }
    const summaryRows = summarySheet.rows.map((row) => `<tr><th>${escapeReportHtml(String(row[0] ?? ""))}</th><td>${escapeReportHtml(String(row[1] ?? ""))}</td></tr>`).join("");
    const historyRows = historySheet.rows.map((row) => `<tr>${[0, 1, 2, 5, 6, 7, 8, 9].map((index) => `<td>${escapeReportHtml(String(row[index] ?? ""))}</td>`).join("")}</tr>`).join("");
    const reportDate = new Date().toISOString().slice(0, 10);
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Trading statement ${reportDate}</title><style>@page{size:A4 landscape;margin:12mm}body{font:12px Arial,sans-serif;color:CanvasText;background:Canvas;margin:0}h1{font-size:22px;margin:0 0 6px}h2{font-size:15px;margin:24px 0 8px}p{color:GrayText}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid GrayText;vertical-align:top}thead th{background:color-mix(in srgb,CanvasText 8%,Canvas)}.summary{max-width:560px}tr{break-inside:avoid}footer{margin-top:24px;color:GrayText;font-size:10px}</style></head><body><h1>Trading Book Pro · Trading statement</h1><p>All recorded trades and executions · generated ${escapeReportHtml(reportDate)} · realized performance only</p><h2>Portfolio summary</h2><table class="summary"><tbody>${summaryRows}</tbody></table><h2>Trade execution history</h2><table><thead><tr>${[0, 1, 2, 5, 6, 7, 8, 9].map((index) => `<th>${escapeReportHtml(historySheet.headers[index] ?? "")}</th>`).join("")}</tr></thead><tbody>${historyRows || `<tr><td colspan="8">No executions recorded</td></tr>`}</tbody></table><footer>Prices are based on recorded executions. No live market prices are included.</footer></body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  function downloadReport(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  if (!authReady) return <LoadingScreen label="Preparing your trading book" />;
  if (!user) {
    return (
      <main className="auth-shell">
        <section className="auth-copy">
          <BrandMark />
          <div className="auth-intro">
            <p className="eyebrow">A clear record. A better process.</p>
            <h1>Every trade has a story.<br /><span>Keep the whole picture.</span></h1>
            <p className="max-w-lg text-muted-foreground">A private home for your executions, decisions, and risk—across every market you trade.</p>
          </div>
          <div className="auth-quote"><Activity size={16} /><span>One book for equity, F&O, and digital assets.</span></div>
        </section>
        <section className="auth-form-wrap">
          <div className="auth-form panel-surface">
            <div className="mb-8">
              <p className="eyebrow">YOUR WORKSPACE</p>
              <h2 className="mt-2 text-2xl font-semibold">{authMode === "signin" ? "Welcome back" : "Create your account"}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{authMode === "signin" ? "Sign in to open your trading book." : "Start a private trading journal."}</p>
            </div>
            <form className="grid gap-4" onSubmit={handleAuthSubmit}>
              <Field label="Email address"><Input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></Field>
              <Field label="Password"><Input type="password" autoComplete={authMode === "signin" ? "current-password" : "new-password"} required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" /></Field>
              {authNotice && <p role="status" className="rounded-md border border-primary/30 bg-brand-soft p-3 text-sm text-foreground">{authNotice}</p>}
              <Button type="submit" className="mt-1 h-11 w-full" disabled={authBusy}>
                {authBusy ? <LoaderCircle className="animate-spin" /> : null}
                {authMode === "signin" ? "Sign in" : "Create account"}
                {!authBusy && <ArrowRight size={16} />}
              </Button>
            </form>
            {authMode === "signin" && <button type="button" onClick={() => void sendPasswordReset()} className="mt-3 w-full text-center text-sm text-muted-foreground hover:text-foreground">Forgot password?</button>}
            <div className="auth-divider"><span>or continue with</span></div>
            <div className="grid gap-2">
              <Button type="button" variant="outline" className="google-auth-button h-11" onClick={() => void handleSocialSignIn("google")}><GoogleMark />Continue with Google</Button>
              <Button type="button" variant="outline" className="h-11" onClick={() => void handleSocialSignIn("lovable")}><Sparkles size={17} />Continue with Lovable</Button>
            </div>
            <p className="mt-6 text-center text-sm text-muted-foreground">
              {authMode === "signin" ? "New to Trading Book Pro?" : "Already have an account?"}{" "}
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => { setAuthMode(authMode === "signin" ? "signup" : "signin"); setAuthNotice(""); }}>
                {authMode === "signin" ? "Create an account" : "Sign in"}
              </button>
            </p>
            <p className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground"><ShieldCheck size={14} />Your records are private to your account</p>
          </div>
        </section>
      </main>
    );
  }

  const pageTitle = NAV_ITEMS.find((item) => item.id === screen)?.label ?? "Overview";
  const firstName = user.email?.split("@")[0] ?? "Trader";

  return (
    <div className="app-frame flex min-h-screen bg-background text-foreground">
      <aside className="app-sidebar hidden w-[248px] shrink-0 flex-col px-4 py-5 lg:flex">
        <BrandMark />
        <div className="mt-10 px-3"><p className="eyebrow">WORKSPACE</p><p className="mt-2 truncate text-sm font-medium">{firstName}</p></div>
        <nav className="mt-6 grid gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className="app-nav-item w-full text-left text-sm" data-active={screen === id} onClick={() => setScreen(id)}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
              {id === "trades" && <span className="ml-auto text-xs text-muted-foreground">{trades.length}</span>}
            </button>
          ))}
        </nav>
        <div className="mt-auto border-t border-sidebar-border pt-4">
          <div className="mb-3 flex items-center gap-3 px-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-primary">{firstName.slice(0, 2).toUpperCase()}</div>
            <div className="min-w-0"><p className="truncate text-sm font-medium">{firstName}</p><p className="truncate text-xs text-muted-foreground">{user.email}</p></div>
          </div>
          <Button variant="ghost" className="w-full justify-start text-muted-foreground" onClick={() => void handleSignOut()}><LogOut size={16} />Sign out</Button>
        </div>
      </aside>

      <div className="app-content flex min-h-screen flex-1 flex-col">
        <header className="flex min-h-[68px] items-center justify-between gap-4 border-b border-border px-4 sm:px-7 lg:px-9">
          <div className="flex items-center gap-3">
            <div className="lg:hidden"><BrandCompact /></div>
            <div className="hidden sm:block"><p className="eyebrow">TRADING BOOK PRO</p><h1 className="mt-1 text-lg font-semibold">{pageTitle}</h1></div>
            <div className="sm:hidden"><h1 className="text-base font-semibold">{pageTitle}</h1></div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground md:flex"><span className="size-1.5 rounded-full bg-accent" />Manual journal</span>
            <NewTradeDialog open={tradeDialogOpen} onOpenChange={setTradeDialogOpen} onSave={createTrade} />
            <Button variant="ghost" size="icon" className="hidden text-muted-foreground lg:inline-flex" title="Sign out" aria-label="Sign out" onClick={() => void handleSignOut()}><LogOut size={17} /></Button>
          </div>
        </header>

        <nav className="flex gap-1 overflow-x-auto border-b border-border px-3 py-2 lg:hidden" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className="flex min-h-9 shrink-0 items-center gap-2 rounded-md px-3 text-xs text-muted-foreground data-[active=true]:bg-secondary data-[active=true]:text-foreground" data-active={screen === id} onClick={() => setScreen(id)}><Icon size={15} />{label}</button>
          ))}
        </nav>

        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
          {loading ? <LoadingScreen label="Loading your records" compact /> : (
            <>
              {screen === "overview" && <OverviewScreen summary={summary} trades={trades} onNavigate={setScreen} onAddTrade={() => setTradeDialogOpen(true)} />}
              {screen === "trades" && <TradesScreen trades={filteredTrades} search={tradeSearch} setSearch={setTradeSearch} segmentFilter={segmentFilter} setSegmentFilter={setSegmentFilter} statusFilter={statusFilter} setStatusFilter={setStatusFilter} onEntry={addEntry} onExit={addExit} onDelete={deleteTrade} onEdit={updateTrade} onExportCSV={exportTrades} onExportExcel={() => void exportExcel()} onPrint={printStatement} />}
              {screen === "journal" && <JournalScreen journals={journals} trades={trades} onCreate={createJournal} onDelete={deleteJournal} />}
              {screen === "analytics" && <AnalyticsScreen summary={summary} trades={trades} />}
              {screen === "risk" && <RiskScreen trades={trades} settings={settings} onOpenCalculators={() => setScreen("calculators")} />}
              {screen === "calculators" && <CalculatorsScreen trades={trades} settings={settings} />}
              {screen === "settings" && <SettingsScreen settings={settings} setSettings={setSettings} onSave={saveSettings} busy={settingsBusy} />}
            </>
          )}
        </main>
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-4 text-xs text-muted-foreground sm:px-7 lg:px-9">
          <span>Prices and positions are entered by you. No live prices are shown.</span>
          <span className="flex items-center gap-1.5"><ShieldCheck size={13} />Private workspace</span>
        </footer>
      </div>
    </div>
  );
}

function BrandMark() {
  return <div className="flex items-center gap-3"><div className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground"><Activity size={20} strokeWidth={2.3} /></div><div><p className="font-semibold leading-tight">Trading Book</p><p className="mt-1 text-[10px] uppercase text-muted-foreground">Pro workspace</p></div></div>;
}

function BrandCompact() {
  return <div className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground"><Activity size={19} /></div>;
}

function LoadingScreen({ label, compact = false }: { label: string; compact?: boolean }) {
  return <div className={`flex items-center justify-center gap-3 text-sm text-muted-foreground ${compact ? "min-h-[40vh]" : "min-h-screen bg-background"}`}><LoaderCircle size={18} className="animate-spin text-primary" />{label}</div>;
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="grid gap-1.5 text-sm"><span className="font-medium">{label}</span>{children}{hint && <span className="text-xs text-muted-foreground">{hint}</span>}</label>;
}

function FormInput({ name, label, type = "text", required = false, defaultValue, min, max, step, placeholder, hint }: {
  name: string; label: string; type?: string; required?: boolean; defaultValue?: string | number; min?: string; max?: string; step?: string; placeholder?: string; hint?: string;
}) {
  return <Field label={label} {...(hint ? { hint } : {})}><Input name={name} type={type} required={required} defaultValue={defaultValue} min={min} {...(max ? { max } : {})} step={step} placeholder={placeholder} /></Field>;
}

function FormSelect({ name, label, options, defaultValue, required = true }: {
  name: string; label: string; options: { value: string; label: string }[]; defaultValue?: string; required?: boolean;
}) {
  return <Field label={label}><select name={name} defaultValue={defaultValue ?? options[0]?.value} required={required} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></Field>;
}

function FormTextarea({ name, label, placeholder }: { name: string; label: string; placeholder?: string }) {
  return <Field label={label}><Textarea name={name} placeholder={placeholder} rows={3} /></Field>;
}

function NewTradeDialog({ open, onOpenChange, onSave }: { open: boolean; onOpenChange: (open: boolean) => void; onSave: (values: Record<string, string>) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await onSave(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)])));
      onOpenChange(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this trade.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild><Button className="h-9 gap-2 px-3 sm:px-4"><Plus size={16} /><span className="hidden sm:inline">New trade</span><span className="sm:hidden">Add</span></Button></DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader><DialogTitle>Record a trade</DialogTitle><DialogDescription>Executions are kept as separate records so entries and exits can be reviewed later.</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="grid gap-4 pt-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <FormInput name="symbol" label="Trading symbol" required placeholder="e.g. RELIANCE" />
            <FormSelect name="segment" label="Segment" options={SEGMENTS} />
            <FormSelect name="side" label="Side" options={[{ value: "buy", label: "Buy / Long" }, { value: "sell", label: "Sell / Short" }]} />
            <FormInput name="entry_price" label="Entry price" type="number" min="0.00000001" step="any" required />
            <FormInput name="quantity" label="Quantity" type="number" min="0.00000001" step="any" required />
            <FormInput name="entry_fees" label="Entry fees" type="number" min="0" step="any" defaultValue="0" />
            <FormInput name="entry_at" label="Entry date & time" type="datetime-local" />
            <FormInput name="exchange" label="Exchange" placeholder="NSE, BSE, Binance" />
            <FormSelect name="product" label="Product" options={[{ value: "delivery", label: "Delivery / Spot" }, { value: "intraday", label: "Intraday" }, { value: "swing", label: "Swing" }, { value: "futures", label: "Futures" }, { value: "options", label: "Options" }]} />
            <FormInput name="lot_size" label="Lot size" type="number" min="0.00000001" step="any" defaultValue="1" />
            <FormInput name="contract_multiplier" label="Contract multiplier" type="number" min="0.00000001" step="any" defaultValue="1" />
            <FormInput name="leverage" label="Leverage" type="number" min="0.00000001" step="any" />
            <FormInput name="stop_loss" label="Initial stop loss" type="number" min="0.00000001" step="any" />
            <FormInput name="target_price" label="Target price" type="number" min="0.00000001" step="any" />
            <FormInput name="capital_allocated" label="Capital allocated" type="number" min="0" step="any" />
            <FormInput name="strategy" label="Strategy" placeholder="Breakout, mean reversion…" />
            <FormInput name="broker_name" label="Broker" placeholder="Manual or broker name" />
            <FormInput name="trade_code" label="Trade ID" placeholder="Generated if blank" />
            <div className="sm:col-span-3"><FormTextarea name="notes" label="Trade notes" placeholder="What was the plan?" /></div>
          </div>
          {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy && <LoaderCircle size={16} className="animate-spin" />}Save trade</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ExitDialog({ trade, openQuantity, onSave }: { trade: TradeRecord; openQuantity: number; onSave: (id: string, values: Record<string, string>) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    try {
      await onSave(trade.id, Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)])));
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not record this exit.");
    } finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button variant="outline" size="sm"><ArrowDownLeft size={15} />Exit</Button></DialogTrigger>
    <DialogContent className="max-w-md"><DialogHeader><DialogTitle>Record exit · {trade.symbol}</DialogTitle><DialogDescription>Remaining quantity: {openQuantity}</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="grid gap-4"><FormInput name="quantity" label="Exit quantity" type="number" min="0.00000001" max={String(openQuantity)} step="any" required /><FormInput name="price" label="Exit price" type="number" min="0.00000001" step="any" required /><FormInput name="fees" label="Exit fees" type="number" min="0" step="any" defaultValue="0" /><FormInput name="executed_at" label="Exit date & time" type="datetime-local" /><FormSelect name="exit_reason" label="Exit reason" required={false} options={[{ value: "", label: "Select a reason" }, { value: "target", label: "Target reached" }, { value: "stop_loss", label: "Stop loss" }, { value: "manual", label: "Manual exit" }, { value: "expiry", label: "Expiry / settlement" }]} />{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy && <LoaderCircle size={16} className="animate-spin" />}Save exit</Button></DialogFooter></form>
    </DialogContent></Dialog>;
}

function AddEntryDialog({ trade, onSave }: { trade: TradeRecord; onSave: (id: string, values: Record<string, string>) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await onSave(trade.id, Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)])));
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add this entry fill.");
    } finally {
      setBusy(false);
    }
  }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button variant="ghost" size="icon" aria-label={`Add entry fill to ${trade.symbol}`} title="Add another entry fill"><Plus size={15} /></Button></DialogTrigger>
    <DialogContent className="max-w-md"><DialogHeader><DialogTitle>Add entry · {trade.symbol}</DialogTitle><DialogDescription>This fill is saved separately; previous execution prices and fees are not changed.</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="grid gap-4"><FormInput name="quantity" label="Entry quantity" type="number" min="0.00000001" step="any" required /><FormInput name="price" label="Entry price" type="number" min="0.00000001" step="any" required /><FormInput name="fees" label="Entry fees" type="number" min="0" step="any" defaultValue="0" /><FormInput name="executed_at" label="Entry date & time" type="datetime-local" />{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy && <LoaderCircle size={16} className="animate-spin" />}Save entry fill</Button></DialogFooter></form>
    </DialogContent></Dialog>;
}

function ExecutionHistoryDialog({ trade }: { trade: TradeRecord }) {
  const executions = [...trade.trade_executions].sort((a, b) => {
    const difference = new Date(a.executed_at).getTime() - new Date(b.executed_at).getTime();
    return difference || (a.kind === "entry" ? -1 : 1);
  });
  return <Dialog><DialogTrigger asChild><Button variant="ghost" size="icon" aria-label={`View execution history for ${trade.symbol}`} title="View execution history"><History size={15} /></Button></DialogTrigger>
    <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Execution history · {trade.symbol}</DialogTitle><DialogDescription>{trade.trade_code} · {executions.length} recorded fills</DialogDescription></DialogHeader>
      {executions.length ? <div className="grid gap-0 border-y border-border">{executions.map((execution) => <div key={execution.id} className="data-row flex flex-wrap items-center justify-between gap-3 py-3"><div className="flex items-center gap-3"><Badge variant="outline" className={execution.kind === "entry" ? "text-primary" : "text-accent"}>{execution.kind === "entry" ? "Entry" : "Exit"}</Badge><div><p className="text-sm font-medium">{formatQuantity(execution.quantity)} × {formatCurrency(execution.price)}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(execution.executed_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}{execution.exit_reason ? ` · ${execution.exit_reason.replaceAll("_", " ")}` : ""}</p></div></div><p className="text-xs text-muted-foreground">Fees {formatCurrency(execution.fees)}</p></div>)}</div> : <p className="py-8 text-sm text-muted-foreground">No executions recorded.</p>}
    </DialogContent></Dialog>;
}

function EditTradeDialog({ trade, onSave }: { trade: TradeRecord; onSave: (id: string, values: Record<string, string>) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await onSave(trade.id, Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)])));
      setOpen(false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update trade."); }
    finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button variant="ghost" size="sm" aria-label={`Edit ${trade.symbol}`} title="Edit trade notes and risk levels"><SlidersHorizontal size={15} /></Button></DialogTrigger>
    <DialogContent className="max-w-md"><DialogHeader><DialogTitle>Edit {trade.symbol}</DialogTitle><DialogDescription>Update the plan and supporting notes. Original executions remain unchanged.</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="grid gap-4"><FormInput name="stop_loss" label="Stop loss" type="number" min="0.00000001" step="any" defaultValue={trade.stop_loss ?? ""} /><FormInput name="target_price" label="Target price" type="number" min="0.00000001" step="any" defaultValue={trade.target_price ?? ""} /><FormInput name="strategy" label="Strategy" defaultValue={trade.strategy ?? ""} /><FormInput name="broker_name" label="Broker" defaultValue={trade.broker_name ?? ""} /><FormTextarea name="notes" label="Notes" placeholder="Trade plan and context" />{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>Save changes</Button></DialogFooter></form>
    </DialogContent></Dialog>;
}

function Metric({ label, value, icon: Icon, tone = "neutral", note }: { label: string; value: string; icon: typeof Activity; tone?: "positive" | "negative" | "neutral"; note?: string }) {
  const toneClass = tone === "positive" ? "text-positive" : tone === "negative" ? "text-negative" : "text-muted-foreground";
  return <div className="metric-rule min-w-0 py-4"><div className="flex items-center justify-between gap-2"><span className="text-xs text-muted-foreground sm:text-sm">{label}</span><Icon size={16} className={toneClass} /></div><p className={`mono-value mt-3 text-xl font-medium sm:text-2xl ${toneClass}`}>{value}</p>{note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}</div>;
}

function OverviewScreen({ summary, trades, onNavigate, onAddTrade }: { summary: ReturnType<typeof summarizeTrades>; trades: TradeRecord[]; onNavigate: (screen: Screen) => void; onAddTrade: () => void }) {
  const recent = trades.slice(0, 6);
  const today = new Date().toISOString().slice(0, 10);
  const todayPnl = summary.dailyPnl.find((item) => item.date === today)?.pnl ?? 0;
  const hasHistory = summary.dailyPnl.length > 0;
  return <div className="grid gap-8 animate-in fade-in duration-300">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">YOUR PERFORMANCE, AT A GLANCE</p><h2 className="mt-2 text-2xl font-semibold sm:text-3xl">Good to see you back.</h2><p className="mt-2 text-sm text-muted-foreground">A precise view of your recorded positions and decisions.</p></div><Button variant="outline" onClick={() => onNavigate("analytics")}><BarChart3 size={16} />View analytics<ArrowRight size={15} /></Button></div>
    <div className="grid grid-cols-2 gap-x-5 sm:grid-cols-3 sm:gap-x-8 xl:grid-cols-6">
      <Metric label="Realized P&L" value={formatCurrency(summary.realizedPnl)} icon={summary.realizedPnl >= 0 ? TrendingUp : TrendingDown} tone={summary.realizedPnl > 0 ? "positive" : summary.realizedPnl < 0 ? "negative" : "neutral"} note="Closed executions only" />
      <Metric label="Today's P&L" value={hasHistory ? formatCurrency(todayPnl) : "—"} icon={CalendarDays} tone={todayPnl > 0 ? "positive" : todayPnl < 0 ? "negative" : "neutral"} note={hasHistory ? today : "No priced exits yet"} />
      <Metric label="Win rate" value={summary.closedCount ? `${summary.winRate.toFixed(1)}%` : "—"} icon={Target} note={`${summary.closedCount} closed trades`} />
      <Metric label="Profit factor" value={summary.profitFactor == null ? "—" : summary.profitFactor.toFixed(2)} icon={Activity} note="Gross wins ÷ gross losses" />
      <Metric label="Open trades" value={String(summary.openCount)} icon={ArrowUpRight} note="Not marked to market" />
      <Metric label="Max drawdown" value={hasHistory ? formatCurrency(summary.maxDrawdown) : "—"} icon={TrendingDown} note="From recorded exits" />
    </div>

    <div className="grid gap-7 xl:grid-cols-[1.6fr_1fr]">
      <section className="min-w-0 border-t border-border pt-5"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">Realized equity curve</h3><p className="mt-1 text-xs text-muted-foreground">Cumulative recorded P&L · open positions excluded</p></div><Badge variant="outline">{summary.dailyPnl.length} active days</Badge></div>
        {summary.equityCurve.length ? <div className="mt-6 h-[230px] w-full sm:h-[280px]"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={summary.equityCurve} margin={{ left: 4, right: 14, top: 10, bottom: 0 }}><CartesianGrid stroke="var(--color-border)" vertical={false} /><XAxis dataKey="date" tickFormatter={(value: string) => value.slice(5)} tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={26} /><YAxis tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} width={54} tickFormatter={(value: number) => compactCurrency(value)} /><Tooltip content={<ChartTooltip />} /><Line type="monotone" dataKey="equity" stroke="var(--color-primary)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} /></ComposedChart></ResponsiveContainer></div> : <ChartEmpty onAddTrade={onAddTrade} />}
      </section>
      <section className="min-w-0 border-t border-border pt-5"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">Daily realized P&L</h3><p className="mt-1 text-xs text-muted-foreground">By execution date · no live prices</p></div><Activity size={17} className="text-muted-foreground" /></div>
        {summary.dailyPnl.length ? <div className="mt-6 h-[230px] w-full sm:h-[280px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={summary.dailyPnl.slice(-12)} margin={{ left: 4, right: 4, top: 10, bottom: 0 }}><CartesianGrid stroke="var(--color-border)" vertical={false} /><XAxis dataKey="date" tickFormatter={(value: string) => value.slice(5)} tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} /><YAxis tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} width={54} tickFormatter={(value: number) => compactCurrency(value)} /><Tooltip content={<ChartTooltip />} /><Bar dataKey="pnl" radius={[3, 3, 0, 0]}>{summary.dailyPnl.slice(-12).map((point) => <Cell key={point.date} fill={point.pnl >= 0 ? "var(--color-positive)" : "var(--color-negative)"} />)}</Bar></BarChart></ResponsiveContainer></div> : <ChartEmpty onAddTrade={onAddTrade} />}
      </section>
    </div>

    <section className="border-t border-border pt-5"><div className="mb-4 flex items-center justify-between gap-3"><div><h3 className="font-semibold">Recent trades</h3><p className="mt-1 text-xs text-muted-foreground">Most recently opened positions</p></div><Button variant="ghost" size="sm" onClick={() => onNavigate("trades")}>Full trade book<ArrowRight size={15} /></Button></div>
      {recent.length ? <TradeTable trades={recent} compact /> : <EmptyState icon={BookOpen} title="Your trade book starts here" description="Record your first position to see realized results and review your process." action={<Button onClick={onAddTrade}><Plus size={16} />Record a trade</Button>} />}
    </section>
  </div>;
}

function ChartEmpty({ onAddTrade }: { onAddTrade: () => void }) {
  return <div className="mt-6 flex h-[230px] flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border text-center sm:h-[280px]"><div className="flex size-10 items-center justify-center rounded-md bg-secondary text-muted-foreground"><BarChart3 size={19} /></div><div><p className="text-sm font-medium">No realized history yet</p><p className="mt-1 text-xs text-muted-foreground">Charts fill in when exits are recorded.</p></div><Button variant="outline" size="sm" onClick={onAddTrade}><Plus size={14} />Add trade</Button></div>;
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { value?: number; name?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-lg"><p className="text-muted-foreground">{label}</p><p className="mono-value mt-1 font-medium">{formatCurrency(Number(payload[0]?.value ?? 0))}</p></div>;
}

function compactCurrency(value: number) {
  if (Math.abs(value) >= 1000000) return `${(value / 1000000).toFixed(1)}m`;
  if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return value.toFixed(0);
}

function EmptyState({ icon: Icon, title, description, action }: { icon: typeof Activity; title: string; description: string; action?: ReactNode }) {
  return <div className="flex flex-col items-center justify-center gap-3 border-y border-border py-16 text-center"><div className="flex size-12 items-center justify-center rounded-md bg-secondary text-muted-foreground"><Icon size={21} /></div><h3 className="font-medium">{title}</h3><p className="max-w-sm text-sm text-muted-foreground">{description}</p>{action}</div>;
}

function TradeTable({ trades, compact = false, onEntry, onExit, onDelete, onEdit }: { trades: TradeRecord[]; compact?: boolean; onEntry?: (id: string, values: Record<string, string>) => Promise<void>; onExit?: (id: string, values: Record<string, string>) => Promise<void>; onDelete?: (id: string) => Promise<void>; onEdit?: (id: string, values: Record<string, string>) => Promise<void> }) {
  if (!trades.length) return <EmptyState icon={Search} title="No matching trades" description="Try changing your filters, or record a new trade." />;
  return <div className="overflow-x-auto border-y border-border"><table className="w-full min-w-[900px] border-collapse text-left text-sm"><thead><tr className="text-xs text-muted-foreground">{["Instrument", "Side", "Entry", "Open qty", "Avg. entry", "Realized P&L", "Status", ...(!compact ? ["Actions"] : [])].map((header) => <th key={header} className="px-3 py-3 font-medium first:pl-0">{header}</th>)}</tr></thead><tbody>{trades.map((trade) => {
    const result = calculateTrade(trade);
    return <tr key={trade.id} className="data-row align-middle"><td className="px-3 py-3 first:pl-0"><p className="font-medium">{trade.symbol}</p><p className="mt-1 text-xs text-muted-foreground">{segmentLabel(trade.segment)}{trade.exchange ? ` · ${trade.exchange}` : ""}</p></td><td className="px-3 py-3"><span className={`inline-flex items-center gap-1 text-xs font-medium ${trade.side === "buy" ? "text-positive" : "text-negative"}`}>{trade.side === "buy" ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}{trade.side === "buy" ? "Long" : "Short"}</span></td><td className="px-3 py-3"><p className="text-xs">{new Date(trade.entry_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" })}</p><p className="mt-1 text-[11px] text-muted-foreground">{trade.trade_code}</p></td><td className="mono-value px-3 py-3">{formatQuantity(result.openQuantity)}</td><td className="mono-value px-3 py-3">{result.averageEntry == null ? "—" : formatCurrency(result.averageEntry)}</td><td className={`mono-value px-3 py-3 font-medium ${result.realizedPnl > 0 ? "text-positive" : result.realizedPnl < 0 ? "text-negative" : "text-muted-foreground"}`}>{result.realizedPnl === 0 ? "—" : formatCurrency(result.realizedPnl)}</td><td className="px-3 py-3"><StatusBadge status={trade.status} /></td>{!compact && <td className="px-3 py-3"><div className="flex items-center gap-1">{trade.status !== "closed" && onEntry && <AddEntryDialog trade={trade} onSave={onEntry} />}{trade.status !== "closed" && onExit && <ExitDialog trade={trade} openQuantity={result.openQuantity} onSave={onExit} />}<ExecutionHistoryDialog trade={trade} />{onEdit && <EditTradeDialog trade={trade} onSave={onEdit} />}{onDelete && <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" aria-label={`Delete ${trade.symbol}`} title="Delete trade" onClick={() => void onDelete(trade.id)}><Trash2 size={15} /></Button>}</div></td>}</tr>;
  })}</tbody></table></div>;
}

function formatQuantity(value: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 6 }).format(value);
}

function StatusBadge({ status }: { status: TradeRecord["status"] }) {
  const label = status === "partially_closed" ? "Partial" : status === "open" ? "Open" : "Closed";
  return <Badge variant="outline" className={status === "closed" ? "border-border text-muted-foreground" : status === "partially_closed" ? "border-accent/40 text-accent" : "border-primary/40 text-primary"}>{label}</Badge>;
}

function TradesScreen({ trades, search, setSearch, segmentFilter, setSegmentFilter, statusFilter, setStatusFilter, onEntry, onExit, onDelete, onEdit, onExportCSV, onExportExcel, onPrint }: {
  trades: TradeRecord[]; search: string; setSearch: (value: string) => void; segmentFilter: string; setSegmentFilter: (value: string) => void; statusFilter: string; setStatusFilter: (value: string) => void;
  onEntry: (id: string, values: Record<string, string>) => Promise<void>; onExit: (id: string, values: Record<string, string>) => Promise<void>; onDelete: (id: string) => Promise<void>; onEdit: (id: string, values: Record<string, string>) => Promise<void>; onExportCSV: () => void; onExportExcel: () => void; onPrint: () => void;
}) {
  return <div className="grid gap-6"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">EXECUTIONS & POSITIONS</p><h2 className="mt-2 text-2xl font-semibold">Trade book</h2><p className="mt-1 text-sm text-muted-foreground">Every entry and exit, kept in chronological order.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={onExportCSV}><Download size={15} />CSV</Button><Button variant="outline" size="sm" onClick={onExportExcel}><FileSpreadsheet size={15} />Excel</Button><Button variant="outline" size="sm" onClick={onPrint}><Printer size={15} />PDF statement</Button></div></div>
    <div className="flex flex-wrap items-center gap-2"><label className="relative min-w-[210px] flex-1 sm:max-w-sm"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search symbol, ID, strategy…" className="pl-9" /></label><FilterSelect value={segmentFilter} onChange={setSegmentFilter} options={[{ value: "all", label: "All segments" }, ...SEGMENTS]} /><FilterSelect value={statusFilter} onChange={setStatusFilter} options={[{ value: "all", label: "All status" }, { value: "open", label: "Open" }, { value: "partially_closed", label: "Partial" }, { value: "closed", label: "Closed" }]} /></div>
    <p className="text-xs text-muted-foreground">{trades.length} {trades.length === 1 ? "trade" : "trades"}</p>
    <TradeTable trades={trades} onEntry={onEntry} onExit={onExit} onDelete={onDelete} onEdit={onEdit} />
    <div className="flex items-center gap-2 text-xs text-muted-foreground"><CircleHelp size={14} />Unrealized P&L is not estimated because no market prices are connected.</div>
  </div>;
}

function FilterSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  return <div className="relative"><select value={value} onChange={(event) => onChange(event.target.value)} className="h-9 appearance-none rounded-md border border-input bg-background py-1 pl-3 pr-8 text-xs text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select><ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" /></div>;
}

function JournalScreen({ journals, trades, onCreate, onDelete }: { journals: JournalRecord[]; trades: TradeRecord[]; onCreate: (values: Record<string, string>) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await onCreate(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)])));
      setOpen(false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save this entry."); }
    finally { setBusy(false); }
  }
  const tradeName = (tradeId: string | null | undefined) => trades.find((trade) => trade.id === tradeId)?.symbol ?? "General reflection";
  return <div className="grid gap-6"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">REVIEW THE DECISION, NOT JUST THE RESULT</p><h2 className="mt-2 text-2xl font-semibold">Trading journal</h2><p className="mt-1 text-sm text-muted-foreground">Capture the setup, your state of mind, and the lesson to carry forward.</p></div>
    <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button><Plus size={16} />New journal entry</Button></DialogTrigger><DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Journal entry</DialogTitle><DialogDescription>Entries are private and can be linked to one of your trades.</DialogDescription></DialogHeader><form onSubmit={submit} className="grid gap-4"><FormSelect name="trade_id" label="Related trade" required={false} options={[{ value: "", label: "General reflection" }, ...trades.map((trade) => ({ value: trade.id, label: `${trade.symbol} · ${trade.trade_code}` }))]} /><div className="grid gap-4 sm:grid-cols-2"><FormInput name="timeframe" label="Timeframe" placeholder="5 min, daily, swing…" /><FormSelect name="setup_quality" label="Setup quality" required={false} options={[{ value: "", label: "Not rated" }, ...[1, 2, 3, 4, 5].map((rating) => ({ value: String(rating), label: `${rating} / 5` }))]} /><FormInput name="emotional_state" label="Emotional state" placeholder="Calm, rushed, hesitant…" /><FormInput name="tags" label="Tags" placeholder="Comma-separated" /></div><FormTextarea name="entry_reasoning" label="Entry reasoning" placeholder="What did you see? What was the plan?" /><FormTextarea name="market_conditions" label="Market conditions" placeholder="Trend, volatility, news, liquidity…" /><FormTextarea name="strategy_note" label="Strategy notes" placeholder="How did the setup match your rules?" /><FormTextarea name="lessons" label="Lessons learned" placeholder="One thing to repeat or improve next time…" />{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Save entry</Button></DialogFooter></form></DialogContent></Dialog>
  </div>
    {journals.length ? <div className="grid gap-4">{journals.map((journal) => <article key={journal.id} className="border-t border-border py-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{tradeName(journal.trade_id)}</h3>{journal.setup_quality != null && <Badge variant="outline">Setup {journal.setup_quality}/5</Badge>}</div><p className="mt-1 text-xs text-muted-foreground">{new Date(journal.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}{journal.timeframe ? ` · ${journal.timeframe}` : ""}{journal.emotional_state ? ` · ${journal.emotional_state}` : ""}</p></div><Button variant="ghost" size="icon" aria-label="Delete journal entry" title="Delete entry" className="text-muted-foreground hover:text-destructive" onClick={() => void onDelete(journal.id)}><Trash2 size={15} /></Button></div><div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">{journal.entry_reasoning && <JournalText label="Entry reasoning" value={journal.entry_reasoning} />}{journal.market_conditions && <JournalText label="Market conditions" value={journal.market_conditions} />}{journal.strategy_note && <JournalText label="Strategy" value={journal.strategy_note} />}{journal.lessons && <JournalText label="Lesson" value={journal.lessons} />}</div>{journal.tags && <p className="mt-4 text-xs text-muted-foreground">{journal.tags.split(",").map((tag) => `#${tag.trim()}`).join("  ")}</p>}</article>)}</div> : <EmptyState icon={BookOpen} title="No journal entries yet" description="Build your trading process by recording why you entered and what you learned." action={<Button onClick={() => setOpen(true)}><Plus size={16} />Write an entry</Button>} />}
  </div>;
}

function JournalText({ label, value }: { label: string; value: string }) {
  return <div><p className="eyebrow">{label}</p><p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{value}</p></div>;
}

function AnalyticsScreen({ summary, trades }: { summary: ReturnType<typeof summarizeTrades>; trades: TradeRecord[] }) {
  const segmentRows = SEGMENTS.map(({ value, label }) => ({ label, pnl: trades.filter((trade) => trade.segment === value).reduce((sum, trade) => sum + calculateTrade(trade).realizedPnl, 0) })).filter((row) => row.pnl !== 0);
  const closed = trades.filter((trade) => trade.status === "closed").map((trade) => ({ trade, pnl: calculateTrade(trade).realizedPnl }));
  const best = closed.reduce<{ symbol: string; pnl: number } | null>((current, row) => current == null || row.pnl > current.pnl ? { symbol: row.trade.symbol, pnl: row.pnl } : current, null);
  const worst = closed.reduce<{ symbol: string; pnl: number } | null>((current, row) => current == null || row.pnl < current.pnl ? { symbol: row.trade.symbol, pnl: row.pnl } : current, null);
  const strategyCounts = new Map<string, number>();
  for (const trade of trades) strategyCounts.set(trade.strategy || "Unassigned", (strategyCounts.get(trade.strategy || "Unassigned") ?? 0) + 1);
  return <div className="grid gap-7"><div><p className="eyebrow">REALIZED PERFORMANCE · ALL TIME</p><h2 className="mt-2 text-2xl font-semibold">Analytics</h2><p className="mt-1 text-sm text-muted-foreground">Calculated from recorded executions; open trades are not marked to market.</p></div>
    <div className="grid grid-cols-2 gap-x-8 sm:grid-cols-3 xl:grid-cols-6"><Metric label="Net realized" value={formatCurrency(summary.realizedPnl)} icon={Activity} tone={summary.realizedPnl > 0 ? "positive" : summary.realizedPnl < 0 ? "negative" : "neutral"} /><Metric label="Gross profit" value={formatCurrency(summary.grossProfit)} icon={TrendingUp} tone="positive" /><Metric label="Gross loss" value={formatCurrency(summary.grossLoss)} icon={TrendingDown} tone={summary.grossLoss < 0 ? "negative" : "neutral"} /><Metric label="Expectancy" value={summary.closedCount ? formatCurrency(summary.expectancy) : "—"} icon={Target} tone={summary.expectancy > 0 ? "positive" : summary.expectancy < 0 ? "negative" : "neutral"} /><Metric label="Average winner" value={summary.closedCount ? formatCurrency(summary.averageWin) : "—"} icon={ArrowUpRight} tone="positive" /><Metric label="Average loser" value={summary.closedCount ? formatCurrency(summary.averageLoss) : "—"} icon={ArrowDownRight} tone={summary.averageLoss < 0 ? "negative" : "neutral"} /></div>
    <div className="grid gap-8 xl:grid-cols-2"><section className="border-t border-border pt-5"><h3 className="font-semibold">Performance by segment</h3><p className="mt-1 text-xs text-muted-foreground">Realized P&L across completed exits</p>{segmentRows.length ? <div className="mt-5 h-[250px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={segmentRows} layout="vertical" margin={{ left: 20, right: 24, top: 4, bottom: 4 }}><CartesianGrid stroke="var(--color-border)" horizontal={false} /><XAxis type="number" tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={compactCurrency} /><YAxis type="category" dataKey="label" width={112} tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} /><Tooltip content={<ChartTooltip />} /><Bar dataKey="pnl" radius={[0, 3, 3, 0]}>{segmentRows.map((row) => <Cell key={row.label} fill={row.pnl >= 0 ? "var(--color-positive)" : "var(--color-negative)"} />)}</Bar></BarChart></ResponsiveContainer></div> : <p className="py-14 text-center text-sm text-muted-foreground">Segment results appear when trades are closed.</p>}</section>
      <section className="border-t border-border pt-5"><h3 className="font-semibold">Strategy review</h3><p className="mt-1 text-xs text-muted-foreground">Recorded trades by strategy</p>{strategyCounts.size ? <div className="mt-5 grid gap-0">{[...strategyCounts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => <div key={name} className="data-row flex items-center justify-between py-3"><span className="text-sm">{name}</span><span className="mono-value text-xs text-muted-foreground">{count} {count === 1 ? "trade" : "trades"}</span></div>)}</div> : <p className="py-14 text-center text-sm text-muted-foreground">Add a strategy name to your trades to review it here.</p>}</section></div>
    <section className="border-t border-border pt-5"><h3 className="font-semibold">Trade extremes</h3><p className="mt-1 text-xs text-muted-foreground">Closed-trade results only</p><div className="mt-4 grid gap-x-10 sm:grid-cols-2">{best ? <Metric label="Largest winner" value={formatCurrency(best.pnl)} icon={TrendingUp} tone="positive" note={best.symbol} /> : <Metric label="Largest winner" value="—" icon={TrendingUp} note="No closed trades" />}{worst ? <Metric label="Largest loss" value={formatCurrency(worst.pnl)} icon={TrendingDown} tone="negative" note={worst.symbol} /> : <Metric label="Largest loss" value="—" icon={TrendingDown} note="No closed trades" />}</div></section>
  </div>;
}

function RiskScreen({ trades, settings, onOpenCalculators }: { trades: TradeRecord[]; settings: { startingCapital: string; maxRiskPercent: string; maxDailyLoss: string }; onOpenCalculators: () => void }) {
  const [capital, setCapital] = useState(settings.startingCapital);
  const [riskPercent, setRiskPercent] = useState(settings.maxRiskPercent || "1");
  const [entry, setEntry] = useState("");
  const [stop, setStop] = useState("");
  const [multiplier, setMultiplier] = useState("1");
  const [lotSize, setLotSize] = useState("1");
  const calc = useMemo(() => {
    if (!capital || !riskPercent || !entry || !stop || !multiplier || !lotSize) return null;
    try { return calculatePositionSize(Number(capital), Number(riskPercent), Number(entry), Number(stop), Number(multiplier), Number(lotSize)); }
    catch (error) { return { error: error instanceof Error ? error.message : "Check the values and try again." }; }
  }, [capital, riskPercent, entry, stop, multiplier, lotSize]);
  const openRisk = trades.filter((trade) => trade.status !== "closed" && trade.stop_loss != null).reduce((sum, trade) => {
    const result = calculateTrade(trade);
    if (result.averageEntry == null || trade.stop_loss == null) return sum;
    return sum + Math.abs(result.averageEntry - trade.stop_loss) * result.openQuantity * trade.contract_multiplier;
  }, 0);
  const accountCapital = Number(settings.startingCapital || 0);
  const riskPct = accountCapital > 0 ? (openRisk / accountCapital) * 100 : null;
  return <div className="grid gap-7"><div><p className="eyebrow">DEFINE THE DOWNSIDE FIRST</p><h2 className="mt-2 text-2xl font-semibold">Risk & tools</h2><p className="mt-1 text-sm text-muted-foreground">Position sizing uses your stop distance and contract settings. Leverage does not lower price risk.</p></div>
    <div className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]"><section className="border-t border-border pt-5"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">Position size</h3><p className="mt-1 text-xs text-muted-foreground">Risk amount ÷ risk per unit, rounded down to a valid lot</p></div><ShieldCheck size={18} className="text-primary" /></div><div className="mt-5 grid gap-4 sm:grid-cols-2"><Field label="Trading capital"><Input type="number" min="0" step="any" value={capital} onChange={(event) => setCapital(event.target.value)} /></Field><Field label="Risk per trade (%)"><Input type="number" min="0" step="any" value={riskPercent} onChange={(event) => setRiskPercent(event.target.value)} /></Field><Field label="Entry price"><Input type="number" min="0" step="any" value={entry} onChange={(event) => setEntry(event.target.value)} /></Field><Field label="Stop-loss price"><Input type="number" min="0" step="any" value={stop} onChange={(event) => setStop(event.target.value)} /></Field><Field label="Contract multiplier"><Input type="number" min="0" step="any" value={multiplier} onChange={(event) => setMultiplier(event.target.value)} /></Field><Field label="Lot size"><Input type="number" min="0" step="any" value={lotSize} onChange={(event) => setLotSize(event.target.value)} /></Field></div>{calc && "error" in calc ? <p role="alert" className="mt-4 text-sm text-destructive">{calc.error}</p> : calc ? <div className="mt-6 grid grid-cols-2 gap-x-8 border-t border-border pt-4 sm:grid-cols-3"><Metric label="Risk amount" value={formatCurrency(calc.riskAmount)} icon={ShieldCheck} /><Metric label="Risk / unit" value={formatCurrency(calc.riskPerUnit)} icon={ArrowDownRight} /><Metric label="Suggested quantity" value={formatQuantity(calc.quantity)} icon={Target} tone={calc.quantity ? "positive" : "negative"} note={`${formatQuantity(calc.lots)} lots · floored`} /></div> : <p className="mt-5 rounded-md border border-dashed border-border p-5 text-sm text-muted-foreground">Enter entry and stop prices to calculate a position size.</p>}</section>
      <section className="border-t border-border pt-5"><h3 className="font-semibold">Open risk exposure</h3><p className="mt-1 text-xs text-muted-foreground">From open trades with a recorded stop loss</p><div className="mt-6"><Metric label="Risk at stop levels" value={formatCurrency(openRisk)} icon={Activity} tone={openRisk ? "negative" : "neutral"} note={riskPct == null ? "Set capital in Settings to see portfolio risk %" : `${riskPct.toFixed(2)}% of starting capital`} /></div><div className="mt-5 border-t border-border pt-5"><p className="eyebrow">FORMULA</p><p className="mono-value mt-3 break-words text-xs leading-6 text-muted-foreground">Risk = capital × risk %<br />Risk / unit = |entry − stop| × multiplier<br />Quantity = floor to lot size</p></div><div className="mt-5 flex items-start gap-2 rounded-md border border-accent/30 bg-accent/5 p-3 text-xs leading-5 text-muted-foreground"><CircleHelp size={15} className="mt-0.5 shrink-0 text-accent" />A planned stop does not guarantee the exit price. Fees, gaps, and slippage may increase losses.</div></section></div>
    <section className="border-t border-border pt-5"><div className="flex items-center gap-2"><h3 className="font-semibold">Advanced calculators</h3><Button variant="ghost" size="sm" onClick={onOpenCalculators}>Open calculator set<ArrowRight size={15} /></Button></div><p className="mt-2 max-w-xl text-sm text-muted-foreground">Risk-to-reward, break-even, leverage, compounding, options payoff, futures P&L, liquidation estimates, and drawdown.</p></section>
  </div>;
}

function CalculatorsScreen({ trades, settings }: { trades: TradeRecord[]; settings: { startingCapital: string; maxRiskPercent: string } }) {
  const openRisk = trades.filter((trade) => trade.status !== "closed" && trade.stop_loss != null).reduce((sum, trade) => {
    const result = calculateTrade(trade);
    if (result.averageEntry == null || trade.stop_loss == null) return sum;
    return sum + Math.abs(result.averageEntry - trade.stop_loss) * result.openQuantity * trade.contract_multiplier;
  }, 0);
  return <div className="grid gap-6"><div><p className="eyebrow">PLAN THE NUMBERS BEFORE THE TRADE</p><h2 className="mt-2 text-2xl font-semibold">Trading calculators</h2><p className="mt-1 text-sm text-muted-foreground">Calculations update as you change inputs. Estimates are not broker or exchange guarantees.</p></div><TradingCalculators defaults={{ capital: settings.startingCapital, risk_percent: settings.maxRiskPercent, open_risk: String(openRisk) }} /></div>;
}

function SettingsScreen({ settings, setSettings, onSave, busy }: { settings: { startingCapital: string; maxRiskPercent: string; maxDailyLoss: string }; setSettings: (settings: { startingCapital: string; maxRiskPercent: string; maxDailyLoss: string }) => void; onSave: (event: FormEvent<HTMLFormElement>) => void; busy: boolean }) {
  return <div className="grid max-w-2xl gap-7"><div><p className="eyebrow">ACCOUNT PREFERENCES</p><h2 className="mt-2 text-2xl font-semibold">Settings</h2><p className="mt-1 text-sm text-muted-foreground">Set the limits used by your risk tools.</p></div><form onSubmit={onSave} className="grid gap-5 border-t border-border pt-5"><Field label="Starting capital" hint="Used for portfolio risk calculations."><Input type="number" min="0" step="any" value={settings.startingCapital} onChange={(event) => setSettings({ ...settings, startingCapital: event.target.value })} placeholder="0" /></Field><Field label="Default risk per trade (%)" hint="Your preferred amount at risk for one trade."><Input type="number" min="0.01" max="100" step="any" value={settings.maxRiskPercent} onChange={(event) => setSettings({ ...settings, maxRiskPercent: event.target.value })} /></Field><Field label="Maximum daily loss" hint="A personal limit for the risk dashboard; no trades are blocked automatically."><Input type="number" min="0" step="any" value={settings.maxDailyLoss} onChange={(event) => setSettings({ ...settings, maxDailyLoss: event.target.value })} placeholder="Optional" /></Field><div className="rounded-md border border-border p-4"><p className="font-medium">Market data & broker access</p><p className="mt-1 text-sm text-muted-foreground">No broker accounts or live market data are connected. The book currently uses manual entries only.</p></div><div><Button type="submit" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Save preferences</Button></div></form></div>;
}