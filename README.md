# Oonvale — Coming Soon page (simple HTML/CSS)

Sirf 4 files hain, koi build ya framework nahi:

| File | Kya hai |
|---|---|
| `index.html` | Poora page |
| `style.css` | Design (brand colours, fonts, mobile layout) |
| `script.js` | Sirf waitlist form ke liye thoda JavaScript |
| `favicon.svg` | Browser tab ka icon (OO monogram) |
| `Code.gs` | Google Sheet mein signups save karne wala script (site ka hissa nahi) |

Local dekhne ke liye bas `index.html` ko browser mein double-click karke khol lo.

## 1. Waitlist ke liye Google Sheet (5 min)

1. Nayi Google Sheet banao: **Oonvale Waitlist**
2. **Extensions → Apps Script**, `Code.gs` ka poora code paste karo, Save karo
3. **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Permission allow karo aur **Web app URL** copy karo
5. `script.js` ki pehli line mein `PASTE_YOUR_APPS_SCRIPT_WEB_APP_URL_HERE` ki jagah woh URL daalo

Har signup Sheet ke "Waitlist" tab mein nayi row ban jayega. Same email/number dobara aaye toh duplicate row nahi banegi.

## 2. Free hosting (inme se koi ek)

**GitHub Pages**
1. Naya repo banao, yeh files upload karo
2. Settings → Pages → Branch: `main`, folder `/ (root)` → Save
3. Settings → Pages → Custom domain: `oonvale.in` → Save, "Enforce HTTPS" on karo

**Netlify / Vercel**
- Folder ko drag-and-drop karke deploy karo (netlify.com → Add new site → Deploy manually), phir Domain settings mein `oonvale.in` add karo

## 3. oonvale.in jodna

Hosting jo DNS records bataye (GitHub Pages ke liye 4 `A` records `@` pe aur ek `CNAME` `www` pe), woh apne domain registrar ke DNS panel mein daalo. 10 min se kuch ghante lag sakte hain.

## Test

Live site pe apna number daal ke "Join the waitlist" dabao. Google Sheet mein row aani chahiye.
