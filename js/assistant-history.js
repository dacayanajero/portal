"use strict";
// History is optional for offline/demo builds; production uses the authenticated client and RLS.
(() => {
  const original = window.PortalAIService;
  if (!original) return;
  const client = () => window.PortalSupabase?.configured ? window.PortalSupabase.client : null;
  const account = () => window.PortalProfile?.snapshot()?.account;
  const owner = () => account()?.role === "student" ? account().accountNumber : null;
  let generation = 0, active = null, busy = false, boundUser = null;
  const stale = () => new Error("Your assistant session changed. Please try again.");
  function reset() {
    generation++; active = null; busy = false; boundUser = null;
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
    check(ctx); active = id; original.reset();
    // Historical replies are snapshots, not fresh academic records.
    // Recover only the topic from owned user messages; never reuse historical answers as live facts.
    original.restoreContext?.(messages);
    return messages;
  });
  function newChat() {
    if (busy) throw new Error("Please finish the current assistant action first.");
    active = null; original.reset();
  }
  const remove = id => run(async ctx => {
    const rows = await result(ctx,ctx.sb.from("ai_conversations").delete()
      .eq("id",id).eq("user_id",ctx.uid).select("id"));
    if (rows.length !== 1) throw new Error("Conversation not found or not accessible.");
    if (active === id) {active = null; original.reset();}
  });
  async function respond(question) {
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
        if (!active) {
          const row = await result(ctx,ctx.sb.from("ai_conversations")
            .insert({user_id:ctx.uid,title:query.slice(0,80)}).select("id").single());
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
    list,open,newChat,remove,respond,messages:id=>run(async ctx=>{await owned(ctx,id);return read(ctx,id);}),active:()=>active,busy:()=>busy,
    available:()=>Boolean(client() && owner())
  });
  window.PortalAIService = Object.freeze({...original,respond,
    answer:async question => (await respond(question)).answer});
})();
