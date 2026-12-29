const response = (status: number, body: object) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json; charset=utf-8" }
});
async function digest(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return response(405, { error: "POST required" });
  const token = Deno.env.get("MONEY_LOG_SMS_TOKEN") || "";
  if (!token) return response(503, { error: "SMS token is not configured" });
  const supplied = req.headers.get("Authorization") || "";
  const expectedHash = await digest("Bearer " + token);
  const suppliedHash = await digest(supplied);
  let difference = 0;
  for (let i = 0; i < expectedHash.length; i++) difference |= expectedHash.charCodeAt(i) ^ suppliedHash.charCodeAt(i);
  if (difference !== 0) return response(401, { error: "Invalid token" });
  try {
    if (Number(req.headers.get("content-length") || 0) > 8192) return response(413, { error: "Message too large" });
    const raw = await req.text();
    if (raw.length > 4096) return response(413, { error: "Message too large" });
    const body = JSON.parse(raw);
    if (typeof body.message !== "string" || body.message.length > 2000) return response(400, { error: "message must be SMS text" });
    const text = body.message.trim().replace(/\s+/g, " ");
    const match = text.match(/\[신한체크승인\]\s*.+?\((?:3355|0809)\)\s*(\d{2})\/(\d{2})\s+(\d{2}:\d{2})\s*\(금액\)\s*([\d,]+)원\s+(.+)$/);
    const credit = text.match(/^(\[Web발신\]\s*)?신한카드\(1448\)\s*승인\s+.+?\s+([\d,]+)원\s*\(일시불\)\s*(\d{2})\/(\d{2})\s+(\d{2}:\d{2})\s+(.+?)(?:\s+누적\s*[\d,]+원)?$/);
    if ((!match && !credit) || /취소/.test(text)) return response(400, { error: "지원 형식: 신한 체크 3355·0809 또는 신한 신용 1448 국내 일시불 승인 문자" });
    const [, mm, dd, time, amountText, merchant] = match ?? [null, credit![3], credit![4], credit![5], credit![2], credit![6]];
    const amount = Number(amountText.replaceAll(",", ""));
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10000000000 || merchant.length > 120 || !merchant.trim()) return response(400, { error: "Invalid payment" });
    if (Number(time.slice(0,2)) > 23) return response(400, { error: "Invalid time" });
    const now = new Date();
    const currentYear = Number(new Intl.DateTimeFormat("en", { year:"numeric", timeZone:"Asia/Seoul" }).format(now));
    const candidates = [currentYear-1,currentYear,currentYear+1].map(year => ({year, date:new Date(year+"-"+mm+"-"+dd+"T"+time+":00+09:00")}))
      .filter(x => Number.isFinite(x.date.getTime()));
    candidates.sort((a,b) => Math.abs(a.date.getTime()-now.getTime())-Math.abs(b.date.getTime()-now.getTime()));
    const selected = candidates[0];
    if (!selected || Math.abs(selected.date.getTime()-now.getTime()) > 7*86400000) return response(400, { error: "최근 7일 이내 문자만 등록할 수 있어요." });
    const date = selected.year+"-"+mm+"-"+dd;
    if (new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Seoul"}).format(selected.date) !== date) return response(400, { error: "Invalid date" });
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return response(503, { error: "Server configuration unavailable" });
    const result = await fetch(url+"/rest/v1/rpc/"+(credit ? "money_log_receive_credit_sms" : "money_log_receive_sms"), {
      method:"POST",
      headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key},
      body:JSON.stringify({p_date:date,p_amount:amount,p_merchant:merchant.trim(),p_fingerprint:await digest(date+"|"+text),p_time:time})
    });
    if (!result.ok) return response(500, { error:"거래 저장 실패" });
    return response(200, await result.json());
  } catch {
    return response(400, { error:"올바른 JSON과 message 필드를 보내 주세요." });
  }
});