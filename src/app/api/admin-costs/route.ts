import { createClient } from "@supabase/supabase-js";

const reply = (data: unknown, status = 200) => Response.json(data, {
  status, headers: {"Cache-Control":"private, no-store", Vary:"Authorization"},
});

async function falBalance() {
  const key = process.env.FAL_BILLING_KEY?.trim() || process.env.FAL_KEY?.trim();
  if (!key) return null;
  try {
    const response = await fetch("https://api.fal.ai/v1/account/billing?expand=credits", {
      headers:{Authorization:"Key " + key}, cache:"no-store", redirect:"error",
      signal:AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const {credits} = await response.json();
    const balance = credits?.current_balance;
    return credits?.currency === "USD" && Number.isFinite(balance) ? balance : null;
  } catch { return null; }
}

export async function POST(request: Request) {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ") || !auth.slice(7).trim()) return reply(null,401);
  const body = await request.json().catch(()=>null);
  const {month,source,balance} = body ?? {};
  if (!Number.isInteger(month) || month < 0 || month > 24 ||
      ((source !== undefined || balance !== undefined) &&
        (!["fal","openai","xai"].includes(source) || !Number.isFinite(balance) || balance < 0 || balance > 1000000)))
    return reply(null,400);
  try {
    // Forward the user's token. The database checks the allowlist before any read or write.
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
        global:{headers:{Authorization:auth}}, auth:{persistSession:false, autoRefreshToken:false},
      });
    const {data,error,status} = await client.rpc("studio_cost_report", {
      month_back:month, source:source ?? null, balance:balance ?? null,
    });
    if (error || !data) return reply(null, status===401 || error?.code==="42501" ? 403 : 503);
    const [live,...diagnostics] = await Promise.all([falBalance(),
      ...["openai","fal","xai"].map(async provider=>{
        const result=await client.rpc("studio_image_attempts",{month_back:month,source:provider});
        return [provider,result.error ? null : result.data] as const;
      })] as const);
    data.attempts=Object.fromEntries(diagnostics);
    if (live !== null) data.funds.fal = {at:new Date().toISOString(), balance:live, live:true, pending:0};
    return reply(data);
  } catch { return reply(null,503); }
}
