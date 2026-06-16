'use strict';

// ── Tab switching ─────────────────────────────────────────────
document.querySelectorAll('.nav-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach(t => { t.classList.remove('active'); t.classList.add('hidden'); });
    btn.classList.add('active');
    const el = document.getElementById(`tab-${btn.dataset.tab}`);
    el.classList.remove('hidden');
    el.classList.add('active');
  });
});

// ── Business status ───────────────────────────────────────────
async function refreshBusinesses() {
  try {
    const { businesses } = await api('/api/businesses');
    const label = document.getElementById('biz-label');
    if (!businesses.length) { label.textContent = 'No data ingested'; return; }
    label.textContent = businesses.map(b => `${b.name} (${b.count})`).join(' · ');
  } catch (_) {}
}
refreshBusinesses();

// ── API helper ────────────────────────────────────────────────
async function api(path, body) {
  const opts = body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : { method: 'GET' };
  const res = await fetch(path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  return data;
}

// ── UI helpers ────────────────────────────────────────────────
function setLoading(btnId, loading) {
  const btn = document.getElementById(btnId);
  btn.disabled = loading;
  btn.querySelector('.btn-label').classList.toggle('hidden', loading);
  btn.querySelector('.btn-spinner').classList.toggle('hidden', !loading);
}

function showResult(id) {
  const el = document.getElementById(id);
  el.classList.remove('hidden');
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 5000);
}

// ── Render helpers ────────────────────────────────────────────
function confColor(c) {
  return c >= .75 ? 'var(--green)' : c >= .5 ? 'var(--yellow)' : 'var(--red)';
}

function renderConfidence(confidence, warning) {
  const pct = Math.round(confidence * 100);
  const col = confColor(confidence);
  return `
    <div class="confidence-row">
      <span class="conf-label">Confidence</span>
      <div class="conf-track"><div class="conf-fill" style="width:${pct}%;background:${col}"></div></div>
      <span class="conf-pct" style="color:${col}">${pct}%</span>
    </div>
    ${warning ? `<div class="warning-chip">⚠ ${warning}</div>` : ''}
  `;
}

function renderSentiment(b) {
  const total = (b.POSITIVE || 0) + (b.NEUTRAL || 0) + (b.NEGATIVE || 0);
  if (!total) return '<p style="color:var(--text-2)">No data.</p>';
  const pos = ((b.POSITIVE || 0) / total * 100).toFixed(1);
  const neu = ((b.NEUTRAL  || 0) / total * 100).toFixed(1);
  const neg = ((b.NEGATIVE || 0) / total * 100).toFixed(1);
  return `
    <div class="sentiment-row">
      <div class="seg seg-pos" style="width:${pos}%"></div>
      <div class="seg seg-neu" style="width:${neu}%"></div>
      <div class="seg seg-neg" style="width:${neg}%"></div>
    </div>
    <div class="sentiment-legend">
      <span class="legend-item"><span class="legend-dot" style="background:var(--green)"></span>${b.POSITIVE || 0} Positive (${pos}%)</span>
      <span class="legend-item"><span class="legend-dot" style="background:var(--yellow)"></span>${b.NEUTRAL || 0} Neutral (${neu}%)</span>
      <span class="legend-item"><span class="legend-dot" style="background:var(--red)"></span>${b.NEGATIVE || 0} Negative (${neg}%)</span>
    </div>
  `;
}

function renderThemes(themes) {
  if (!themes || !Object.keys(themes).length)
    return '<p style="color:var(--text-2);font-size:12px">Not enough data for theme clustering.</p>';
  return `<div class="themes-row">${Object.entries(themes).map(([, kws], i) => `
    <div class="theme-card">
      <div class="theme-label">Theme ${i + 1}</div>
      ${kws.map(k => `<span class="kw">${k}</span>`).join('')}
    </div>
  `).join('')}</div>`;
}

function renderSources(sources) {
  if (!sources?.length) return '<p style="color:var(--text-2);font-size:12px">No sources.</p>';
  return `<div class="sources-list">${sources.map(s => `
    <div class="source-card">
      <div class="source-meta">
        <span class="star-rating">${'★'.repeat(Math.round(s.rating))}${'☆'.repeat(5 - Math.round(s.rating))}</span>
        <span class="badge badge-${s.sentiment}">${s.sentiment}</span>
      </div>
      <div class="source-text">${s.text}</div>
    </div>
  `).join('')}</div>`;
}

function renderAskResult(data, container) {
  const total = (data.sentiment_breakdown.POSITIVE || 0) + (data.sentiment_breakdown.NEUTRAL || 0) + (data.sentiment_breakdown.NEGATIVE || 0);
  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div class="card-title">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="7" r="5.5" stroke="currentColor" stroke-width="1.4"/><path d="M7 5.5v.5m0 2.5v.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
          Answer
        </div>
      </div>
      <div class="card-body">
        <p class="answer-text">${data.answer}</p>
        ${renderConfidence(data.confidence, data.warning)}
      </div>
    </div>

    <div class="stats-row">
      <div class="stat-card">
        <div class="stat-value" style="color:var(--green)">${data.sentiment_breakdown.POSITIVE || 0}</div>
        <div class="stat-label">Positive Reviews</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:var(--yellow)">${data.sentiment_breakdown.NEUTRAL || 0}</div>
        <div class="stat-label">Neutral Reviews</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:var(--red)">${data.sentiment_breakdown.NEGATIVE || 0}</div>
        <div class="stat-label">Negative Reviews</div>
      </div>
      <div class="stat-card">
        <div class="stat-value" style="color:var(--blue)">${total}</div>
        <div class="stat-label">Sources Used</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2 3h10M2 7h10M2 11h6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
          Retrieved Sources
        </div>
      </div>
      <div class="card-body">${renderSources(data.sources)}</div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect x="2" y="8" width="2" height="4" rx=".5" fill="currentColor"/><rect x="6" y="5" width="2" height="7" rx=".5" fill="currentColor"/><rect x="10" y="2" width="2" height="10" rx=".5" fill="currentColor"/></svg>
          Sentiment Breakdown
        </div>
      </div>
      <div class="card-body">${renderSentiment(data.sentiment_breakdown)}</div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="4" cy="7" r="2" stroke="currentColor" stroke-width="1.4"/><circle cx="10" cy="4" r="2" stroke="currentColor" stroke-width="1.4"/><circle cx="10" cy="10" r="2" stroke="currentColor" stroke-width="1.4"/><path d="M6 7h1.5M8 4.8l-.5.5M8 9.2l-.5-.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>
          Theme Clusters
        </div>
      </div>
      <div class="card-body">${renderThemes(data.themes)}</div>
    </div>
  `;
}

// ── INGEST ────────────────────────────────────────────────────
document.getElementById('form-ingest').addEventListener('submit', async e => {
  e.preventDefault();
  setLoading('btn-ingest', true);
  const body = {
    business: document.getElementById('ingest-business').value.trim(),
    location: document.getElementById('ingest-location').value.trim(),
    limit:    parseInt(document.getElementById('ingest-limit').value) || 100,
    file:     document.getElementById('ingest-file').value.trim() || null,
  };
  try {
    const data = await api('/api/ingest', body);
    const container = document.getElementById('result-ingest');
    container.innerHTML = `
      <div class="success-banner">
        <div class="success-icon">✓</div>
        <div class="success-body">
          <strong>${data.count} reviews ingested for ${data.business}</strong>
          <p>Embeddings stored in ChromaDB · Metadata stored in SQLite · Ready to query</p>
        </div>
      </div>
    `;
    showResult('result-ingest');
    refreshBusinesses();
  } catch (err) { toast(err.message); }
  finally { setLoading('btn-ingest', false); }
});

// ── ASK ───────────────────────────────────────────────────────
document.getElementById('form-ask').addEventListener('submit', async e => {
  e.preventDefault();
  setLoading('btn-ask', true);
  const body = {
    business: document.getElementById('ask-business').value.trim(),
    location: document.getElementById('ask-location').value.trim(),
    query:    document.getElementById('ask-query').value.trim(),
  };
  try {
    const data = await api('/api/ask', body);
    const container = document.getElementById('result-ask');
    renderAskResult(data, container);
    showResult('result-ask');
  } catch (err) { toast(err.message); }
  finally { setLoading('btn-ask', false); }
});

// ── ANALYZE ───────────────────────────────────────────────────
document.getElementById('form-analyze').addEventListener('submit', async e => {
  e.preventDefault();
  setLoading('btn-analyze', true);
  const body = {
    business: document.getElementById('analyze-business').value.trim(),
    location: document.getElementById('analyze-location').value.trim(),
  };
  try {
    const data = await api('/api/analyze', body);
    const container = document.getElementById('result-analyze');
    const reviewHtml = data.reviews.map(r => `
      <div class="review-item">
        <div class="review-item-meta">
          <span class="review-author">${r.author}</span>
          <span class="review-rating">${'★'.repeat(Math.round(r.rating))}</span>
          <span class="badge badge-${r.sentiment}">${r.sentiment}</span>
        </div>
        <div class="review-text-sm">${r.text}</div>
      </div>
    `).join('');

    container.innerHTML = `
      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-value">${data.total}</div>
          <div class="stat-label">Total Reviews</div>
        </div>
        <div class="stat-card">
          <div class="stat-value" style="color:var(--green)">${data.sentiment_breakdown.POSITIVE || 0}</div>
          <div class="stat-label">Positive</div>
        </div>
        <div class="stat-card">
          <div class="stat-value" style="color:var(--yellow)">${data.sentiment_breakdown.NEUTRAL || 0}</div>
          <div class="stat-label">Neutral</div>
        </div>
        <div class="stat-card">
          <div class="stat-value" style="color:var(--red)">${data.sentiment_breakdown.NEGATIVE || 0}</div>
          <div class="stat-label">Negative</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">Sentiment Breakdown</div></div>
        <div class="card-body">${renderSentiment(data.sentiment_breakdown)}</div>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">Theme Clusters</div></div>
        <div class="card-body">${renderThemes(data.themes)}</div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">All Reviews</div>
          <span style="font-size:11px;color:var(--text-3)">${data.total} total</span>
        </div>
        <div class="card-body"><div class="reviews-scroll">${reviewHtml}</div></div>
      </div>
    `;
    showResult('result-analyze');
  } catch (err) { toast(err.message); }
  finally { setLoading('btn-analyze', false); }
});

// ── COMPARE ───────────────────────────────────────────────────
document.getElementById('form-compare').addEventListener('submit', async e => {
  e.preventDefault();
  setLoading('btn-compare', true);
  const body = {
    businesses: [
      document.getElementById('compare-biz-a').value.trim(),
      document.getElementById('compare-biz-b').value.trim(),
    ],
    location: document.getElementById('compare-location').value.trim(),
    query:    document.getElementById('compare-query').value.trim(),
  };
  try {
    const data = await api('/api/compare', body);
    const container = document.getElementById('result-compare');

    const colHtml = biz => `
      <div class="compare-col">
        <div class="compare-col-header">${biz.name}</div>
        <div class="card" style="border-radius:0 0 var(--r-lg) var(--r-lg)">
          <div class="card-body">
            <p class="answer-text">${biz.answer}</p>
            ${renderConfidence(biz.confidence, biz.warning)}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Sentiment</div></div>
          <div class="card-body">${renderSentiment(biz.sentiment_breakdown)}</div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Themes</div></div>
          <div class="card-body">${renderThemes(biz.themes)}</div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Sources</div></div>
          <div class="card-body">${renderSources(biz.sources)}</div>
        </div>
      </div>
    `;

    container.innerHTML = `<div class="compare-cols">${colHtml(data.business_a)}${colHtml(data.business_b)}</div>`;
    showResult('result-compare');
  } catch (err) { toast(err.message); }
  finally { setLoading('btn-compare', false); }
});
