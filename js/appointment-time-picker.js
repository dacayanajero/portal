"use strict";

(() => {
  const fullSlots = new Set();
  const isUnavailable = (date, start) => fullSlots.has(`${date}T${start}`);
  function markUnavailable(date, start) {
    fullSlots.add(`${date}T${start}`);
    document.dispatchEvent(new Event("portal:slotavailabilitychanged"));
  }

  function attach(input, button) {
    if (input.dataset.appointmentTimePicker) return;
    input.dataset.appointmentTimePicker = "";
    // Native time pickers cannot disable a gap within their min/max range.
    input.readOnly = true;
    const dateInput = input.form?.elements.appointmentDate;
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
    const available = (value) => {
      if (value < input.min || value > input.max || window.PortalAppointmentService.startOverlapsLunch(value)) return false;
      const date = dateInput?.value;
      if (!date) return true;
      if (isUnavailable(date, value)) return false;
      const [hour, minute] = value.split(":").map(Number);
      return window.PortalAppointmentService.availability(date, value, time(hour + 1, minute)).remaining > 0;
    };
    for (let hour = 8; hour <= 16; hour += 1) {
      const option = new Option(`${hour % 12 || 12} ${hour >= 12 ? "PM" : "AM"}${hour === 12 ? " — Lunch break" : ""}`, String(hour));
      option.disabled = !available(time(hour, 0));
      hours.add(option);
    }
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
    picker.append(hourLabel, minuteLabel, note, done);
    input.parentElement.append(picker);
    for (const trigger of [input, button]) {
      trigger.setAttribute("aria-controls", picker.id);
      trigger.setAttribute("aria-expanded", "false");
    }

    function updateMinutes() {
      for (const option of minutes.options) {
        option.disabled = !hours.value || !available(time(Number(hours.value), Number(option.value)));
      }
      if (!minutes.value || minutes.selectedOptions[0]?.disabled) {
        minutes.value = [...minutes.options].find(option => !option.disabled)?.value || "";
      }
      minutes.disabled = !minutes.value;
      done.disabled = !hours.value || !minutes.value;
    }

    function refresh() {
      for (const option of hours.options) {
        const hour = Number(option.value);
        option.disabled = !Array.from({ length: 60 }, (_, minute) => time(hour, minute)).some(available);
        option.textContent = `${hour % 12 || 12} ${hour >= 12 ? "PM" : "AM"}${hour === 12 ? " — Lunch break" : option.disabled ? " — Fully booked" : ""}`;
      }
      if (!hours.value || hours.selectedOptions[0]?.disabled) {
        hours.value = [...hours.options].find(option => !option.disabled)?.value || "";
      }
      hours.disabled = !hours.value;
      updateMinutes();
      note.textContent = hours.value
        ? "12:00 PM–1:00 PM is unavailable. Appointments last 1 hour. Fully booked times cannot be selected."
        : "No available time slots remain for the selected date. Please select another date.";
    }

    function close(focus = false) {
      picker.hidden = true;
      input.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-expanded", "false");
      if (focus) input.focus();
    }

    function open() {
      if (input.disabled) return;
      const value = input.value || input.min;
      const [hour, minute] = value.split(":").map(Number);
      hours.value = String(hour);
      minutes.value = String(minute);
      refresh();
      picker.hidden = false;
      input.setAttribute("aria-expanded", "true");
      button.setAttribute("aria-expanded", "true");
      hours.focus();
    }

    function commit() {
      if (!hours.value || !minutes.value) return;
      const value = time(Number(hours.value), Number(minutes.value));
      if (!available(value)) return;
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
    const refreshWhenOpen = () => { if (!picker.hidden) refresh(); };
    dateInput?.addEventListener("input", refreshWhenOpen);
    dateInput?.addEventListener("change", refreshWhenOpen);
    document.addEventListener("portal:appointmentschanged", refreshWhenOpen);
    document.addEventListener("portal:slotavailabilitychanged", refreshWhenOpen);
  }

  window.PortalAppointmentTimePicker = Object.freeze({ attach, markUnavailable, isUnavailable });
})();
