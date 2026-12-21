#!/usr/bin/env node
/**
 * Zero-dependency read-only Chrome DevTools Protocol (CDP) inspector for
 * local router admin interfaces.
 *
 * Requires Node.js 22+ (built-in fetch and WebSocket) and a visible isolated
 * Chrome instance started with --remote-debugging-port=<port>.
 *
 * Security: Password, pre-shared key, passphrase, and PIN values are always
 * redacted as "[REDACTED]" before returning data from the page.
 *
 * Usage:
 *   node router-cdp.mjs [--port 9333] [--host 192.168.1.1] inspect
 *   node router-cdp.mjs [--port 9333] [--host 192.168.1.1] text
 *   node router-cdp.mjs [--port 9333] [--host 192.168.1.1] screenshot <out.png>
 */

import fs from 'node:fs';

function parseArgs(argv) {
  let port = 9333;
  let host = '192.168.1.1';
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
        throw new Error(`Invalid --port value: ${argv[i]}`);
      }
      port = parsed;
    } else if (arg === '--host' && argv[i + 1]) {
      host = argv[++i];
    } else if (arg === '--help' || arg === '-h') {
      positional.push('help');
    } else {
      positional.push(arg);
    }
  }

  return { port, host, cmd: positional[0] || 'help', rest: positional.slice(1) };
}

function usage() {
  return [
    'Usage: node router-cdp.mjs [--port 9333] [--host 192.168.1.1] <command>',
    '',
    'Commands:',
    '  inspect              List headings, nav items, and form controls (masked)',
    '  text                 Dump visible innerText across main doc & same-origin iframes',
    '  screenshot <out.png> Save a PNG screenshot of the active router tab',
  ].join('\n');
}

async function getTarget(port, host) {
  const res = await fetch(`http://127.0.0.1:${port}/json`);
  if (!res.ok) throw new Error(`CDP /json returned HTTP ${res.status}`);
  const targets = await res.json();
  const pages = targets.filter((t) => t.type === 'page');
  if (pages.length === 0) throw new Error('No open Chrome page targets found');
  return pages.find((p) => (p.url || '').includes(host)) || pages[0];
}

function createClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();

    ws.addEventListener('open', () => {
      resolve({
        send(method, params = {}) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        close() {
          ws.close();
        },
      });
    });

    ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
      }
    });

    ws.addEventListener('error', (err) => reject(err));
  });
}

async function runInPage(client, expression) {
  const result = await client.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails));
  }
  return result.result.value;
}

const INSPECT_EXPR = `(() => {
  const isSensitive = (el) => {
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (type === 'password') return true;
    if (['checkbox', 'radio', 'button', 'submit', 'reset'].includes(type)) return false;
    const meta = [
      el.id,
      el.name,
      el.getAttribute('placeholder'),
      el.getAttribute('aria-label'),
    ].filter(Boolean).join(' ').toLowerCase();
    return /presharedkey|wpa.*key|wepkey|passphrase|password|passwd|pwd|secret|pincode|\\bpin\\b/.test(meta);
  };

  const visible = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const win = el.ownerDocument?.defaultView || window;
    const style = win.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const getLabel = (el) => {
    if (el.id) {
      const lbl = el.ownerDocument.querySelector('label[for="' + CSS.escape(el.id) + '"]');
      if (lbl) return lbl.innerText.trim().replace(/\\s+/g, ' ').slice(0, 120);
    }
    const tr = el.closest('tr');
    if (tr) {
      const cell = tr.querySelector('td, th');
      if (cell && cell !== el.closest('td, th')) {
        return cell.innerText.trim().replace(/\\s+/g, ' ').slice(0, 120);
      }
    }
    return '';
  };

  const scanDoc = (doc, framePath) => {
    const out = {
      framePath,
      url: doc.location?.href || '',
      title: doc.title || '',
      headings: [],
      nav: [],
      controls: [],
      frames: [],
    };

    for (const h of doc.querySelectorAll('h1, h2, h3, h4')) {
      if (!visible(h)) continue;
      const text = h.innerText.trim().replace(/\\s+/g, ' ');
      if (text) out.headings.push(text.slice(0, 140));
    }

    for (const a of doc.querySelectorAll('a, [role="tab"], li[onclick], div[onclick], span[onclick]')) {
      if (!visible(a)) continue;
      const text = (a.innerText || a.textContent || '').trim().replace(/\\s+/g, ' ');
      if (text && text.length <= 80 && !out.nav.some((n) => n.text === text && n.id === (a.id || ''))) {
        out.nav.push({
          tag: a.tagName.toLowerCase(),
          id: a.id || '',
          text,
          href: a.getAttribute('href') || '',
        });
      }
    }

    for (const el of doc.querySelectorAll('input, select, button')) {
      if (!visible(el)) continue;
      const tag = el.tagName.toLowerCase();
      const type = (el.getAttribute('type') || '').toLowerCase();
      const item = {
        tag,
        type,
        id: el.id || '',
        name: el.getAttribute('name') || '',
        label: getLabel(el),
        disabled: Boolean(el.disabled),
        readOnly: Boolean(el.readOnly),
      };

      if (tag === 'button' || type === 'button' || type === 'submit') {
        item.text = (el.innerText || el.value || '').trim().replace(/\\s+/g, ' ').slice(0, 80);
      } else if (tag === 'select') {
        item.value = el.value;
        item.options = Array.from(el.options).map((o) => ({
          value: o.value,
          text: o.text.trim(),
          selected: o.selected,
        }));
      } else if (type === 'checkbox' || type === 'radio') {
        item.checked = Boolean(el.checked);
        item.value = el.value;
      } else {
        item.value = isSensitive(el) ? '[REDACTED]' : String(el.value || '').slice(0, 120);
      }
      out.controls.push(item);
    }

    for (const [idx, ifr] of Array.from(doc.querySelectorAll('iframe, frame')).entries()) {
      const fLabel = framePath + '/iframe[' + idx + ':' + (ifr.id || ifr.name || '') + ']';
      try {
        if (ifr.contentDocument) {
          out.frames.push(scanDoc(ifr.contentDocument, fLabel));
        }
      } catch {
        out.frames.push({
          framePath: fLabel,
          src: ifr.getAttribute('src') || '',
          error: 'cross-origin',
        });
      }
    }

    return out;
  };

  return scanDoc(document, 'main');
})()`;

const TEXT_EXPR = `(() => {
  const scan = (doc, framePath) => {
    const out = [{
      framePath,
      url: doc.location?.href || '',
      text: (doc.body?.innerText || '').replace(/\\n{3,}/g, '\\n\\n').trim().slice(0, 8000),
    }];
    for (const [idx, ifr] of Array.from(doc.querySelectorAll('iframe, frame')).entries()) {
      const fLabel = framePath + '/iframe[' + idx + ':' + (ifr.id || ifr.name || '') + ']';
      try {
        if (ifr.contentDocument) out.push(...scan(ifr.contentDocument, fLabel));
      } catch {
        out.push({ framePath: fLabel, url: '', text: '[cross-origin]' });
      }
    }
    return out;
  };
  return scan(document, 'main');
})()`;

async function main() {
  const { port, host, cmd, rest } = parseArgs(process.argv.slice(2));
  if (cmd === 'help') {
    console.log(usage());
    return;
  }

  const target = await getTarget(port, host);
  const client = await createClient(target.webSocketDebuggerUrl);
  try {
    if (cmd === 'inspect') {
      const data = await runInPage(client, INSPECT_EXPR);
      console.log(JSON.stringify({ targetUrl: target.url, ...data }, null, 2));
    } else if (cmd === 'text') {
      const data = await runInPage(client, TEXT_EXPR);
      console.log(JSON.stringify(data, null, 2));
    } else if (cmd === 'screenshot') {
      const outPath = rest[0];
      if (!outPath) throw new Error('Usage: screenshot <out.png>');
      const shot = await client.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
      console.log(`Saved screenshot to ${outPath}`);
    } else {
      throw new Error(`Unknown command: ${cmd}\n\n${usage()}`);
    }
  } finally {
    client.close();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
