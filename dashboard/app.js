(function () {
  "use strict";

  const radar = window.RADAR;
  if (!radar) return;

  const root = document.getElementById("board");
  const rows = radar.rows.slice();
  let selected = null;
  let sortKey = "implied_value_usd";
  let direction = -1;

  const dollars = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  function money(value) {
    return dollars.format(value);
  }

  const entities = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "\u0027": "&#39;",
  };

  function escapeHtml(value) {
    return String(value ?? "—").replace(/[&<>"\u0027]/g, (character) => entities[character]);
  }

  const columns = [
    ["rank", "Rank"],
    ["name", "Protocol"],
    ["category", "Category"],
    ["chains", "Chains"],
    ["tvl_usd", "TVL"],
    ["implied_fdv_usd", "Launch FDV proxy"],
    ["implied_value_usd", "Scenario pool USD"],
    ["peer_support", "Peers"],
  ];

  function options(values) {
    return values.map((value) => `<option>${escapeHtml(value)}</option>`).join("");
  }

  function render() {
    const categories = [...new Set(rows.map((row) => row.category || "Uncategorized"))].sort();
    const chains = [...new Set(rows.flatMap((row) => row.chains))].sort();
    const headings = columns.map(([key, label]) => `<th data-sort="${key}">${label} ↕</th>`);

    root.innerHTML = `
      <div class="wrap">
        <header>
          <div>
            <div class="eyebrow">TOKEN RADAR / SEALED SNAPSHOT ${escapeHtml(radar.as_of)}</div>
            <h1>Where launch value concentrates</h1>
            <p>178 protocols ranked by a fitted cap-to-TVL model. Scenario pool is a reporting estimate, not a forecast or eligibility claim.</p>
          </div>
          <aside>
            <b>${rows.length}</b><span>ranked protocols</span>
            <b>${radar.model.fit.usable_peers}</b><span>usable valuation peers</span>
          </aside>
        </header>
        <section class="method">
          <b>Model</b> F = TVL × B × S × G × A × H · G = A = 1 · Pool = F × 1% × 50%<br>
          <span>Category bases shrink toward global ${radar.model.global.toFixed(6)}×. Size and breadth factors fit the sealed peers; 1× cap-to-FDV conversion.</span>
        </section>
        <div class="filters">
          <input id="q" placeholder="Search protocol or chain">
          <select id="cat">
            <option value="">All categories</option>${options(categories)}
          </select>
          <select id="chain">
            <option value="">All chains</option>${options(chains)}
          </select>
          <select id="tvl">
            <option value="0">Any TVL</option>
            <option value="5000000">$5M+</option>
            <option value="50000000">$50M+</option>
            <option value="100000000">$100M+</option>
            <option value="1000000000">$1B+</option>
          </select>
          <span id="count"></span>
        </div>
        <div class="tablebox">
          <table>
            <thead><tr>${headings.join("")}</tr></thead>
            <tbody id="body"></tbody>
          </table>
        </div>
        <section id="detail" class="detail"></section>
        <footer>Historical cap comparables do not establish future FDV, launch, allocations, or wallet eligibility.</footer>
      </div>`;

    document.querySelectorAll("th").forEach((heading) => {
      heading.onclick = () => {
        if (sortKey === heading.dataset.sort) {
          direction *= -1;
        } else {
          sortKey = heading.dataset.sort;
          direction = -1;
        }
        draw();
      };
    });

    ["q", "cat", "chain", "tvl"].forEach((id) => {
      document.getElementById(id).oninput = draw;
    });
    draw();
  }

  function compareRows(first, second) {
    let left = first[sortKey];
    let right = second[sortKey];
    if (Array.isArray(left)) left = left.join(",");
    if (Array.isArray(right)) right = right.join(",");

    const comparison = typeof left === "number"
      ? left - right
      : String(left ?? "").localeCompare(String(right ?? ""));
    return comparison * direction;
  }

  function renderRow(row) {
    return `
      <tr data-slug="${escapeHtml(row.slug)}">
        <td>${row.rank}</td>
        <td>
          <strong>${escapeHtml(row.name)}</strong>
          <small>${escapeHtml(row.early_label || row.slug)}</small>
        </td>
        <td>${escapeHtml(row.category)}</td>
        <td>${escapeHtml(row.chains.join(", ")) || "—"}</td>
        <td>${money(row.tvl_usd)}</td>
        <td>${money(row.implied_fdv_usd)}</td>
        <td><strong>${money(row.implied_value_usd)}</strong></td>
        <td>${row.peer_support}</td>
      </tr>`;
  }

  function draw() {
    const query = document.getElementById("q").value.toLowerCase();
    const category = document.getElementById("cat").value;
    const chain = document.getElementById("chain").value;
    const minimum = Number(document.getElementById("tvl").value);
    const shown = rows.filter((row) => {
      const matchesQuery = !query || `${row.name} ${row.slug} ${row.chains.join(" ")}`.toLowerCase().includes(query);
      return matchesQuery
        && (!category || (row.category || "Uncategorized") === category)
        && (!chain || row.chains.includes(chain))
        && row.tvl_usd >= minimum;
    });

    shown.sort(compareRows);
    document.getElementById("count").textContent = `${shown.length} shown`;
    document.getElementById("body").innerHTML = shown.map(renderRow).join("");
    document.querySelectorAll("tbody tr").forEach((tableRow) => {
      tableRow.onclick = () => {
        selected = rows.find((row) => row.slug === tableRow.dataset.slug);
        detail();
      };
    });
  }

  function detail() {
    const panel = document.getElementById("detail");
    if (!selected) {
      panel.innerHTML = "<p>Select a protocol to inspect the model and monitoring steps.</p>";
      return;
    }

    const row = selected;
    const chains = escapeHtml(row.chains.join(", ")) || "chain unknown";
    const label = row.early_label ? escapeHtml(row.early_label) : "watchlist";
    const change = row.change_7d === null ? "Unknown" : escapeHtml(row.change_7d) + "%";
    const age = row.age_days === null ? "Unknown" : row.age_days + " days";
    const factors = row.factors;
    const steps = row.farm_steps.map((step) => `<li>${escapeHtml(step)}</li>`);

    panel.innerHTML = `
      <h2>${escapeHtml(row.name)}</h2>
      <p>${escapeHtml(row.category)} · ${chains} · ${label}</p>
      <div class="metrics">
        <div>TVL<strong>${money(row.tvl_usd)}</strong></div>
        <div>7d change<strong>${change}</strong></div>
        <div>Age<strong>${age}</strong></div>
        <div>Category peers<strong>${row.peer_support}</strong></div>
        <div>Launch FDV proxy<strong>${money(row.implied_fdv_usd)}</strong></div>
        <div>Scenario pool<strong>${money(row.implied_value_usd)}</strong></div>
      </div>
      <p class="formula">B ${factors.B.toFixed(4)}× · S ${factors.S.toFixed(4)}× · G ${factors.G}× · A ${factors.A}× · H ${factors.H.toFixed(4)}×<br>Assumptions: 1% allocation × 50% scenario weight; 1× cap-to-FDV.</p>
      <h3>Verify before acting</h3>
      <ol>${steps.join("")}</ol>`;
  }

  render();
})();
