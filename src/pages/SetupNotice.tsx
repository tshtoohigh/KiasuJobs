/**
 * Shown when `src/lib/supabase.ts` still has the placeholder credentials.
 * Without this the app would just throw a network error on every screen, which
 * is a much worse first-run experience than being told what to do.
 */
export function SetupNotice() {
  if (import.meta.env.PROD) return <div className="p-6 text-center"><h1 className="text-xl font-bold">KiasuJobs is temporarily unavailable</h1><p className="mt-2 text-muted">Please try again later.</p></div>;
  return (
    <div className="mx-auto flex h-full max-w-lg flex-col justify-center gap-5 p-6">
      <div>
        <h1 className="text-2xl font-extrabold text-accent">KiasuJobs</h1>
        <p className="mt-1 text-muted">
          Connect a development database to enable live accounts.
        </p>
      </div>

      <div className="rounded-2xl border border-amber/40 bg-amber-dim p-5">
        <p className="font-semibold text-amber">
          Supabase isn't connected yet.
        </p>
        <p className="mt-1 text-sm leading-relaxed text-white/80">
          The app needs a database before it can show any jobs.
        </p>
      </div>

      <ol className="flex flex-col gap-4 text-sm leading-relaxed text-muted">
        <Step n={1}>
          Create a free project at{" "}
          <a
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-accent underline"
          >
            supabase.com/dashboard
          </a>
        </Step>
        <Step n={2}>
          In your project, open <Code>SQL Editor</Code> and run the contents of{" "}
          <Code>supabase/schema.sql</Code>, then the v2–v9 upgrades in <Code>supabase/DEPLOY.md</Code>. Only seed a disposable development database.
        </Step>
        <Step n={3}>
          Go to <Code>Settings → API</Code> and copy your{" "}
          <Code>Project URL</Code> and <Code>publishable or anon public</Code> key.
        </Step>
        <Step n={4}>
          Copy <Code>.env.example</Code> to <Code>.env.local</Code> and set the two VITE variables.
        </Step>
        <Step n={5}>Restart Vite. Follow supabase/DEPLOY.md to apply all upgrades.</Step>
      </ol>

      <p className="text-xs leading-relaxed text-muted-dark">
        The anon key is meant to live in client code — every table is protected
        by Row Level Security. Never paste the <Code>service_role</Code> key
        here.
      </p>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-dim text-xs font-bold text-accent">
        {n}
      </span>
      <span>{children}</span>
    </li>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[12px] text-white">
      {children}
    </code>
  );
}
