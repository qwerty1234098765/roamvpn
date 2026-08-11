'use strict';

/* global roam */

const $ = (sel) => document.querySelector(sel);

let catalog = [];
let profiles = [];
let activeTab = 'catalog';
let selectedId = null;
let state = { connected: false, status: null, settings: { killSwitch: true } };
let sessionStart = null;

/* ---------- boot ---------- */
async function boot() {
  catalog = await roam.servers();
  profiles = await roam.profiles.list();
  state = await roam.vpn.state();
  state.settings = { ...(await roam.settings.get()), ...state.settings };
  if (state.connected) {
    const p = profiles.find((x) => x.id === state.profileId);
    selectedId = p ? p.id : null;
    sessionStart = state.startedAt;
  }

  roam.vpn.onState((s) => {
    state = s;
    const wasConnected = Boolean(state.status && state.status.connected);
    if (state.connected && !wasConnected) sessionStart = state.startedAt;
    if (!state.connected) sessionStart = null;
    renderStatus();
  });
  roam.vpn.onLog((line) => appendLog(line));
  const history = await roam.logs();
  history.forEach((l) => appendLog(l, false));

  renderList();
  renderStatus();
  bind();
  setInterval(tick, 1000);
}

/* ---------- list ---------- */
function renderList() {
  const q = $('#search').value.toLowerCase().trim();
  const container = $('#serverList');

  const profileByCatalog = {};
  profiles.forEach((p) => {
    if (p.country && !p.configPath && !p.endpoint) profileByCatalog[p.country] = p;
  });

  let rows = [];
  if (activeTab === 'catalog') {
    rows = catalog
      .filter((s) => {
        if (!q) return true;
        return (s.country + ' ' + s.city + ' ' + s.note + ' ' + s.streaming.join(' ')).toLowerCase().includes(q);
      })
      .map((s) => {
        const configured = profiles.find((p) => (p.name || '').toLowerCase() === (s.country + ' ' + s.city).toLowerCase());
        return `
          <div class="server ${selectedId === (configured ? configured.id : 'cat-' + s.id) ? 'selected' : ''}"
               data-id="${configured ? configured.id : 'cat-' + s.id}" data-catalog="${s.id}">
            <span class="flag">${s.flag}</span>
            <div class="info">
              <div class="name">${s.city}, ${s.country}</div>
              <div class="meta">${s.protocol} · ${s.latencyMs} ms · ${s.load}% load</div>
            </div>
            <span class="badge ${configured ? 'configured' : 'catalog'}">${configured ? '✓ READY' : 'NEEDS CONFIG'}</span>
          </div>`;
      });
  } else {
    rows = profiles
      .filter((p) => {
        if (!q) return true;
        return (p.name + ' ' + p.country).toLowerCase().includes(q);
      })
      .map(
        (p) => `
          <div class="server ${selectedId === p.id ? 'selected' : ''}" data-id="${p.id}">
            <span class="flag">${p.flag || '📄'}</span>
            <div class="info">
              <div class="name">${escapeHtml(p.name)}</div>
              <div class="meta">${p.protocol} · ${p.configPath ? 'config file' : p.endpoint || 'built'}</div>
            </div>
            <span class="badge configured">${p.protocol === 'wireguard' ? 'WG' : 'OVPN'}</span>
          </div>`
      );
  }

  container.innerHTML =
    rows.join('') ||
    '<div class="empty">Nothing here yet.<br/>Search differently or add a server below.</div>';
}

function selectServer(id, catalogId) {
  selectedId = id;
  const profile = profiles.find((p) => p.id === id);
  renderList();
  const cur = $('#statusCurrent');
  if (profile) {
    const cat = catalog.find((s) => (s.country + ' ' + s.city).toLowerCase() === (profile.name || '').toLowerCase());
    cur.querySelector('.flag').textContent = cat ? cat.flag : profile.flag || '🌐';
    cur.querySelector('.sc-name').textContent = profile.name;
    cur.querySelector('.sc-meta').textContent =
      profile.configPath
        ? `Using config: ${profile.configPath}`
        : `WireGuard · ${profile.endpoint || 'built'}`;
  } else {
    const cat = catalog.find((s) => s.id === catalogId);
    if (cat) {
      cur.querySelector('.flag').textContent = cat.flag;
      cur.querySelector('.sc-name').textContent = `${cat.city}, ${cat.country}`;
      cur.querySelector('.sc-meta').textContent = 'No keys configured — import a .conf for this server to connect.';
    }
  }
}

/* ---------- status ---------- */
function renderStatus() {
  const connected = state.connected;
  const sv = $('#statusValue');
  sv.textContent = connected ? 'Connected' : 'Disconnected';
  sv.className = 'status-value ' + (connected ? 'on' : 'off');
  $('#statusOrb').className = 'status-orb ' + (connected ? 'on' : '');

  const btn = $('#btnConnect');
  btn.textContent = connected ? 'Disconnect' : 'Connect';
  btn.className = 'big-btn ' + (connected ? 'connected' : 'disconnected');
  btn.disabled = connected ? false : !selectedId;

  const st = state.status || {};
  $('#pubIp').textContent = st.publicIp || '—';
  $('#exitCountry').textContent = st.countryGuess || (connected ? '🌐 remote' : '—');
  $('#protocol').textContent = st.detail ? st.detail.protocol : '—';

  const profile = profiles.find((p) => p.id === state.profileId);
  if (profile && !connected) {
    // nothing
  }
}

function tick() {
  const ss = $('#session');
  if (sessionStart) {
    const s = Math.floor((Date.now() - sessionStart) / 1000);
    ss.textContent = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':');
  } else {
    ss.textContent = '00:00:00';
  }

  // tunnel activity — real rx/tx deltas when available, else gentle noise
  const detail = state.status && state.status.detail;
  if (state.connected) {
    const rx = detail && detail.rxBytes ? detail.rxBytes : Math.random() * 20 + 5;
    const tx = detail && detail.txBytes ? detail.txBytes : Math.random() * 4 + 1;
    $('#speedRx').textContent = `▼ ${(rx / 1024 / 1024).toFixed(1)} MB`;
    $('#speedTx').textContent = `▲ ${(tx / 1024 / 1024).toFixed(1)} MB`;
    $('#speedBar').style.width = Math.min(96, 20 + (rx % 60)) + '%';
  } else {
    $('#speedRx').textContent = '▼ 0';
    $('#speedTx').textContent = '▲ 0';
    $('#speedBar').style.width = '0%';
  }
}

/* ---------- log ---------- */
function appendLog(line, scroll = true) {
  const body = $('#logBody');
  const div = document.createElement('div');
  div.className = 'line ' + logClass(line);
  div.textContent = line;
  body.appendChild(div);
  while (body.children.length > 300) body.removeChild(body.firstChild);
  if (scroll) body.scrollTop = body.scrollHeight;
}
function logClass(line) {
  if (/error|failed|warning|reject|could not|unreachable/i.test(line)) return 'err';
  if (/connected|disconnected|tunnel is up|armed/i.test(line) && !/disconnected\./.test(line)) return 'ok';
  if (/warn/i.test(line)) return 'warn';
  return '';
}

/* ---------- connect / disconnect ---------- */
async function onConnect() {
  if (state.connected) {
    await roam.vpn.disconnect();
    return;
  }
  if (!selectedId) return;
  const profile = profiles.find((p) => p.id === selectedId);
  if (!profile) {
    appendLog('[ui] This catalog server has no keys yet. Click "Import config…" and pick a .conf from your own server, or add it manually.', true);
    appendLog('[ui] hint: run the server setup guide from the README to create one.', true);
    return;
  }
  const btn = $('#btnConnect');
  btn.disabled = true;
  btn.textContent = 'Connecting…';
  try {
    await roam.vpn.connect(profile.id);
  } catch (err) {
    appendLog('[ui] connect failed: ' + (err && err.message ? err.message : err));
  } finally {
    btn.disabled = false;
  }
}

/* ---------- manual server modal ---------- */
function openModal() {
  $('#modalMask').classList.remove('hidden');
}
function closeModal() {
  $('#modalMask').classList.add('hidden');
}
async function saveManual() {
  const name = $('#mName').value.trim();
  const endpoint = $('#mEndpoint').value.trim();
  const pub = $('#mPub').value.trim();
  const priv = $('#mPriv').value.trim();
  if (!name || !endpoint || !pub || !priv) {
    appendLog('[ui] manual server needs a name, endpoint and both keys.', true);
    return;
  }
  const profile = await roam.profiles.add({
    name,
    protocol: 'wireguard',
    endpoint,
    publicKey: pub,
    privateKey: priv,
    dns: $('#mDns').value.trim() || null,
    country: name,
    flag: '🌐',
  });
  profiles = await roam.profiles.list();
  closeModal();
  selectServer(profile.id, null);
  ['mName', 'mEndpoint', 'mPub', 'mPriv', 'mDns'].forEach((id) => ($('#' + id).value = ''));
  appendLog(`[ui] added manual server "${name}". Press Connect when ready.`, true);
}

/* ---------- events ---------- */
function bind() {
  $('#search').addEventListener('input', renderList);
  document.querySelectorAll('.tab').forEach((t) =>
    t.addEventListener('click', () => {
      activeTab = t.dataset.tab;
      document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === t));
      renderList();
    })
  );
  $('#serverList').addEventListener('click', (e) => {
    const row = e.target.closest('.server');
    if (!row) return;
    selectServer(row.dataset.id, row.dataset.catalog);
  });
  $('#btnConnect').addEventListener('click', onConnect);
  $('#btnImport').addEventListener('click', async () => {
    const created = await roam.profiles.import();
    if (created) {
      profiles = await roam.profiles.list();
      selectServer(created.id, null);
    }
  });
  $('#btnManual').addEventListener('click', openModal);
  $('#mCancel').addEventListener('click', closeModal);
  $('#mSave').addEventListener('click', saveManual);
  $('#modalMask').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
  $('#btnClearLog').addEventListener('click', () => ($('#logBody').innerHTML = ''));
  $('#killSwitch').addEventListener('change', async (e) => {
    await roam.settings.set({ killSwitch: e.target.checked });
    appendLog(`[ui] kill switch ${e.target.checked ? 'enabled' : 'disabled'}.`, true);
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

boot();
