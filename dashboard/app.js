(function () {
  "use strict";

  const data = window.RADAR;
  const rows = data.rows;
  const board = document.getElementById("board");
  const state = { cohort: "all", category: "", chain: "", tvl: 0, query: "", sort: "scenario", direction: -1, selected: null };
  const categories = [...new Set(rows.map((row) => row.category))].sort();
  const chains = [...new Set(rows.flatMap((row) => row.chains))].sort();
  const totalPool = rows.reduce((sum, row) => sum + row.implied_value_usd, 0);
  const watchlist = rows.filter((row) => row.early_label === null).length;
  const early = rows.length - watchlist;
  const topFive = [...rows].sort((a, b) => b.implied_value_usd - a.implied_value_usd).slice(0, 5);
  const topFivePool = topFive.reduce((sum, row) => sum + row.implied_value_usd, 0);

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  function money(value, digits) {
    if (value >= 1e9) return "$" + (value / 1e9).toFixed(digits === undefined ? 2 : digits) + "B";
    if (value >= 1e7) return "$" + (value / 1e6).toFixed(digits === undefined ? 1 : digits) + "M";
    if (value >= 1e6) return "$" + (value / 1e6).toFixed(digits === undefined ? 2 : digits) + "M";
    if (value >= 1e5) return "$" + (value / 1e3).toFixed(0) + "K";
    if (value >= 1e3) return "$" + (value / 1e3).toFixed(1) + "K";
    return "$" + Math.round(value).toLocaleString("en-US");
  }

  function fullMoney(value) {
    return "$" + Math.round(value).toLocaleString("en-US");
  }

  function factor(row, key) {
    return Number(row.factors[key]);
  }

  function badge(row) {
    return row.early_label === null ? "WATCHLIST" : "EARLY";
  }

  function poolShare(row) {
    return totalPool ? row.implied_value_usd / totalPool * 100 : 0;
  }

  function renderShell() {
    board.innerHTML = `
      <header class="masthead">
        <div class="brand">
          <span class="radar-mark" aria-hidden="true"></span>
          <div>
            <h1>Token <em>Radar</em></h1>
            <p>Protocols record no token in this snapshot. Select a protocol to inspect its valuation and verification steps.</p>
          </div>
        </div>
        <div class="snapshot">
          <span>Sealed snapshot</span>
          <strong>${escapeHtml(data.as_of)}</strong>
        </div>
      </header>
      <section class="stats" id="stats"></section>
      <section class="panel concentration">
        <div class="section-top">
          <div>
            <span class="eyebrow">01 / CONCENTRATION</span>
            <h2>Where scenario value gathers</h2>
          </div>
          <span class="micro">TOP 5 · SELECT TO INSPECT</span>
        </div>
        <div class="leaders" id="leaders"></div>
      </section>
      <section class="panel model">
        <div class="model-head">
          <span class="eyebrow">02 / MODEL NOTES</span>
          <strong>FDV = TVL × B × S × G × A × H <i>→</i> Pool = FDV × 1% × 50%</strong>
        </div>
        <div class="chips">
          <span><b>B</b> Category base</span>
          <span><b>S</b> Size fit</span>
          <span><b>G</b> Neutral 1×</span>
          <span><b>A</b> Neutral 1×</span>
          <span><b>H</b> Chain breadth</span>
        </div>
        <p>Category bases shrink toward the global cap-to-TVL. G and A are neutral 1×. The pool is FDV × 1% × 50%; it is not a forecast or eligibility claim.</p>
      </section>
      <section class="board-section" id="board-section">
        <div class="board-heading">
          <div>
            <span class="eyebrow">03 / RADAR BOARD</span>
            <h2>Protocol scan</h2>
          </div>
          <div class="cohorts" id="cohorts"></div>
        </div>
        <div class="toolbar">
          <input id="q" type="search" placeholder="Search protocol or chain" aria-label="Search protocol or chain">
          <select id="cat" aria-label="Category">
            <option value="">All categories</option>
            ${categories.map((item) => `<option>${escapeHtml(item)}</option>`).join("")}
          </select>
          <select id="chain" aria-label="Chain">
            <option value="">All chains</option>
            ${chains.map((item) => `<option>${escapeHtml(item)}</option>`).join("")}
          </select>
          <select id="tvl" aria-label="Minimum TVL">
            <option value="0">Any TVL</option>
            <option value="5000000">$5M+</option>
            <option value="50000000">$50M+</option>
            <option value="100000000">$100M+</option>
            <option value="1000000000">$1B+</option>
          </select>
          <span class="count" id="count"></span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th data-sort="rank">#</th>
                <th data-sort="name">PROTOCOL</th>
                <th data-sort="category">CATEGORY</th>
                <th>CHAINS</th>
                <th data-sort="tvl_usd">TVL</th>
                <th data-sort="change_7d">7D</th>
                <th data-sort="implied_fdv_usd">FDV PROXY</th>
                <th data-sort="implied_value_usd">SCENARIO POOL</th>
                <th data-sort="peer_support">PEERS</th>
              </tr>
            </thead>
            <tbody id="tbody"></tbody>
          </table>
        </div>
      </section>
      <section id="detail" class="detail-slot" aria-live="polite"></section>
      <footer>Snapshot analysis only. Protocols record no token in the snapshot; this does not establish future launches, access, eligibility, or outcomes.</footer>`;
  }

  function renderStats() {
    const peers = Number(data.model.fit.usable_peers);
    const share = totalPool ? topFivePool / totalPool * 100 : 0;
    document.getElementById("stats").innerHTML = [
      ["RANKED PROTOCOLS", rows.length.toLocaleString(), "Across the board"],
      ["COHORTS", `${watchlist} <i>/</i> ${early}`, "Watchlist · Early candidates"],
      ["USABLE PEERS", peers.toLocaleString(), "Fitted cap comparables"],
      ["SCENARIO POOL", money(totalPool), "Sum across ranked rows"],
      ["TOP FIVE SHARE", share.toFixed(1) + "%", "Of total scenario pool"]
    ].map(([label, value, note]) => `<article class="stat"><span>${label}</span><strong>${value}</strong><small>${note}</small></article>`).join("");

    document.getElementById("leaders").innerHTML = topFive.map((row) => {
      const width = topFive[0].implied_value_usd ? row.implied_value_usd / topFive[0].implied_value_usd * 100 : 0;
      return `<button class="leader" data-select="${escapeHtml(row.slug)}"><span class="leader-line"><b>${escapeHtml(row.name)}</b><strong>${money(row.implied_value_usd)}</strong></span><span class="leader-track"><i style="width:${width}%"></i></span></button>`;
    }).join("");
  }

  function filteredRows() {
    const query = state.query.trim().toLowerCase();
    return rows.filter((row) => {
      const cohortMatch = state.cohort === "all" || (state.cohort === "watchlist" ? row.early_label === null : row.early_label !== null);
      return cohortMatch && (!state.category || row.category === state.category) && (!state.chain || row.chains.includes(state.chain)) && row.tvl_usd >= state.tvl && (!query || `${row.name} ${row.slug} ${row.category} ${row.chains.join(" ")}`.toLowerCase().includes(query));
    }).sort((a, b) => {
      const left = a[state.sort];
      const right = b[state.sort];
      const comparison = typeof left === "string" ? left.localeCompare(right) : (left == null ? -Infinity : left) - (right == null ? -Infinity : right);
      return comparison * state.direction;
    });
  }

  function renderControls() {
    const counts = { all: rows.length, watchlist, early };
    document.getElementById("cohorts").innerHTML = ["all", "watchlist", "early"].map((name) => `<button data-cohort="${name}" class="${state.cohort === name ? "active" : ""}">${name === "all" ? "All" : name === "watchlist" ? "Watchlist" : "Early"}<small>${counts[name]}</small></button>`).join("");
    document.querySelectorAll("th[data-sort]").forEach((header) => {
      const active = state.sort === header.dataset.sort;
      header.dataset.indicator = active ? (state.direction > 0 ? "↑" : "↓") : "";
    });
  }

  function renderTable() {
    const visible = filteredRows();
    document.getElementById("count").textContent = `${visible.length} shown`;
    document.getElementById("tbody").innerHTML = visible.map((row) => {
      const chainLabels = row.chains.slice(0, 3).map((chain) =>
        `<span class="chain-chip">${escapeHtml(chain)}</span>`
      ).join("");
      const extra = row.chains.length > 3 ? `<span class="chain-chip more">+${row.chains.length - 3}</span>` : "";
      const change = row.change_7d == null ? "—" : `${row.change_7d > 0 ? "+" : ""}${Number(row.change_7d).toFixed(1)}%`;
      const changeClass = row.change_7d == null ? "muted" : row.change_7d >= 0 ? "positive" : "negative";
      const barWidth = topFive[0].implied_value_usd ? row.implied_value_usd / topFive[0].implied_value_usd * 100 : 0;
      return `<tr data-row="${escapeHtml(row.slug)}" class="${state.selected === row.slug ? "selected" : ""}">
        <td class="rank">${row.rank}</td>
        <td class="protocol"><strong>${escapeHtml(row.name)}</strong><span class="badge ${row.early_label === null ? "watch" : "early"}">${badge(row)}</span></td>
        <td>${escapeHtml(row.category)}</td>
        <td class="chain-list">${chainLabels}${extra}</td>
        <td class="numeric" title="${fullMoney(row.tvl_usd)}">${money(row.tvl_usd)}</td>
        <td class="numeric ${changeClass}">${change}</td>
        <td class="numeric">${money(row.implied_fdv_usd)}</td>
        <td class="numeric pool-cell"><strong>${money(row.implied_value_usd)}</strong><span class="pool-track"><i style="width:${Math.max(0, Math.min(100, barWidth))}%"></i></span></td>
        <td class="numeric">${Number(row.peer_support)}</td>
      </tr>`;
    }).join("");
    renderControls();
  }

  function factorBar(row, key, label) {
    const value = factor(row, key);
    const width = Math.max(2, Math.min(100, value / Math.max(1, factor(row, "B"), factor(row, "S"), factor(row, "H")) * 100));
    return `<div class="factor-card">
      <div><span><b>${key}</b> ${label}</span><strong>${value.toFixed(4)}×</strong></div>
      <span class="factor-track"><i style="width:${width}%"></i></span>
    </div>`;
  }

  function renderDetail(row) {
    const detail = document.getElementById("detail");
    if (!row) return;
    const tvl = money(row.tvl_usd);
    const change = row.change_7d == null ? "—" : `${row.change_7d > 0 ? "+" : ""}${Number(row.change_7d).toFixed(1)}%`;
    const age = row.age_days == null ? "Not available" : `${row.age_days} days`;
    const launchWeight = Number(row.scenario.launch_weight);
    const farm = row.farm_steps.map((step, index) =>
      `<li><span>${String(index + 1).padStart(2, "0")}</span><p>${escapeHtml(step)}</p></li>`
    ).join("");
    const metrics = [
      ["TVL", tvl, fullMoney(row.tvl_usd)],
      ["7D CHANGE", change, "Snapshot movement"],
      ["AGE", age, "Since observed"],
      ["PEER SUPPORT", String(row.peer_support), "Usable peers"],
      ["LAUNCH FDV PROXY", money(row.implied_fdv_usd), fullMoney(row.implied_fdv_usd)],
      ["SCENARIO POOL", money(row.implied_value_usd), fullMoney(row.implied_value_usd)],
      ["POOL SHARE", poolShare(row).toFixed(3) + "%", "Of ranked pool"]
    ].map(([label, value, note]) => `
      <div class="metric">
        <span>${label}</span>
        <strong>${value}</strong>
        <small>${note}</small>
      </div>`).join("");
    const detailChains = row.chains.map((chain) =>
      `<span class="chain-chip">${escapeHtml(chain)}</span>`
    ).join("");
    detail.innerHTML = `<article class="detail-card">
      <div class="detail-head">
        <div>
          <span class="eyebrow">#${row.rank} / PROTOCOL DETAIL</span>
          <h2>${escapeHtml(row.name)}</h2>
          <p class="detail-category">${escapeHtml(row.category)} <span class="badge ${row.early_label === null ? "watch" : "early"}">${badge(row)}</span></p>
        </div>
        <div class="pool-callout">
          <span>SCENARIO POOL</span>
          <strong>${money(row.implied_value_usd)}</strong>
          <small>${poolShare(row).toFixed(3)}% of total pool</small>
        </div>
      </div>
      <div class="detail-chains">${detailChains}</div>
      <div class="detail-metrics">${metrics}</div>
      <div class="factor-heading">
        <span class="eyebrow">FACTOR BREAKDOWN</span>
        <span>Fitted multipliers</span>
      </div>
      <div class="factor-grid">
        ${factorBar(row, "B", "Category base")}
        ${factorBar(row, "S", "Size fit")}
        ${factorBar(row, "H", "Chain breadth")}
        <div class="neutral-factors">
          <span><b>G</b> Neutral <strong>${factor(row, "G").toFixed(0)}×</strong></span>
          <span><b>A</b> Neutral <strong>${factor(row, "A").toFixed(0)}×</strong></span>
        </div>
      </div>
      <p class="assumptions">SCENARIO ASSUMPTIONS <b>${row.scenario.allocation_pct}% allocation × ${launchWeight <= 1 ? launchWeight * 100 : launchWeight}% launch weight</b> · ${Number(row.scenario.multiplier).toFixed(3)}× of proxy FDV</p>
      <div class="farm-heading">
        <span class="eyebrow">VERIFY BEFORE ACTING</span>
        <h3>Verification steps</h3>
        <p>These steps describe checks; they do not confirm access or eligibility.</p>
      </div>
      <ol class="farm-list">${farm}</ol>
    </article>`;
  }

  function selectRow(slug, scroll) {
    const row = rows.find((item) => item.slug === slug);
    if (!row) return;
    state.selected = row.slug;
    renderTable();
    renderDetail(row);
    if (scroll) document.getElementById("detail").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function render() {
    renderTable();
    const current = rows.find((row) => row.slug === state.selected) || [...rows].sort((a, b) => a.rank - b.rank)[0];
    state.selected = current.slug;
    renderDetail(current);
  }

  renderShell();
  renderStats();
  state.selected = [...rows].sort((a, b) => a.rank - b.rank)[0].slug;
  render();
  board.setAttribute("aria-busy", "false");

  board.addEventListener("input", (event) => {
    if (event.target.id === "q") {
      state.query = event.target.value;
      renderTable();
    }
  });
  board.addEventListener("change", (event) => {
    if (event.target.id === "cat") state.category = event.target.value;
    if (event.target.id === "chain") state.chain = event.target.value;
    if (event.target.id === "tvl") state.tvl = Number(event.target.value);
    renderTable();
  });
  board.addEventListener("click", (event) => {
    const cohort = event.target.closest("[data-cohort]");
    const leader = event.target.closest("[data-select]");
    const tableRow = event.target.closest("tr[data-row]");
    const header = event.target.closest("th[data-sort]");
    if (cohort) {
      state.cohort = cohort.dataset.cohort;
      renderTable();
    } else if (leader) {
      selectRow(leader.dataset.select, true);
    } else if (tableRow) {
      selectRow(tableRow.dataset.row, true);
    } else if (header) {
      const key = header.dataset.sort;
      state.direction = state.sort === key ? -state.direction : (key === "name" || key === "category" ? 1 : -1);
      state.sort = key;
      renderTable();
    }
  });
}());
