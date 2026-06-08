# Widget Install (Client + Internal) — Kalibri Studios Chatbot Widget

## What the client receives
The client gets a single embed snippet from:
Dashboard → Widget Install

They copy/paste it into their website before `</body>`.

They do NOT need to configure any keys or API URLs.

---

## What is the widget key?
Each client has a unique `widget_key` stored in `profiles.widget_key`.

It's a public identifier (NOT a secret like a password).
Its job is to let the public widget load the correct business configuration and attribute conversations to the right client.

The embed code includes it as a `data-widget-key` attribute:
```html
<script
  src="https://k-ai.kalibristudios.ai/widget/kalibri-widget.js"
  data-widget-key="CLIENT_WIDGET_KEY">
</script>
```

---

## Where does the widget key come from?
`widget_key` is set during onboarding and stored in `profiles.widget_key`.
Clients find their embed snippet on the Dashboard → Widget Install page.

---

## What domain does the widget load from?
The embed snippet points to the hosted app domain:

`NEXT_PUBLIC_APP_URL` (set in Vercel and `.env.local`)

Production: `https://k-ai.kalibristudios.ai`

The widget JS is served by a Next.js route handler at `/widget/kalibri-widget.js`.
The API URL (`NEXT_PUBLIC_CHATBOT_API_URL`) is injected server-side — clients never
need to configure it.

---

## How the public widget loads client settings
On load, the widget calls the Python backend:
`GET /widget-config?key=WIDGET_KEY`

This returns:
- `business_name`
- `primary_color`
- `widget_enabled`
- `logo_url`

The backend uses Supabase service role — works on any public website (no auth cookies needed).

---

## How conversations work
Every message the widget sends calls:
`POST /chat` with `{ widget_key, session_id, message }`

`session_id` is generated client-side (`crypto.randomUUID()`) and stored in `sessionStorage`.
A new browser tab = a new session = a new lead record (intentional behavior).

---

## Troubleshooting

### Widget doesn't appear on client site
- Confirm snippet is placed before `</body>`
- Open the script URL directly in a browser — it should return JavaScript
- Confirm `NEXT_PUBLIC_APP_URL` in Vercel is set correctly (production domain)

### Widget appears but shows no business name / wrong color
- Confirm `profiles.widget_key` matches the key in the snippet
- Confirm `profiles.business_name` and `profiles.primary_color` are populated
- Confirm the Python backend (`NEXT_PUBLIC_CHATBOT_API_URL`) is reachable

### Widget enabled = false
- Check `profiles.widget_enabled` for that client — if false, the widget silently does not render

---

## Key rotation policy
If a client suspects abuse or their key was exposed:
- Generate a new `widget_key` in `profiles`
- Their old embed snippet stops working
- They must paste the new snippet from Dashboard → Widget Install
