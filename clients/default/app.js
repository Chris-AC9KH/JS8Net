const statusEl = document.getElementById("ws-status");
const stationEl = document.getElementById("station");
const offsetEl = document.getElementById("audio-offset");
const decodesEl = document.getElementById("decodes");
const canvas = document.getElementById("waterfall");
const ctx = canvas.getContext("2d");

let ws = null;
let audioFreqHz = 1500;
let lastBinHz = 5.86;
let floorDb = -60;
let allRigModels = [];

function colorMap(db, minDb, maxDb) {
  const norm = Math.max(0, Math.min(1, (db - minDb) / Math.max(10, maxDb - minDb)));
  const r = Math.round(Math.min(255, Math.max(0, 255 * (norm * 1.9 - 0.55))));
  const g = Math.round(Math.min(255, Math.max(0, 255 * Math.sin(norm * Math.PI))));
  const b = Math.round(Math.min(255, Math.max(0, 255 * (0.15 + 0.85 * Math.sin(norm * Math.PI * 0.7)))));
  return `rgb(${r},${g},${b})`;
}

function drawSpectrumRow(bins, binHz) {
  if (!bins || !bins.length) return;
  lastBinHz = binHz || lastBinHz;
  const maxBins = Math.min(bins.length, Math.max(128, Math.round(3500 / lastBinHz)));
  if (canvas.width !== maxBins) canvas.width = maxBins;

  const slice = bins.slice(0, maxBins);
  const sorted = [...slice].sort((a, b) => a - b);
  const p20 = sorted[Math.floor(sorted.length * 0.2)];
  floorDb = floorDb * 0.85 + p20 * 0.15;

  ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height - 1, 0, 1, canvas.width, canvas.height - 1);
  for (let x = 0; x < maxBins; x++) {
    ctx.fillStyle = colorMap(slice[x], floorDb - 3, floorDb + 35);
    ctx.fillRect(x, 0, 1, 1);
  }
}

function appendDecode(ev) {
  const tr = document.createElement("tr");
  const utc = String(ev.utc || 0).padStart(6, "0");
  tr.innerHTML = `
    <td>${utc}</td>
    <td>${ev.snr > 0 ? "+" + ev.snr : ev.snr} dB</td>
    <td>${ev.xdt}s</td>
    <td>${ev.frequency} Hz</td>
    <td>${ev.mode}</td>
    <td>${ev.data.replace(/</g, "&lt;")}</td>
  `;
  decodesEl.appendChild(tr);
  decodesEl.parentElement.parentElement.scrollTop = decodesEl.parentElement.parentElement.scrollHeight;
}

canvas.addEventListener("click", (e) => {
  const rect = canvas.getBoundingClientRect();
  const bin = Math.round(((e.clientX - rect.left) / rect.width) * canvas.width);
  audioFreqHz = Math.round(bin * lastBinHz);
  offsetEl.textContent = `Offset: ${audioFreqHz} Hz`;
});

document.getElementById("tx-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const fd = new FormData(e.target);
  const text = (fd.get("text") || "").toString().trim();
  const to = (fd.get("to") || "").toString().trim().toUpperCase();
  if (!text) return;
  ws.send(JSON.stringify({ cmd: "tx", selected_call: to, text, audio_freq_hz: audioFreqHz }));
  e.target.elements.text.value = "";
});

document.getElementById("stop-tx").addEventListener("click", () => {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ cmd: "stop_tx" }));
});

/* Settings Dialog Logic */
const dialog = document.getElementById("settings-dialog");
const rigSelect = document.getElementById("cfg-rig-model");
const rigFilter = document.getElementById("cfg-rig-filter");
const cfgStatus = document.getElementById("cfg-status");

function renderRigOptions(filterText, selectedId) {
  const q = (filterText || "").toLowerCase().trim();
  const filtered = q
    ? allRigModels.filter(r => `${r.id} ${r.mfg} ${r.model}`.toLowerCase().includes(q))
    : allRigModels;
  rigSelect.innerHTML = filtered
    .map(r => `<option value="${r.id}" ${r.id === selectedId ? "selected" : ""}>[${r.id}] ${r.mfg} ${r.model}</option>`)
    .join("");
}

rigFilter.addEventListener("input", () => {
  renderRigOptions(rigFilter.value, Number(rigSelect.value));
});

document.getElementById("open-settings").addEventListener("click", async () => {
  cfgStatus.textContent = "Loading devices...";
  dialog.showModal();
  const [devRes, cfgRes] = await Promise.all([fetch("/api/devices"), fetch("/api/config")]);
  const devs = await devRes.json();
  const cfg = await cfgRes.json();

  allRigModels = devs.rig_models || [];
  renderRigOptions("", Number(cfg.rig_model));

  document.getElementById("serial-ports-list").innerHTML = (devs.serial_ports || [])
    .map(p => `<option value="${p}">`).join("");

  const fillAudio = (elId, list, current) => {
    document.getElementById(elId).innerHTML = `<option value="">(System Default)</option>` +
      (list || []).map(d => `<option value="${d.name}" ${d.name === current ? "selected" : ""}>${d.name}</option>`).join("");
  };
  fillAudio("cfg-audio-in", devs.audio_in, cfg.audio_in);
  fillAudio("cfg-audio-out", devs.audio_out, cfg.audio_out);

  document.getElementById("cfg-callsign").value = cfg.callsign || "";
  document.getElementById("cfg-grid").value = cfg.grid || "";
  document.getElementById("cfg-enable-rig").checked = !!cfg.enable_rig;
  document.getElementById("cfg-rig-port").value = cfg.rig_port || "";
  document.getElementById("cfg-rig-baud").value = String(cfg.rig_baud || 38400);
  document.getElementById("cfg-enable-audio").checked = !!cfg.enable_audio;
  cfgStatus.textContent = "";
});

document.getElementById("close-settings").addEventListener("click", () => dialog.close());

document.getElementById("cfg-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  cfgStatus.textContent = "Applying & restarting engine...";
  const payload = {
    callsign: document.getElementById("cfg-callsign").value.trim().toUpperCase() || "N0CALL",
    grid: document.getElementById("cfg-grid").value.trim().toUpperCase(),
    enable_rig: document.getElementById("cfg-enable-rig").checked,
    rig_model: Number(rigSelect.value || 2),
    rig_port: document.getElementById("cfg-rig-port").value.trim(),
    rig_baud: Number(document.getElementById("cfg-rig-baud").value || 38400),
    enable_audio: document.getElementById("cfg-enable-audio").checked,
    audio_in: document.getElementById("cfg-audio-in").value,
    audio_out: document.getElementById("cfg-audio-out").value,
  };
  const res = await fetch("/api/config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const out = await res.json();
  cfgStatus.textContent = out.ok ? "Saved & active!" : `Error: ${out.message}`;
  if (out.ok) {
    stationEl.textContent = `${payload.callsign}${payload.grid ? " (" + payload.grid + ")" : ""}`;
  }
});

function connect() {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${proto}//${location.host}/ws`);
  ws.onopen = () => { statusEl.textContent = "CONNECTED"; statusEl.classList.add("ok"); };
  ws.onclose = () => { statusEl.textContent = "DISCONNECTED"; statusEl.classList.remove("ok"); setTimeout(connect, 2000); };
  ws.onmessage = (msg) => {
    const ev = JSON.parse(msg.data);
    if (ev.type === "hello") {
      stationEl.textContent = `${ev.callsign}${ev.grid ? " (" + ev.grid + ")" : ""}`;
      decodesEl.innerHTML = "";
      (ev.history || []).forEach(appendDecode);
    } else if (ev.type === "spectrum") {
      drawSpectrumRow(ev.bins, ev.bin_hz);
    } else if (ev.type === "decoded") {
      appendDecode(ev);
    }
  };
}

connect();
