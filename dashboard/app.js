(function () {
  "use strict";
  const radar = window.RADAR;
  if (!radar) return;
  const root = document.getElementById("board");
  const rows = radar.rows.slice();
  const total = rows.reduce((sum, row) => sum + row.implied_value_usd, 0);
  const top = rows.slice().sort((a, b) => b.implied_value_usd - a.implied_value_usd).slice(0, 5);
  const topFive = top.reduce((sum, row) => sum + row.implied_value_usd, 0);
  let selected = rows.find(row => row.rank === 1) || rows[0];
  let sortKey = "implied_value_usd";
  let direction = -1;
  let cohort = "all";
  const columns = [["rank", "#"], ["name", "Protocol"], ["category", "Category"], ["chains", "Chains"], ["tvl_usd", "TVL"], ["change_7d", "7D"], ["implied_fdv_usd", "FDV proxy"], ["implied_value_usd", "Scenario pool"], ["peer_support", "Peers"]];
  const esc = value => String(value ?? "—").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  const shortFormat = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', notation:'compact', maximumSignificantDigits:3});
  const compact = value => shortFormat.format(value);
  const watch = rows.filter(row => !row.early_candidate).length;
  const scenario = top[0].scenario;
  const assumptions = `${scenario.allocation_pct}% × ${scenario.launch_weight * 100}%`;
  const full = value => value == null ? "—" : new Intl.NumberFormat("en-US", {style:"currency",currency:"USD",maximumFractionDigits:0}).format(value);
  const pct = value => `${value >= 0 ? "+" : ""}${Number(value).toFixed(1)}%`;
  const badge = row => row.early_candidate ? '<span class="badge early">EARLY</span>' : '<span class="badge watch">WATCHLIST</span>';
  const opts = values => values.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join("");
  root.innerHTML = `<div class="wrap">
    <header class="hero">
      <div class="scope" aria-hidden="true"></div><div><h1>Token <em>Radar</em></h1><p class="lede">These protocols record no token in the sealed snapshot. Select a protocol to inspect its valuation and farm plan.</p></div>
      <div class="hero-mark">Sealed snapshot <strong>${esc(radar.as_of)}</strong></div></header>
    <section class="stats">
      <div class="stat"><span>RANKED PROTOCOLS</span><strong>${rows.length}</strong><small>Across the board</small></div>
      <div class="stat"><span>COHORTS</span><strong><b>${watch}</b> <i>/</i> ${rows.length - watch}</strong><small>Watchlist <i>·</i> Early candidates</small></div>
      <div class="stat"><span>USABLE PEERS</span><strong>${radar.model.fit.usable_peers}</strong><small>Fitted cap comparables</small></div>
      <div class="stat"><span>SCENARIO POOL</span><strong>${compact(total)}</strong><small>Sum across ranked rows</small></div>
      <div class="stat"><span>TOP FIVE SHARE</span><strong>${(topFive / total * 100).toFixed(1)}%</strong><small>Of total scenario pool</small></div>
    </section>
    <section class="concentration panel">
      <div class="section-head"><div><span class="kicker">01 / CONCENTRATION</span><h2>Where scenario value gathers</h2></div><span class="hint">TOP 5 · SELECT TO INSPECT</span></div>
      <div class="leaders">${top.map(row=>`<button class="leader" data-pick="${esc(row.slug)}"><span class="leader-title"><b>${esc(row.name)}</b><strong>${compact(row.implied_value_usd)}</strong></span><span class="track"><i style="width:${(row.implied_value_usd/top[0].implied_value_usd*100).toFixed(1)}%"></i></span></button>`).join("")}</div></section>
    <section class="model panel">
      <div class="model-top"><span class="kicker">02 / MODEL NOTES</span><strong>FDV = TVL × B × S × G × A × H <span>→</span> Pool = FDV × ${assumptions}</strong></div>
      <div class="chips"><span><b>B</b> Category base</span><span><b>S</b> Size fit</span><span><b>G</b> Neutral <i>1×</i></span><span><b>A</b> Neutral <i>1×</i></span><span><b>H</b> Chain breadth</span></div><p>Category bases shrink toward global ${Number(radar.model.global).toFixed(6)}×. Fitted cap-to-TVL; 1× cap-to-FDV conversion. The pool implies no forecast or eligibility claim.</p></section>
    <section class="board">
      <div class="section-head board-heading"><div><span class="kicker">03 / RADAR BOARD</span><h2>Protocol scan</h2></div>
      <div class="cohorts" role="group" aria-label="Protocol cohort"><button class="active" data-cohort="all">All <b>${rows.length}</b></button><button data-cohort="watchlist">Watchlist <b>${watch}</b></button><button data-cohort="early">Early <b>${rows.length - watch}</b></button></div></div>
    <div class="filters"><input id="q" placeholder="Search protocol or chain" aria-label="Search protocol or chain">
      <select id="cat"><option value="">All categories</option>${opts([...new Set(rows.map(r=>r.category||"Uncategorized"))].sort())}</select>
      <select id="chain"><option value="">All chains</option>${opts([...new Set(rows.flatMap(r=>r.chains))].sort())}</select>
      <select id="tvl"><option value="0">Any TVL</option><option value="5000000">$5M+ TVL</option><option value="50000000">$50M+ TVL</option><option value="100000000">$100M+ TVL</option><option value="1000000000">$1B+ TVL</option></select><span id="count"></span></div>
    <div class="tablebox"><table><thead><tr>${columns.map(([key,label])=>`<th data-sort="${key}">${label}</th>`).join("")}</tr></thead><tbody id="body"></tbody></table></div></section>
    <section id="detail" class="detail panel"></section><footer>Historical cap comparables do not establish future FDV, launch, allocations, or wallet eligibility. Some protocols record no token in this snapshot; that is not a claim that a token does not exist or will launch.</footer></div>`;
  function draw() {
    root.querySelectorAll('th').forEach(heading => {
      const active = heading.dataset.sort === sortKey;
      heading.classList.toggle('sorted', active);
      heading.classList.toggle('asc', active && direction === 1);
      heading.setAttribute('aria-sort', active ? direction === 1 ? 'ascending' : 'descending' : 'none');
    });
    root.querySelector('.tablebox').scrollTop = 0;
    const query = document.getElementById("q").value.toLowerCase(), category = document.getElementById("cat").value, chain = document.getElementById("chain").value, minimum = Number(document.getElementById("tvl").value);
    const shown = rows.filter(row => (!query || `${row.name} ${row.slug} ${row.chains.join(" ")}`.toLowerCase().includes(query)) && (!category || (row.category||"Uncategorized")===category) && (!chain || row.chains.includes(chain)) && row.tvl_usd >= minimum && (cohort === "all" || (cohort === "early" ? row.early_candidate : !row.early_candidate)));
    shown.sort((a,b)=>{let x=a[sortKey],y=b[sortKey]; if(Array.isArray(x))x=x.join(",");if(Array.isArray(y))y=y.join(",");let c=x==null?(y==null?0:-1):y==null?1:typeof x==="number"?x-y:String(x).localeCompare(String(y));return c*direction;});
    document.getElementById("count").textContent=`${shown.length} shown`;
    document.getElementById("body").innerHTML=shown.map(row=>`<tr data-slug="${esc(row.slug)}" class="${selected && selected.slug===row.slug?"selected":""}">
        <td><span class="rank">${row.rank}</span></td>
        <td>
      <div class="namecell"><strong>${esc(row.name)}</strong>${badge(row)}</div></td>
        <td>${esc(row.category)}</td>
        <td>
      <div class="chainchips">${row.chains.slice(0,3).map(c=>`<span>${esc(c)}</span>`).join("")}${row.chains.length>3?`<span class="more">+${row.chains.length-3}</span>`:""}</div></td>
        <td class="num" title="${full(row.tvl_usd)}">${compact(row.tvl_usd)}</td>
        <td class="num ${row.change_7d==null?"":row.change_7d>=0?"positive":"negative"}">${row.change_7d==null?"—":pct(row.change_7d)}</td>
        <td class="num" title="${full(row.implied_fdv_usd)}">${compact(row.implied_fdv_usd)}</td>
        <td class="num pool" title="${full(row.implied_value_usd)}"><strong>${compact(row.implied_value_usd)}</strong><span><i style="width:${row.implied_value_usd/top[0].implied_value_usd*100}%"></i></span></td>
        <td class="num">${row.peer_support}</td></tr>`).join("");
    document.querySelectorAll("#body tr").forEach(tr=>tr.onclick=()=>select(rows.find(r=>r.slug===tr.dataset.slug),true));
  }
  function select(row,scroll) { selected=row;
    root.querySelectorAll('#body tr').forEach(element => element.classList.toggle('selected', element.dataset.slug === row.slug));
    detail(); if(scroll)document.getElementById("detail").scrollIntoView({behavior:"smooth",block:"start"}); }
  function detail() {
    const row=selected, f=row.factors, share=row.implied_value_usd/total*100;
    const metrics=[["TVL",`${compact(row.tvl_usd)} <small>${full(row.tvl_usd)}</small>`],["7D CHANGE",row.change_7d==null?"—":pct(row.change_7d)],["AGE",row.age_days==null?"Unknown":`${row.age_days} days`],["PEER SUPPORT",String(row.peer_support)],["LAUNCH FDV PROXY",`${compact(row.implied_fdv_usd)} <small>${full(row.implied_fdv_usd)}</small>`],["SCENARIO POOL",`${compact(row.implied_value_usd)} <small>${full(row.implied_value_usd)}</small>`],["POOL SHARE",`${share.toFixed(3)}%`]];
    const factors=[["B","Category base",f.B],["S","Size fit",f.S],["H","Chain breadth",f.H]];
    document.getElementById("detail").innerHTML=`<div class="detail-head"><div><span class="kicker"><b class="rank-tag">#${row.rank}</b> PROTOCOL DETAIL</span><h2>${esc(row.name)}</h2><p>${esc(row.category)} ${badge(row)} ${esc(row.early_label || "")}</p>
      <div class="all-chains">${row.chains.map(c=>`<span>${esc(c)}</span>`).join("")}</div></div><button class="back">↑ Back to board</button>
      <div class="detail-value"><span>SCENARIO POOL</span><strong>${compact(row.implied_value_usd)}</strong><small>${share.toFixed(3)}% OF TOTAL POOL</small></div></div>
      <div class="metrics">${metrics.map(([label,value])=>`<div class="metric"><span>${label}</span><strong>${value}</strong></div>`).join("")}</div>
      <div class="factors">
      <div class="factor-title"><span class="kicker">FACTOR BREAKDOWN</span><span>Fitted multipliers</span></div>
      <div class="factor-grid">${factors.map(([key,label,value])=>`<div class="factor"><span><b>${key}</b>${label}<strong>${Number(value).toFixed(4)}×</strong></span><i><em style="width:${Math.min(100,Math.max(3,value/(Math.max(f.B,f.S,f.H)||1)*100))}%"></em></i></div>`).join("")}<div class="neutral"><b>G</b> Neutral <strong>${Number(f.G).toFixed(0)}×</strong><b>A</b> Neutral <strong>${Number(f.A).toFixed(0)}×</strong></div></div><p class="assumption">SCENARIO ASSUMPTIONS <b>${row.scenario.allocation_pct}% allocation × ${row.scenario.launch_weight * 100}% launch weight</b> · ${row.scenario.multiplier}× of proxy FDV</p></div>
      <div class="steps-head"><span class="kicker">FARM PLAN</span><h3>Verify before acting</h3><p>These steps describe checks; they do not confirm access or eligibility.</p></div><ol class="steps">${row.farm_steps.map((step,i)=>`<li><b>${String(i+1).padStart(2,"0")}</b><span>${esc(step)}</span></li>`).join("")}</ol>`;
  }
  root.querySelectorAll('th').forEach(heading => {
    heading.onclick = () => {
      direction = sortKey === heading.dataset.sort ? -direction : -1;
      sortKey = heading.dataset.sort;
      draw();
    };
  });
  ["q","cat","chain","tvl"].forEach(id=>document.getElementById(id).addEventListener(id==="q"?"input":"change",draw));
  document.querySelectorAll("[data-cohort]").forEach(button=>button.onclick=()=>{cohort=button.dataset.cohort;document.querySelectorAll("[data-cohort]").forEach(b=>b.classList.toggle("active",b===button));draw();});
  document.querySelectorAll("[data-pick]").forEach(button=>button.onclick=()=>select(rows.find(row=>row.slug===button.dataset.pick),true));
  root.addEventListener('click', event => {
    if (event.target.matches('.back')) root.querySelector('.board').scrollIntoView({behavior:'smooth'});
  });
  draw();
  detail();
  root.setAttribute('aria-busy', 'false');
})();
