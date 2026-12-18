/**
 * Oonvale waitlist → Google Sheet
 *
 * 1. Nayi Google Sheet banao (naam: "Oonvale Waitlist").
 * 2. Extensions → Apps Script kholo, yeh poora code paste karo, Save karo.
 * 3. Deploy → New deployment → type "Web app"
 *      Execute as: Me
 *      Who has access: Anyone
 *    Deploy dabao, permission allow karo, "Web app URL" copy karo.
 * 4. Woh URL script.js ke WAITLIST_URL mein daalo.
 */

const SHEET_NAME = "Waitlist";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+91[6-9]\d{9}$/;

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const name = String(data.name || "").trim().slice(0, 80);
    const contact = String(data.contact || "").trim().slice(0, 120);

    // Sirf sahi email ya Indian WhatsApp number hi save hoga
    let type;
    if (EMAIL_RE.test(contact)) type = "email";
    else if (PHONE_RE.test(contact)) type = "whatsapp";
    else return json_({ ok: false, error: "invalid contact" });

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      let sheet = ss.getSheetByName(SHEET_NAME);
      if (!sheet) {
        sheet = ss.insertSheet(SHEET_NAME);
        sheet.appendRow(["Time", "Name", "Contact", "Type", "Source"]);
        sheet.setFrozenRows(1);
      }

      // Same contact dobara aaye toh nayi row nahi
      const last = sheet.getLastRow();
      if (last > 1) {
        const existing = sheet.getRange(2, 3, last - 1, 1).getValues().flat().map(String);
        if (existing.indexOf(contact) !== -1) return json_({ ok: true, duplicate: true });
      }

      sheet.appendRow([new Date(), safe_(name), safe_(contact), type, "oonvale.in"]);
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: "server error" });
  }
}

// Text ko formula ki tarah chalne se rokta hai (=, +, -, @ se shuru hone wala)
function safe_(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
