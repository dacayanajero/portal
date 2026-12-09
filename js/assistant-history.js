"use strict";
// History is optional for offline/demo builds; production uses the authenticated client and RLS.
(() => {
  const original = window.PortalAIService;
  if (!original) return;
  const client = () => window.PortalSupabase?.configured ? window.PortalSupabase.client : null;
  const account = () => window.PortalProfile?.snapshot()?.account;
  const owner = () => account()?.role === "student" ? account().accountNumber : null;
  let generation = 0, active = null, busy = false, boundUser = null, readOnly = false;
  // Best-effort minimization, not a complete PII detector. No secrets are sent
  // to an external model: this assistant interprets the query locally.
  const sensitive = text => /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b(?:password|passcode|otp|pin|verification code|access token|api key|student (?:id|number))\s*(?:is\s+|[:=]\s*|\s+)(?=[^\s?.!,;]{3,})(?!(?:reset|change|forgot|required|number|field|format|please|what|where|how|not|can|should)\b)[^\s?.!,;]+|\b(?:09\d{9}|\+63[\s-]?9\d{9})\b|\b\d{4}-\d{4,8}\b|\b(?:eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/i.test(String(text??""));
  const privateTurn = (query,answer) => sensitive(query)||sensitive(answer.answer)||["request_status","appointment_status","privacy"].includes(answer.intent);
  const safeTitles = new Set(["Grade Slip","Registration Form","ID Printing","Transcript of Records","Certificate of Enrollment"]);
  const safeTitle = answer => safeTitles.has(answer.service) ? answer.service+" chat" : answer.intent==="appointment_policy"||answer.intent==="appointment" ? "Appointment guidance" : "Academic services chat";
  const stale = () => new Error("Your assistant session changed. Please try again.");
  function reset() {
    generation++; active = null; busy = false; boundUser = null; readOnly = false;
    original.reset();
  }
  for (const event of ["portal:login","portal:beforelogout","portal:logout","portal:sessioninvalidated"]) {
    document.addEventListener(event, reset);
  }
  function check(ctx) {
    if (ctx.generation !== generation || !ctx.owner || owner() !== ctx.owner) throw stale();
  }
  async function run(fn) {
    if (busy) throw new Error("Please finish the current assistant action first.");
    const ctx = {generation, owner: owner(), sb: client()};
    if (!ctx.owner || !ctx.sb) throw new Error("Sign in to use saved conversations.");
    busy = true;
    try {
      const {data, error} = await ctx.sb.auth.getUser();
      check(ctx);
      if (error || !data?.user?.id) throw new Error("Your authenticated session is unavailable.");
      ctx.uid = data.user.id;
      if (boundUser && boundUser !== ctx.uid) {
        reset(); throw stale();
      }
      boundUser = ctx.uid;
      return await fn(ctx);
    } finally {
      if (ctx.generation === generation) busy = false;
    }
  }
  async function result(ctx, query) {
    check(ctx);
    const {data, error} = await query;
    check(ctx);
    if (error) throw new Error("Chat history could not be accessed. Please try again.");
    return data;
  }
  // Supabase REST limits individual responses; fetch pages rather than silently truncating.
  async function pages(ctx, build) {
    const rows = [];
    for (let offset = 0;; offset += 200) {
      const page = await result(ctx, build().range(offset, offset + 199));
      rows.push(...page);
      if (page.length < 200) return rows;
    }
  }
  const list = () => run(ctx => pages(ctx, () => ctx.sb.from("ai_conversations")
    .select("id,title,created_at").eq("user_id",ctx.uid)
    .order("created_at",{ascending:false}).order("id")));
  async function owned(ctx, id) {
    return result(ctx, ctx.sb.from("ai_conversations").select("id,title")
      .eq("id",id).eq("user_id",ctx.uid).single());
  }
  function read(ctx,id) {
    return pages(ctx, () => ctx.sb.from("ai_messages").select("id,role,content,created_at")
      .eq("conversation_id",id).order("created_at").order("id"));
  }
  const open = id => run(async ctx => {
    await owned(ctx,id);
    const messages = await read(ctx,id);
    check(ctx); active = id; readOnly = true; original.reset();
    // A reopened saved chat is an archive, never a writable conversation.
    // Do not restore its topic into a future conversation.
    return messages;
  });
  function newChat() {
    if (busy) throw new Error("Please finish the current assistant action first.");
    active = null; readOnly = false; original.reset();
  }
  const remove = id => run(async ctx => {
    const rows = await result(ctx,ctx.sb.from("ai_conversations").delete()
      .eq("id",id).eq("user_id",ctx.uid).select("id"));
    if (rows.length !== 1) throw new Error("Conversation not found or not accessible.");
    if (active === id) {active = null; readOnly = false; original.reset();}
  });
  async function respond(question) {
    if (readOnly) throw new Error("This saved conversation is read-only. Start a new chat to ask a question.");
    const query = String(question ?? "").trim();
    if (!query || !client() || !owner()) return original.respond(question);
    const stamp = generation, user = owner();
    let answer;
    try {
      return await run(async ctx => {
        answer = await original.respond(query);
        check(ctx);
        // Do not store canceled or superseded turns.
        if (!answer || typeof answer.answer !== "string") throw new Error("Invalid assistant response.");
        // Personal record results and obvious identifiers/secrets remain visible
        // for this session but are not persisted, including the conversation title.
        if (privateTurn(query,answer)) return {...answer,historyWarning:"This turn was not saved to protect your privacy."};
        if (!active) {
          const row = await result(ctx,ctx.sb.from("ai_conversations")
            .insert({user_id:ctx.uid,title:safeTitle(answer)}).select("id").single());
          active = row.id;
        }
        // Insert the pair together, with distinct timestamps to preserve turn order.
        const now = Date.now();
        await result(ctx,ctx.sb.from("ai_messages").insert([
          {conversation_id:active,role:"user",content:query,created_at:new Date(now).toISOString()},
          {conversation_id:active,role:"assistant",content:answer.answer,created_at:new Date(now+1).toISOString()}
        ]));
        return answer;
      });
    } catch (error) {
      if (stamp !== generation || owner() !== user) throw stale();
      if (!answer) throw error;
      // A storage outage must not hide a valid FAQ/academic answer.
      return {...answer,historyWarning:"Answer shown, but saving chat history failed."};
    }
  }
  window.PortalAssistantHistory = Object.freeze({
    list,open,newChat,remove,respond,messages:id=>run(async ctx=>{await owned(ctx,id);return read(ctx,id);}),active:()=>active,busy:()=>busy,readOnly:()=>readOnly,
    available:()=>Boolean(client() && owner())
  });
  window.PortalAIService = Object.freeze({...original,respond,
    answer:async question => (await respond(question)).answer});
})();
