# Kirana Ledger: Voice Udhaar

A voice-first ledger for kirana (small grocery) shop owners. The owner speaks an udhaar (credit) or jama (repayment) entry in Hindi or Hinglish. The app confirms it aloud, saves it after a spoken yes, answers balance questions by voice, and prepares month-end payment reminders with a UPI link and QR code.

Built for the Scaler x Wispr Flow hackathon, Round 2.

## Run it

Requires Docker Desktop.

```powershell
docker compose up --build
```

Then open http://localhost:8090 in **Chrome or Edge**. Allow microphone access when asked.

No API keys are needed. Nothing is sent to a server; data stays in the browser (localStorage).

## Try the core flow

1. Click **Bolein** and say: "Sharma ji ne 350 ka saman liya, udhaar."
2. The app reads back: "Sharma ji, 350 rupaye udhaar, theek hai?" Say **haan** (or click Haan) to save.
3. Say: "Sharma ji ka kitna baaki hai?" to hear the balance.
4. Say "galat ho gaya, undo" to undo the last entry.
5. Open the **Month-end** tab, enter a UPI ID, and check the reminders.

No microphone? Open the **Demo simulator** (top right). It runs the same flow with buttons, including a mic-failure test.

## How it works

- `parser.js`: reads amounts (digits and Hindi number words such as *dedh sau* = 150), intent (udhaar, jama, balance, undo) and customer names, with fuzzy matching so "Sarma" finds "Sharma ji".
- `app.js`: the conversation state machine (IDLE, CLARIFYING, CONFIRMING, EDITING, SAVED). It never saves without a spoken or clicked yes, and asks one question when something is missing.
- `index.html`, `styles.css`: a plain, high-contrast interface for shopkeepers.

## Tests

```powershell
node parser.test.js
```

## Notes

- Voice input uses the browser's Web Speech API. It works in Chrome and Edge.
- The WhatsApp voice note is simulated with the browser's speech output. It is not a real WhatsApp voice message.
- The QR code loads from a CDN. If you are offline, the UPI link is shown as text instead.
