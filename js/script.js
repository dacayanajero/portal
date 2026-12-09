"use strict";

window.initializePortalLoginLayout = () => {
  if (!window.matchMedia || !window.ResizeObserver) return;
  const screen = document.querySelector("#login-screen");
  if (!screen || screen.dataset.layoutInitialized) return;
  screen.dataset.layoutInitialized = "true";
  const panel = screen.querySelector(".login-panel");
  const content = screen.querySelector(".login-content");
  const desktop = window.matchMedia("(min-width: 901px)");

  function fitContent() {
    if (!desktop.matches) {
      content.style.removeProperty("--login-content-scale");
      return;
    }
    if (!panel.clientHeight || !content.offsetHeight) return;
    const style = getComputedStyle(panel);
    const availableHeight = panel.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    content.style.setProperty("--login-content-scale", String(Math.min(1, Math.max(0, availableHeight) / content.offsetHeight)));
    screen.scrollTop = 0;
  }

  const observer = new window.ResizeObserver(fitContent);
  observer.observe(panel);
  observer.observe(content);
  desktop.addEventListener("change", fitContent);
  fitContent();
};

window.initializePortalLogin = () => {
  window.initializePortalLoginLayout();
  const roleButtons = [...document.querySelectorAll("[data-role]")];
  const loginForm = document.querySelector("#login-form");
  const accountInput = document.querySelector("#account-number");
  const passwordInput = document.querySelector("#password");
  const passwordToggle = document.querySelector("#password-toggle");
  const consentInput = document.querySelector("#privacy-consent");
  const loginStatus = document.querySelector("#login-status");
  const registerPrompt = document.querySelector("#register-prompt");
  const provisionNote = document.querySelector("#staff-provision-note");
  const accounts = window.PortalAccounts;
  let activeRole = "student";
  let loginPending = false;
  let registrationPending = false;
  let noticeState = null;

  const roles = {
    student: {
      title: "Student Login",
      accountLabel: "Email address",
      example: "name@example.com",
      description: ["Sign in to access your academic services,", " records, and more."],
      registerTitle: "Create a student account",
    },
    staff: {
      title: "Staff Login",
      accountLabel: "Email address",
      example: "staff@example.com",
      description: ["Sign in to manage academic services,", " records, and requests."],
      registerTitle: "Staff accounts are provisioned",
    },
  };

  function setFieldError(input, message) {
    const error = document.getElementById(input.getAttribute("aria-describedby"));
    input.setAttribute("aria-invalid", String(Boolean(message)));
    error.textContent = message;
  }

  function hidePassword() {
    passwordInput.type = "password";
    passwordToggle.setAttribute("aria-pressed", "false");
    passwordToggle.setAttribute("aria-label", "Show password");
  }

  function setRole(role) {
    if (!roles[role] || role === activeRole) return;
    activeRole = role;
    const details = roles[role];

    roleButtons.forEach((button) => {
      const selected = button.dataset.role === role;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-pressed", String(selected));
    });

    document.querySelector("#login-title").textContent = details.title;
    const description = document.querySelector("#login-description");
    const breakElement = document.createElement("br");
    breakElement.className = "desktop-break";
    description.replaceChildren(document.createTextNode(details.description[0]), breakElement, document.createTextNode(details.description[1]));
    document.querySelector("#account-label").textContent = details.accountLabel;
    accountInput.placeholder = details.example;
    document.querySelector("#register-title").textContent = details.registerTitle;
    document.querySelector("#register-number-label").textContent = "Student number";
    registerPrompt.hidden = role !== "student";
    provisionNote.hidden = role !== "staff";

    loginForm.reset();
    hidePassword();
    setFieldError(accountInput, "");
    setFieldError(passwordInput, "");
    setFieldError(consentInput, "");
    loginStatus.textContent = "";
    window.PortalMotion.enter(document.querySelector(".login-heading"));
    window.PortalMotion.enter(loginForm);
  }

  // A native modal handles keyboard focus trapping, Escape and the background.
  function showNotice({ title, message, kind = "error", action = "Try Again", focus = passwordInput,
    onAccept, onClose, autoClose = 0 }) {
    const dialog = document.querySelector("#login-feedback-dialog");
    const primary = document.querySelector("#login-feedback-primary");
    const secondary = document.querySelector("#login-feedback-cancel");
    if (!dialog?.showModal) { loginStatus.textContent = title + ": " + message; return; }
    if (!dialog.dataset.bound) {
      dialog.dataset.bound = "true";
      primary.addEventListener("click", () => {
        if (noticeState) noticeState.accepted = true;
        dialog.close();
      });
      secondary.addEventListener("click", () => dialog.close());
      dialog.addEventListener("close", () => {
        const state = noticeState;
        noticeState = null;
        if (!state) return;
        if (state.timer) window.clearTimeout(state.timer);
        if (state.accepted) state.onAccept?.();
        state.onClose?.();
        if (!state.onClose) (state.focus || accountInput).focus();
      });
    }
    if (noticeState?.timer) window.clearTimeout(noticeState.timer);
    noticeState = { focus, onAccept, onClose, accepted: false };
    dialog.dataset.kind = kind;
    document.querySelector("#login-feedback-title").textContent = title;
    document.querySelector("#login-feedback-message").textContent = message;
    primary.textContent = action;
    secondary.hidden = !onAccept;
    if (!dialog.open) dialog.showModal();
    primary.focus();
    if (autoClose) {
      const state = noticeState;
      state.timer = window.setTimeout(() => { if (noticeState === state && dialog.open) dialog.close(); }, autoClose);
    }
  }

  function sessionNotice(message) {
    if (!message) return;
    if (/password updated/i.test(message)) {
      showNotice({ title: "Password Updated", message: "Sign in with your new password.", kind: "success", action: "OK", focus: accountInput });
    } else if (/inactivity|expir|signed out/i.test(message)) {
      showNotice({ title: "Session Expired", message: /inactivity/i.test(message)
        ? "You were signed out after 10 minutes of inactivity. Please log in again to continue."
        : "Your session has ended. Please log in again to continue.", action: "OK", focus: accountInput });
    } else {
      showNotice({ title: "Sign-in Required", message: "Your session could not be restored. Please log in again to continue.", action: "OK", focus: accountInput });
    }
  }
  window.PortalLoginSessionNotice = sessionNotice;

  function authNotice(error, email, submittedRole) {
    const code = error?.code;
    const status = Number(error?.status);
    const message = String(error?.message || "");
    if (code === "portal_role_mismatch" && ["student", "staff"].includes(error.actualRole) && error.actualRole !== submittedRole) {
      const role = error.actualRole;
      const label = role === "student" ? "Student" : "Staff";
      showNotice({
        title: label + " Account Detected",
        message: "Your credentials are valid, but this account belongs to the " + label + " portal. Please sign in using the correct login page.",
        kind: role, action: "Proceed to " + label + " Login", focus: passwordInput,
        onAccept() {
          setRole(role);
          accountInput.value = email;
          passwordInput.value = "";
          hidePassword();
        },
      });
    } else if (code === "email_not_confirmed" || /^email not confirmed$/i.test(message)) {
      showNotice({ title: "Email Not Verified", message: "Please verify your email using the confirmation link before logging in." });
    } else if (status === 429 || ["over_request_rate_limit", "over_email_send_rate_limit", "too_many_requests"].includes(code)) {
      showNotice({ title: "Too Many Attempts", message: "Please wait a few minutes before trying again." });
    } else if (code === "portal_signout_failed") {
      showNotice({ title: "Session Error", message: "Your sign-in session could not be cleared. Please close this page and try again. No dashboard has been opened.", action: "OK" });
    } else if (code === "portal_inactive" || code === "portal_access_denied") {
      showNotice({ title: "Access Unavailable", message: "This account does not have active portal access. Please contact the Academic Services Office." });
    } else if (code === "invalid_credentials" || /invalid login credentials|invalid email or password/i.test(message)) {
      showNotice({ title: "Login Failed", message: "The email address or password you entered is incorrect. Please check your credentials and try again." });
    } else if (status >= 500 || status === 0 || error?.name === "AuthRetryableFetchError" || error?.name === "TypeError" || /network|fetch|connection|supabase.*unavailable|supabase not configured/i.test(message)) {
      showNotice({ title: "Connection Error", message: "Unable to connect to the portal. Please check your connection and try again." });
    } else {
      showNotice({ title: "Login Failed", message: "We could not complete your sign-in. Please try again or contact the Academic Services Office if the problem continues." });
    }
  }

  roleButtons.forEach((button) => {
    button.addEventListener("click", () => { if (!loginPending) setRole(button.dataset.role); });
  });

  if (window.location.hash.startsWith("#/staff/")) setRole("staff");
  document.addEventListener("portal:loginrequired", (event) => { if (!["student", "staff"].includes(event.detail.role)) return; setRole(event.detail.role); passwordInput.value = ""; hidePassword(); loginStatus.textContent = ""; sessionNotice(event.detail.message); });
  document.addEventListener("portal:sessioninvalidated", (event) => { if (!document.querySelector("#login-screen").hidden && ["student", "staff"].includes(event.detail.role)) { setRole(event.detail.role); passwordInput.value = ""; hidePassword(); loginStatus.textContent = ""; sessionNotice(event.detail.message); } });

  passwordToggle.addEventListener("click", () => {
    const visible = passwordInput.type === "password";
    passwordInput.type = visible ? "text" : "password";
    passwordToggle.setAttribute("aria-pressed", String(visible));
    passwordToggle.setAttribute("aria-label", visible ? "Hide password" : "Show password");
  });

  [accountInput, passwordInput].forEach((input) => {
    input.addEventListener("input", () => {
      setFieldError(input, "");
      loginStatus.textContent = "";
    });
  });

  consentInput.addEventListener("change", () => {
    if (consentInput.checked) setFieldError(consentInput, "");
    loginStatus.textContent = "";
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (loginPending) return;
    loginStatus.textContent = "";

    const email = accountInput.value.trim();
    // The public form is email-based. Test-number aliases remain available at the API layer.
    const accountError = !email ? "Please enter your email address."
      : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "Please enter a valid email address." : "";
    const passwordError = passwordInput.value ? "" : "Please enter your password.";
    const consentError = consentInput.checked ? "" : "Please confirm that you have read the Data Privacy Statement.";
    setFieldError(accountInput, accountError);
    setFieldError(passwordInput, passwordError);
    setFieldError(consentInput, consentError);

    if (accountError || passwordError || consentError) {
      const focus = accountError ? accountInput : passwordError ? passwordInput : consentInput;
      const title = accountError ? (email ? "Invalid Email" : "Email Required") : passwordError ? "Password Required" : "Consent Required";
      showNotice({ title, message: accountError || passwordError || consentError, focus, action: "OK" });
      return;
    }

    hidePassword();
    const submitButton = loginForm.querySelector('[type="submit"]');
    loginPending = true;
    const submittedRole = activeRole;
    const controls = [submitButton, accountInput, passwordInput, consentInput, passwordToggle, ...roleButtons];
    controls.forEach(control => { control.disabled = true; });
    submitButton.textContent = "Signing in…";
    loginForm.setAttribute("aria-busy", "true");
    loginStatus.textContent = "Signing in…";
    let account;
    try {
      account = await accounts.authenticate(email, passwordInput.value, submittedRole);
      if (!account) throw Object.assign(new Error("Invalid login credentials"), { code: "invalid_credentials" });
      if (account.role !== submittedRole) {
        // Defense in depth: the adapter normally rejects this before tracking a session.
        await accounts.clearSession();
        throw Object.assign(new Error("Unexpected portal role"), { code: "portal_access_denied" });
      }
    } catch (error) {
      authNotice(error, email, submittedRole);
      account = null;
    } finally {
      passwordInput.value = "";
      hidePassword();
      loginPending = false;
      controls.forEach(control => { control.disabled = false; });
      submitButton.textContent = "Login";
      loginForm.removeAttribute("aria-busy");
      loginStatus.textContent = "";
    }
    if (account) {
      showNotice({ title: "Login Successful", message: "Welcome back! Redirecting to your dashboard.",
        kind: "success", action: "Continue", autoClose: 1200,
        onClose: () => {
          if (accounts.isSessionValid(account, false)) {
            document.dispatchEvent(new CustomEvent("portal:login", { detail: account }));
          } else {
            sessionNotice("Your authentication session expired.");
          }
        },
      });
    }
  });

  document.querySelectorAll("[data-password-target]").forEach((toggle) => {
    const input = document.getElementById(toggle.dataset.passwordTarget);
    const setVisible = (visible) => {
      input.type = visible ? "text" : "password";
      toggle.setAttribute("aria-pressed", String(visible));
      toggle.setAttribute("aria-label", visible ? "Hide password" : "Show password");
    };
    toggle.addEventListener("click", () => {
      setVisible(input.type === "password");
      input.focus();
    });
    input.form.addEventListener("reset", () => setVisible(false));
    input.closest("dialog").addEventListener("close", () => setVisible(false));
  });

  document.querySelectorAll("[data-open-dialog]").forEach((button) => {
    button.addEventListener("click", (event) => {
      if (button.tagName === "A") event.preventDefault();
      const dialog = document.getElementById(button.dataset.openDialog);
      const form = dialog.querySelector("form");
      if (form) form.reset();
      dialog.querySelectorAll("[aria-invalid]").forEach((input) => input.removeAttribute("aria-invalid"));
      const status = dialog.querySelector(".dialog-status");
      if (status) {
        status.textContent = "";
        status.classList.remove("is-success");
      }
      dialog.showModal();
      const focusTarget = dialog.querySelector("input, .dialog-close");
      if (focusTarget) focusTarget.focus();
    });
  });

  document.querySelectorAll("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog").close());
  });

  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      const outside = event.clientX < bounds.left || event.clientX > bounds.right
        || event.clientY < bounds.top || event.clientY > bounds.bottom;
      if (outside) dialog.close();
    });

    dialog.addEventListener("input", (event) => {
      if (event.target.matches("input:not(#register-name):not(#register-number)")) event.target.removeAttribute("aria-invalid");
      const status = dialog.querySelector(".dialog-status");
      if (!status) return;
      status.textContent = "";
      status.classList.remove("is-success");
    });
  });

  function validateDialog(form, status) {
    let firstInvalid = null;

    form.querySelectorAll("input, select").forEach((input) => {
      const blank = !input.value.trim();
      const valid = !blank && input.checkValidity();
      input.setAttribute("aria-invalid", String(!valid));
      if (!valid && !firstInvalid) firstInvalid = input;
    });

    if (!firstInvalid) return true;

    const label = form.querySelector(`label[for="${firstInvalid.id}"]`).textContent;
    status.classList.remove("is-success");
    if (!firstInvalid.value.trim()) {
      status.textContent = `Please enter your ${label.toLowerCase()}.`;
    } else if (firstInvalid.type === "checkbox") {
      status.textContent = "Please agree to the Terms & Conditions to continue.";
    } else if (firstInvalid.validity.typeMismatch) {
      status.textContent = "Please enter a valid email address.";
    } else if (firstInvalid.id === "register-name") {
      status.textContent = "Full name must contain only letters, spaces, and hyphens (-).";
    } else if (firstInvalid.id === "register-number") {
      status.textContent = "Enter a valid student number with four digits, a hyphen, and six digits.";
    } else if (firstInvalid.validity.tooShort) {
      status.textContent = "Please use a password with at least 8 characters.";
    } else {
      status.textContent = firstInvalid.validationMessage;
    }
    firstInvalid.focus();
    return false;
  }

  const recoveryForm = document.querySelector("#recovery-form");
  recoveryForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = recoveryForm.querySelector('[type="submit"]');
    if (button.disabled) return;
    const status = document.querySelector("#recovery-status");
    status.classList.remove("is-success");
    if (!validateDialog(recoveryForm, status)) return;
    const input = recoveryForm.elements.email;
    const email = input.value;
    button.disabled = true;
    input.readOnly = true;
    status.textContent = "Requesting a reset link…";
    try {
      await accounts.requestPasswordReset(email);
      if (input.value === email) {
        status.classList.add("is-success");
        status.textContent = "If an account uses this email address, check your inbox or spam folder for a reset link.";
      }
    } catch (error) {
      if (input.value === email) status.textContent = (window.PortalMessages?.explain(error,"account") ?? "We couldn't complete this action. Please try again or contact support.");
    } finally {
      input.readOnly = false;
      button.disabled = false;
    }
  });

  const registerForm = document.querySelector("#register-form");
  const registrationFields = [
    { id: "register-name", clean: (value) => value.replace(/[^\p{L}\p{M} -]/gu, ""), message: "Full name must contain only letters, spaces, and hyphens (-)." },
    { id: "register-number", clean: (value) => value.replace(/[^0-9-]/g, ""), message: "Student number must contain only numbers and a hyphen (-)." },
  ];
  registrationFields.forEach(({ id, clean, message }) => {
    const input = document.getElementById(id);
    const feedback = document.getElementById(`${id}-error`);
    input.addEventListener("beforeinput", (event) => {
      if (!event.isComposing && event.data && clean(event.data) !== event.data) {
        event.preventDefault();
        feedback.textContent = message;
      }
    });
    registerForm.addEventListener("input", (event) => {
      if (event.target !== input || event.isComposing) return;
      const original = input.value;
      const filtered = clean(original);
      const caret = input.selectionStart;
      if (original !== filtered) {
        input.value = filtered;
        if (caret !== null) {
          const position = clean(original.slice(0, caret)).length;
          input.setSelectionRange(position, position);
        }
      }
      feedback.textContent = original !== filtered ? message : "";
      input.setAttribute("aria-invalid", "false");
    });
    registerForm.addEventListener("reset", () => {
      feedback.textContent = "";
      input.removeAttribute("aria-invalid");
    });
  });
  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (registrationPending) return;
    const status = document.querySelector("#register-status");
    if (!validateDialog(registerForm, status)) return;
    if (activeRole !== "student") {
      status.textContent = "Staff accounts require an authorized provisioning process. Public staff registration is unavailable. Choose Student to create a student account.";
      return;
    }
    const submitButton = registerForm.querySelector('[type="submit"]');
    registrationPending = true;
    submitButton.disabled = true;
    status.classList.remove("is-success");
    status.textContent = "Creating your account…";
    try {
      const account = await accounts.register({
        fullName: registerForm.elements.name.value,
        accountNumber: registerForm.elements.accountNumber.value,
        email: registerForm.elements.email.value,
        password: registerForm.elements.newPassword.value,
        college: registerForm.elements.college.value,
        program: registerForm.elements.program.value,
      });
      registerForm.reset();
      document.querySelector("#register-dialog").close();
      setRole("student");
      loginForm.reset();
      hidePassword();
      setFieldError(accountInput, "");
      setFieldError(passwordInput, "");
      accountInput.value = account.email;
      loginStatus.textContent = account.needsEmailConfirmation
        ? "Account created! Confirm your email, then sign in using your email address and password."
        : "Account created! Sign in with your email address and password.";
      passwordInput.focus();
    } catch (error) {
      const message = String(error?.message || "Unable to create account.");
      status.textContent = error?.code === "weak_password" || /password (?:should|must) contain/i.test(message)
        ? "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character."
        : /email rate limit exceeded|over_email_send_rate_limit/i.test(message)
        ? "Confirmation emails are temporarily unavailable. Please try again later or contact support. Do not repeatedly submit the form."
        : (window.PortalMessages?.explain(error,"signup") ?? "We couldn't complete this action. Please try again or contact support.");
    } finally {
      registrationPending = false;
      submitButton.disabled = false;
    }
  });
};
