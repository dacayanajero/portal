"use strict";

(() => {
  function attach(input, button) {
    if (input.dataset.appointmentTimePicker) return;
    input.dataset.appointmentTimePicker = "";
    // Native time pickers cannot disable a gap within their min/max range.
    input.readOnly = true;
    const picker = document.createElement("div");
    picker.className = "appointment-time-picker";
    picker.id = `${input.id}-picker`;
    picker.hidden = true;
    picker.setAttribute("role", "group");
    picker.setAttribute("aria-label", "Choose an appointment start time");
    const hourLabel = document.createElement("label");
    hourLabel.textContent = "Hour";
    const hours = document.createElement("select");
    hours.setAttribute("aria-label", "Appointment hour");
    const minuteLabel = document.createElement("label");
    minuteLabel.textContent = "Minute";
    const minutes = document.createElement("select");
    minutes.setAttribute("aria-label", "Appointment minute");
    const time = (hour, minute) => `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    const dateInput=input.form?.elements.appointmentDate;
    const slotFeedback=document.createElement("p");
    slotFeedback.className="field-error";
    slotFeedback.id=`${input.id}-availability-warning`;
    slotFeedback.setAttribute("role","status");
    slotFeedback.setAttribute("aria-live","polite");
    slotFeedback.hidden=true;
    input.setAttribute("aria-describedby",`${input.getAttribute("aria-describedby")||""} ${slotFeedback.id}`.trim());
    input.parentElement.parentElement.append(slotFeedback);
    const changeDate=document.createElement("button");
    changeDate.type="button";
    changeDate.className="text-link";
    changeDate.textContent="Choose another date";
    changeDate.hidden=true;
    input.parentElement.parentElement.append(changeDate);
    function updateChangeDate(){
      const state=window.PortalAppointmentPolicy?.slotState?.(dateInput?.value,input.value);
      changeDate.hidden=!(dateInput?.value&&input.value&&state&&!state.available);
      const full=["full","date_full"].includes(state?.reason);
      const count=state?.available&&Number.isInteger(state.remaining)?`${state.remaining} of ${state.capacity} slots available`:"";
      slotFeedback.hidden=!full&&!count;
      slotFeedback.textContent=full?state.message:count;
      slotFeedback.className=full?"field-error":"appointment-availability-count";
    }
    changeDate.addEventListener("click",()=>{
      close();
      input.value="";
      input.dispatchEvent(new Event("input",{bubbles:true}));
      updateChangeDate();
      const calendarButton=dateInput?.parentElement.querySelector("button");
      if(calendarButton){calendarButton.focus();calendarButton.click();}
      else dateInput?.focus();
    });
    const available = (value) => window.PortalAppointmentPolicy?.canSelectTime ? window.PortalAppointmentPolicy.canSelectTime(dateInput?.value,value) : window.PortalAppointmentPolicy ? window.PortalAppointmentPolicy.isReady() && window.PortalAppointmentPolicy.validStart(value) : value >= input.min && value <= input.max && !window.PortalAppointmentService.startOverlapsLunch(value);
    function rebuildHours(){
      hours.replaceChildren();
      const first=Number(input.min.slice(0,2)),last=Number(input.max.slice(0,2));
      for(let hour=first;hour<=last;hour++){
        const option=new Option(`${hour%12||12} ${hour>=12?"PM":"AM"}`,String(hour));
        option.disabled=!Array.from({length:60},(_,m)=>m).some(m=>available(time(hour,m)));
        if(option.disabled&&Array.from({length:60},(_,m)=>m).some(m=>window.PortalAppointmentPolicy?.slotState?.(dateInput?.value,time(hour,m),false,false).reason==="full"))option.textContent+=" — Full";
        const policy=window.PortalAppointmentPolicy;
        if(policy?.get().FIXED_CAPACITY){const start=time(hour,0),cap=policy.capacityFor(start),left=policy.remainingFor(dateInput?.value,start);if(!cap)continue;option.textContent=`${hour%12||12} ${hour>=12?"PM":"AM"}`+(left===null?"":` — ${left===0?"Full":left+" of "+cap+" available"}`);}
        hours.add(option);
      }
    }
    rebuildHours();
    for (let minute = 0; minute < 60; minute += 1) {
      minutes.add(new Option(String(minute).padStart(2, "0"), String(minute)));
    }
    hourLabel.append(hours);
    minuteLabel.append(minutes);
    const note = document.createElement("p");
    note.textContent = "12:00 PM–1:00 PM is unavailable. Appointments last 1 hour.";
    const done = document.createElement("button");
    done.type = "button";
    done.textContent = "Done";
    const retry=document.createElement("button");
    retry.type="button";
    retry.textContent="Retry availability";
    retry.hidden=true;
    retry.addEventListener("click",()=>{
      if(dateInput?.value){void window.PortalAppointmentPolicy.loadAvailability(dateInput.value,true);updateNote();}
    });
    function updateNote(){
      const policy=window.PortalAppointmentPolicy;
      if(!policy)return;
      minuteLabel.hidden=Boolean(policy.get().FIXED_CAPACITY);
      const status=policy.availabilityStatus?.(dateInput?.value);
      note.textContent=!dateInput?.value?"Choose an appointment date first.":!policy.isReady()?"Appointment policy unavailable. Refresh and try again.":status&&!status.ready?(status.error?"Availability could not be verified. You can select a time, but Next will stay disabled until availability is confirmed.":"Checking availability. You can select a time; Next will be enabled only after availability is confirmed."):policy.summary();
      retry.hidden=!status?.error;
      retry.disabled=Boolean(status?.loading);
    }
    picker.append(hourLabel, minuteLabel, note, retry, done);
    input.parentElement.append(picker);
    for (const trigger of [input, button]) {
      trigger.setAttribute("aria-controls", picker.id);
      trigger.setAttribute("aria-expanded", "false");
    }

    function updateMinutes() {
      for (const option of minutes.options) {
        const value=time(Number(hours.value),Number(option.value));
        option.disabled = !available(value);
        const full=window.PortalAppointmentPolicy?.slotState?.(dateInput?.value,value,false,false).reason==="full";
        option.textContent=String(option.value).padStart(2,"0")+(full?" — Full":"");
      }
      if (minutes.selectedOptions[0]?.disabled) minutes.value = [...minutes.options].find(o=>!o.disabled)?.value ?? "";
      done.disabled=!hours.value||!minutes.value||!available(time(Number(hours.value),Number(minutes.value)));
    }

    function close(focus = false) {
      picker.hidden = true;
      input.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-expanded", "false");
      if (focus) input.focus();
    }

    function open() {
      if (input.disabled) return;
      if(dateInput?.value&&window.PortalAppointmentPolicy?.loadAvailability)void window.PortalAppointmentPolicy.loadAvailability(dateInput.value,true);
      rebuildHours();
      updateNote();
      const first=[...hours.options].find(o=>!o.disabled);
      const firstMinute=first?Array.from({length:60},(_,m)=>m).find(m=>available(time(Number(first.value),m))):undefined;
      const value=available(input.value)?input.value:firstMinute!==undefined?time(Number(first.value),firstMinute):input.min;
      const [hour, minute] = value.split(":").map(Number);
      hours.value = String(hour);
      minutes.value = String(minute);
      updateMinutes();
      picker.hidden = false;
      input.setAttribute("aria-expanded", "true");
      button.setAttribute("aria-expanded", "true");
      hours.focus();
    }

    function commit() {
      const value = time(Number(hours.value), Number(minutes.value));
      if (!available(value)) {
        const state=window.PortalAppointmentPolicy?.slotState?.(dateInput?.value,value);
        if(["full","date_full"].includes(state?.reason)){slotFeedback.textContent=state.message;slotFeedback.hidden=false;}
        return;
      }
      if(window.PortalAppointmentPolicy?.availabilityStatus?.(dateInput?.value).error)void window.PortalAppointmentPolicy.loadAvailability(dateInput.value,true);
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }

    hours.addEventListener("change", () => { updateMinutes(); commit(); });
    minutes.addEventListener("change", commit);
    done.addEventListener("click", () => { commit(); close(true); });
    input.addEventListener("click", open);
    button.addEventListener("click", () => picker.hidden ? open() : close(true));
    input.addEventListener("keydown", (event) => {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) {
        event.preventDefault();
        open();
      }
    });
    picker.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { event.preventDefault(); close(true); }
    });
    document.addEventListener("pointerdown", (event) => {
      if (!input.parentElement.contains(event.target)) close();
    });
    input.parentElement.addEventListener("focusout", (event) => {
      if (!input.parentElement.contains(event.relatedTarget)) close();
    });
    document.addEventListener("portal:pagechange", () => close());
    document.addEventListener("portal:accountchange", () => close());
    document.addEventListener("portal:appointmentpolicychanged",()=>close());
    document.addEventListener("portal:availabilitychanged",()=>{if(!picker.hidden){const selected=hours.value;rebuildHours();if([...hours.options].some(o=>o.value===selected&&!o.disabled))hours.value=selected;updateMinutes();updateNote();}updateChangeDate();});
    document.addEventListener("portal:appointmentpolicychanged",updateChangeDate);
    input.addEventListener("input",updateChangeDate);
    dateInput?.addEventListener("input",()=>{
      close();
      input.value="";
      input.dispatchEvent(new Event("input",{bubbles:true}));
      updateChangeDate();
    });
    document.addEventListener("portal:pagechange",updateChangeDate);
  }

  window.PortalAppointmentTimePicker = Object.freeze({ attach });
})();
