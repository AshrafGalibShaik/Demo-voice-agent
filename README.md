# Demo-voice-agent

A voice customer care agent for GoSahaja. Click one button, the agent comes up and talks. It speaks Telugu and English.

It answers questions, checks live prices and stock on gosahaja.com, takes orders, tracks and cancels orders, and notes complaints. **Orders are demo only.** Nothing is sent to the shop, and everything is forgotten when the demo closes.

## Run it
1. Install [Node.js](https://nodejs.org) 22 or newer. There are no packages to install.
2. Copy `key.example.txt` to `key.txt`. Paste a free key from [Google AI Studio](https://aistudio.google.com/apikey) after `KEY=`. Leave billing off, so it can't charge you.
3. Double-click `start-demo.bat`, or run `node server.mjs` and open http://localhost:4620.
4. Click **Talk to us** and allow the microphone.

`key.txt` is ignored by git. Never commit it.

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
- `server.mjs`: local server that keeps the key off the page
- `public/`: the page

Tests: `node --test "test/*.test.mjs"`

Fonts: Figtree and Baloo Tammudu 2, both under the SIL Open Font License.
