// IRCC Long-Term Forecast Dashboard Application Logic

let currentScenario = 'baseline';
let currentUnitCurrency = 'USD'; // 'USD' or 'KHR'

let charts = {};
let dashboardInitialized = false;

// SHA-256 Credential Hashes (username_lowercase:password)
const AUTH_HASHES = {
    phil: 'c7c8796d583dbba8e5ce2851c446f852e184353286730ce34c7e9a4878977ab5',
    admin: '9f3096a1a99c92cd1907e438da425a06a4d38cfdfc9ef3b676bde9809bd2b21c',
    brian: '123afa1134f6d763f13c8e9f1438a090e1eeb04eccd6c5fb8c441fdaf69ac896',
    setha: '5780931eeb8708ef47ce6adff05b0ed45f0c6710273e3c39c774e3c5aceb5f99'
};

// Pure-JS SHA-256 (works identically across https://, localhost, and file://)
function sha256Hex(str) {
    const ascii = unescape(encodeURIComponent(str));
    const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = '';
    const words = [];
    const asciiBitLength = ascii.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;

    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
        if (!isComposite[candidate]) {
            for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
            hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
            k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
        }
    }

    let padded = ascii + '\x80';
    while ((padded.length % 64) - 56) padded += '\x00';
    for (let i = 0; i < padded.length; i++) {
        const j = padded.charCodeAt(i);
        if (j >> 8) return '';
        words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    for (let j = 0; j < words.length;) {
        const w = words.slice(j, (j += 16));
        const oldHash = hash.slice(0);
        for (let i = 0; i < 64; i++) {
            const w15 = w[i - 15], w2 = w[i - 2];
            const a = hash[0], e = hash[4];
            const temp1 = hash[7]
                + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
                + ((e & hash[5]) ^ ((~e) & hash[6]))
                + k[i]
                + (w[i] = (i < 16) ? w[i] : (
                    w[i - 16]
                    + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
                    + w[i - 7]
                    + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
                ) | 0);
            const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
                + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
            hash[7] = hash[6];
            hash[6] = hash[5];
            hash[5] = hash[4];
            hash[4] = (hash[3] + temp1) | 0;
            hash[3] = hash[2];
            hash[2] = hash[1];
            hash[1] = hash[0];
            hash[0] = (temp1 + temp2) | 0;
        }
        for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }

    for (let i = 0; i < 8; i++) {
        for (let j = 3; j + 1; j--) {
            const b = (hash[i] >> (j * 8)) & 255;
            result += ((b < 16) ? 0 : '') + b.toString(16);
        }
    }
    return result;
}

function syncStickyHeaderHeight() {
    const header = document.querySelector('header');
    if (!header || !document.documentElement || !document.documentElement.style) return;
    const h = Math.ceil(header.getBoundingClientRect().height);
    if (h > 40) {
        document.documentElement.style.setProperty('--sticky-header-h', `${h}px`);
    }
}

function unlockDashboard() {
    const loginScreen = document.getElementById('loginScreen');
    const dashboardShell = document.getElementById('dashboardShell');
    if (loginScreen) loginScreen.classList.add('hidden');
    if (dashboardShell) dashboardShell.classList.remove('hidden');

    if (!dashboardInitialized) {
        initTabs();
        initControls();
        window.addEventListener('resize', syncStickyHeaderHeight);
        dashboardInitialized = true;
    }
    syncStickyHeaderHeight();
    renderAll();
}

function initAuth() {
    const loginScreen = document.getElementById('loginScreen');
    const dashboardShell = document.getElementById('dashboardShell');
    if (!loginScreen || !dashboardShell) {
        initTabs();
        initControls();
        renderAll();
        return;
    }

    const savedUser = sessionStorage.getItem('ircc_auth_user');
    if (savedUser && AUTH_HASHES[savedUser]) {
        unlockDashboard();
    } else {
        const userInput = document.getElementById('loginUsername');
        if (userInput) userInput.focus();
    }

    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const rawUser = (document.getElementById('loginUsername')?.value || '').trim().toLowerCase();
            const rawPwd = document.getElementById('loginPassword')?.value || '';
            const errBox = document.getElementById('loginError');

            const expectedHash = AUTH_HASHES[rawUser];
            if (expectedHash && sha256Hex(`${rawUser}:${rawPwd}`) === expectedHash) {
                if (errBox) errBox.classList.add('hidden');
                sessionStorage.setItem('ircc_auth_user', rawUser);
                unlockDashboard();
            } else {
                if (errBox) errBox.classList.remove('hidden');
                const pwdInput = document.getElementById('loginPassword');
                if (pwdInput) { pwdInput.value = ''; pwdInput.focus(); }
            }
        });
    }

    const togglePwd = document.getElementById('togglePwdVisibility');
    if (togglePwd) {
        togglePwd.addEventListener('click', () => {
            const pwdInput = document.getElementById('loginPassword');
            if (pwdInput) pwdInput.type = pwdInput.type === 'password' ? 'text' : 'password';
        });
    }

    const btnLogout = document.getElementById('btnLogout');
    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            sessionStorage.removeItem('ircc_auth_user');
            if (dashboardShell) dashboardShell.classList.add('hidden');
            if (loginScreen) loginScreen.classList.remove('hidden');
            const loginFormEl = document.getElementById('loginForm');
            if (loginFormEl) loginFormEl.reset();
            const userInput = document.getElementById('loginUsername');
            if (userInput) userInput.focus();
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initAuth();
});

// Tab navigation
function initTabs() {
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.tab;
            tabButtons.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.add('hidden'));

            btn.classList.add('active');
            const targetEl = document.getElementById(target);
            if (targetEl) targetEl.classList.remove('hidden');

            syncStickyHeaderHeight();
            Object.values(charts).forEach(chart => {
                if (chart) chart.resize();
            });
        });
    });
}

// Controls, 10-Factor Simulator & Table Exports
function initControls() {
    const btnExportCSV = document.getElementById('btnExportCSV');
    if (btnExportCSV) {
        btnExportCSV.addEventListener('click', () => exportTableCSV('masterTableContainer', 'IRCC_Paddy_Purchase_Forecast_2026_2033.csv'));
    }

    const btnExportExcel = document.getElementById('btnExportExcel');
    if (btnExportExcel) {
        btnExportExcel.addEventListener('click', () => exportTableExcel('masterTableContainer', {
            filename: 'IRCC_Paddy_Purchase_Forecast_2026_2033.xls',
            sheetName: 'Paddy Forecast 2026-2033',
            sheetTitle: 'Ibis Rice Conservation Company (IRCC) — Paddy Purchase & Farmer Forecast (2026 - 2033)'
        }));
    }

    const btnExportBreakdownCSV = document.getElementById('btnExportBreakdownCSV');
    if (btnExportBreakdownCSV) {
        btnExportBreakdownCSV.addEventListener('click', () => exportTableCSV('transitionBreakdownTableContainer', 'IRCC_Transition_Breakdown_By_Variety_2026_2033.csv'));
    }

    const btnExportBreakdownExcel = document.getElementById('btnExportBreakdownExcel');
    if (btnExportBreakdownExcel) {
        btnExportBreakdownExcel.addEventListener('click', () => exportTableExcel('transitionBreakdownTableContainer', {
            filename: 'IRCC_Transition_Breakdown_By_Variety_2026_2033.xls',
            sheetName: 'Transition by Variety 2026-2033',
            sheetTitle: 'Ibis Rice Conservation Company (IRCC) — Transition Breakdown by Variety (Part 2 & Part 3, 2026 - 2033)'
        }));
    }

    initSimulatorControls();
}

function initSimulatorControls() {
    if (!window.PaddySimulator) return;

    // Global 10-factor range sliders
    document.querySelectorAll('.sim-range[data-factor]').forEach(slider => {
        slider.addEventListener('input', () => {
            const cfg = window.PaddySimulator.getConfig();
            const key = slider.getAttribute('data-factor');
            const val = Number(slider.value);
            cfg.globals[key] = val;
            if (key === 'compliancePct' && !cfg.splitCompliance) {
                cfg.globals.complianceOrgPct = val;
                cfg.globals.complianceTrnPct = val;
            }
            cfg.activePreset = 'custom';
            renderAll();
        });
    });

    // Weather quick chips
    document.querySelectorAll('[data-weather-chip]').forEach(chip => {
        chip.addEventListener('click', () => {
            const cfg = window.PaddySimulator.getConfig();
            cfg.globals.weatherPct = Number(chip.getAttribute('data-weather-chip'));
            cfg.activePreset = 'custom';
            renderAll();
        });
    });

    // Linked Broadcast / Sowing slider (Broadcast % = 100 - Transplant %)
    const broadcastSlider = document.getElementById('ctrl_broadcastPct');
    if (broadcastSlider) {
        broadcastSlider.addEventListener('input', () => {
            const cfg = window.PaddySimulator.getConfig();
            const bPct = Math.min(100, Math.max(0, Number(broadcastSlider.value)));
            cfg.globals.transplantPct = 100 - bPct;
            cfg.activePreset = 'custom';
            renderAll();
        });
    }

    // Boolean switches
    const bindToggle = (id, prop, onToggle) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('change', () => {
            const cfg = window.PaddySimulator.getConfig();
            cfg[prop] = Boolean(el.checked);
            if (onToggle) onToggle(cfg);
            cfg.activePreset = 'custom';
            renderAll();
        });
    };

    bindToggle('simSplitCompliance', 'splitCompliance', (cfg) => {
        if (cfg.splitCompliance) {
            cfg.globals.complianceOrgPct = cfg.globals.compliancePct;
            cfg.globals.complianceTrnPct = cfg.globals.compliancePct;
        }
    });

    // Reset, Banner Jump & Clear Year Overrides
    const doReset = () => {
        window.PaddySimulator.resetToBaseline();
        renderAll();
    };
    const btnReset = document.getElementById('btnSimReset');
    if (btnReset) btnReset.addEventListener('click', doReset);
    const btnBannerReset = document.getElementById('btnBannerResetSim');
    if (btnBannerReset) btnBannerReset.addEventListener('click', doReset);

    const btnJump = document.getElementById('btnBannerJumpSim');
    if (btnJump) {
        btnJump.addEventListener('click', () => {
            const simTabBtn = document.querySelector('.tab-btn[data-tab="tab-simulator"]');
            if (simTabBtn) simTabBtn.click();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    const btnClearYr = document.getElementById('btnClearYearOverrides');
    if (btnClearYr) {
        btnClearYr.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const cfg = window.PaddySimulator.getConfig();
            cfg.yearOverrides = {};
            cfg.activePreset = 'custom';
            renderAll();
        });
    }
}

// Master Render Function
function renderAll(opts = {}) {
    const data = window.FORECAST_DATA;
    if (!data) {
        console.error('Forecast data not loaded!');
        return;
    }

    const simOut = window.PaddySimulator
        ? window.PaddySimulator.compute(data)
        : { scenario: data.scenarios[currentScenario], baselineScenario: data.scenarios.baseline, waterfall: null };

    const scenarioData = simOut.scenario;
    const historicalData = data.historical;

    renderSimulatorUI(simOut, data.meta, opts);
    renderKPICards(scenarioData, data.meta);
    renderCharts(scenarioData, historicalData, data.scenarios, data.meta, simOut);
    renderMasterTable(scenarioData, data.meta);
    renderTransitionBreakdownTable(scenarioData, historicalData, data.meta);
    renderHistoricalTables(historicalData, data.meta);
    renderTransitionTable(scenarioData);
}

function renderSimulatorUI(simOut, meta, opts = {}) {
    if (!window.PaddySimulator) return;
    const cfg = window.PaddySimulator.getConfig();
    const sc = simOut.scenario;
    const baseSc = simOut.baselineScenario;
    const wf = simOut.waterfall;
    const g = cfg.globals;
    const lastIdx = sc.years.length - 1;

    // 1. Sync top active simulation banner
    const banner = document.getElementById('simActiveBanner');
    if (banner) {
        if (sc.is_simulated) {
            banner.classList.remove('hidden');
            const sim2033 = Math.round(sc.part1_organic_purchases_mt.total[lastIdx]);
            const base2033 = Math.round(baseSc.part1_organic_purchases_mt.total[lastIdx]);
            const delta = sim2033 - base2033;
            const sign = delta > 0 ? '+' : '';
            const sumEl = document.getElementById('simBannerSummary');
            if (sumEl) {
                sumEl.textContent = `2033 Simulated: ${sim2033.toLocaleString()} MT (${sign}${delta.toLocaleString()} MT vs. 4,427 MT Baseline)`;
            }
            const badgesEl = document.getElementById('simBannerBadges');
            if (badgesEl) {
                const pills = [];
                const wet2033 = sc.wet_dry_breakdown.wet_share_pct[lastIdx];
                if (wet2033 > 0) {
                    pills.push(`<span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 font-semibold">${wet2033}% Wet (${Math.round(sc.wet_dry_breakdown.wet_gross_mt[lastIdx]).toLocaleString()} MT gross wet)</span>`);
                }
                const prem2033 = Math.round(sc.year_factors[lastIdx].pricePremPct);
                if (prem2033 > 50) {
                    pills.push(`<span class="px-2 py-0.5 rounded bg-purple-500/20 border border-purple-400/40 text-purple-200 font-semibold">${prem2033}% IRCC Premium</span>`);
                }
                badgesEl.innerHTML = pills.join('');
            }
        } else {
            banner.classList.add('hidden');
        }
    }

    // 2. Sync sliders, checkboxes & formatted labels
    const setSlider = (id, val) => {
        const el = document.getElementById(id);
        if (el && document.activeElement !== el) el.value = String(val);
    };
    const setText = (id, txt) => {
        const el = document.getElementById(id);
        if (el) el.textContent = txt;
    };
    const setCheck = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.checked = Boolean(val);
    };

    setCheck('simSplitCompliance', cfg.splitCompliance);

    const splitBox = document.getElementById('simSplitComplianceBox');
    const unifiedBox = document.getElementById('simUnifiedComplianceBox');
    if (splitBox && unifiedBox) {
        splitBox.classList.toggle('hidden', !cfg.splitCompliance);
        unifiedBox.classList.toggle('opacity-50', cfg.splitCompliance);
    }

    const tPct = Math.round(g.transplantPct);
    const bPct = 100 - tPct;

    setSlider('ctrl_farmerRegister', g.farmerRegister);
    setSlider('ctrl_compliancePct', g.compliancePct);
    setSlider('ctrl_complianceTrnPct', g.complianceTrnPct);
    setSlider('ctrl_complianceOrgPct', g.complianceOrgPct);
    setSlider('ctrl_plantedAreaHa', g.plantedAreaHa);
    setSlider('ctrl_baseYieldMtHa', g.baseYieldMtHa);
    setSlider('ctrl_weatherPct', g.weatherPct);
    setSlider('ctrl_soilCompostPct', g.soilCompostPct);
    setSlider('ctrl_broadcastPct', bPct);
    setSlider('ctrl_transplantPct', tPct);
    setSlider('ctrl_harvestLaborPct', g.harvestLaborPct);
    setSlider('ctrl_pricePremPct', g.pricePremPct);
    setSlider('ctrl_wetSharePct', g.wetSharePct);

    const barBroad = document.getElementById('bar_broadcast');
    const barTrans = document.getElementById('bar_transplant');
    if (barBroad) barBroad.style.width = `${bPct}%`;
    if (barTrans) barTrans.style.width = `${tPct}%`;

    const ncDisp = (100 - g.compliancePct).toFixed(2);
    setText('val_farmerRegister', `${Math.round(g.farmerRegister).toLocaleString()} / yr`);
    setText('val_compliancePct', `${Number(g.compliancePct).toFixed(2)}% (${ncDisp}% NC)`);
    setText('val_complianceTrnPct', `${Number(g.complianceTrnPct).toFixed(1)}% (${(100 - g.complianceTrnPct).toFixed(1)}% NC)`);
    setText('val_complianceOrgPct', `${Number(g.complianceOrgPct).toFixed(1)}% (${(100 - g.complianceOrgPct).toFixed(1)}% NC)`);
    setText('val_plantedAreaHa', `${Number(g.plantedAreaHa).toFixed(2)} Ha`);
    setText('val_baseYieldMtHa', `${Number(g.baseYieldMtHa).toFixed(2)}`);

    const wTag = g.weatherPct <= -15 ? 'Drought/Flood' : (g.weatherPct < 0 ? 'Dry' : (g.weatherPct === 0 ? 'Normal' : 'Good Rain'));
    setText('val_weatherPct', `${g.weatherPct > 0 ? '+' : ''}${g.weatherPct}% (${wTag})`);

    const soilPctRound = Math.round(g.soilCompostPct);
    const soilDeltaPct = (g.soilCompostPct - 20) * 0.1875;
    setText('val_soilCompostPct', soilPctRound === 20
        ? '20% (Base)'
        : `${soilPctRound}% (${soilDeltaPct > 0 ? '+' : ''}${soilDeltaPct.toFixed(1)}% yield)`);

    const plantDeltaPct = (tPct - 50) * 0.20;
    setText('val_broadcastPct', `${bPct}%`);
    setText('val_transplantPct', `${tPct}%`);
    setText('val_plantingSplit', tPct === 50
        ? '50% Broadcast / 50% Transplant'
        : `${bPct}% Broad / ${tPct}% Trans (${plantDeltaPct > 0 ? '+' : ''}${plantDeltaPct.toFixed(1)}%)`);

    const labPct = Math.round(g.harvestLaborPct);
    const labDeltaPct = (labPct - 80) * 0.25;
    setText('val_harvestLaborPct', labPct === 80
        ? '80% On-Time (Base)'
        : (labPct > 80
            ? `${labPct}% On-Time (+${labDeltaPct.toFixed(1)}% saved)`
            : `${labPct}% On-Time (${labDeltaPct.toFixed(1)}% over-dry loss)`));

    const premPct = Math.round(g.pricePremPct);
    setText('val_pricePremPct', premPct <= 50 ? '50% (Min Base)' : `${premPct}% Premium`);
    setText('val_wetSharePct', g.wetSharePct === 0 ? '0% (All Dry)' : `${Math.round(g.wetSharePct)}% Wet Paddy`);

    // 3. Simulator 4 strip cards & card footers
    const sim2033 = Math.round(sc.part1_organic_purchases_mt.total[lastIdx]);
    const base2033 = Math.round(baseSc.part1_organic_purchases_mt.total[lastIdx]);
    const d2033 = sim2033 - base2033;
    setText('simKpiVol', `${sim2033.toLocaleString()} MT`);
    const deltaEl = document.getElementById('simKpiVolDelta');
    if (deltaEl) {
        if (d2033 === 0) {
            deltaEl.className = 'text-[10.5px] font-semibold text-slate-500 mt-0.5 truncate';
            deltaEl.textContent = 'Baseline';
        } else {
            const pctD = ((d2033 / base2033) * 100).toFixed(1);
            deltaEl.className = `text-[10.5px] font-semibold mt-0.5 truncate ${d2033 > 0 ? 'text-emerald-700' : 'text-rose-600'}`;
            deltaEl.textContent = `${d2033 > 0 ? '↑ +' : '↓ '}${d2033.toLocaleString()} MT (${d2033 > 0 ? '+' : ''}${pctD}%)`;
        }
    }

    const ag2033 = sc.agronomy_by_year[lastIdx];
    setText('simKpiHarvest', `${ag2033.harvest_kg_per_farmer.toLocaleString()} kg/f`);
    setText('simKpiSurplus', `${ag2033.marketable_surplus_kg.toLocaleString()} kg surplus`);

    const wd = sc.wet_dry_breakdown;
    const wetPct33 = wd.wet_share_pct[lastIdx];
    const dryMt33 = Math.round(wd.dry_paddy_mt[lastIdx]);
    const wetGross33 = Math.round(wd.wet_gross_mt[lastIdx]);
    const wetEq33 = Math.round(wd.wet_dry_eq_mt[lastIdx]);
    setText('simKpiWetSplit', wetPct33 > 0 ? `${wetPct33}% Wet • ${dryMt33.toLocaleString()} Dry` : '0% Wet');
    setText('simKpiWetGross', wetPct33 > 0
        ? `${wetGross33.toLocaleString()} MT wet → ${wetEq33.toLocaleString()} MT`
        : `${dryMt33.toLocaleString()} MT Dry`);

    const sell33 = sc.farmers.selling_paddy[lastIdx];
    const elig33 = sc.farmers.certified_organic_eligible[lastIdx];
    const sellPct33 = elig33 > 0 ? ((sell33 / elig33) * 100).toFixed(1) : '0.0';
    setText('simKpiCapture', `${sell33.toLocaleString()} farmers`);
    setText('simKpiSellersSub', `${sellPct33}% of ${elig33.toLocaleString()} eligible`);

    setText('simPipelineReadout', `${elig33.toLocaleString()} Certified Organic + ${sc.farmers.total_transition[lastIdx].toLocaleString()} Transition = ${sc.farmers.total_active[lastIdx].toLocaleString()} Active (${sc.farmers.projected_nc_exits[lastIdx].toLocaleString()} NC exits).`);

    const agBadge = document.getElementById('simAgronomyFormulaBadge');
    if (agBadge) {
        agBadge.innerHTML = `${ag2033.effective_area_ha.toFixed(2)} Ha &times; ${ag2033.effective_yield_mt_ha.toFixed(2)} MT/Ha = <strong>${ag2033.harvest_kg_per_farmer.toLocaleString()} kg</strong> harvest &rarr; <strong>${ag2033.marketable_surplus_kg.toLocaleString()} kg</strong> marketable surplus.`;
    }
    const mwBadge = document.getElementById('simMarketWetReadout');
    if (mwBadge) {
        mwBadge.innerHTML = wetPct33 > 0
            ? `2033 Physical Intake: <strong>${dryMt33.toLocaleString()} MT</strong> dry + <strong>${wetGross33.toLocaleString()} MT</strong> fresh wet (&minus;${Math.round(wd.moisture_loss_mt[lastIdx]).toLocaleString()} MT water at 15% conversion = <strong>${sim2033.toLocaleString()} MT</strong>).`
            : `All purchases weighed as 13–14% dry paddy (0% wet paddy; ${Math.round(sc.year_factors[lastIdx].pricePremPct)}% IRCC organic price premium).`;
    }

    // Live 2033 Formula Walkthrough inside the collapsible formula guide
    const wfGuideEl = document.getElementById('simLiveFormulaWalkthrough');
    if (wfGuideEl) {
        const yf33 = sc.year_factors[lastIdx];
        const mWeather = 1 + yf33.weatherPct / 100;
        const mSoil = 1 + 0.001875 * (yf33.soilCompostPct - 20);
        const mPlant = 1 + 0.0020 * (yf33.transplantPct - 50);
        const mLabor = 1 + 0.0025 * (yf33.harvestLaborPct - 80);
        const dPrem33 = Math.max(0, yf33.pricePremPct - 50);
        const mPrice = 1 + dPrem33 * 0.0036;
        const mWet = 1 + yf33.wetSharePct * 0.0025;
        const exSell33 = sc.farmers.existing_organic_selling[lastIdx];
        const grSell33 = sc.farmers.graduated_organic_selling[lastIdx];
        const exKg33 = sc.part1_supply_components.existing_avg_kg_per_seller[lastIdx];
        const grKg33 = sc.part1_supply_components.graduated_avg_kg_per_seller[lastIdx];
        const surplusIdx33 = ag2033.marketable_surplus_kg / 2652;
        const wetExtraLine = wetPct33 > 0
            ? `<div class="text-amber-900"><strong>Stage D (Wet Conversion):</strong> ${dryMt33.toLocaleString()} MT dry + ${wetEq33.toLocaleString()} MT converted wet (${wetGross33.toLocaleString()} MT fresh wet at 15% moisture shrink) = <strong>${sim2033.toLocaleString()} MT</strong></div>`
            : `<div class="text-slate-700"><strong>Stage D (Total Volume):</strong> (${exSell33.toLocaleString()} &times; ${exKg33.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg + ${grSell33.toLocaleString()} &times; ${grKg33.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg) &divide; 1,000 = <strong class="text-emerald-800">${sim2033.toLocaleString()} MT</strong></div>`;

        wfGuideEl.innerHTML = `
            <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-[11px] font-bold uppercase tracking-wider text-emerald-900">Live 2033 Calculation (With Your Current 10 Factor Settings)</span>
                <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 tabular-nums">Result: ${sim2033.toLocaleString()} MT (${d2033 >= 0 ? '+' : ''}${d2033.toLocaleString()} MT vs. Baseline)</span>
            </div>
            <div class="font-mono text-[11px] space-y-1 text-slate-800 bg-white/90 p-3 rounded-lg border border-emerald-200/80">
                <div><strong>Stage A (Pipeline):</strong> ${sc.farmers.existing_organic_eligible[lastIdx].toLocaleString()} Existing + ${sc.farmers.graduated_organic_eligible_pool[lastIdx].toLocaleString()} Graduated = <strong>${elig33.toLocaleString()}</strong> Certified Organic &rarr; &times; ${sellPct33}% sell rate = <strong>${sell33.toLocaleString()} sellers</strong> (${exSell33.toLocaleString()} Existing + ${grSell33.toLocaleString()} Graduated)</div>
                <div><strong>Stage B (Agronomy):</strong> ${yf33.baseYieldMtHa.toFixed(2)} MT/Ha &times; ${mWeather.toFixed(3)} (Weather) &times; ${mSoil.toFixed(3)} (Soil) &times; ${mPlant.toFixed(3)} (Planting) &times; ${mLabor.toFixed(3)} (Labor) = <strong>${ag2033.effective_yield_mt_ha.toFixed(2)} MT/Ha</strong> &times; ${ag2033.effective_area_ha.toFixed(2)} Ha = <strong>${ag2033.harvest_kg_per_farmer.toLocaleString()} kg</strong> &minus; ${ag2033.home_retention_kg.toLocaleString()} kg home = <strong>${ag2033.marketable_surplus_kg.toLocaleString()} kg surplus</strong> (Index: ${surplusIdx33.toFixed(3)}&times;)</div>
                <div><strong>Stage C (Market Capture):</strong> ${Math.round(yf33.pricePremPct)}% Premium (&times;${mPrice.toFixed(3)}) &times; ${Math.round(yf33.wetSharePct)}% Wet (&times;${mWet.toFixed(3)}) &rarr; Existing avg <strong>${exKg33.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg/seller</strong>, Graduated avg <strong>${grKg33.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg/seller</strong></div>
                ${wetExtraLine}
            </div>
        `;
    }

    // 5. Year-by-Year Override Matrix
    let overrideCellCount = 0;
    Object.entries(cfg.yearOverrides || {}).forEach(([yr, ov]) => {
        if (yr === '2026' && cfg.lock2026) return;
        overrideCellCount += Object.keys(ov || {}).length;
    });
    const ovBadge = document.getElementById('simYearOverrideCount');
    if (ovBadge) {
        ovBadge.textContent = `${overrideCellCount} custom year ${overrideCellCount === 1 ? 'cell' : 'cells'}`;
        ovBadge.className = overrideCellCount > 0
            ? 'text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300'
            : 'text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600';
    }

    if (!opts.preserveYearMatrixFocus) {
        renderYearOverrideMatrix(cfg, sc);
    }

    if (wf) {
        renderSimulatorCharts(sc, baseSc, wf);
    }
}

function renderYearOverrideMatrix(cfg, sc) {
    const container = document.getElementById('simYearMatrixContainer');
    if (!container) return;

    const years = sc.years;
    const rows = [
        { key: 'farmerRegister', label: '1. Farmer Register (new/yr)', step: '10', min: '0', max: '1200', decimals: 0 },
        ...(cfg.splitCompliance
            ? [
                { key: 'complianceTrnPct', label: '2a. Transition Compliance (%)', step: '0.1', min: '60', max: '99', decimals: 2 },
                { key: 'complianceOrgPct', label: '2b. Organic Compliance (%)', step: '0.1', min: '60', max: '99', decimals: 2 }
            ]
            : [{ key: 'compliancePct', label: '2. Compliance Rate (%)', step: '0.1', min: '60', max: '99', decimals: 2 }]),
        { key: 'plantedAreaHa', label: '3. Area (Ha)', step: '0.05', min: '1.0', max: '5.0', decimals: 2 },
        { key: 'baseYieldMtHa', label: '4. Yield (MT/Ha)', step: '0.05', min: '0.8', max: '4.0', decimals: 2 },
        { key: 'weatherPct', label: '5. Weather Impact (%)', step: '1', min: '-40', max: '25', decimals: 0 },
        { key: 'soilCompostPct', label: '6. Soil Improv. (% Farmers)', step: '1', min: '0', max: '100', decimals: 0 },
        { key: 'broadcastPct', label: '7a. Broadcast / Sowing (%)', step: '1', min: '0', max: '100', decimals: 0, isMirrorBroadcast: true },
        { key: 'transplantPct', label: '7b. Transplant (%)', step: '1', min: '0', max: '100', decimals: 0 },
        { key: 'harvestLaborPct', label: '8. On-Time Harvest Labor (%)', step: '1', min: '0', max: '100', decimals: 0 },
        { key: 'pricePremPct', label: '9. IRCC Market Price Premium (%)', step: '1', min: '50', max: '100', decimals: 0 },
        { key: 'wetSharePct', label: '10. Wet Paddy (%)', step: '5', min: '0', max: '100', decimals: 0 }
    ];

    const html = `
        <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                <tr>
                    <th class="sticky left-0 z-10 bg-slate-100 px-4 py-2.5 border-r border-slate-200 min-w-[230px]">Driver / Year</th>
                    ${years.map((y, idx) => `<th class="px-2.5 py-2.5 text-right min-w-[82px] ${idx === 0 && cfg.lock2026 ? 'bg-slate-200/60 text-slate-500' : 'text-slate-800'}">${y}${idx === 0 && cfg.lock2026 ? ' 🔒' : ''}</th>`).join('')}
                </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 font-sans tabular-nums">
                ${rows.map(r => `
                    <tr class="hover:bg-slate-50/80">
                        <td class="sticky left-0 z-10 bg-white px-4 py-1.5 font-semibold text-slate-700 border-r border-slate-200 whitespace-nowrap">${r.label}</td>
                        ${years.map((yr, idx) => {
                            const locked = idx === 0 && cfg.lock2026;
                            const yrStr = String(yr);
                            const realKey = r.isMirrorBroadcast ? 'transplantPct' : r.key;
                            const hasOv = !locked && cfg.yearOverrides[yrStr] && cfg.yearOverrides[yrStr][realKey] !== undefined;
                            const effVal = sc.year_factors[idx][r.key];
                            const dispVal = Number(effVal).toFixed(r.decimals);
                            if (locked) {
                                return `<td class="px-2.5 py-1.5 text-right bg-slate-50 text-slate-400 font-medium" title="2026 near-term baseline is fixed">Fixed</td>`;
                            }
                            return `
                                <td class="px-1.5 py-1 text-right ${hasOv ? 'bg-amber-50/90' : ''}">
                                    <input type="number" step="${r.step}" min="${r.min}" max="${r.max}"
                                        data-yr="${yrStr}" data-yfactor="${r.key}" value="${Number(effVal.toFixed(r.decimals))}"
                                        title="${dispVal}${hasOv ? ' (Custom year override)' : ''}"
                                        class="sim-year-input w-full px-1.5 py-1 text-right rounded border text-xs font-semibold tabular-nums ${hasOv ? 'border-amber-400 bg-amber-50 text-amber-950' : 'border-slate-200 bg-white text-slate-700'}">
                                </td>`;
                        }).join('')}
                    </tr>
                `).join('')}
                <tr class="bg-emerald-50/75 font-bold text-emerald-950 border-t-2 border-emerald-200">
                    <td class="sticky left-0 z-10 bg-emerald-50 px-4 py-2 border-r border-emerald-200">Total Organic Purchases (MT)</td>
                    ${sc.part1_organic_purchases_mt.total.map(v => `<td class="px-2.5 py-2 text-right">${Math.round(v).toLocaleString()} MT</td>`).join('')}
                </tr>
            </tbody>
        </table>
    `;

    container.innerHTML = html;

    container.querySelectorAll('.sim-year-input').forEach(inp => {
        const handleEdit = (rebuildMatrix) => {
            const yrStr = inp.getAttribute('data-yr');
            const fKey = inp.getAttribute('data-yfactor');
            const storeKey = fKey === 'broadcastPct' ? 'transplantPct' : fKey;
            const rawVal = inp.value.trim();
            if (rawVal === '') {
                if (cfg.yearOverrides[yrStr]) {
                    delete cfg.yearOverrides[yrStr][storeKey];
                    if (Object.keys(cfg.yearOverrides[yrStr]).length === 0) delete cfg.yearOverrides[yrStr];
                }
            } else {
                let num = Number(rawVal);
                if (!Number.isFinite(num)) return;
                if (fKey === 'broadcastPct') {
                    num = 100 - Math.min(100, Math.max(0, num));
                    const partner = container.querySelector(`.sim-year-input[data-yr="${yrStr}"][data-yfactor="transplantPct"]`);
                    if (partner) partner.value = String(Math.round(num));
                } else if (fKey === 'transplantPct') {
                    num = Math.min(100, Math.max(0, num));
                    const partner = container.querySelector(`.sim-year-input[data-yr="${yrStr}"][data-yfactor="broadcastPct"]`);
                    if (partner) partner.value = String(Math.round(100 - num));
                } else if (fKey === 'pricePremPct' && rebuildMatrix) {
                    num = Math.min(100, Math.max(50, num));
                }
                if (!cfg.yearOverrides[yrStr]) cfg.yearOverrides[yrStr] = {};
                cfg.yearOverrides[yrStr][storeKey] = num;
            }
            cfg.activePreset = 'custom';
            renderAll({ preserveYearMatrixFocus: !rebuildMatrix });
        };
        inp.addEventListener('input', () => handleEdit(false));
        inp.addEventListener('change', () => handleEdit(true));
    });
}

function renderSimulatorCharts(sc, baseSc, wf) {
    // Simulator Chart 1: Baseline vs. Simulated Trajectory (executive gradients, pill value badges & smooth updates)
    const ctxComp = document.getElementById('chartSimComparison');
    if (ctxComp) {
        const simDryEq = sc.part1_organic_purchases_mt.total.map(v => Math.round(v));
        const baseDryEq = baseSc.part1_organic_purchases_mt.total.map(v => Math.round(v));
        const physWeighed = sc.wet_dry_breakdown.total_physical_weighed_mt.map(v => Math.round(v));
        const hasWet = sc.wet_dry_breakdown.wet_share_pct.some(p => p > 0);

        const sumSim = simDryEq.reduce((a, b) => a + b, 0);
        const sumBase = baseDryEq.reduce((a, b) => a + b, 0);
        const sumDelta = sumSim - sumBase;

        const trajBadge = document.getElementById('simTrajSummaryBadge');
        if (trajBadge) {
            if (sumDelta === 0) {
                trajBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 tabular-nums shrink-0';
                trajBadge.textContent = `8-Yr Total: ${sumSim.toLocaleString()} MT`;
            } else if (sumDelta > 0) {
                trajBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums shrink-0';
                trajBadge.textContent = `8-Yr: ${sumSim.toLocaleString()} MT (+${sumDelta.toLocaleString()} MT)`;
            } else {
                trajBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200 tabular-nums shrink-0';
                trajBadge.textContent = `8-Yr: ${sumSim.toLocaleString()} MT (${sumDelta.toLocaleString()} MT)`;
            }
        }
        const wetLeg = document.getElementById('simTrajWetLegend');
        if (wetLeg) wetLeg.classList.toggle('hidden', !hasWet);

        const makeTrajBarFill = (context) => {
            const chart = context.chart;
            const st = chart.$simState || { simDryEq, baseDryEq };
            const idx = context.dataIndex;
            const diff = (st.simDryEq[idx] || 0) - (st.baseDryEq[idx] || 0);

            let topColor = '#0284c7';
            let botColor = '#38bdf8';
            if (idx === 0 && diff === 0) {
                topColor = '#475569';
                botColor = '#94a3b8';
            } else if (diff > 0) {
                topColor = '#059669';
                botColor = '#34d399';
            } else if (diff < 0) {
                topColor = '#e11d48';
                botColor = '#fb7185';
            }

            const area = chart.chartArea;
            if (!area || !chart.ctx || typeof chart.ctx.createLinearGradient !== 'function') return topColor;
            const grad = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            grad.addColorStop(0, topColor);
            grad.addColorStop(1, botColor);
            return grad;
        };

        const barBorders = simDryEq.map((v, idx) => {
            const diff = v - baseDryEq[idx];
            if (idx === 0 && diff === 0) return '#334155';
            if (diff > 0) return '#047857';
            if (diff < 0) return '#be123c';
            return '#0369a1';
        });

        const maxVal = Math.max(...simDryEq, ...baseDryEq, ...(hasWet ? physWeighed : [0]), 4500);
        const sugMaxComp = Math.ceil((maxVal * 1.18) / 500) * 500;

        const datasets = [
            {
                type: 'bar',
                label: 'Simulated (MT)',
                data: simDryEq,
                backgroundColor: makeTrajBarFill,
                borderColor: barBorders,
                borderWidth: 1,
                borderRadius: { topLeft: 7, topRight: 7 },
                barPercentage: 0.56,
                categoryPercentage: 0.82,
                order: 2
            },
            {
                type: 'line',
                label: 'Baseline (MT)',
                data: baseDryEq,
                borderColor: '#334155',
                backgroundColor: '#334155',
                borderWidth: 2.5,
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBackgroundColor: '#ffffff',
                pointBorderColor: '#334155',
                pointBorderWidth: 2,
                tension: 0.42,
                cubicInterpolationMode: 'monotone',
                order: 1
            }
        ];

        if (hasWet) {
            datasets.push({
                type: 'line',
                label: 'Physical Wet+Dry (MT)',
                data: physWeighed,
                borderColor: '#d97706',
                backgroundColor: '#d97706',
                borderWidth: 2.4,
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBackgroundColor: '#fffbeb',
                pointBorderColor: '#d97706',
                pointBorderWidth: 2,
                tension: 0.28,
                order: 0
            });
        }

        if (charts.simComparison && typeof charts.simComparison.update === 'function') {
            charts.simComparison.$simState = { simDryEq, baseDryEq, physWeighed, hasWet };
            charts.simComparison.data.labels = sc.years.map(String);
            charts.simComparison.data.datasets = datasets;
            charts.simComparison.options.scales.y.suggestedMax = sugMaxComp;
            charts.simComparison.update();
        } else {
            const drawPill = (ctx, x, y, w, h, r) => {
                ctx.beginPath();
                ctx.moveTo(x + r, y);
                ctx.lineTo(x + w - r, y);
                ctx.quadraticCurveTo(x + w, y, x + w, y + r);
                ctx.lineTo(x + w, y + h - r);
                ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
                ctx.lineTo(x + r, y + h);
                ctx.quadraticCurveTo(x, y + h, x, y + h - r);
                ctx.lineTo(x, y + r);
                ctx.quadraticCurveTo(x, y, x + r, y);
                ctx.closePath();
            };

            const trajValuePlugin = {
                id: 'trajValueLabels',
                afterDatasetsDraw(chart) {
                    const { ctx, scales } = chart;
                    const st = chart.$simState || { simDryEq, baseDryEq, physWeighed, hasWet };
                    const metaBar = chart.getDatasetMeta(0);
                    if (!metaBar || !metaBar.data || !scales.y) return;

                    ctx.save();
                    ctx.font = '700 10px Inter, system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';

                    metaBar.data.forEach((bar, idx) => {
                        const simV = st.simDryEq[idx];
                        const baseV = st.baseDryEq[idx];
                        if (simV === undefined) return;
                        const diff = simV - baseV;

                        // Position pill neatly above the highest visual point (bar, baseline dot, or wet line)
                        const topRef = Math.max(simV, baseV, st.hasWet ? (st.physWeighed[idx] || 0) : 0);
                        const topY = scales.y.getPixelForValue(topRef);
                        const txt = simV.toLocaleString();

                        let pillBg = '#f0f9ff';
                        let pillBorder = '#bae6fd';
                        let txtColor = '#0369a1';
                        if (idx === 0 && diff === 0) {
                            pillBg = '#f1f5f9';
                            pillBorder = '#cbd5e1';
                            txtColor = '#334155';
                        } else if (diff > 0) {
                            pillBg = '#ecfdf5';
                            pillBorder = '#6ee7b7';
                            txtColor = '#047857';
                        } else if (diff < 0) {
                            pillBg = '#fff1f2';
                            pillBorder = '#fda4af';
                            txtColor = '#be123c';
                        }

                        const textW = ctx.measureText(txt).width;
                        const pillW = textW + 11;
                        const pillH = 17;
                        const pillX = bar.x - pillW / 2;
                        const pillY = topY - pillH - 8;

                        drawPill(ctx, pillX, pillY, pillW, pillH, 8.5);
                        ctx.fillStyle = pillBg;
                        ctx.fill();
                        ctx.lineWidth = 1;
                        ctx.strokeStyle = pillBorder;
                        ctx.stroke();

                        ctx.fillStyle = txtColor;
                        ctx.fillText(txt, bar.x, pillY + pillH / 2 + 0.5);
                    });
                    ctx.restore();
                }
            };

            charts.simComparison = new Chart(ctxComp, {
                type: 'bar',
                data: { labels: sc.years.map(String), datasets },
                plugins: [trajValuePlugin],
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 200 },
                    layout: { padding: { top: 24, right: 6, left: 2, bottom: 0 } },
                    interaction: { mode: 'index', intersect: false },
                    scales: {
                        x: {
                            grid: { display: false },
                            border: { color: '#e2e8f0' },
                            ticks: { font: { size: 11, weight: '700' }, color: '#334155', padding: 6 }
                        },
                        y: {
                            min: 0,
                            suggestedMax: sugMaxComp,
                            border: { display: false },
                            grid: { color: 'rgba(148, 163, 184, 0.14)' },
                            title: { display: true, text: 'Volume (MT)', font: { size: 11, weight: '600' }, color: '#64748b' },
                            ticks: {
                                maxTicksLimit: 6,
                                callback: v => v.toLocaleString(),
                                font: { size: 10.5 },
                                color: '#64748b'
                            }
                        }
                    },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: 'rgba(15, 23, 42, 0.94)',
                            padding: 11,
                            cornerRadius: 8,
                            callbacks: {
                                label: (ctx) => ` ${ctx.dataset.label}: ${Math.round(ctx.parsed.y).toLocaleString()} MT`,
                                footer: (items) => {
                                    const st = items[0].chart.$simState || { simDryEq, baseDryEq };
                                    const idx = items[0].dataIndex;
                                    const diff = st.simDryEq[idx] - st.baseDryEq[idx];
                                    const pct = st.baseDryEq[idx] > 0 ? ((diff / st.baseDryEq[idx]) * 100).toFixed(1) : '0.0';
                                    return `Difference vs. Baseline: ${diff >= 0 ? '+' : ''}${diff.toLocaleString()} MT (${diff >= 0 ? '+' : ''}${pct}%)`;
                                }
                            }
                        }
                    }
                }
            });
            charts.simComparison.$simState = { simDryEq, baseDryEq, physWeighed, hasWet };
        }
    }

    // Simulator Chart 2: 2033 Factor Impact Bridge Waterfall (+/- MT, executive gradients, connectors & pills)
    const ctxWf = document.getElementById('chartSimWaterfall');
    if (ctxWf && wf) {
        const steps = wf.steps;
        const netDelta = wf.simulated_mt - wf.baseline_mt;
        const netPct = wf.baseline_mt > 0 ? ((netDelta / wf.baseline_mt) * 100).toFixed(1) : '0.0';

        // Update card header Net Impact pill
        const netBadge = document.getElementById('simWfNetBadge');
        if (netBadge) {
            if (netDelta === 0) {
                netBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 tabular-nums shrink-0';
                netBadge.textContent = 'Net: 0 MT (Baseline)';
            } else if (netDelta > 0) {
                netBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 tabular-nums shrink-0';
                netBadge.textContent = `Net: +${netDelta.toLocaleString()} MT (+${netPct}%)`;
            } else {
                netBadge.className = 'inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200 tabular-nums shrink-0';
                netBadge.textContent = `Net: ${netDelta.toLocaleString()} MT (${netPct}%)`;
            }
        }

        const labelMap = {
            'Baseline': ['2033', 'Baseline'],
            'Register & Compliance': ['Register &', 'Compliance'],
            'Area & Yield': ['Area &', 'Yield'],
            'Weather / Soil / Plant': ['Weather, Soil', '& Planting'],
            'On-Time Harvest': ['On-Time', 'Harvest'],
            'Price Premium': ['Price', 'Premium'],
            'Wet Paddy': ['Wet', 'Paddy'],
            'Simulated 2033': ['Simulated', '2033']
        };
        const multiLabels = steps.map(s => labelMap[s.label] || s.label);

        const barData = steps.map(s => {
            if (s.isTotal) return [0, s.end];
            if (s.delta === 0) return [s.start, s.start]; // Drawn as a crisp node on the bridge line
            return [Math.min(s.start, s.end), Math.max(s.start, s.end)];
        });

        const makeBarFill = (context) => {
            const chart = context.chart;
            const curSteps = chart.$wfSteps || steps;
            const idx = context.dataIndex;
            const s = curSteps[idx];
            if (!s) return '#94a3b8';
            if (!s.isTotal && s.delta === 0) return 'rgba(148, 163, 184, 0)';

            const curNet = (curSteps[curSteps.length - 1]?.end || 0) - (curSteps[0]?.end || 0);
            let topColor = '#0284c7';
            let botColor = '#38bdf8';
            if (idx === 0) {
                topColor = '#334155';
                botColor = '#64748b';
            } else if (s.isTotal) {
                if (curNet > 0) { topColor = '#059669'; botColor = '#14b8a6'; }
                else if (curNet < 0) { topColor = '#e11d48'; botColor = '#f97316'; }
                else { topColor = '#0284c7'; botColor = '#38bdf8'; }
            } else if (s.delta > 0) {
                topColor = '#059669';
                botColor = '#34d399';
            } else {
                topColor = '#e11d48';
                botColor = '#fb7185';
            }

            const area = chart.chartArea;
            if (!area || !chart.ctx || typeof chart.ctx.createLinearGradient !== 'function') return topColor;
            const grad = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            grad.addColorStop(0, topColor);
            grad.addColorStop(1, botColor);
            return grad;
        };

        const borderColors = steps.map((s, idx) => {
            if (idx === 0) return '#1e293b';
            if (s.isTotal) return netDelta > 0 ? '#047857' : (netDelta < 0 ? '#be123c' : '#0369a1');
            if (s.delta > 0) return '#047857';
            if (s.delta < 0) return '#be123c';
            return 'transparent';
        });

        const maxWf = Math.max(...steps.map(s => Math.max(s.start, s.end)), 5000);
        const sugMax = Math.ceil((maxWf * 1.18) / 500) * 500;

        if (charts.simWaterfall && typeof charts.simWaterfall.update === 'function') {
            charts.simWaterfall.$wfSteps = steps;
            charts.simWaterfall.$wfBase = wf.baseline_mt;
            charts.simWaterfall.data.labels = multiLabels;
            charts.simWaterfall.data.datasets[0].data = barData;
            charts.simWaterfall.data.datasets[0].borderColor = borderColors;
            charts.simWaterfall.options.scales.y.suggestedMax = sugMax;
            charts.simWaterfall.update();
        } else {
            const drawRoundedRect = (ctx, x, y, w, h, r) => {
                ctx.beginPath();
                ctx.moveTo(x + r, y);
                ctx.lineTo(x + w - r, y);
                ctx.quadraticCurveTo(x + w, y, x + w, y + r);
                ctx.lineTo(x + w, y + h - r);
                ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
                ctx.lineTo(x + r, y + h);
                ctx.quadraticCurveTo(x, y + h, x, y + h - r);
                ctx.lineTo(x, y + r);
                ctx.quadraticCurveTo(x, y, x + r, y);
                ctx.closePath();
            };

            const wfVisualPlugin = {
                id: 'wfVisuals',
                beforeDatasetsDraw(chart) {
                    const { ctx, scales, chartArea } = chart;
                    const curSteps = chart.$wfSteps || steps;
                    const baseVal = chart.$wfBase || wf.baseline_mt;
                    const metaBar = chart.getDatasetMeta(0);
                    if (!metaBar || !metaBar.data || !scales.y || !chartArea) return;

                    ctx.save();
                    // 1. Subtle horizontal Baseline reference line
                    const baseY = scales.y.getPixelForValue(baseVal);
                    ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
                    ctx.lineWidth = 1.25;
                    ctx.setLineDash([5, 4]);
                    ctx.beginPath();
                    ctx.moveTo(chartArea.left, baseY);
                    ctx.lineTo(chartArea.right, baseY);
                    ctx.stroke();

                    // 2. Step-to-step bridge connector lines
                    ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
                    ctx.lineWidth = 1.4;
                    ctx.setLineDash([3, 3]);
                    for (let i = 0; i < metaBar.data.length - 1; i++) {
                        const cur = metaBar.data[i];
                        const nxt = metaBar.data[i + 1];
                        const sCur = curSteps[i];
                        if (!cur || !nxt || !sCur) continue;
                        const yConn = scales.y.getPixelForValue(sCur.end);
                        const halfWCur = (cur.width || 24) / 2;
                        const halfWNxt = (nxt.width || 24) / 2;
                        const xStart = (!sCur.isTotal && sCur.delta === 0) ? cur.x + 5 : cur.x + halfWCur;
                        const sNxt = curSteps[i + 1];
                        const xEnd = (!sNxt.isTotal && sNxt.delta === 0) ? nxt.x - 5 : nxt.x - halfWNxt;
                        if (xEnd > xStart) {
                            ctx.beginPath();
                            ctx.moveTo(xStart, yConn);
                            ctx.lineTo(xEnd, yConn);
                            ctx.stroke();
                        }
                    }
                    ctx.restore();
                },
                afterDatasetsDraw(chart) {
                    const { ctx, scales } = chart;
                    const curSteps = chart.$wfSteps || steps;
                    const metaBar = chart.getDatasetMeta(0);
                    if (!metaBar || !metaBar.data || !scales.y) return;

                    ctx.save();
                    ctx.font = '700 10.5px Inter, system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';

                    metaBar.data.forEach((bar, idx) => {
                        const s = curSteps[idx];
                        if (!s) return;

                        // Draw clean circular node on the bridge line for 0-change steps
                        if (!s.isTotal && s.delta === 0) {
                            const nodeY = scales.y.getPixelForValue(s.start);
                            ctx.beginPath();
                            ctx.arc(bar.x, nodeY, 4.5, 0, Math.PI * 2);
                            ctx.fillStyle = '#ffffff';
                            ctx.fill();
                            ctx.lineWidth = 2;
                            ctx.strokeStyle = '#94a3b8';
                            ctx.stroke();
                        }

                        // Draw sleek pill value badge above each bar / node
                        const topVal = Math.max(s.start, s.end);
                        const topY = scales.y.getPixelForValue(topVal);
                        const txt = s.isTotal
                            ? s.end.toLocaleString()
                            : (s.delta > 0 ? `+${s.delta.toLocaleString()}` : (s.delta < 0 ? s.delta.toLocaleString() : '0'));

                        let pillBg = '#f1f5f9';
                        let pillBorder = '#cbd5e1';
                        let txtColor = '#64748b';
                        if (s.isTotal) {
                            pillBg = idx === 0 ? '#f1f5f9' : '#e0f2fe';
                            pillBorder = idx === 0 ? '#cbd5e1' : '#7dd3fc';
                            txtColor = '#0f172a';
                            if (idx > 0) {
                                const curNet = s.end - (curSteps[0]?.end || 0);
                                if (curNet > 0) { pillBg = '#ecfdf5'; pillBorder = '#6ee7b7'; txtColor = '#065f46'; }
                                else if (curNet < 0) { pillBg = '#fff1f2'; pillBorder = '#fda4af'; txtColor = '#9f1239'; }
                            }
                        } else if (s.delta > 0) {
                            pillBg = '#ecfdf5';
                            pillBorder = '#6ee7b7';
                            txtColor = '#047857';
                        } else if (s.delta < 0) {
                            pillBg = '#fff1f2';
                            pillBorder = '#fda4af';
                            txtColor = '#be123c';
                        }

                        const textW = ctx.measureText(txt).width;
                        const padX = s.delta === 0 && !s.isTotal ? 6 : 7;
                        const pillW = textW + padX * 2;
                        const pillH = 18;
                        const pillX = bar.x - pillW / 2;
                        const pillY = topY - pillH - ((!s.isTotal && s.delta === 0) ? 9 : 6);

                        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 9);
                        ctx.fillStyle = pillBg;
                        ctx.fill();
                        ctx.lineWidth = 1;
                        ctx.strokeStyle = pillBorder;
                        ctx.stroke();

                        ctx.fillStyle = txtColor;
                        ctx.fillText(txt, bar.x, pillY + pillH / 2 + 0.5);
                    });
                    ctx.restore();
                }
            };

            charts.simWaterfall = new Chart(ctxWf, {
                type: 'bar',
                data: {
                    labels: multiLabels,
                    datasets: [{
                        label: '2033 Impact (MT)',
                        data: barData,
                        backgroundColor: makeBarFill,
                        borderColor: borderColors,
                        borderWidth: 1,
                        borderRadius: 7,
                        borderSkipped: false,
                        barPercentage: 0.56,
                        categoryPercentage: 0.84
                    }]
                },
                plugins: [wfVisualPlugin],
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: { duration: 200 },
                    layout: { padding: { top: 24, right: 6, left: 2, bottom: 0 } },
                    scales: {
                        x: {
                            grid: { display: false },
                            border: { color: '#e2e8f0' },
                            ticks: {
                                font: { size: 10, weight: '600' },
                                color: '#475569',
                                maxRotation: 0,
                                minRotation: 0,
                                autoSkip: false,
                                padding: 6
                            }
                        },
                        y: {
                            min: 0,
                            suggestedMax: sugMax,
                            border: { display: false },
                            grid: { color: 'rgba(148, 163, 184, 0.14)' },
                            title: { display: true, text: '2033 Purchases (MT)', font: { size: 11, weight: '600' }, color: '#64748b' },
                            ticks: { callback: v => v.toLocaleString(), font: { size: 10.5 }, color: '#64748b' }
                        }
                    },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            backgroundColor: 'rgba(15, 23, 42, 0.94)',
                            padding: 11,
                            cornerRadius: 8,
                            callbacks: {
                                title: (items) => {
                                    const curSteps = items[0].chart.$wfSteps || steps;
                                    const s = curSteps[items[0].dataIndex];
                                    return s ? s.label : '';
                                },
                                label: (ctx) => {
                                    const curSteps = ctx.chart.$wfSteps || steps;
                                    const baseVal = ctx.chart.$wfBase || wf.baseline_mt;
                                    const s = curSteps[ctx.dataIndex];
                                    if (s.isTotal) {
                                        const pct = baseVal > 0 && ctx.dataIndex > 0
                                            ? ` (${s.end - baseVal >= 0 ? '+' : ''}${(((s.end - baseVal) / baseVal) * 100).toFixed(1)}% vs. Baseline)`
                                            : '';
                                        return ` Total: ${s.end.toLocaleString()} MT${pct}`;
                                    }
                                    const pctD = baseVal > 0 ? ((s.delta / baseVal) * 100).toFixed(1) : '0.0';
                                    return ` Impact: ${s.delta >= 0 ? '+' : ''}${s.delta.toLocaleString()} MT (${s.delta >= 0 ? '+' : ''}${pctD}%) • ${s.start.toLocaleString()} → ${s.end.toLocaleString()} MT`;
                                }
                            }
                        }
                    }
                }
            });
            charts.simWaterfall.$wfSteps = steps;
            charts.simWaterfall.$wfBase = wf.baseline_mt;
        }
    }
}

// 1. KPI Scorecards
function renderKPICards(sc) {
    const lastIdx = sc.years.length - 1;
    const vol2033 = Math.round(sc.part1_organic_purchases_mt.total[lastIdx]);
    const vol2026 = Math.round(sc.part1_organic_purchases_mt.total[0]);
    const volGrowth = (((vol2033 - vol2026) / vol2026) * 100).toFixed(1);
    const signVol = Number(volGrowth) >= 0 ? '↑ +' : '↓ ';

    document.getElementById('kpiOrganicVol').textContent = `${vol2033.toLocaleString()} MT`;
    document.getElementById('kpiOrganicVolSub').textContent = `${signVol}${volGrowth}% vs 2026 (${vol2026.toLocaleString()} MT)`;

    const elig2033 = sc.farmers.certified_organic_eligible[lastIdx];
    const sell2033 = sc.farmers.selling_paddy[lastIdx];
    const exSell2033 = sc.farmers.existing_organic_selling[lastIdx];
    const grSell2033 = sc.farmers.graduated_organic_selling[lastIdx];

    document.getElementById('kpiSellingFarmers').textContent = `${elig2033.toLocaleString()} eligible`;
    document.getElementById('kpiSellingFarmersSub').textContent = `${sell2033.toLocaleString()} sellers (${exSell2033.toLocaleString()} Existing + ${grSell2033.toLocaleString()} Grads)`;

    const transVol2033 = Math.round(sc.part2_transition_volumes_mt.combined_volume[lastIdx]);
    const elig4Trans2033 = Math.round(sc.incentive_commitments.eligible4_base_volume_kg[lastIdx] / 1000);
    const transFarmers2033 = sc.farmers.total_transition[lastIdx];
    document.getElementById('kpiTransitionVol').textContent = `${transVol2033.toLocaleString()} MT / yr`;
    document.getElementById('kpiTransitionVolSub').textContent = `${elig4Trans2033.toLocaleString()} MT eligible • ${transFarmers2033.toLocaleString()} farmers`;

    const incUsd2033 = Math.round(sc.incentive_commitments.total_incentive_usd[lastIdx]);
    const incKhr2033 = sc.incentive_commitments.total_incentive_khr[lastIdx];
    document.getElementById('kpiIncentive').textContent = `$${incUsd2033.toLocaleString()}`;
    document.getElementById('kpiIncentiveSub').textContent = `≈ ${(incKhr2033 / 1000000).toFixed(1)} Million KHR (@ 4,100 KHR/$)`;
}

// 2. Charts Rendering
function renderCharts(sc, hist, allScenarios, meta) {
    const hYears = hist.years; // [2022..2026]
    const fYears = sc.years.slice(1); // [2027..2033]

    // Chart A1: Actuals (2022–2025) + Forecast Zone (2026–2033)
    const combinedYears = [...hYears.map(String), ...fYears.map(String)];
    const getHistVarMT = (vk) => hYears.map((y, idx) => (idx === 4 && sc.is_actual && !sc.is_actual[0])
        ? (sc.part1_organic_purchases_kg[vk][0] / 1000)
        : (hist.organic_sales[String(y)].actual_kg[vk] / 1000));
    const getProjVarMT = (vk) => sc.part1_organic_purchases_kg[vk].slice(1).map(v => v / 1000);

    const fullPR = [...getHistVarMT('phka_rumduol'), ...getProjVarMT('phka_rumduol')];
    const fullWR = [...getHistVarMT('white_rice'), ...getProjVarMT('white_rice')];
    const fullRJ = [...getHistVarMT('red_jasmine'), ...getProjVarMT('red_jasmine')];
    const fullSD = [...getHistVarMT('seed'), ...getProjVarMT('seed')];
    const maxTrajTot = Math.max(...combinedYears.map((_, i) => fullPR[i] + fullWR[i] + fullRJ[i] + fullSD[i]), 4427);
    const trajYMax = maxTrajTot > 4650 ? Math.ceil((maxTrajTot * 1.12) / 500) * 500 : 5000;

    const forecastDividerPlugin = {
        id: 'forecastDivider',
        beforeDatasetsDraw(chart) {
            const { ctx, chartArea, scales } = chart;
            if (!chartArea || !scales.x) return;
            const splitX = (scales.x.getPixelForValue(3) + scales.x.getPixelForValue(4)) / 2;
            ctx.save();
            ctx.fillStyle = 'rgba(16, 185, 129, 0.045)';
            ctx.fillRect(splitX, chartArea.top, chartArea.right - splitX, chartArea.bottom - chartArea.top);
            ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
            ctx.lineWidth = 1.25;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(splitX, chartArea.top);
            ctx.lineTo(splitX, chartArea.bottom);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.font = '700 10px Inter, system-ui, sans-serif';
            ctx.fillStyle = '#475569';
            ctx.textAlign = 'right';
            ctx.fillText('Actuals (2022–2025)', splitX - 8, chartArea.top + 11);
            ctx.fillStyle = '#059669';
            ctx.textAlign = 'left';
            ctx.fillText('Forecast (2026–2033) →', splitX + 8, chartArea.top + 11);
            ctx.restore();
        },
        afterDatasetsDraw(chart) {
            const { ctx, scales } = chart;
            const topMeta = chart.getDatasetMeta(3);
            if (!topMeta || !topMeta.data || !scales.y) return;
            ctx.save();
            ctx.font = '700 9.5px Inter, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#1e293b';
            topMeta.data.forEach((bar, idx) => {
                let visTot = 0;
                chart.data.datasets.forEach((ds, dsIdx) => {
                    if (chart.isDatasetVisible(dsIdx)) visTot += (ds.data[idx] || 0);
                });
                const yTop = scales.y.getPixelForValue(visTot);
                ctx.fillText(Math.round(visTot).toLocaleString(), bar.x, yTop - 6);
            });
            ctx.restore();
        }
    };

    if (charts.trajectory) charts.trajectory.destroy();
    const ctxTraj = document.getElementById('chartTrajectory');
    if (ctxTraj) {
        charts.trajectory = new Chart(ctxTraj, {
            type: 'bar',
            data: {
                labels: combinedYears,
                datasets: [
                    { label: 'Phka Rumduol', data: fullPR, backgroundColor: '#059669', borderColor: '#ffffff', borderWidth: 1, borderRadius: 2, barPercentage: 0.68, categoryPercentage: 0.84 },
                    { label: 'White Rice', data: fullWR, backgroundColor: '#0ea5e9', borderColor: '#ffffff', borderWidth: 1, borderRadius: 2, barPercentage: 0.68, categoryPercentage: 0.84 },
                    { label: 'Red Jasmine', data: fullRJ, backgroundColor: '#e11d48', borderColor: '#ffffff', borderWidth: 1, borderRadius: 2, barPercentage: 0.68, categoryPercentage: 0.84 },
                    { label: 'Seed', data: fullSD, backgroundColor: '#f59e0b', borderColor: '#ffffff', borderWidth: 1, borderRadius: { topLeft: 5, topRight: 5 }, barPercentage: 0.68, categoryPercentage: 0.84 }
                ]
            },
            plugins: [forecastDividerPlugin],
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                scales: {
                    x: { stacked: true, grid: { display: false }, border: { display: false }, ticks: { font: { size: 10.5, weight: '600' }, color: '#475569' } },
                    y: {
                        stacked: true,
                        min: 0,
                        max: trajYMax,
                        border: { display: false },
                        grid: { color: 'rgba(148, 163, 184, 0.16)' },
                        title: { display: true, text: 'Volume (MT)', font: { size: 11, weight: '600' }, color: '#64748b' },
                        ticks: { stepSize: 1000, callback: v => v.toLocaleString(), font: { size: 11 }, color: '#64748b' }
                    }
                },
                plugins: {
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.94)',
                        padding: 10,
                        cornerRadius: 8,
                        callbacks: {
                            label: (ctx) => ` ${ctx.dataset.label}: ${Math.round(ctx.parsed.y).toLocaleString()} MT`,
                            footer: (items) => {
                                const sum = items.reduce((acc, it) => acc + (it.parsed.y || 0), 0);
                                return `Total: ${Math.round(sum).toLocaleString()} MT`;
                            }
                        }
                    },
                    legend: {
                        position: 'top',
                        labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 14, font: { size: 11, weight: '500' }, color: '#334155' }
                    }
                }
            }
        });
    }

    // Chart A2: Farmer Supply Cohorts & Transition Pipeline (5 clean monotone smooth curves + breathing room)
    if (charts.farmerPipeline) charts.farmerPipeline.destroy();
    const ctxFarmers = document.getElementById('chartFarmerPipeline');
    if (ctxFarmers) {
        const ctx2d = ctxFarmers.getContext('2d');
        const totGrad = ctx2d.createLinearGradient(0, 0, 0, 300);
        totGrad.addColorStop(0, 'rgba(225, 29, 72, 0.09)');
        totGrad.addColorStop(1, 'rgba(225, 29, 72, 0.0)');

        const orgGrad = ctx2d.createLinearGradient(0, 0, 0, 300);
        orgGrad.addColorStop(0, 'rgba(5, 150, 105, 0.14)');
        orgGrad.addColorStop(1, 'rgba(5, 150, 105, 0.0)');

        charts.farmerPipeline = new Chart(ctxFarmers, {
            type: 'line',
            data: {
                labels: sc.years.map(String),
                datasets: [
                    {
                        label: 'Total Active',
                        data: sc.farmers.total_active,
                        borderColor: '#e11d48',
                        backgroundColor: totGrad,
                        borderWidth: 2.75,
                        fill: true,
                        cubicInterpolationMode: 'monotone',
                        tension: 0.4,
                        pointRadius: 3.5,
                        pointHoverRadius: 6.5,
                        pointHitRadius: 14,
                        pointBackgroundColor: '#e11d48',
                        pointBorderColor: '#ffffff',
                        pointBorderWidth: 1.5
                    },
                    {
                        label: 'Organic (Eligible)',
                        data: sc.farmers.certified_organic_eligible,
                        borderColor: '#059669',
                        backgroundColor: orgGrad,
                        borderWidth: 2.75,
                        fill: true,
                        cubicInterpolationMode: 'monotone',
                        tension: 0.4,
                        pointRadius: 3.5,
                        pointHoverRadius: 6,
                        pointHitRadius: 12,
                        pointBackgroundColor: '#059669',
                        pointBorderColor: '#ffffff',
                        pointBorderWidth: 1.5
                    },
                    {
                        label: 'WF',
                        data: sc.farmers.transition_yr0,
                        borderColor: '#7c3aed',
                        backgroundColor: '#7c3aed',
                        borderWidth: 2.2,
                        fill: false,
                        cubicInterpolationMode: 'monotone',
                        tension: 0.4,
                        pointRadius: 3,
                        pointHoverRadius: 5.5,
                        pointHitRadius: 12,
                        pointBackgroundColor: '#7c3aed',
                        pointBorderColor: '#ffffff',
                        pointBorderWidth: 1.5
                    },
                    {
                        label: 'Ibis I',
                        data: sc.farmers.transition_yr1,
                        borderColor: '#0284c7',
                        backgroundColor: '#0284c7',
                        borderWidth: 2.2,
                        fill: false,
                        cubicInterpolationMode: 'monotone',
                        tension: 0.4,
                        pointRadius: 3,
                        pointHoverRadius: 5.5,
                        pointHitRadius: 12,
                        pointBackgroundColor: '#0284c7',
                        pointBorderColor: '#ffffff',
                        pointBorderWidth: 1.5
                    },
                    {
                        label: 'Ibis II',
                        data: sc.farmers.transition_yr2,
                        borderColor: '#d97706',
                        backgroundColor: '#d97706',
                        borderWidth: 2.2,
                        fill: false,
                        cubicInterpolationMode: 'monotone',
                        tension: 0.4,
                        pointRadius: 3,
                        pointHoverRadius: 5.5,
                        pointHitRadius: 12,
                        pointBackgroundColor: '#d97706',
                        pointBorderColor: '#ffffff',
                        pointBorderWidth: 1.5
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                layout: { padding: { top: 8, right: 10, bottom: 4, left: 2 } },
                interaction: { mode: 'nearest', intersect: true },
                scales: {
                    x: { grid: { display: false }, border: { display: false }, ticks: { padding: 8, font: { size: 11, weight: '600' }, color: '#475569' } },
                    y: {
                        min: 0,
                        max: sc.farmers.total_active[sc.farmers.total_active.length - 1] > 3500 ? undefined : 3500,
                        border: { display: false },
                        grid: { color: 'rgba(148, 163, 184, 0.16)' },
                        title: { display: true, text: 'Farmers', font: { size: 11, weight: '600' }, color: '#64748b' },
                        ticks: { stepSize: 500, padding: 8, callback: v => v.toLocaleString(), font: { size: 11 }, color: '#64748b' }
                    }
                },
                plugins: {
                    legend: {
                        position: 'top',
                        labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 14, font: { size: 11, weight: '500' }, color: '#334155' }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.94)',
                        padding: 10,
                        cornerRadius: 8,
                        callbacks: {
                            label: (ctx) => ` ${ctx.dataset.label}: ${ctx.parsed.y.toLocaleString()}`,
                            afterBody: (items) => {
                                if (!items.length || items[0].datasetIndex !== 0) return [];
                                const i = items[0].dataIndex;
                                const ex = sc.farmers.existing_organic_eligible[i];
                                const gr = sc.farmers.graduated_organic_eligible_pool[i];
                                const sell = sc.farmers.selling_paddy[i];
                                const wf = sc.farmers.transition_yr0[i];
                                const y1 = sc.farmers.transition_yr1[i];
                                const y2 = sc.farmers.transition_yr2[i];
                                return [
                                    `  • Certified Organic = ${ex.toLocaleString()} Existing + ${gr.toLocaleString()} Graduated Pool`,
                                    `  • Est. Sellers: ${sell.toLocaleString()} | WF: ${wf} | Ibis I: ${y1} | Ibis II: ${y2}`
                                ];
                            }
                        }
                    }
                }
            }
        });
    }

    // Chart B1: Organic Realization Rate History (4 Eligible Varieties ONLY)
    if (charts.realization) charts.realization.destroy();
    const ctxReal = document.getElementById('chartRealization');
    if (ctxReal) {
        const realRates = hYears.map(y => Number(hist.organic_sales[String(y)].realization_eligible4_pct.toFixed(1)));
        const avgSimple = Number(meta.historical_summary.simple_5yr_realization_pct.toFixed(1));
        const actMT = hYears.map(y => Math.round(hist.organic_sales[String(y)].actual_kg.eligible4_total / 1000).toLocaleString());
        const estMT = hYears.map(y => Math.round(hist.organic_sales[String(y)].expected_kg.eligible4_total / 1000).toLocaleString());

        const r2d = ctxReal.getContext('2d');
        const gActual = r2d.createLinearGradient(0, 40, 0, 250);
        gActual.addColorStop(0, '#059669');
        gActual.addColorStop(1, '#34d399');

        const gNear = r2d.createLinearGradient(0, 40, 0, 250);
        gNear.addColorStop(0, '#0284c7');
        gNear.addColorStop(1, '#38bdf8');

        const gAvg = r2d.createLinearGradient(0, 40, 0, 250);
        gAvg.addColorStop(0, '#4f46e5');
        gAvg.addColorStop(1, '#818cf8');

        const realizationVisualPlugin = {
            id: 'realizationVisuals',
            beforeDatasetsDraw(chart) {
                const { ctx, chartArea, scales } = chart;
                if (!chartArea || !scales.y) return;
                const y80 = scales.y.getPixelForValue(80);
                ctx.save();
                ctx.fillStyle = 'rgba(239, 68, 68, 0.045)';
                ctx.fillRect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, y80 - chartArea.top);
                ctx.restore();
            },
            afterDatasetsDraw(chart) {
                const { ctx, chartArea, scales } = chart;
                const metaSet = chart.getDatasetMeta(0);
                if (!metaSet || !metaSet.data) return;
                ctx.save();
                ctx.font = '700 11px Inter, system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = '#ffffff';
                metaSet.data.forEach((bar, idx) => {
                    const val = chart.data.datasets[0].data[idx];
                    ctx.fillText(`${val}%`, bar.x, bar.y + 18);
                });
                if (scales.y) {
                    const y80 = scales.y.getPixelForValue(80);
                    ctx.font = '600 10px Inter, system-ui, sans-serif';
                    ctx.textAlign = 'right';
                    ctx.fillStyle = '#dc2626';
                    ctx.fillText('Initial 80% Rule', chartArea.right - 6, y80 - 7);
                }
                ctx.restore();
            }
        };

        charts.realization = new Chart(ctxReal, {
            type: 'bar',
            data: {
                labels: [...hYears.map(String), '5-Yr Avg'],
                datasets: [
                    {
                        label: 'Actual % Delivered',
                        data: [...realRates, avgSimple],
                        backgroundColor: [gActual, gActual, gActual, gActual, gNear, gAvg],
                        borderRadius: { topLeft: 7, topRight: 7 },
                        barPercentage: 0.56,
                        categoryPercentage: 0.8
                    },
                    {
                        type: 'line',
                        label: 'Initial 80% Assumption',
                        data: [80, 80, 80, 80, 80, 80],
                        borderColor: '#ef4444',
                        backgroundColor: '#ef4444',
                        borderDash: [4, 4],
                        borderWidth: 1.25,
                        pointRadius: 0
                    }
                ]
            },
            plugins: [realizationVisualPlugin],
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                scales: {
                    x: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 11, weight: '600' }, color: '#475569' } },
                    y: {
                        min: 45,
                        max: 95,
                        border: { display: false },
                        grid: { color: 'rgba(148, 163, 184, 0.16)' },
                        title: { display: true, text: '% of Estimate Sold', font: { size: 11, weight: '600' }, color: '#64748b' },
                        ticks: { stepSize: 10, callback: v => v + '%', font: { size: 11 }, color: '#64748b' }
                    }
                },
                plugins: {
                    legend: { position: 'top', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 16, font: { size: 11, weight: '500' }, color: '#334155' } },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.94)',
                        padding: 10,
                        cornerRadius: 8,
                        callbacks: {
                            afterBody: (items) => {
                                const idx = items[0].dataIndex;
                                if (idx < 5) return [`  (${actMT[idx]} MT delivered vs. ${estMT[idx]} MT estimated)`];
                                return ['  (5-year average actual delivery rate)'];
                            }
                        }
                    }
                }
            }
        });
    }

    // Chart B2: Eligible Transition Incentive Commitments (Sticky Rice Excluded)
    if (charts.incentive) charts.incentive.destroy();
    const ctxInc = document.getElementById('chartIncentive');
    if (ctxInc) {
        const isUSD = currentUnitCurrency === 'USD';
        const dWF = isUSD ? sc.incentive_commitments.yr0_incentive_usd.map(v => Math.round(v)) : sc.incentive_commitments.yr0_incentive_khr.map(v => Math.round(v / 1000000));
        const dY1 = isUSD ? sc.incentive_commitments.yr1_incentive_usd.map(v => Math.round(v)) : sc.incentive_commitments.yr1_incentive_khr.map(v => Math.round(v / 1000000));
        const dY2 = isUSD ? sc.incentive_commitments.yr2_incentive_usd.map(v => Math.round(v)) : sc.incentive_commitments.yr2_incentive_khr.map(v => Math.round(v / 1000000));

        const incentiveLabelPlugin = {
            id: 'incentiveLabels',
            afterDatasetsDraw(chart) {
                const { ctx, scales } = chart;
                const firstMeta = chart.getDatasetMeta(0);
                if (!firstMeta || !firstMeta.data || !scales.y) return;
                ctx.save();
                ctx.font = '700 11px Inter, system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = '#0f172a';
                firstMeta.data.forEach((bar, idx) => {
                    let visTot = 0;
                    chart.data.datasets.forEach((ds, dsIdx) => {
                        if (chart.isDatasetVisible(dsIdx)) visTot += (ds.data[idx] || 0);
                    });
                    const yTop = scales.y.getPixelForValue(visTot);
                    const txt = isUSD ? `$${Math.round(visTot / 1000)}k` : `${visTot}M`;
                    ctx.fillText(txt, bar.x, yTop - 7);
                });
                ctx.restore();
            }
        };

        charts.incentive = new Chart(ctxInc, {
            type: 'bar',
            data: {
                labels: sc.years.map(String),
                datasets: [
                    { label: 'WF (200 KHR/kg)', data: dWF, backgroundColor: '#7c3aed', borderRadius: 2, barPercentage: 0.58, categoryPercentage: 0.82 },
                    { label: 'Ibis I (200 KHR/kg)', data: dY1, backgroundColor: '#0ea5e9', borderRadius: 2, barPercentage: 0.58, categoryPercentage: 0.82 },
                    { label: 'Ibis II (250 KHR/kg)', data: dY2, backgroundColor: '#f59e0b', borderRadius: { topLeft: 6, topRight: 6 }, barPercentage: 0.58, categoryPercentage: 0.82 }
                ]
            },
            plugins: [incentiveLabelPlugin],
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                scales: {
                    x: { stacked: true, grid: { display: false }, border: { display: false }, ticks: { font: { size: 11, weight: '600' }, color: '#475569' } },
                    y: {
                        stacked: true,
                        suggestedMax: isUSD ? 140000 : 560,
                        border: { display: false },
                        grid: { color: 'rgba(148, 163, 184, 0.16)' },
                        title: { display: true, text: isUSD ? 'Budget ($ USD)' : 'Budget (Million KHR)', font: { size: 11, weight: '600' }, color: '#64748b' },
                        ticks: { callback: v => isUSD ? `$${v.toLocaleString()}` : `${v.toLocaleString()}M`, font: { size: 11 }, color: '#64748b' }
                    }
                },
                plugins: {
                    legend: { position: 'top', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 14, font: { size: 11, weight: '500' }, color: '#334155' } },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.94)',
                        padding: 10,
                        cornerRadius: 8,
                        callbacks: {
                            label: (ctx) => isUSD ? ` ${ctx.dataset.label}: $${ctx.parsed.y.toLocaleString()}` : ` ${ctx.dataset.label}: ${ctx.parsed.y.toLocaleString()}M KHR`,
                            footer: (items) => {
                                const tot = items.reduce((acc, it) => acc + (it.parsed.y || 0), 0);
                                return isUSD ? `Total (Sticky Rice Excluded): $${tot.toLocaleString()} USD` : `Total: ${tot.toLocaleString()} Million KHR`;
                            }
                        }
                    }
                }
            }
        });
    }

    // Chart C1: Scenario Sensitivity Chart
    if (charts.scenarios) charts.scenarios.destroy();
    const ctxScen = document.getElementById('chartScenarios');
    if (ctxScen) {
        const scenDatasets = [
            { label: 'Best Case (650 new/yr, 9.0% NC)', data: allScenarios.optimistic.part1_organic_purchases_mt.total.map(v => Math.round(v)), borderColor: '#059669', backgroundColor: '#059669', borderWidth: 2.5, tension: 0.35, pointRadius: 3.5, pointHoverRadius: 6, pointBorderColor: '#fff', pointBorderWidth: 1.5 },
            { label: 'Main Plan (500 new/yr, 11.59% NC)', data: allScenarios.baseline.part1_organic_purchases_mt.total.map(v => Math.round(v)), borderColor: '#0284c7', backgroundColor: '#0284c7', borderWidth: 3, tension: 0.35, pointRadius: 3.5, pointHoverRadius: 6, pointBorderColor: '#fff', pointBorderWidth: 1.5 },
            { label: 'Risk Case (400 new/yr, 15.13% NC)', data: allScenarios.conservative.part1_organic_purchases_mt.total.map(v => Math.round(v)), borderColor: '#e11d48', backgroundColor: '#e11d48', borderWidth: 2.5, tension: 0.35, pointRadius: 3.5, pointHoverRadius: 6, pointBorderColor: '#fff', pointBorderWidth: 1.5 }
        ];
        if (sc.is_simulated) {
            scenDatasets.push({
                label: 'Active Simulation (10-Factor)',
                data: sc.part1_organic_purchases_mt.total.map(v => Math.round(v)),
                borderColor: '#7c3aed',
                backgroundColor: '#7c3aed',
                borderDash: [6, 4],
                borderWidth: 3,
                tension: 0.35,
                pointRadius: 4,
                pointHoverRadius: 6.5,
                pointBorderColor: '#fff',
                pointBorderWidth: 1.5
            });
        }
        charts.scenarios = new Chart(ctxScen, {
            type: 'line',
            data: {
                labels: sc.years.map(String),
                datasets: scenDatasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                scales: {
                    x: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 11 }, color: '#475569' } },
                    y: { border: { display: false }, grid: { color: 'rgba(148, 163, 184, 0.16)' }, title: { display: true, text: 'Organic Purchases (MT)', font: { size: 11, weight: '600' }, color: '#64748b' }, ticks: { callback: v => v.toLocaleString() + ' MT', font: { size: 11 }, color: '#64748b' } }
                },
                plugins: {
                    legend: { position: 'top', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 14, font: { size: 11, weight: '500' }, color: '#334155' } },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.94)',
                        padding: 10,
                        cornerRadius: 8,
                        callbacks: {
                            label: (ctx) => ` ${ctx.dataset.label}: ${Math.round(ctx.parsed.y).toLocaleString()} MT`
                        }
                    }
                }
            }
        });
    }
}

// Shared helpers for executive forecast tables (Master + Transition Variety Breakdown)
function escAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function allocateExactByWeights(totalInt, weightsPct) {
    const raw = weightsPct.map(w => totalInt * (w / 100));
    const floored = raw.map(v => Math.floor(v));
    let remainder = totalInt - floored.reduce((a, b) => a + b, 0);
    const order = raw
        .map((v, idx) => ({ idx, frac: v - floored[idx] }))
        .sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < order.length && remainder > 0; i++) {
        floored[order[i].idx] += 1;
        remainder -= 1;
    }
    return floored;
}

function createForecastTableHelpers(years, titleLeft, opts = {}) {
    const compact = Boolean(opts.compact);
    const cellPad = compact ? 'px-3 py-1' : 'px-4 py-2.5';
    const secPad = compact ? 'px-4 py-1.5' : 'px-5 py-2.5';
    const lblPad = compact ? 'pl-8 pr-3 py-1 font-medium text-slate-700' : 'pl-9 pr-5 py-2.5 font-medium text-slate-700';
    const headPadLeft = compact ? 'px-4 py-2.5' : 'px-5 py-3.5';
    const headPadYr = compact ? 'px-3 py-2.5 text-[13.5px]' : 'px-4 py-3.5 text-[15px]';

    const formulaCell = (valStr, title, calc, roundFormula, whyText, extraClass = '') => `
        <td class="${cellPad} text-right tabular-nums cursor-help hover:bg-emerald-100/70 hover:text-emerald-950 transition-colors ${extraClass}"
            data-ftitle="${escAttr(title)}"
            data-fcalc="${escAttr(calc)}"
            data-fexcel="${escAttr(roundFormula)}"
            data-fwhy="${escAttr(whyText)}">${valStr}</td>`;

    const sectionRow = (label, pillColor, rowBg, textColor, borderCls) => `
        <tr class="${rowBg} ${borderCls}">
            <td colspan="${years.length + 1}" class="${secPad}">
                <div class="flex items-center gap-2 ${textColor} ${compact ? 'text-[11.5px]' : 'text-[12.5px]'} font-bold uppercase tracking-wider">
                    <span class="inline-block w-1.5 ${compact ? 'h-3.5' : 'h-4'} rounded-full ${pillColor} shrink-0"></span>
                    <span>${label}</span>
                </div>
            </td>
        </tr>`;

    const labelCell = (text, dotColor = null, rowBg = 'bg-white group-hover:bg-slate-50', extraCls = lblPad) => `
        <td class="sticky left-0 z-10 ${rowBg} ${extraCls} whitespace-nowrap border-r border-slate-200/70 transition-colors">
            <div class="flex items-center gap-2">
                ${dotColor ? `<span class="inline-block w-1.5 h-1.5 rounded-full shrink-0" style="background-color:${dotColor}"></span>` : ''}
                <span>${text}</span>
            </div>
        </td>`;

    const tableHead = `
        <thead class="bg-slate-100/95 text-slate-700 border-b-2 border-slate-200">
            <tr>
                <th class="sticky left-0 z-10 bg-slate-100 ${headPadLeft} text-xs font-bold uppercase tracking-wider text-slate-600 border-r border-slate-200/80 min-w-[240px]">${titleLeft}</th>
                ${years.map((y, idx) => `<th class="${headPadYr} text-right font-bold tracking-tight min-w-[72px] ${idx === 0 ? 'bg-sky-50/80 text-sky-950 border-r border-slate-200/80' : 'text-slate-800'}">${y}</th>`).join('')}
            </tr>
        </thead>`;

    return { formulaCell, sectionRow, labelCell, tableHead };
}

// 3. Master Forecast Table (Two-Component Supply + 2022–2026 Variety Mix)
function renderMasterTable(sc, meta) {
    const years = sc.years;
    const unit = 'MT';
    const ncPct = sc.parameters.nc_rate_pct.toFixed(2);
    const retPct = sc.parameters.retention_rate_pct.toFixed(2);
    const intake = sc.parameters.annual_new_intake;
    const shares5yr = meta.variety_shares_pct.part1_organic_2022_2026_eligible4;

    const fmtVol = (v) => Math.round(v).toLocaleString();
    const p1Kg = sc.part1_organic_purchases_kg;
    const p1Mt = sc.part1_organic_purchases_mt;
    const cmp = sc.part1_supply_components;
    const p2Mt = sc.part2_transition_volumes_mt;
    const f = sc.farmers;

    const { formulaCell, sectionRow, labelCell, tableHead } = createForecastTableHelpers(years, `Section / Metric (${sc.label})`);

    const buildVarietyCells = (label, key) => {
        const arr = p1Mt[key];
        const sharePct = shares5yr[key].toFixed(2);
        return arr.map((v, idx) => {
            const yr = years[idx];
            if (idx === 0) {
                return formulaCell(
                    fmtVol(v),
                    `Part 1 • ${label} • 2026 (Actual)`,
                    `2026 Audited Actual: ${p1Kg[key][0].toLocaleString()} kg (${Math.round(v).toLocaleString()} MT)`,
                    `= 2026 Audited Actual [${label}]`,
                    `Why: Audited 2026 actual sales (Sticky Rice completely excluded).`,
                    'bg-slate-50/70 border-r border-slate-200/80 font-medium text-slate-800'
                );
            }
            const totMT = fmtVol(p1Mt.total[idx]);
            return formulaCell(
                fmtVol(v),
                `Part 1 • ${label} • ${yr} (Projected)`,
                `${totMT} MT × ${sharePct}% (2022–2026 share) = ${fmtVol(v)} MT`,
                `=ROUND( (Comp A + Comp B) × ${sharePct}%, 0 )`,
                `Why: Distributes combined Existing + Newly Certified supply using the 2022–2026 4-variety baseline (${sharePct}%; Sticky Rice excluded).`,
                'text-slate-700'
            );
        }).join('');
    };

    const buildPart2Cells = (label, stageShort, key, fKey) => {
        const arr = p2Mt[key];
        return arr.map((v, idx) => {
            const yr = years[idx];
            const cnt = f[fKey][idx];
            const locked0 = idx === 0 && (!sc.is_actual || sc.is_actual[0]);
            if (locked0) {
                return formulaCell(
                    fmtVol(v),
                    `${label} • 2026 (Allocated Actual)`,
                    `2,614.4 MT × (${cnt} / 757 farmers) = ${fmtVol(v)} MT`,
                    `=ROUND( 2026 Col J × (${cnt} ÷ 757), 0 )`,
                    `Why: Tracks all 5 varieties produced (incl. Sticky Rice) for harvest analysis; Sticky Rice is excluded before calculating incentives.`,
                    'bg-slate-50/70 border-r border-slate-200/80 font-medium text-slate-800'
                );
            }
            const hKg = sc.agronomy_by_year ? sc.agronomy_by_year[idx].harvest_kg_per_farmer : 4420;
            const calc = `${cnt.toLocaleString()} ${stageShort} × ${hKg.toLocaleString()} kg ÷ 1,000 = ${fmtVol(v)} MT`;
            return formulaCell(
                fmtVol(v),
                `${label} • ${yr} (Projected)`,
                calc,
                `=ROUND( Farmers[${stageShort}] × ${hKg.toLocaleString()} kg ÷ 1,000, 0 )`,
                `Why: Total crop produced across all 5 varieties (incl. Sticky Rice); incentives pay 40% on the 4 eligible varieties only.`,
                idx === 0 ? 'bg-slate-50/70 border-r border-slate-200/80 font-medium text-slate-800' : 'text-slate-700'
            );
        }).join('');
    };

    const wd = sc.wet_dry_breakdown;
    const hasWetSplit = wd && wd.wet_share_pct.some(p => p > 0);
    const wetSplitRowsHtml = hasWetSplit ? `
        <tr class="group bg-slate-50/60 hover:bg-slate-100/70 text-slate-700 transition-colors">
            ${labelCell('↳ Dry Paddy Purchased (MT)', '#0284c7', 'bg-slate-50 group-hover:bg-slate-100/80', 'pl-9 pr-5 py-2 text-xs font-medium text-slate-600')}
            ${wd.dry_paddy_mt.map((v, idx) => {
                const dryPct = 100 - wd.wet_share_pct[idx];
                return formulaCell(
                    fmtVol(v),
                    `Dry Paddy • ${years[idx]}`,
                    `${fmtVol(p1Mt.total[idx])} MT × ${dryPct}% dry share = ${fmtVol(v)} MT`,
                    `=ROUND( Total MT × (1 - Wet%), 0 )`,
                    '',
                    idx === 0 ? 'py-2 text-xs bg-slate-100/60 border-r border-slate-200/80 text-slate-700' : 'py-2 text-xs text-slate-600'
                );
            }).join('')}
        </tr>
        <tr class="group bg-slate-50/60 hover:bg-slate-100/70 text-slate-700 transition-colors">
            ${labelCell('↳ Wet Paddy — Converted Dry (MT)', '#0d9488', 'bg-slate-50 group-hover:bg-slate-100/80', 'pl-9 pr-5 py-2 text-xs font-medium text-slate-600')}
            ${wd.wet_dry_eq_mt.map((v, idx) => formulaCell(
                fmtVol(v),
                `Wet Paddy (Converted Dry) • ${years[idx]}`,
                `${fmtVol(p1Mt.total[idx])} MT × ${wd.wet_share_pct[idx]}% wet share = ${fmtVol(v)} MT`,
                `=ROUND( Total MT × Wet%, 0 )`,
                '',
                idx === 0 ? 'py-2 text-xs bg-slate-100/60 border-r border-slate-200/80 text-slate-700' : 'py-2 text-xs text-slate-600'
            )).join('')}
        </tr>
        <tr class="group bg-amber-50/65 hover:bg-amber-100/50 text-amber-950 border-b border-amber-200/70 transition-colors">
            ${labelCell(`↳ Wet Paddy Collected — Gross Weight (MT, ${wd.moisture_shrink_pct}% shrink)`, '#d97706', 'bg-amber-50 group-hover:bg-amber-100/70', 'pl-9 pr-5 py-2 text-xs font-semibold text-amber-900')}
            ${wd.wet_gross_mt.map((v, idx) => formulaCell(
                fmtVol(v),
                `Gross Wet Paddy Collected • ${years[idx]}`,
                `${fmtVol(wd.wet_dry_eq_mt[idx])} MT ÷ ${(1 - wd.moisture_shrink_pct / 100).toFixed(2)} = ${fmtVol(v)} MT fresh wet`,
                `=ROUND( Wet Converted MT ÷ (1 - ${wd.moisture_shrink_pct}%), 0 )`,
                '',
                idx === 0 ? 'py-2 text-xs bg-amber-100/60 border-r border-amber-200/80 font-semibold' : 'py-2 text-xs font-semibold'
            )).join('')}
        </tr>
    ` : '';

    const pb = sc.procurement_budget;
    const budgetRowHtml = (pb && pb.enabled) ? `
        <tr class="group bg-purple-50/75 hover:bg-purple-100/50 font-bold text-purple-950 border-b border-purple-200 transition-colors">
            ${labelCell('Est. Organic Purchase Budget ($ USD)', '#9333ea', 'bg-purple-50 group-hover:bg-purple-100/70', 'px-5 py-2.5 font-bold text-purple-950')}
            ${pb.total_usd.map((v, idx) => formulaCell(
                `$${v.toLocaleString()}`,
                `Est. Organic Purchase Cost • ${years[idx]}`,
                `${pb.total_million_khr[idx].toLocaleString()}M KHR ÷ 4,100 = $${v.toLocaleString()} USD`,
                `=ROUND( SUM(4 Var kg × KHR/kg) ÷ 4,100, 0 )`,
                '',
                idx === 0 ? 'py-2.5 bg-purple-100/60 border-r border-purple-200/80 font-bold' : 'py-2.5 font-bold'
            )).join('')}
        </tr>
    ` : '';

    let html = `
        <table class="w-full text-[13.5px] text-left border-collapse">
            ${tableHead}
            <tbody class="divide-y divide-slate-100 font-sans">
                <!-- Part 1: 4 Eligible Varieties -->
                ${sectionRow(`Part 1: Organic Paddy Procurement (${unit})`, 'bg-emerald-500', 'bg-emerald-50/45', 'text-emerald-950', 'border-y border-emerald-200/70')}
                <tr class="group hover:bg-slate-50/90 transition-colors">${labelCell(`Phka Rumduol (${shares5yr.phka_rumduol.toFixed(1)}% base)`, '#059669')}${buildVarietyCells('Phka Rumduol', 'phka_rumduol')}</tr>
                <tr class="group hover:bg-slate-50/90 transition-colors">${labelCell(`White Rice (${shares5yr.white_rice.toFixed(1)}% base)`, '#0284c7')}${buildVarietyCells('White Rice', 'white_rice')}</tr>
                <tr class="group hover:bg-slate-50/90 transition-colors">${labelCell(`Red Jasmine (${shares5yr.red_jasmine.toFixed(1)}% base)`, '#e11d48')}${buildVarietyCells('Red Jasmine', 'red_jasmine')}</tr>
                <tr class="group hover:bg-slate-50/90 transition-colors">${labelCell(`Seed (${shares5yr.seed.toFixed(1)}% base)`, '#d97706')}${buildVarietyCells('Seed', 'seed')}</tr>
                <tr class="group bg-emerald-50/85 hover:bg-emerald-100/50 font-bold text-emerald-950 border-y border-emerald-200 transition-colors">
                    ${labelCell('Total Organic Volume', null, 'bg-emerald-50 group-hover:bg-emerald-100/80', 'px-5 py-3 font-bold text-emerald-950')}
                    ${p1Mt.total.map((v, idx) => {
                        const locked0 = idx === 0 && (!sc.is_actual || sc.is_actual[0]);
                        const calc = locked0
                            ? `2026 Audited Actual = ${fmtVol(v)} MT`
                            : `${fmtVol(cmp.existing_volume_mt[idx])} (Exist) + ${fmtVol(cmp.graduated_volume_mt[idx])} (Grad) = ${fmtVol(v)} MT`;
                        return formulaCell(
                            fmtVol(v),
                            `Total Eligible Organic • ${years[idx]}`,
                            calc,
                            `=ROUND( Comp A + Comp B, 0 )`,
                            idx === 0
                                ? 'Why: Audited 2026 actual organic purchases (Sticky Rice excluded).'
                                : 'Why: Combines damped growth from existing farmers + newly certified conversion graduates (Sticky Rice excluded).',
                            idx === 0 ? 'py-3 bg-emerald-100/70 border-r border-emerald-200/80 font-bold' : 'py-3 font-bold'
                        );
                    }).join('')}
                </tr>
                ${wetSplitRowsHtml}
                ${budgetRowHtml}

                <!-- Part 2 -->
                ${sectionRow(`Part 2: Conversion &amp; Transition Harvest (${unit})`, 'bg-sky-500', 'bg-sky-50/45', 'text-sky-950', 'border-y border-sky-200/70')}
                <tr class="group hover:bg-slate-50/90 transition-colors">${labelCell('Part 2.1 - Year 0 (WF) Total', '#7c3aed')}${buildPart2Cells('Part 2.1 - WF', 'WF', 'yr0_wf_volume', 'transition_yr0')}</tr>
                <tr class="group hover:bg-slate-50/90 transition-colors">${labelCell('Part 2.2 - Year 1 (Ibis I) Total', '#0284c7')}${buildPart2Cells('Part 2.2 - Ibis I', 'Ibis I', 'yr1_volume', 'transition_yr1')}</tr>
                <tr class="group hover:bg-slate-50/90 transition-colors">${labelCell('Part 2.3 - Year 2 (Ibis II) Total', '#d97706')}${buildPart2Cells('Part 2.3 - Ibis II', 'Ibis II', 'yr2_volume', 'transition_yr2')}</tr>
                <tr class="group bg-sky-50/85 hover:bg-sky-100/50 font-bold text-sky-950 border-y border-sky-200 transition-colors">
                    ${labelCell('Combined Transition Production', null, 'bg-sky-50 group-hover:bg-sky-100/80', 'px-5 py-3 font-bold text-sky-950')}
                    ${p2Mt.combined_volume.map((v, idx) => {
                        const calc = `${fmtVol(p2Mt.yr0_wf_volume[idx])} + ${fmtVol(p2Mt.yr1_volume[idx])} + ${fmtVol(p2Mt.yr2_volume[idx])} = ${fmtVol(v)} MT`;
                        return formulaCell(
                            fmtVol(v),
                            `Combined Transition • ${years[idx]}`,
                            calc,
                            `=ROUND( WF + Ibis I + Ibis II, 0 )`,
                            'Why: Total harvest across all 5 varieties (see Conversion & Incentives tab for Sticky Rice deduction in incentive budgets).',
                            idx === 0 ? 'py-3 bg-sky-100/70 border-r border-sky-200/80 font-bold' : 'py-3 font-bold'
                        );
                    }).join('')}
                </tr>

                <!-- Part 3 -->
                ${sectionRow('Part 3: Farmers', 'bg-amber-500', 'bg-amber-50/45', 'text-amber-950', 'border-y border-amber-200/70')}
                <tr class="group hover:bg-slate-50/90 transition-colors">
                    ${labelCell('Transition Year 0 (WF)', '#7c3aed')}
                    ${f.transition_yr0.map((v, idx) => {
                        const yf = sc.year_factors ? sc.year_factors[idx] : null;
                        const yrIn = yf ? yf.farmerRegister : intake;
                        const yrRet = yf ? yf.complianceTrnPct.toFixed(2) : retPct;
                        const yrNc = yf ? (100 - yf.complianceTrnPct).toFixed(2) : ncPct;
                        const locked0 = idx === 0 && (!sc.is_actual || sc.is_actual[0]);
                        return formulaCell(v.toLocaleString(), `WF • ${years[idx]}`, locked0 ? '2026 Active WF = 332' : `${yrIn.toLocaleString()} × ${yrRet}% = ${v.toLocaleString()}`, locked0 ? '= 2026 AFL WF' : `=ROUND( Intake × (1 - ${yrNc}% NC), 0 )`, 'Why: Active WF cohort after annual audit NC.', idx === 0 ? 'bg-slate-50/70 border-r border-slate-200/80 font-medium text-slate-800' : 'text-slate-700');
                    }).join('')}
                </tr>
                <tr class="group hover:bg-slate-50/90 transition-colors">
                    ${labelCell('Transition Year 1 (Ibis I)', '#0284c7')}
                    ${f.transition_yr1.map((v, idx) => {
                        const yf = sc.year_factors ? sc.year_factors[idx] : null;
                        const yrRet = yf ? yf.complianceTrnPct.toFixed(2) : retPct;
                        const yrNc = yf ? (100 - yf.complianceTrnPct).toFixed(2) : ncPct;
                        const locked0 = idx === 0 && (!sc.is_actual || sc.is_actual[0]);
                        return formulaCell(v.toLocaleString(), `Ibis I • ${years[idx]}`, locked0 ? '2026 Active Ibis I = 12' : `${f.transition_yr0[idx - 1]} WF × ${yrRet}% = ${v}`, locked0 ? '= 2026 AFL Ibis I' : `=ROUND( Prev WF × (1 - ${yrNc}% NC), 0 )`, 'Why: Cycle 2 cohort advancing from WF.', idx === 0 ? 'bg-slate-50/70 border-r border-slate-200/80 font-medium text-slate-800' : 'text-slate-700');
                    }).join('')}
                </tr>
                <tr class="group hover:bg-slate-50/90 transition-colors">
                    ${labelCell('Transition Year 2 (Ibis II)', '#d97706')}
                    ${f.transition_yr2.map((v, idx) => {
                        const yf = sc.year_factors ? sc.year_factors[idx] : null;
                        const yrRet = yf ? yf.complianceTrnPct.toFixed(2) : retPct;
                        const yrNc = yf ? (100 - yf.complianceTrnPct).toFixed(2) : ncPct;
                        const locked0 = idx === 0 && (!sc.is_actual || sc.is_actual[0]);
                        return formulaCell(v.toLocaleString(), `Ibis II • ${years[idx]}`, locked0 ? '2026 Active Ibis II = 413' : `${f.transition_yr1[idx - 1]} Ibis I × ${yrRet}% = ${v}`, locked0 ? '= 2026 AFL Ibis II' : `=ROUND( Prev Ibis I × (1 - ${yrNc}% NC), 0 )`, 'Why: Cycle 3 cohort advancing to Organic next year.', idx === 0 ? 'bg-slate-50/70 border-r border-slate-200/80 font-medium text-slate-800' : 'text-slate-700');
                    }).join('')}
                </tr>
                <tr class="group bg-amber-50/80 hover:bg-amber-100/50 font-bold text-amber-950 border-y border-amber-200 transition-colors">
                    ${labelCell('Total Active Compliant Farmers', null, 'bg-amber-50 group-hover:bg-amber-100/80', 'px-5 py-3 font-bold text-amber-950')}
                    ${f.total_active.map((v, idx) => formulaCell(v.toLocaleString(), `Total Active • ${years[idx]}`, `${f.certified_organic_eligible[idx].toLocaleString()} + ${f.transition_yr0[idx]} + ${f.transition_yr1[idx]} + ${f.transition_yr2[idx]} = ${v.toLocaleString()}`, '= Org + WF + Ibis I + Ibis II', 'Why: Total unique compliant farmers across all stages.', idx === 0 ? 'py-3 bg-amber-100/70 border-r border-amber-200/80 font-bold' : 'py-3 font-bold')).join('')}
                </tr>
                <tr class="group bg-rose-50/55 hover:bg-rose-100/40 text-rose-800 transition-colors">
                    ${labelCell('Non-Compliance (NC) Farmers / Projected Exits', '#e11d48', 'bg-rose-50 group-hover:bg-rose-100/60', 'pl-9 pr-5 py-2.5 font-medium text-rose-800')}
                    ${f.projected_nc_exits.map((v, idx) => {
                        const yf = sc.year_factors ? sc.year_factors[idx] : null;
                        const yrIn = yf ? yf.farmerRegister : intake;
                        const yrNc = yf ? (100 - yf.complianceTrnPct).toFixed(2) : ncPct;
                        const locked0 = idx === 0 && (!sc.is_actual || sc.is_actual[0]);
                        return formulaCell(v.toLocaleString(), `NC Exits • ${years[idx]}`, locked0 ? '2026 Audited NC = 336 (11.59%)' : `Annual ~${yrNc}% exits = ${v.toLocaleString()}`, locked0 ? '= general_data [2026 NC]' : `= (Prev Active + ${yrIn}) - Active`, 'Why: Annual non-compliance attrition.', idx === 0 ? 'bg-rose-100/55 border-r border-rose-200/70 font-medium' : 'font-medium');
                    }).join('')}
                </tr>
            </tbody>
        </table>
    `;

    const el = document.getElementById('masterTableContainer');
    if (el) {
        el.innerHTML = html;
        attachFormulaTooltips(el);
    }
}

// 3B. Transition Breakdown by Variety — Part 2 (Harvest MT) & Part 3 (Farmers)
function renderTransitionBreakdownTable(sc, hist, meta) {
    const years = sc.years;
    const stageShares = meta.variety_shares_pct.part2_stage_shares_by_year;
    const sh5 = meta.variety_shares_pct.part2_transition_2022_2026_all5;
    const sh26 = hist.transition_production['2026'].expected_shares_pct;
    const p2Mt = sc.part2_transition_volumes_mt;
    const f = sc.farmers;
    const fmtVol = (v) => Math.round(v).toLocaleString();

    const { formulaCell, sectionRow, labelCell, tableHead } = createForecastTableHelpers(years, `Section / Variety (${sc.label})`, { compact: true });

    const varieties = [
        { key: 'phka_rumduol', label: 'Phka Rumduol', dot: '#059669' },
        { key: 'white_rice', label: 'White Rice', dot: '#0284c7' },
        { key: 'red_jasmine', label: 'Red Jasmine', dot: '#e11d48' },
        { key: 'sticky_rice', label: 'Sticky Rice', dot: '#7c3aed' },
        { key: 'seed', label: 'Seed', dot: '#d97706' }
    ];

    const weightsForYear = (stageKey, idx) => {
        const sched = stageShares && stageShares[stageKey];
        const src = sched ? sched[idx] : (idx === 0 ? sh26 : sh5);
        return varieties.map(v => src[v.key]);
    };

    const buildAllocatedRows = (partTag, stageName, stageKey, totalsArr, unitLabel) => {
        const totalInts = totalsArr.map(v => Math.round(v));
        const matrix = years.map((_, idx) => allocateExactByWeights(totalInts[idx], weightsForYear(stageKey, idx)));
        const sched = stageShares && stageShares[stageKey];

        const headerTotalRow = `
            <tr class="group bg-slate-100/70 hover:bg-slate-100 font-semibold text-slate-900 border-t border-slate-200 transition-colors">
                ${labelCell(stageName, null, 'bg-slate-100/90 group-hover:bg-slate-100', 'px-4 py-1.5 font-semibold text-slate-800')}
                ${totalInts.map((tot, yIdx) => {
                    const sumStr = matrix[yIdx].map(n => n.toLocaleString()).join(' + ');
                    return formulaCell(
                        tot.toLocaleString(),
                        `${stageName} Total • ${years[yIdx]}`,
                        `${sumStr} = ${tot.toLocaleString()} ${unitLabel}`,
                        `=SUM( ${stageName} [All 5 Varieties] )`,
                        '',
                        yIdx === 0 ? 'py-1.5 bg-sky-50/75 border-r border-slate-200/80 font-bold' : 'py-1.5 font-bold'
                    );
                }).join('')}
            </tr>`;

        const varRows = varieties.map((vr, vIdx) => {
            let tag = '';
            if (vr.key === 'sticky_rice') tag = '3.35% fixed';
            else if (vr.key === 'seed') tag = '0.03% fixed';
            else if (sched) tag = `${sched[1][vr.key].toFixed(1)}%→${sched[sched.length - 1][vr.key].toFixed(1)}%`;
            else tag = `${sh5[vr.key].toFixed(1)}%`;

            const cells = years.map((yr, yIdx) => {
                const val = matrix[yIdx][vIdx];
                const src = sched ? sched[yIdx] : (yIdx === 0 ? sh26 : sh5);
                const pctUsed = src[vr.key].toFixed(2);
                const stageTotStr = totalInts[yIdx].toLocaleString();
                const basis = yIdx === 0 ? '2026 actual mix' : `${yr} mix`;
                return formulaCell(
                    val.toLocaleString(),
                    `${partTag} • ${vr.label} • ${yr}`,
                    `${stageTotStr} ${unitLabel} × ${pctUsed}% (${basis}) = ${val.toLocaleString()} ${unitLabel}`,
                    `=ROUND( ${stageName} × ${pctUsed}%, 0 )`,
                    '',
                    yIdx === 0 ? 'bg-slate-50/60 border-r border-slate-200/80 text-slate-700' : 'text-slate-600'
                );
            }).join('');
            return `<tr class="group hover:bg-slate-50/90 transition-colors">${labelCell(`${vr.label} (${tag})`, vr.dot, 'bg-white group-hover:bg-slate-50', 'pl-8 pr-3 py-1 text-slate-600')}${cells}</tr>`;
        }).join('');

        return headerTotalRow + varRows;
    };

    const html = `
        <table class="w-full text-[12.5px] text-left border-collapse">
            ${tableHead}
            <tbody class="divide-y divide-slate-100 font-sans">
                <!-- Part 2 separated by variety for each transition -->
                ${sectionRow('Part 2: Conversion &amp; Transition Harvest by Variety (MT)', 'bg-sky-500', 'bg-sky-50/45', 'text-sky-950', 'border-y border-sky-200/70')}
                ${buildAllocatedRows('Part 2.1 WF', 'Part 2.1 - Year 0 (WF)', 'wf', p2Mt.yr0_wf_volume, 'MT')}
                ${buildAllocatedRows('Part 2.2 Ibis I', 'Part 2.2 - Year 1 (Ibis I)', 'ibis_i', p2Mt.yr1_volume, 'MT')}
                ${buildAllocatedRows('Part 2.3 Ibis II', 'Part 2.3 - Year 2 (Ibis II)', 'ibis_ii', p2Mt.yr2_volume, 'MT')}
                <tr class="group bg-sky-50/85 hover:bg-sky-100/50 font-bold text-sky-950 border-y border-sky-200 transition-colors">
                    ${labelCell('Combined Transition Production', null, 'bg-sky-50 group-hover:bg-sky-100/80', 'px-4 py-1.5 font-bold text-sky-950')}
                    ${p2Mt.combined_volume.map((v, idx) => {
                        const calc = `${fmtVol(p2Mt.yr0_wf_volume[idx])} + ${fmtVol(p2Mt.yr1_volume[idx])} + ${fmtVol(p2Mt.yr2_volume[idx])} = ${fmtVol(v)} MT`;
                        return formulaCell(
                            fmtVol(v),
                            `Combined Transition • ${years[idx]}`,
                            calc,
                            `=ROUND( WF + Ibis I + Ibis II, 0 )`,
                            '',
                            idx === 0 ? 'py-1.5 bg-sky-100/70 border-r border-sky-200/80 font-bold' : 'py-1.5 font-bold'
                        );
                    }).join('')}
                </tr>

                <!-- Part 3: Farmers (transition counts only) -->
                ${sectionRow('Part 3: Farmers', 'bg-amber-500', 'bg-amber-50/45', 'text-amber-950', 'border-y border-amber-200/70')}
                <tr class="group hover:bg-slate-50/90 transition-colors">
                    ${labelCell('Transition Year 0 (WF)', '#7c3aed', 'bg-white group-hover:bg-slate-50', 'pl-6 pr-3 py-1.5 font-medium text-slate-700')}
                    ${f.transition_yr0.map((v, idx) => formulaCell(
                        v.toLocaleString(),
                        `WF • ${years[idx]}`,
                        idx === 0 ? '2026 Active WF = 332' : `${sc.parameters.annual_new_intake} × ${sc.parameters.retention_rate_pct.toFixed(2)}% = ${v}`,
                        idx === 0 ? '= 2026 AFL WF' : `=ROUND( Intake × (1 - ${sc.parameters.nc_rate_pct.toFixed(2)}% NC), 0 )`,
                        '',
                        idx === 0 ? 'py-1.5 bg-slate-50/60 border-r border-slate-200/80 font-medium text-slate-800' : 'py-1.5 text-slate-700'
                    )).join('')}
                </tr>
                <tr class="group hover:bg-slate-50/90 transition-colors">
                    ${labelCell('Transition Year 1 (Ibis I)', '#0284c7', 'bg-white group-hover:bg-slate-50', 'pl-6 pr-3 py-1.5 font-medium text-slate-700')}
                    ${f.transition_yr1.map((v, idx) => formulaCell(
                        v.toLocaleString(),
                        `Ibis I • ${years[idx]}`,
                        idx === 0 ? '2026 Active Ibis I = 12' : `${f.transition_yr0[idx - 1]} WF × ${sc.parameters.retention_rate_pct.toFixed(2)}% = ${v}`,
                        idx === 0 ? '= 2026 AFL Ibis I' : `=ROUND( Prev WF × (1 - ${sc.parameters.nc_rate_pct.toFixed(2)}% NC), 0 )`,
                        '',
                        idx === 0 ? 'py-1.5 bg-slate-50/60 border-r border-slate-200/80 font-medium text-slate-800' : 'py-1.5 text-slate-700'
                    )).join('')}
                </tr>
                <tr class="group hover:bg-slate-50/90 transition-colors">
                    ${labelCell('Transition Year 2 (Ibis II)', '#d97706', 'bg-white group-hover:bg-slate-50', 'pl-6 pr-3 py-1.5 font-medium text-slate-700')}
                    ${f.transition_yr2.map((v, idx) => formulaCell(
                        v.toLocaleString(),
                        `Ibis II • ${years[idx]}`,
                        idx === 0 ? '2026 Active Ibis II = 413' : `${f.transition_yr1[idx - 1]} Ibis I × ${sc.parameters.retention_rate_pct.toFixed(2)}% = ${v}`,
                        idx === 0 ? '= 2026 AFL Ibis II' : `=ROUND( Prev Ibis I × (1 - ${sc.parameters.nc_rate_pct.toFixed(2)}% NC), 0 )`,
                        '',
                        idx === 0 ? 'py-1.5 bg-slate-50/60 border-r border-slate-200/80 font-medium text-slate-800' : 'py-1.5 text-slate-700'
                    )).join('')}
                </tr>
                <tr class="group bg-amber-50/80 hover:bg-amber-100/50 font-bold text-amber-950 border-y border-amber-200 transition-colors">
                    ${labelCell('Total Transition Farmers', null, 'bg-amber-50 group-hover:bg-amber-100/80', 'px-4 py-1.5 font-bold text-amber-950')}
                    ${f.total_transition.map((v, idx) => formulaCell(
                        v.toLocaleString(),
                        `Total Transition Farmers • ${years[idx]}`,
                        `${f.transition_yr0[idx]} + ${f.transition_yr1[idx]} + ${f.transition_yr2[idx]} = ${v.toLocaleString()} farmers`,
                        `=SUM( WF + Ibis I + Ibis II )`,
                        '',
                        idx === 0 ? 'py-1.5 bg-amber-100/70 border-r border-amber-200/80 font-bold' : 'py-1.5 font-bold'
                    )).join('')}
                </tr>
                <tr class="group bg-emerald-50/75 hover:bg-emerald-100/45 font-bold text-emerald-950 border-b border-emerald-200 transition-colors">
                    ${labelCell('Total Active Compliant Farmers', null, 'bg-emerald-50 group-hover:bg-emerald-100/70', 'px-4 py-1.5 font-bold text-emerald-950')}
                    ${f.total_active.map((v, idx) => formulaCell(
                        v.toLocaleString(),
                        `Total Active Compliant • ${years[idx]}`,
                        `${f.certified_organic_eligible[idx].toLocaleString()} Org + ${f.total_transition[idx].toLocaleString()} Trans = ${v.toLocaleString()}`,
                        `= Cert. Organic + Total Transition`,
                        '',
                        idx === 0 ? 'py-1.5 bg-emerald-100/70 border-r border-emerald-200/80 font-bold' : 'py-1.5 font-bold'
                    )).join('')}
                </tr>
                <tr class="group bg-rose-50/55 hover:bg-rose-100/40 text-rose-800 transition-colors">
                    ${labelCell('Non-Compliance (NC) Farmers / Projected Exits', '#e11d48', 'bg-rose-50 group-hover:bg-rose-100/60', 'pl-6 pr-3 py-1.5 font-medium text-rose-800')}
                    ${f.projected_nc_exits.map((v, idx) => formulaCell(
                        v.toLocaleString(),
                        `NC Exits • ${years[idx]}`,
                        idx === 0 ? '2026 Audited NC = 336 (11.59%)' : `Annual ~${sc.parameters.nc_rate_pct.toFixed(2)}% exits = ${v.toLocaleString()}`,
                        idx === 0 ? '= general_data [2026 NC]' : `= (Prev Active + ${sc.parameters.annual_new_intake}) - Active`,
                        '',
                        idx === 0 ? 'py-1.5 bg-rose-100/55 border-r border-rose-200/70 font-medium' : 'py-1.5 font-medium'
                    )).join('')}
                </tr>
            </tbody>
        </table>
    `;

    const el = document.getElementById('transitionBreakdownTableContainer');
    if (el) {
        el.innerHTML = html;
        attachFormulaTooltips(el);
    }
}

function attachFormulaTooltips(container) {
    let tip = document.getElementById('cellFormulaTooltip');
    if (!tip) {
        tip = document.createElement('div');
        tip.id = 'cellFormulaTooltip';
        tip.className = 'fixed z-50 pointer-events-none hidden bg-slate-900/95 text-white text-xs rounded-xl shadow-2xl border border-slate-700/90 px-4 py-2.5 w-max max-w-[92vw] leading-snug';
        document.body.appendChild(tip);
    }

    const cells = container.querySelectorAll('td[data-ftitle]');
    cells.forEach(cell => {
        cell.addEventListener('mouseenter', () => {
            tip.innerHTML = `
                <div class="font-bold text-emerald-400 mb-1.5 whitespace-nowrap">${cell.getAttribute('data-ftitle')}</div>
                <div class="font-mono text-[11px] text-amber-300 bg-slate-800/90 px-2.5 py-1 rounded border border-slate-700 mb-1.5 whitespace-nowrap">${cell.getAttribute('data-fexcel')}</div>
                <div class="text-slate-100 whitespace-nowrap">${cell.getAttribute('data-fcalc')}</div>
            `;
            tip.classList.remove('hidden');

            const rect = cell.getBoundingClientRect();
            const tipRect = tip.getBoundingClientRect();
            let top = rect.top - tipRect.height - 8;
            if (top < 8) top = rect.bottom + 8;
            let left = rect.left + rect.width / 2 - tipRect.width / 2;
            left = Math.max(8, Math.min(window.innerWidth - tipRect.width - 8, left));
            tip.style.top = `${top}px`;
            tip.style.left = `${left}px`;
        });
        cell.addEventListener('mouseleave', () => tip.classList.add('hidden'));
    });
}

// 4. Render AFL and Paddy Purchase Table (2022–2026)
function renderHistoricalTables(hist, meta) {
    const years = hist.years;
    const sum = (arr) => arr.reduce((a, b) => a + b, 0);

    const expF = years.map(y => hist.organic_sales[String(y)].exp_farmers);
    const actF = years.map(y => hist.organic_sales[String(y)].act_farmers);
    const sellRates = years.map(y => hist.organic_sales[String(y)].selling_rate_pct);
    const exp4 = years.map(y => hist.organic_sales[String(y)].expected_kg.eligible4_total);
    const act4 = years.map(y => hist.organic_sales[String(y)].actual_kg.eligible4_total);
    const ncArr = years.map(y => hist.compliance[String(y)].nc_farmers);

    const avgExpF = Math.round(sum(expF) / years.length);
    const avgActF = Math.round(sum(actF) / years.length);
    const avgSellRate = (sum(sellRates) / years.length).toFixed(1);
    const avgEstMT = Math.round(sum(exp4) / years.length / 1000);
    const avgActMT = Math.round(sum(act4) / years.length / 1000);
    const avgRealRate = meta.historical_summary.simple_5yr_realization_pct.toFixed(1);
    const avgNC = Math.round(sum(ncArr) / years.length);

    let html = `
        <table class="w-full text-[13.5px] text-left border-collapse">
            <thead class="bg-slate-100/95 text-slate-700 text-xs uppercase font-bold tracking-wider border-b-2 border-slate-200">
                <tr>
                    <th class="px-5 py-3.5">Harvest Year</th>
                    <th class="px-4 py-3.5 text-right">Registered Organic</th>
                    <th class="px-4 py-3.5 text-right">Selling Farmers</th>
                    <th class="px-4 py-3.5 text-right">Selling Rate</th>
                    <th class="px-4 py-3.5 text-right">Est. Volume (MT)</th>
                    <th class="px-4 py-3.5 text-right">Act. Purchased (MT)</th>
                    <th class="px-4 py-3.5 text-right">Realization Rate</th>
                    <th class="px-5 py-3.5 text-right">NC Farmers</th>
                </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 font-sans tabular-nums">
                ${years.map(y => {
                    const o = hist.organic_sales[String(y)];
                    const c = hist.compliance[String(y)];
                    return `
                        <tr class="hover:bg-slate-50/90 transition-colors">
                            <td class="px-5 py-3 font-bold text-slate-800">${y}</td>
                            <td class="px-4 py-3 text-right text-slate-700">${o.exp_farmers.toLocaleString()}</td>
                            <td class="px-4 py-3 text-right text-slate-700">${o.act_farmers.toLocaleString()}</td>
                            <td class="px-4 py-3 text-right text-emerald-700 font-semibold">${o.selling_rate_pct.toFixed(1)}%</td>
                            <td class="px-4 py-3 text-right text-slate-700">${Math.round(o.expected_kg.eligible4_total / 1000).toLocaleString()} MT</td>
                            <td class="px-4 py-3 text-right font-bold text-slate-900">${Math.round(o.actual_kg.eligible4_total / 1000).toLocaleString()} MT</td>
                            <td class="px-4 py-3 text-right font-bold ${o.realization_eligible4_pct < 70 ? 'text-amber-700' : 'text-emerald-700'}">${o.realization_eligible4_pct.toFixed(1)}%</td>
                            <td class="px-5 py-3 text-right text-rose-600 font-medium">${c.nc_farmers.toLocaleString()}</td>
                        </tr>`;
                }).join('')}
                <tr class="bg-slate-100/80 font-bold border-t-2 border-slate-300 text-slate-900">
                    <td class="px-5 py-3">5-Year Average</td>
                    <td class="px-4 py-3 text-right">${avgExpF.toLocaleString()}</td>
                    <td class="px-4 py-3 text-right">${avgActF.toLocaleString()}</td>
                    <td class="px-4 py-3 text-right text-emerald-800">${avgSellRate}%</td>
                    <td class="px-4 py-3 text-right">${avgEstMT.toLocaleString()} MT</td>
                    <td class="px-4 py-3 text-right">${avgActMT.toLocaleString()} MT</td>
                    <td class="px-4 py-3 text-right text-emerald-800">${avgRealRate}%</td>
                    <td class="px-5 py-3 text-right text-rose-700">${avgNC.toLocaleString()}</td>
                </tr>
            </tbody>
        </table>
    `;

    const el = document.getElementById('historicalTableContainer');
    if (el) el.innerHTML = html;
}

function renderTableRow(label, values, decimals = 0, extraRowClass = '') {
    return `
        <tr class="hover:bg-slate-50/90 transition-colors ${extraRowClass}">
            <td class="px-5 py-2.5 font-sans ${extraRowClass ? '' : 'text-slate-700'}">${label}</td>
            ${values.map((v, idx) => `<td class="px-4 py-2.5 text-right ${idx === 0 ? 'bg-slate-50/60 border-r border-slate-200/70' : ''}">${typeof v === 'number' ? v.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : (v ?? '—')}</td>`).join('')}
        </tr>
    `;
}

// 5. Render Transition & Incentive Schedule Table
function renderTransitionTable(sc) {
    const years = sc.years;
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const tipCell = (valStr, title, calc, formula, why, extraClass = '') => `
        <td class="px-4 py-2.5 text-right cursor-help hover:bg-amber-100/70 hover:text-amber-950 transition-colors ${extraClass}"
            data-ftitle="${esc(title)}"
            data-fcalc="${esc(calc)}"
            data-fexcel="${esc(formula)}"
            data-fwhy="${esc(why)}">${valStr}</td>`;

    const buildIncCells = (stageLabel, fArr, usdArr, rateKhr) => usdArr.map((v, idx) => {
        const cnt = fArr[idx];
        const valRounded = Math.round(v);
        const locked0 = idx === 0 && (!sc.is_actual || sc.is_actual[0]);
        const hKg = locked0 ? 4420 : (sc.agronomy_by_year ? sc.agronomy_by_year[idx].harvest_kg_per_farmer : 4420);
        const eligPct = idx === 0 ? '97.54%' : '96.65%';
        const eligNum = idx === 0 ? 0.975407 : 0.966505;
        const effKg = Number((hKg * eligNum * 0.40).toFixed(1));
        return tipCell(
            `$${valRounded.toLocaleString()}`,
            `${stageLabel} Incentive • ${years[idx]}`,
            `${cnt.toLocaleString()} × ${hKg.toLocaleString()} kg × ${eligPct} × 40% × ${rateKhr} ÷ 4,100 = $${valRounded.toLocaleString()}`,
            `=ROUND( ${stageLabel} × ${effKg} kg × ${rateKhr} ÷ 4,100, 0 )`,
            `Why: Sticky Rice is excluded from incentive calculations; only 4 eligible varieties qualify at ${rateKhr} KHR/kg.`,
            idx === 0 ? 'bg-slate-50/60 border-r border-slate-200/70 font-medium text-slate-800' : 'text-slate-700'
        );
    }).join('');

    const p2Kg = sc.part2_transition_volumes_kg;
    const inc = sc.incentive_commitments;

    let html = `
        <table class="w-full text-[13.5px] text-left border-collapse">
            <thead class="bg-slate-100/95 text-slate-700 text-xs uppercase font-bold tracking-wider border-b-2 border-slate-200">
                <tr>
                    <th class="px-5 py-3.5">Incentive Metric</th>
                    ${years.map((y, idx) => `<th class="px-4 py-3.5 text-right text-[14px] ${idx === 0 ? 'bg-sky-50/80 text-sky-950 border-r border-slate-200/80' : ''}">${y}</th>`).join('')}
                </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 font-sans tabular-nums">
                ${renderTableRow('Transition Year 0 (WF) Farmers', sc.farmers.transition_yr0)}
                ${renderTableRow('Transition Year 1 (Ibis I) Farmers', sc.farmers.transition_yr1)}
                ${renderTableRow('Transition Year 2 (Ibis II) Farmers', sc.farmers.transition_yr2)}
                ${renderTableRow('Yr 0 Total Farm Production (kg)', p2Kg.yr0_wf_volume)}
                ${renderTableRow('Yr 1 Total Farm Production (kg)', p2Kg.yr1_volume)}
                ${renderTableRow('Yr 2 Total Farm Production (kg)', p2Kg.yr2_volume)}
                <tr class="bg-slate-50/90 hover:bg-slate-100/70 font-bold text-slate-900 border-y border-slate-200 transition-colors">
                    <td class="px-5 py-2.5 font-sans">Total Transition Production (kg)</td>
                    ${p2Kg.combined_volume.map((v, idx) => `<td class="px-4 py-2.5 text-right ${idx === 0 ? 'bg-slate-100/80 border-r border-slate-200/80' : ''}">${Math.round(v).toLocaleString()}</td>`).join('')}
                </tr>
                ${renderTableRow('Eligible 40% Incentive Volume (kg)', inc.eligible_40pct_volume_kg)}
                <tr><td class="px-5 py-2.5 font-sans text-slate-700">Yr 0 Incentive @ 200 KHR/kg (USD)</td>${buildIncCells('WF (Yr 0)', sc.farmers.transition_yr0, inc.yr0_incentive_usd, 200)}</tr>
                <tr><td class="px-5 py-2.5 font-sans text-slate-700">Yr 1 Incentive @ 200 KHR/kg (USD)</td>${buildIncCells('Ibis I (Yr 1)', sc.farmers.transition_yr1, inc.yr1_incentive_usd, 200)}</tr>
                <tr><td class="px-5 py-2.5 font-sans text-slate-700">Yr 2 Incentive @ 250 KHR/kg (USD)</td>${buildIncCells('Ibis II (Yr 2)', sc.farmers.transition_yr2, inc.yr2_incentive_usd, 250)}</tr>
                <tr class="bg-amber-50/85 hover:bg-amber-100/60 font-bold text-amber-950 border-y border-amber-200 transition-colors">
                    <td class="px-5 py-3 font-sans">Total Incentive Commitment (USD)</td>
                    ${inc.total_incentive_usd.map((v, idx) => {
                        const y0 = Math.round(inc.yr0_incentive_usd[idx]);
                        const y1 = Math.round(inc.yr1_incentive_usd[idx]);
                        const y2 = Math.round(inc.yr2_incentive_usd[idx]);
                        const totUsd = Math.round(v);
                        const totM = (inc.total_incentive_khr[idx] / 1000000).toFixed(1);
                        return tipCell(
                            `$${totUsd.toLocaleString()}`,
                            `Total Eligible Incentive • ${years[idx]}`,
                            `$${y0.toLocaleString()} + $${y1.toLocaleString()} + $${y2.toLocaleString()} = $${totUsd.toLocaleString()} (${totM}M KHR)`,
                            `=ROUND( WF + Ibis I + Ibis II [4 Eligible Var.], 0 )`,
                            `Why: Sticky Rice is excluded from WF through Ibis II incentive budgets.`,
                            idx === 0 ? 'py-3 bg-amber-100/70 border-r border-amber-200/80 font-bold' : 'py-3 font-bold'
                        );
                    }).join('')}
                </tr>
            </tbody>
        </table>
    `;

    const el = document.getElementById('transitionTableContainer');
    if (el) {
        el.innerHTML = html;
        attachFormulaTooltips(el);
    }
}

// 6. Export Forecast Tables (exact visible web table layout & order) as CSV or Excel
function triggerFileDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportTableCSV(containerId, filename) {
    const table = document.querySelector(`#${containerId} table`);
    if (!table) return;

    const lines = [];
    table.querySelectorAll('tr').forEach(tr => {
        const cells = Array.from(tr.querySelectorAll('th, td')).map(cell => {
            const text = cell.textContent.replace(/\s+/g, ' ').trim();
            return `"${text.replace(/"/g, '""')}"`;
        });
        if (cells.length) lines.push(cells.join(','));
    });

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerFileDownload(blob, filename);
}

function exportTableExcel(containerId, opts) {
    const table = document.querySelector(`#${containerId} table`);
    if (!table) return;

    const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let rowsHtml = '';
    table.querySelectorAll('tr').forEach((tr, rIdx) => {
        const isHeader = rIdx === 0;
        const cells = Array.from(tr.querySelectorAll('th, td'));
        const isSection = cells.length === 1 && cells[0].hasAttribute('colspan');
        const rowText = (cells[0]?.textContent || '').replace(/\s+/g, ' ').trim();
        const isStageGroupRow = /^(Part 2\.\d|Part 3\.\d)/.test(rowText) && !isSection;

        let bg = '#ffffff';
        let weight = 'normal';
        let color = '#1e293b';
        if (isHeader) { bg = '#15803d'; color = '#ffffff'; weight = 'bold'; }
        else if (isSection) { bg = '#f1f5f9'; weight = 'bold'; color = '#0f172a'; }
        else if (rowText.includes('Total Organic Volume') || rowText.includes('Total Active Compliant Farmers')) { bg = '#dcfce7'; weight = 'bold'; color = '#14532d'; }
        else if (rowText.includes('Combined Transition Production')) { bg = '#dbeafe'; weight = 'bold'; color = '#1e3a8a'; }
        else if (rowText.includes('Total Transition Farmers') || rowText.includes('Gross Weight')) { bg = '#fef3c7'; weight = 'bold'; color = '#78350f'; }
        else if (rowText.includes('Est. Organic Purchase Budget')) { bg = '#f3e8ff'; weight = 'bold'; color = '#581c87'; }
        else if (rowText.includes('Non-Compliance')) { bg = '#ffe4e6'; weight = 'bold'; color = '#9f1239'; }
        else if (isStageGroupRow) { bg = '#f8fafc'; weight = 'bold'; color = '#0f172a'; }

        rowsHtml += '<tr>';
        cells.forEach((cell, cIdx) => {
            const raw = cell.textContent.replace(/\s+/g, ' ').trim();
            const colspan = cell.getAttribute('colspan');
            const spanAttr = colspan ? ` colspan="${colspan}"` : '';
            const align = cIdx === 0 ? 'left' : 'right';
            const isUsdCell = raw.startsWith('$');
            const numClean = raw.replace(/[$,]/g, '');
            const isNumeric = cIdx > 0 && !isHeader && /^-?\d+(\.\d+)?$/.test(numClean);
            const numFmt = isNumeric ? (isUsdCell ? 'mso-number-format:\\$\\#\\,\\#\\#0;' : 'mso-number-format:\\#\\,\\#\\#0;') : '';
            const val = isNumeric ? numClean : escHtml(raw);
            rowsHtml += `<td${spanAttr} align="${align}" style="background:${bg};color:${color};font-weight:${weight};border:1px solid #cbd5e1;padding:5px 8px;${numFmt}">${val}</td>`;
        });
        rowsHtml += '</tr>';
    });

    const excelDoc = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office"
              xmlns:x="urn:schemas-microsoft-com:office:excel"
              xmlns="http://www.w3.org/TR/REC-html40">
        <head>
            <meta charset="UTF-8">
            <!--[if gte mso 9]><xml>
                <x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
                    <x:Name>${escHtml(opts.sheetName)}</x:Name>
                    <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
                </x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook>
            </xml><![endif]-->
        </head>
        <body style="font-family:Calibri,Arial,sans-serif;font-size:11pt;">
            <table>
                <tr><td colspan="9" style="font-size:13pt;font-weight:bold;color:#15803d;padding:6px 4px;">${escHtml(opts.sheetTitle)}</td></tr>
                ${rowsHtml}
            </table>
        </body>
        </html>`;

    const blob = new Blob([excelDoc], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    triggerFileDownload(blob, opts.filename);
}
