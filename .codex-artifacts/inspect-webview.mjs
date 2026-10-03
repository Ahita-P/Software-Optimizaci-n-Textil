import { readFileSync, writeFileSync } from 'node:fs';
const tabs = await (await fetch('http://127.0.0.1:9222/json')).json();
const tab = tabs.find(t => t.type === 'page') || tabs[0];
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 0;
const pending = new Map();
ws.onmessage = event => {
  const message = JSON.parse(event.data);
  if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); }
};
const call = (method, params = {}) => new Promise(resolve => {
  const id = ++nextId; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params }));
});
const [action, input] = process.argv.slice(2);
try {
  if (action === 'navigate') {
    console.log(await call('Page.navigate', { url: 'http://tauri.localhost/' + input }));
    await new Promise(resolve => setTimeout(resolve, 2000));
  } else if (action === 'screenshot') {
    const result = await call('Page.captureScreenshot', { format: 'png' });
    writeFileSync(input, Buffer.from(result.result.data, 'base64'));
    console.log(input);
  } else {
    const result = await call('Runtime.evaluate', { expression: action === 'evaluate-file' ? readFileSync(input, 'utf8') : input, returnByValue: true, awaitPromise: true });
    console.log(JSON.stringify(result.result?.result?.value ?? result, null, 2));
  }
} finally { ws.close(); }
