// Retired: resume matching now happens locally in the browser.
Deno.serve((req) => new Response(
  req.method === "OPTIONS" ? null : JSON.stringify({ error: "Update KiasuJobs to analyse resumes locally." }),
  { status: req.method === "OPTIONS" ? 204 : 410, headers: {
    "Content-Type": "application/json", "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  } },
));
