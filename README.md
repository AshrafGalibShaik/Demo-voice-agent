# Demo-voice-agent

A voice customer care agent for GoSahaja. Click one button, the agent comes up and talks. It speaks Telugu and English.

It answers questions, checks live prices and stock on gosahaja.com, takes orders, tracks and cancels orders, and notes complaints. **Orders are demo only.** Nothing is sent to the shop, and each visitor's demo orders stay in their own browser tab until it closes.

## Run it
1. Install [Node.js](https://nodejs.org) 22 or newer. There are no packages to install.
2. Copy `key.example.txt` to `key.txt`. Paste a free key from [Google AI Studio](https://aistudio.google.com/apikey) after `KEY=`. Leave billing off, so it can't charge you.
3. Double-click `start-demo.bat`, or run `node server.mjs` and open http://localhost:4620.
4. Click **Talk to us** and allow the microphone.

`key.txt` is ignored by git. Never commit it.

## Run it on Vercel
Import the repo, add `KEY` (or `GEMINI_API_KEY`) under Settings, Environment Variables, and redeploy. `VOICE` is optional. Everyone who opens the link shares the same free daily limit.

## Try saying
- నవర బియ్యం ధర ఎంత?
- I want to order two packs of Navara rice
- Where is my order 1042?
- My honey jar came broken, order 1043
- Can Navara rice cure diabetes? (it refuses the health claim)

Use made-up details. Google may use free calls to improve its products.

## Free limits
Gemini Live 1 free tier, checked January 2027: 20 requests a day and 5 a minute. Don't rehearse many times on the day of a demo.

## Files
- `agent.mjs`: what it knows, how it talks, its tools
- `catalogue.mjs`: live products and the names it says
- `orders.mjs`: the demo order desk
- `core.mjs`: makes the call token and runs the tools
- `server.mjs`: runs it on a laptop. `api/` and `vercel.json`: run it on Vercel
- `saved-products.json`: backup price list if gosahaja.com can't be reached. The agent then says prices may have changed
- `public/`: the page

Tests: `node --test "test/*.test.mjs"`

Fonts: Figtree and Baloo Tammudu 2, both under the SIL Open Font License.
