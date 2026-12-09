"use strict";
// Presentation-only error translation: never expose raw server details or alter
// business status, error codes, routing, access rules or persisted content.
(function(root){
 const fallback={
  notification:"We couldn't open this notification. Please try again.",
  request:"We couldn't save your request. Check My Request before trying again.",
  appointment:"We couldn't update the appointment. Check its current status and try again.",
  processing:"We couldn't save this document update. Refresh and check its status before trying again.",
  announcement:"We couldn't complete this announcement action. Refresh and try again.",
  support:"We couldn't complete this support action. Please try again.",
  faq:"We couldn't complete this question and answer update. Refresh and try again.",
  report:"We couldn't prepare this report. Check your filters and try again.",
  account:"We couldn't complete this account action. Please try again.",
  signup:"We couldn't create your account. Check your details or contact support.",
  password:"We couldn't update your password. Please try again.",
  signout:"We couldn't confirm that you signed out. Please try again before leaving this device.",
  assistant:"The assistant is temporarily unavailable. Please try again or open Help.",
  general:"Something went wrong. Please try again or contact portal support."
 };
 const rules=[
  [/^You already have this document request for the same academic year and semester\b/i,"You already requested this document for the same academic year and semester. Check My Request or contact support if you need another copy."],
  [/^(?:that (?:appointment )?time slot is (?:already )?full|slot is full|date is fully booked)\b/i,"This appointment time is fully booked. Please choose another available time or date."],
  [/^(?:choose a fixed one-hour appointment slot|choose a time within office hours|choose an eligible one-hour slot|appointment must be within office hours)\b/i,"Choose an available one-hour appointment time during office hours."],
  [/^(?:choose a future appointment time|choose a future appointment date|choose a future time)\b/i,"Please choose a future appointment date and time."],
  [/^(?:the office is closed on that date|the office does not accept appointments on this date|appointments are not available on that day)\b/i,"The office is closed on this date. Please choose another date."],
  [/^appointments are unavailable (?:during|from)\b/i,"Appointments are not available during lunch break. Choose another time."],
  [/^(?:appointment duration must be|appointments must last|choose a one-hour appointment)\b/i,"Appointments must last one hour."],
  [/^select a valid academic year(?: and requested semester)?[.!]?$/i,"Select a valid academic year and requested semester."],
  [/^your current password is incorrect[.!]?$/i,"Your current password is incorrect."],
  [/^password must contain at least one uppercase letter, one lowercase letter, one number, and one special character[.!]?$/i,"Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character."],
  [/^use a password between 8 and 128 characters[.!]?$/i,"Use a password between 8 and 128 characters."],
  [/^enter your current password and a different new password of 8–128 characters[.!]?$/i,"Enter your current password and a different new password of 8–128 characters."],
  [/^full name must contain only letters, spaces, and hyphens \(-\)[.!]?$/i,"Full name must contain only letters, spaces, and hyphens (-)."],
  [/^enter a valid student number with four digits, a hyphen, and six digits[.!]?$/i,"Enter a valid student number with four digits, a hyphen, and six digits."],
  [/^(?:user already registered|email already registered|an account with this email already exists)[.!]?$/i,"This email may already be registered. Try signing in or resetting your password."],
  [/^(?:student|staff) (?:sign-in|access) required\b/i,"Please sign in using the correct student or staff account."],
  [/^(?:sign in|please sign in|session (?:changed|identity is unavailable|storage is unavailable))\b/i,"Please sign in again to continue."],
  [/^(?:request not found|request not loaded|this request is unavailable|related request unavailable)\b/i,"This request is unavailable. Refresh My Request or the request list."],
  [/^(?:this request cannot be cancelled|this request can no longer be cancelled|cannot book an appointment for a closed document request)\b/i,"This request is closed or can no longer be changed. Check its status or contact support."],
  [/^(?:invalid request status transition|invalid appointment status transition|a "[^"]+" appointment cannot move to|a "[^"]+" request cannot move to)\b/i,"This change is not allowed for the current status. Refresh and check the available actions."],
  [/^(?:enter a reason|a reason is required)\b/i,"Please enter the required reason before continuing."],
  [/^confirm this action first\b/i,"Please confirm this action before continuing."],
  [/^(?:complete all preparation checks|complete the preparation checklist|all preparation checks must be completed)\b/i,"Complete the required preparation checklist before marking this document ready."],
  [/^(?:this (?:announcement|faq|ticket|profile) changed|faq changed or is not editable|your profile changed|deletion requires permission, confirmation and the current revision)\b/i,"This record may have changed. Reopen it and review the latest information before saving."],
  [/^(?:a matching (?:faq|question) already exists)\b/i,"A matching frequently asked question already exists. Edit the existing question instead."],
  [/^(?:loading support tickets|loading faqs)\b/i,"Still loading. Please try again in a moment."],
  [/^(?:this ticket is unavailable|ticket unavailable|related appointment unavailable)\b/i,"This item is unavailable. Refresh the page or contact support."],
  [/^reopen this ticket before\b/i,"Reopen this support ticket before making changes."],
  [/^(?:enter a valid start and end date|choose valid reporting filters|choose a supported reporting period)\b/i,"Choose a valid reporting date range and filters."],
  [/^this program report is below the configured privacy threshold\b/i,"There are too few records to show this report safely. Choose All Programs or a longer date range."],
  [/^only display name and contact number can be edited here\b/i,"Only your display name and contact number can be edited here."],
  [/^enter a valid contact number, or leave it empty[.!]?$/i,"Enter a valid contact number, or leave it empty."],
  [/^(?:too many reset requests|too many requests|email rate limit exceeded)\b/i,"Too many attempts. Please wait a few minutes before trying again."],
  [/^(?:password reset email is unavailable right now|confirmation emails are temporarily unavailable)\b/i,"Email delivery is temporarily unavailable. Try again later or contact support."]
 ];
 function errorMessage(error,context="general"){
  const raw=typeof error==="string"?error:String(error?.message||"");
  const code=String(error?.code||"");const status=Number(error?.status);
  for(const [pattern,message] of rules)if(pattern.test(raw))return message;
  if(code==="weak_password")return "Use a stronger password with uppercase and lowercase letters, a number and a special character.";
  if(code==="same_password")return "Choose a password different from your previous password.";
  if(code==="email_not_confirmed")return "Please confirm your email before signing in.";
  if(code==="user_already_exists"||code==="email_exists")return "This email may already be registered. Try signing in or resetting your password.";
  if(status===429||/rate.limit|too_many_requests/i.test(code))return "Too many attempts. Please wait a few minutes before trying again.";
  if(status===401||/session_not_found|jwt_expired|PGRST301/i.test(code))return "Please sign in again to continue.";
  if(status===403||code==="42501"||/permission denied|row.level security|not authorized|permission required|does not have .*permission/i.test(raw))return "You do not have permission to do this. Contact portal support if you need access.";
  if(code==="23505")return context==="request"?"This request may already exist. Check My Request before trying again.":"This record may already exist. Refresh and check before trying again.";
  if(code==="PGRST202"||/schema cache|could not find the function|server.side workflow migration/i.test(raw))return "This feature is temporarily unavailable. Please contact portal support if the problem continues.";
  if(status>=500)return "The portal is temporarily unavailable. Please try again later.";
  if(status===0||/failed to fetch|network error|network request failed|connection (?:failed|error|refused)|load failed|supabase.*unavailable|supabase not configured/i.test(raw))return "We couldn't connect to the portal. Check your internet connection and try again.";
  return fallback[context]||fallback.general;
 }
 function explain(error,context){
  // Keep the originating exception intact; do not log payloads or tokens.
  root?.console?.warn?.("Portal action failed",{context:context||"general",code:String(error?.code||""),status:Number(error?.status)||undefined});
  return errorMessage(error,context);
 }
 function noticeText(value,empty="Portal update"){
  const text=String(value||"").trim();
  if(/^(?:supabase(?: connection| error| unavailable| notifications)?(?:[\s:.-]|$)|database notifications\b|backend error\b|schema cache\b|postgrest error\b|PGRST\d+\b|SQLSTATE\b|Error:.*(?:supabase|postgrest|schema cache|row.level security))/i.test(text))
   return "A portal update is temporarily unavailable. Please refresh or contact support.";
  return text||empty;
 }
 const api=Object.freeze({error:errorMessage,explain,noticeText});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.PortalMessages=api;
})(typeof window!=="undefined"?window:null);
