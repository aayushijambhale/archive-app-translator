import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Activity, ArrowRight, LoaderCircle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password | Trading Book Pro" },
      { name: "description", content: "Choose a new password for your Trading Book Pro account." },
      { property: "og:title", content: "Set a new password | Trading Book Pro" },
      { property: "og:description", content: "Restore access to your private trading journal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [validLink, setValidLink] = useState<boolean | null>(null);

  useEffect(() => {
    const onHashChange = () => {
      const type = new URLSearchParams(window.location.hash.slice(1)).get("type");
      setValidLink(type === "recovery");
    };
    onHashChange();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setValidLink(true);
    });
    window.addEventListener("hashchange", onHashChange);
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      toast.error("The passwords do not match.");
      return;
    }
    if (password.length < 8) {
      toast.error("Choose a password with at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Your password has been updated.");
      await navigate({ to: "/" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We could not update your password.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-shell"><section className="auth-copy"><div className="flex items-center gap-3"><div className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground"><Activity size={20} /></div><div><p className="font-semibold">Trading Book</p><p className="text-[10px] uppercase text-muted-foreground">Pro workspace</p></div></div><div className="auth-intro"><p className="eyebrow">SECURE ACCOUNT RECOVERY</p><h1>Back to your book.<br /><span>On your terms.</span></h1><p className="max-w-lg text-muted-foreground">Set a new password to return to your private trading workspace.</p></div></section><section className="auth-form-wrap"><div className="auth-form panel-surface"><div className="mb-7"><p className="eyebrow">ACCOUNT RECOVERY</p><h2 className="mt-2 text-2xl font-semibold">Set a new password</h2><p className="mt-2 text-sm text-muted-foreground">Choose a strong password you have not used before.</p></div>{validLink === false ? <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">This recovery link is missing or expired. Request a new link from the sign-in screen.</p> : validLink === null ? <p role="status" className="text-sm text-muted-foreground">Checking your recovery link…</p> : <form onSubmit={submit} className="grid gap-4"><label className="grid gap-1.5 text-sm"><span className="font-medium">New password</span><Input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" /></label><label className="grid gap-1.5 text-sm"><span className="font-medium">Confirm new password</span><Input type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="Repeat your new password" /></label><Button type="submit" className="h-11" disabled={busy || validLink !== true}>{busy ? <LoaderCircle size={16} className="animate-spin" /> : null}Update password{!busy && <ArrowRight size={16} />}</Button></form>}<p className="mt-6 flex items-center justify-center gap-2 text-xs text-muted-foreground"><ShieldCheck size={14} />Your password is handled securely</p></div></section></main>;
}