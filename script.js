// Paste your Google Apps Script "Web app" URL here (see README)
const WAITLIST_URL = "https://script.google.com/macros/s/AKfycby4xE3SVf3R2bwMXBhmrq_06sBjystb1hC3DxqSJK8J8KfzIjZyJtuhZH5aTt4Unw0/exec";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Indian mobile: optional +91 / 91 / 0, then 10 digits starting 6-9
const PHONE_RE = /^(?:\+?91|0)?[6-9]\d{9}$/;

const form = document.getElementById("waitlist-form");
const done = document.getElementById("waitlist-done");
const errorEl = form.querySelector(".error");
const button = form.querySelector("button");

function showError(msg) {
  errorEl.textContent = msg;
  errorEl.hidden = false;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorEl.hidden = true;

  const name = form.name.value.trim().slice(0, 80);
  const raw = form.contact.value.trim().slice(0, 120);
  const digits = raw.replace(/[\s-]/g, "");

  // A bot filled the honeypot: show "done" without saving
  if (form.company.value) {
    form.hidden = true;
    done.hidden = false;
    return;
  }

  let contact, type;
  if (EMAIL_RE.test(raw)) {
    contact = raw.toLowerCase();
    type = "email";
  } else if (PHONE_RE.test(digits)) {
    contact = "+91" + digits.slice(-10);
    type = "whatsapp";
  } else {
    showError("Please enter a valid email or a 10-digit WhatsApp number.");
    return;
  }

  button.disabled = true;
  button.textContent = "Joining…";

  try {
    // Sent as text/plain so the browser skips the CORS preflight
    const res = await fetch(WAITLIST_URL, {
      method: "POST",
      body: JSON.stringify({ name, contact, type, source: "oonvale.in" }),
    });
    const json = await res.json();
    if (!json.ok) throw new Error();
    form.hidden = true;
    done.hidden = false;
  } catch {
    showError("Couldn't save that right now. Please try again in a moment.");
    button.disabled = false;
    button.textContent = "Join the waitlist";
  }
});
