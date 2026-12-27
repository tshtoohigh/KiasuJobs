import { useState } from "react";
import { Button, ErrorNotice, Field } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/stores/useAuth";

export function ResetPassword() {
  const session = useAuth((state) => state.session);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    if (password.length < 10 || password !== confirm) {
      setError("Use at least 10 characters and ensure both passwords match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      await supabase.auth.signOut();
      window.location.replace("/");
    } catch {
      setError("Could not reset your password. Request a new link and try again.");
    } finally { setBusy(false); }
  };
  return <div className="mx-auto my-8 flex w-full max-w-xl flex-col gap-3 rounded-2xl border border-border bg-card p-6 sm:p-9">
    <h1 className="text-2xl font-bold">Reset password</h1>
    {!session ? <p className="text-muted">This link is invalid or expired. Request a new link from sign in.</p> : <>
      {error ? <ErrorNotice message={error} /> : null}
      <Field label="New password" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
      <Field label="Confirm password" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} />
      <Button loading={busy} onClick={() => void submit()}>Set new password</Button>
    </>}
    <a className="mt-3 text-accent" href="/">Back to sign in</a>
  </div>;
}
