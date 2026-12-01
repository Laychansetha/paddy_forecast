// IRCC 10-Factor Dynamic Paddy Forecast Simulation Engine (2026–2033)
// Calibrated so Default Settings reproduce the Baseline (3,465 MT -> 4,427 MT; $105,486 incentive) with zero drift.

(function () {
    const STORAGE_KEY = 'ircc_forecast_sim_v2';
    const LEGACY_KEY = 'ircc_forecast_sim_v1';
    const YEARS = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033];
    const MOISTURE_SHRINK_PCT = 15; // Automatic 15% water deduction converting fresh wet harvest paddy to 13–14% dry-eq MC

    const DEFAULT_CONFIG = {
        activePreset: 'baseline',
        lock2026: true,
        splitCompliance: false,
        globals: {
            farmerRegister: 500,       // 1. New WF registrations / yr (Base: 500)
            compliancePct: 88.41,      // 2. Compliance Farmer Rate % (Base: 88.41% = 11.59% NC)
            complianceOrgPct: 88.41,
            complianceTrnPct: 88.41,
            plantedAreaHa: 2.60,       // 3. Planted Area Ha / farmer (Base: 2.60 Ha)
            baseYieldMtHa: 1.70,       // 4. Base Yield MT / Ha (Base: 1.70 MT/Ha)
            weatherPct: 0,             // 5. Weather Impact % (-20% Drought/Flood, -10% Dry, 0% Normal, +8% Good Rain)
            soilCompostPct: 20,        // 6. % of Farmers Using Compost / Soil Improvement (Base: 20%)
            transplantPct: 50,         // 7. Planting Method: Transplant % (Base: 50% Transplant / 50% Broadcast)
            harvestLaborPct: 80,       // 8. On-Time Harvest Labor % (Base: 80% on-time vs. over-dry shattering)
            pricePremPct: 50,          // 9. IRCC Market Price Premium % (Starts from 50% min; Base: 50%)
            wetSharePct: 0             // 10. Wet Paddy % (0%–100% sold immediately at harvest without drying; Base: 0%)
        },
        yearOverrides: {}
    };

    const PRESETS = {
        baseline: {
            label: 'Baseline (4,427 MT)',
            description: 'Approved baseline: 500 new/yr, 88.41% compliance, 2.60 Ha, 1.70 MT/Ha, 0% normal weather, 20% compost, 50%/50% Broadcast–Transplant, 80% on-time harvest, 50% premium, 0% wet paddy.',
            patch: () => cloneDeep(DEFAULT_CONFIG)
        },
        wet_paddy_expansion: {
            label: 'Wet Paddy Rollout',
            description: 'Phased wet paddy buying (15% in 2027 -> 60% by 2033) + 60% IRCC price premium recaptures harvest-time sales from middlemen without farmer drying.',
            patch: () => {
                const cfg = cloneDeep(DEFAULT_CONFIG);
                cfg.activePreset = 'wet_paddy_expansion';
                cfg.globals.pricePremPct = 60;
                cfg.globals.wetSharePct = 45;
                const ramp = [0, 15, 25, 35, 45, 50, 55, 60];
                YEARS.forEach((yr, idx) => {
                    if (idx > 0) cfg.yearOverrides[String(yr)] = { wetSharePct: ramp[idx] };
                });
                return cfg;
            }
        },
        climate_el_nino: {
            label: 'El Niño Drought (2028)',
            description: 'Simulates a -20% drought/flood in 2028 and -10% dry season in 2029 before recovering (+8% good rain in 2031).',
            patch: () => {
                const cfg = cloneDeep(DEFAULT_CONFIG);
                cfg.activePreset = 'climate_el_nino';
                cfg.yearOverrides['2028'] = { weatherPct: -20 };
                cfg.yearOverrides['2029'] = { weatherPct: -10 };
                cfg.yearOverrides['2031'] = { weatherPct: 8 };
                return cfg;
            }
        },
        regen_ag_upgrade: {
            label: 'Compost & Transplant Upgrade',
            description: '65% farmers using compost, 75% Transplant / 25% Broadcast, 90% on-time harvest labor, and 90.5% compliance.',
            patch: () => {
                const cfg = cloneDeep(DEFAULT_CONFIG);
                cfg.activePreset = 'regen_ag_upgrade';
                cfg.globals.compliancePct = 90.5;
                cfg.globals.complianceOrgPct = 90.5;
                cfg.globals.complianceTrnPct = 90.5;
                cfg.globals.soilCompostPct = 65;
                cfg.globals.transplantPct = 75;
                cfg.globals.harvestLaborPct = 90;
                return cfg;
            }
        },
        high_broadcast_delay: {
            label: 'High Broadcast & Late Harvest Risk',
            description: '80% Broadcast / 20% Transplant (lower yield), 60% on-time harvest (over-dry shattering loss), and 85% compliance.',
            patch: () => {
                const cfg = cloneDeep(DEFAULT_CONFIG);
                cfg.activePreset = 'high_broadcast_delay';
                cfg.globals.compliancePct = 85.0;
                cfg.globals.complianceOrgPct = 85.0;
                cfg.globals.complianceTrnPct = 85.0;
                cfg.globals.transplantPct = 20;
                cfg.globals.harvestLaborPct = 60;
                return cfg;
            }
        }
    };

    function cloneDeep(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    function clamp(val, min, max) {
        return Math.min(max, Math.max(min, val));
    }

    function normalizeConfig(raw) {
        const base = cloneDeep(DEFAULT_CONFIG);
        if (!raw || typeof raw !== 'object') return base;
        if (typeof raw.activePreset === 'string') base.activePreset = raw.activePreset;
        if (typeof raw.lock2026 === 'boolean') base.lock2026 = raw.lock2026;
        if (typeof raw.splitCompliance === 'boolean') base.splitCompliance = raw.splitCompliance;

        if (raw.globals && typeof raw.globals === 'object') {
            for (const k of Object.keys(base.globals)) {
                if (Number.isFinite(Number(raw.globals[k]))) {
                    base.globals[k] = Number(raw.globals[k]);
                }
            }
        }
        // Enforce 50% minimum IRCC Market Price Premium
        base.globals.pricePremPct = clamp(base.globals.pricePremPct, 50, 100);
        base.globals.soilCompostPct = clamp(base.globals.soilCompostPct, 0, 100);
        base.globals.transplantPct = clamp(base.globals.transplantPct, 0, 100);
        base.globals.harvestLaborPct = clamp(base.globals.harvestLaborPct, 0, 100);
        base.globals.wetSharePct = clamp(base.globals.wetSharePct, 0, 100);

        if (raw.yearOverrides && typeof raw.yearOverrides === 'object') {
            for (const yr of YEARS.map(String)) {
                const ov = raw.yearOverrides[yr];
                if (ov && typeof ov === 'object') {
                    const cleanOv = {};
                    for (const [k, v] of Object.entries(ov)) {
                        if (k in base.globals && Number.isFinite(Number(v))) {
                            let num = Number(v);
                            if (k === 'pricePremPct') num = clamp(num, 50, 100);
                            if (k === 'soilCompostPct' || k === 'transplantPct' || k === 'harvestLaborPct' || k === 'wetSharePct') {
                                num = clamp(num, 0, 100);
                            }
                            cleanOv[k] = num;
                        }
                    }
                    if (Object.keys(cleanOv).length > 0) base.yearOverrides[yr] = cleanOv;
                }
            }
        }
        return base;
    }

    function getEffectiveYearFactors(cfg, idx) {
        const yrStr = String(YEARS[idx]);
        const g = cfg.globals;
        const ov = (idx === 0 && cfg.lock2026) ? {} : (cfg.yearOverrides[yrStr] || {});
        const val = (key) => (ov[key] !== undefined ? Number(ov[key]) : Number(g[key]));

        const compGeneral = clamp(val('compliancePct'), 50, 99.5);
        const compOrg = cfg.splitCompliance
            ? clamp(ov.complianceOrgPct !== undefined ? Number(ov.complianceOrgPct) : Number(g.complianceOrgPct), 50, 99.5)
            : compGeneral;
        const compTrn = cfg.splitCompliance
            ? clamp(ov.complianceTrnPct !== undefined ? Number(ov.complianceTrnPct) : Number(g.complianceTrnPct), 50, 99.5)
            : compGeneral;

        const transplantPct = clamp(val('transplantPct'), 0, 100);

        return {
            year: YEARS[idx],
            isLockedActual: idx === 0 && cfg.lock2026,
            farmerRegister: Math.max(0, Math.round(val('farmerRegister'))),
            compliancePct: compGeneral,
            complianceOrgPct: compOrg,
            complianceTrnPct: compTrn,
            plantedAreaHa: clamp(val('plantedAreaHa'), 1.0, 5.0),
            baseYieldMtHa: clamp(val('baseYieldMtHa'), 0.8, 4.0),
            weatherPct: clamp(val('weatherPct'), -45, 30),
            soilCompostPct: clamp(val('soilCompostPct'), 0, 100),
            transplantPct,
            broadcastPct: Number((100 - transplantPct).toFixed(1)),
            harvestLaborPct: clamp(val('harvestLaborPct'), 0, 100),
            pricePremPct: clamp(val('pricePremPct'), 50, 100),
            wetSharePct: clamp(val('wetSharePct'), 0, 100)
        };
    }

    function isConfigModified(cfg) {
        if (!cfg.lock2026 || cfg.splitCompliance) return true;
        for (const k of Object.keys(DEFAULT_CONFIG.globals)) {
            if (k === 'complianceOrgPct' || k === 'complianceTrnPct') continue;
            if (Math.abs(Number(cfg.globals[k]) - Number(DEFAULT_CONFIG.globals[k])) > 1e-4) return true;
        }
        for (const yr of YEARS.map(String)) {
            if (cfg.yearOverrides[yr] && Object.keys(cfg.yearOverrides[yr]).length > 0) return true;
        }
        return false;
    }

    // Core deterministic multi-year simulation
    function runModel(cfg, forecastData) {
        const meta = forecastData.meta;
        const hist = forecastData.historical;
        const baseRef = forecastData.scenarios.baseline;

        // Exact historical 5-year constants for zero-drift baseline calibration
        const baseSellRateExact = 1700 / 1807; // 0.94078583287...
        const baseRetentionExact = 1 - (336 / 2900); // 0.88413793103...

        // Exact 5-year Part 1 variety shares from historical actuals
        const sum4 = { phka_rumduol: 0, white_rice: 0, red_jasmine: 0, seed: 0 };
        hist.years.forEach(y => {
            const ak = hist.organic_sales[String(y)].actual_kg;
            sum4.phka_rumduol += ak.phka_rumduol;
            sum4.white_rice += ak.white_rice;
            sum4.red_jasmine += ak.red_jasmine;
            sum4.seed += ak.seed;
        });
        const totHist4 = sum4.phka_rumduol + sum4.white_rice + sum4.red_jasmine + sum4.seed;
        const basePart1SharesPct = {
            phka_rumduol: (sum4.phka_rumduol / totHist4) * 100,
            white_rice: (sum4.white_rice / totHist4) * 100,
            red_jasmine: (sum4.red_jasmine / totHist4) * 100,
            seed: (sum4.seed / totHist4) * 100
        };

        // Exact transition eligible 4-variety ratios (excluding Sticky Rice)
        const trn26 = hist.transition_production['2026'];
        const eligShare26Exact = trn26.expected_kg.eligible4_total / trn26.expected_kg.total;
        let trnAll5Sum = 0;
        let trnStickySum = 0;
        hist.years.forEach(y => {
            const tp = hist.transition_production[String(y)].expected_kg;
            trnAll5Sum += tp.total;
            trnStickySum += tp.sticky_rice;
        });
        const eligShare5Exact = (trnAll5Sum - trnStickySum) / trnAll5Sum;

        // Baseline delivery per seller curves (exact calibration to approved baseline)
        const baseExistCurveKg = baseRef.part1_supply_components.existing_volume_kg.map((vk, idx) =>
            vk / (baseRef.farmers.existing_organic_selling[idx] || 1)
        );
        const baseGradCurveKg = baseRef.part1_supply_components.graduated_volume_kg.map((vk, idx) =>
            idx === 0 ? 0 : (vk / (baseRef.farmers.graduated_organic_selling[idx] || 1))
        );

        const yearFactors = YEARS.map((_, idx) => getEffectiveYearFactors(cfg, idx));

        const existingOrgElig = [];
        const gradOrgEligPool = [];
        const certOrgElig = [];
        const existingOrgSell = [];
        const gradOrgSell = [];
        const sellingPaddy = [];
        const nonSellingOrg = [];
        const newlyGradElig = [];
        const trnYr0 = [];
        const trnYr1 = [];
        const trnYr2 = [];
        const totTrn = [];
        const totActive = [];
        const projNcExits = [];

        const existAvgKgArr = [];
        const existYoyPctArr = [];
        const gradAvgKgArr = [];
        const blendAvgKgArr = [];
        const existVolKgArr = [];
        const existVolMtArr = [];
        const gradVolKgArr = [];
        const gradVolMtArr = [];

        const p1Kg = { phka_rumduol: [], white_rice: [], red_jasmine: [], seed: [], total: [] };
        const p1Mt = { phka_rumduol: [], white_rice: [], red_jasmine: [], seed: [], total: [] };

        const p2Kg = { yr0_wf_volume: [], yr1_volume: [], yr2_volume: [], combined_volume: [] };
        const p2Mt = { yr0_wf_volume: [], yr1_volume: [], yr2_volume: [], combined_volume: [] };
        const p2ByVarKg = { phka_rumduol: [], white_rice: [], red_jasmine: [], sticky_rice: [], seed: [] };

        const inc = {
            all5_base_volume_kg: [],
            sticky_rice_excluded_kg: [],
            eligible4_base_volume_kg: [],
            eligible_40pct_volume_kg: [],
            yr0_incentive_khr: [],
            yr1_incentive_khr: [],
            yr2_incentive_khr: [],
            total_incentive_khr: [],
            yr0_incentive_usd: [],
            yr1_incentive_usd: [],
            yr2_incentive_usd: [],
            total_incentive_usd: []
        };

        const agronomyByYear = [];
        const wetDryByYear = {
            wet_share_pct: [],
            moisture_shrink_pct: MOISTURE_SHRINK_PCT,
            dry_paddy_kg: [],
            dry_paddy_mt: [],
            wet_dry_eq_kg: [],
            wet_dry_eq_mt: [],
            wet_gross_kg: [],
            wet_gross_mt: [],
            moisture_loss_mt: [],
            total_physical_weighed_mt: []
        };

        const stageShares = meta.variety_shares_pct.part2_stage_shares_by_year;
        const fxRate = meta.fx_rate_khr_usd || 4100;
        const shrinkFrac = MOISTURE_SHRINK_PCT / 100;

        for (let idx = 0; idx < YEARS.length; idx++) {
            const yf = yearFactors[idx];

            // --- 1. Farmer Pipeline & Compliance (Factors 1 & 2) ---
            if (idx === 0) {
                if (yf.isLockedActual) {
                    existingOrgElig.push(1807);
                    gradOrgEligPool.push(0);
                    certOrgElig.push(1807);
                    newlyGradElig.push(null);
                    trnYr0.push(332);
                    trnYr1.push(12);
                    trnYr2.push(413);
                    totTrn.push(757);
                    totActive.push(2564);
                    projNcExits.push(336);
                } else {
                    const cScaleOrg = yf.complianceOrgPct / 88.41;
                    const cScaleTrn = yf.complianceTrnPct / 88.41;
                    const ex0 = Math.round(1807 * cScaleOrg);
                    const wf0 = Math.round(332 * (yf.farmerRegister / 500) * cScaleTrn);
                    const y10 = Math.round(12 * cScaleTrn);
                    const y20 = Math.round(413 * cScaleTrn);
                    const tr0 = wf0 + y10 + y20;
                    const act0 = ex0 + tr0;
                    const reg0 = Math.round(2900 - 332 + 332 * (yf.farmerRegister / 500));
                    existingOrgElig.push(ex0);
                    gradOrgEligPool.push(0);
                    certOrgElig.push(ex0);
                    newlyGradElig.push(null);
                    trnYr0.push(wf0);
                    trnYr1.push(y10);
                    trnYr2.push(y20);
                    totTrn.push(tr0);
                    totActive.push(act0);
                    projNcExits.push(Math.max(0, reg0 - act0));
                }
            } else {
                const cOrg = Math.abs(yf.complianceOrgPct - 88.41) < 1e-4 ? baseRetentionExact : (yf.complianceOrgPct / 100);
                const cTrn = Math.abs(yf.complianceTrnPct - 88.41) < 1e-4 ? baseRetentionExact : (yf.complianceTrnPct / 100);
                const exNext = Math.round(existingOrgElig[idx - 1] * cOrg);
                const newGrads = Math.round(trnYr2[idx - 1] * cTrn);
                let totCertNext;
                if (Math.abs(cOrg - cTrn) < 1e-6) {
                    totCertNext = Math.round((certOrgElig[idx - 1] + trnYr2[idx - 1]) * cOrg);
                } else {
                    totCertNext = Math.round(certOrgElig[idx - 1] * cOrg + trnYr2[idx - 1] * cTrn);
                }
                const gradNext = Math.max(0, totCertNext - exNext);
                const wfNext = Math.round(yf.farmerRegister * cTrn);
                const y1Next = Math.round(trnYr0[idx - 1] * cTrn);
                const y2Next = Math.round(trnYr1[idx - 1] * cTrn);
                const trnSum = wfNext + y1Next + y2Next;
                const activeSum = totCertNext + trnSum;
                const exits = Math.max(0, (totActive[idx - 1] + yf.farmerRegister) - activeSum);

                existingOrgElig.push(exNext);
                gradOrgEligPool.push(gradNext);
                certOrgElig.push(totCertNext);
                newlyGradElig.push(newGrads);
                trnYr0.push(wfNext);
                trnYr1.push(y1Next);
                trnYr2.push(y2Next);
                totTrn.push(trnSum);
                totActive.push(activeSum);
                projNcExits.push(exits);
            }

            // --- 2. Agronomic Harvest Engine (Factors 3, 4, 5, 6, 7, 8) ---
            const effAreaHa = yf.plantedAreaHa; // Pure planted area (Base: 2.60 Ha)
            const weatherMult = 1 + yf.weatherPct / 100; // Base: 1.00 at 0%
            // Factor 6: Compost / Soil Improvement % of farmers (Base: 20% -> 1.00; 100% -> +15%; 0% -> -3.75%)
            const soilMult = 1 + 0.001875 * (yf.soilCompostPct - 20);
            // Factor 7: Planting Method (Base: 50% Broadcast / 50% Transplant -> 1.00; 100% Transplant -> +10%; 100% Broadcast -> -10%)
            const plantingMult = 1 + 0.0020 * (yf.transplantPct - 50);
            // Factor 8: On-Time Harvest Labor % (Base: 80% on-time -> 1.00; 100% -> +5% saved; 0% -> -20% over-dry shattering loss)
            const harvestLaborMult = 1 + 0.0025 * (yf.harvestLaborPct - 80);

            const effYieldMtHa = yf.baseYieldMtHa * weatherMult * soilMult * plantingMult * harvestLaborMult;
            const harvestPerFarmerKg = effAreaHa * effYieldMtHa * 1000; // 4,420 kg at default

            // Household food & seed retention (Base: 1,768 kg at 50%/50% split; transplanting saves 1.5 kg seed per +1%)
            const seedDeltaKg = 1.5 * (yf.transplantPct - 50);
            const homeRetentionKg = clamp(1768 - seedDeltaKg, 1200, harvestPerFarmerKg * 0.85);
            const marketableSurplusKg = Math.max(0, harvestPerFarmerKg - homeRetentionKg); // 2,652 kg at default
            const surplusScale = marketableSurplusKg / 2652; // 1.000000 at default

            agronomyByYear.push({
                year: YEARS[idx],
                effective_area_ha: Number(effAreaHa.toFixed(2)),
                effective_yield_mt_ha: Number(effYieldMtHa.toFixed(2)),
                harvest_kg_per_farmer: Math.round(harvestPerFarmerKg),
                home_retention_kg: Math.round(homeRetentionKg),
                marketable_surplus_kg: Math.round(marketableSurplusKg)
            });

            // --- 3. Commercial Participation, IRCC Price Premium (>=50%) & Wet Paddy Recapture (Factors 9 & 10) ---
            const dPrem = Math.max(0, yf.pricePremPct - 50); // Premium above 50% floor
            const wetPct = yf.wetSharePct;
            const wetFrac = wetPct / 100;

            if (idx === 0 && yf.isLockedActual) {
                existingOrgSell.push(1700);
                gradOrgSell.push(0);
                sellingPaddy.push(1700);
                nonSellingOrg.push(107);

                existAvgKgArr.push(2038.24);
                existYoyPctArr.push(null);
                gradAvgKgArr.push(0.0);
                blendAvgKgArr.push(2038.24);
                existVolKgArr.push(3465000);
                existVolMtArr.push(3465.0);
                gradVolKgArr.push(0);
                gradVolMtArr.push(0.0);

                p1Kg.phka_rumduol.push(1611000);
                p1Kg.white_rice.push(1394000);
                p1Kg.red_jasmine.push(410000);
                p1Kg.seed.push(50000);
                p1Kg.total.push(3465000);

                p1Mt.phka_rumduol.push(1611.0);
                p1Mt.white_rice.push(1394.0);
                p1Mt.red_jasmine.push(410.0);
                p1Mt.seed.push(50.0);
                p1Mt.total.push(3465.0);

                wetDryByYear.wet_share_pct.push(0);
                wetDryByYear.dry_paddy_kg.push(3465000);
                wetDryByYear.dry_paddy_mt.push(3465.0);
                wetDryByYear.wet_dry_eq_kg.push(0);
                wetDryByYear.wet_dry_eq_mt.push(0.0);
                wetDryByYear.wet_gross_kg.push(0);
                wetDryByYear.wet_gross_mt.push(0.0);
                wetDryByYear.moisture_loss_mt.push(0.0);
                wetDryByYear.total_physical_weighed_mt.push(3465.0);
            } else {
                // Selling participation rate (% of certified organic farmers selling to IRCC vs. middlemen)
                let sellRate = baseSellRateExact;
                if (dPrem > 1e-6 || wetPct > 1e-6) {
                    const premPartBoost = dPrem * 0.0008;  // +0.08% participation per +1% premium above 50%
                    const wetPartBoost = wetPct * 0.0005;  // +0.05% participation per +1% wet paddy option
                    sellRate = clamp(baseSellRateExact + premPartBoost + wetPartBoost, 0.60, 0.99);
                }

                const exSell = Math.round(existingOrgElig[idx] * sellRate);
                const totSell = Math.round(certOrgElig[idx] * sellRate);
                const grSell = Math.max(0, totSell - exSell);
                existingOrgSell.push(exSell);
                gradOrgSell.push(grSell);
                sellingPaddy.push(totSell);
                nonSellingOrg.push(Math.max(0, certOrgElig[idx] - totSell));

                // Share of marketable surplus captured by IRCC (recapturing non-contracted sales from middlemen)
                const priceCaptureMult = 1 + dPrem * 0.0036; // Up to +18% capture at 100% premium
                const wetCaptureMult = 1 + wetPct * 0.0025;  // Up to +25% middleman recapture at 100% wet paddy
                const combinedCaptureMult = priceCaptureMult * wetCaptureMult;

                const rawExistKg = baseExistCurveKg[idx] * surplusScale * combinedCaptureMult;
                const existKgPerSeller = marketableSurplusKg > 0
                    ? Math.min(marketableSurplusKg, rawExistKg)
                    : 0;

                const rawGradKg = (idx === 0 ? (3465000 / 1700) : baseGradCurveKg[idx]) * surplusScale * combinedCaptureMult;
                const gradKgPerSeller = (idx === 0 || grSell === 0)
                    ? 0
                    : (marketableSurplusKg > 0 ? Math.min(marketableSurplusKg, rawGradKg) : 0);

                const exVolKg = Math.round(exSell * existKgPerSeller);
                const grVolKg = Math.round(grSell * gradKgPerSeller);
                const totVolKg = exVolKg + grVolKg;
                const blendKg = totSell > 0 ? (totVolKg / totSell) : 0;

                const prevExKg = idx > 0 ? existAvgKgArr[idx - 1] : null;
                const yoyEx = (prevExKg && prevExKg > 0)
                    ? Number((((existKgPerSeller - prevExKg) / prevExKg) * 100).toFixed(2))
                    : null;

                existAvgKgArr.push(Number(existKgPerSeller.toFixed(2)));
                existYoyPctArr.push(yoyEx);
                gradAvgKgArr.push(Number(gradKgPerSeller.toFixed(2)));
                blendAvgKgArr.push(Number(blendKg.toFixed(2)));
                existVolKgArr.push(exVolKg);
                existVolMtArr.push(Number((exVolKg / 1000).toFixed(1)));
                gradVolKgArr.push(grVolKg);
                gradVolMtArr.push(Number((grVolKg / 1000).toFixed(1)));

                // Variety shares (higher premium above 50% gently nudges White Rice -> Phka Rumduol & Red Jasmine)
                let shPR = basePart1SharesPct.phka_rumduol;
                let shWR = basePart1SharesPct.white_rice;
                let shRJ = basePart1SharesPct.red_jasmine;
                const shSD = basePart1SharesPct.seed;
                if (dPrem > 1e-6) {
                    const actualShift = clamp(dPrem * 0.16, 0, shWR - 8);
                    shWR -= actualShift;
                    shPR += actualShift * 0.78;
                    shRJ += actualShift * 0.22;
                }

                let kgPR = Math.round(totVolKg * (shPR / 100));
                let kgWR = Math.round(totVolKg * (shWR / 100));
                let kgRJ = Math.round(totVolKg * (shRJ / 100));
                let kgSD = Math.round(totVolKg * (shSD / 100));
                const diffVar = totVolKg - (kgPR + kgWR + kgRJ + kgSD);
                if (diffVar !== 0) kgSD += diffVar;

                p1Kg.phka_rumduol.push(kgPR);
                p1Kg.white_rice.push(kgWR);
                p1Kg.red_jasmine.push(kgRJ);
                p1Kg.seed.push(kgSD);
                p1Kg.total.push(totVolKg);

                p1Mt.phka_rumduol.push(Number((kgPR / 1000).toFixed(1)));
                p1Mt.white_rice.push(Number((kgWR / 1000).toFixed(1)));
                p1Mt.red_jasmine.push(Number((kgRJ / 1000).toFixed(1)));
                p1Mt.seed.push(Number((kgSD / 1000).toFixed(1)));
                p1Mt.total.push(Number((totVolKg / 1000).toFixed(1)));

                // Wet vs. Dry physical & 13–14% dry-equivalent breakdown (automatic 15% moisture conversion)
                const dryKg = Math.round(totVolKg * (1 - wetFrac));
                const wetEqKg = totVolKg - dryKg;
                const wetGrossKg = wetEqKg > 0 ? Math.round(wetEqKg / (1 - shrinkFrac)) : 0;
                const lossKg = Math.max(0, wetGrossKg - wetEqKg);

                wetDryByYear.wet_share_pct.push(wetPct);
                wetDryByYear.dry_paddy_kg.push(dryKg);
                wetDryByYear.dry_paddy_mt.push(Number((dryKg / 1000).toFixed(1)));
                wetDryByYear.wet_dry_eq_kg.push(wetEqKg);
                wetDryByYear.wet_dry_eq_mt.push(Number((wetEqKg / 1000).toFixed(1)));
                wetDryByYear.wet_gross_kg.push(wetGrossKg);
                wetDryByYear.wet_gross_mt.push(Number((wetGrossKg / 1000).toFixed(1)));
                wetDryByYear.moisture_loss_mt.push(Number((lossKg / 1000).toFixed(1)));
                wetDryByYear.total_physical_weighed_mt.push(Number(((dryKg + wetGrossKg) / 1000).toFixed(1)));
            }

            // --- 4. Part 2 Transition Harvest & Part 4 Incentive Commitments ---
            const wfF = trnYr0[idx];
            const y1F = trnYr1[idx];
            const y2F = trnYr2[idx];
            const trF = totTrn[idx];

            let wfVolKg, y1VolKg, y2VolKg, combTrnKg;
            if (idx === 0 && yf.isLockedActual) {
                wfVolKg = baseRef.part2_transition_volumes_kg.yr0_wf_volume[0];
                y1VolKg = baseRef.part2_transition_volumes_kg.yr1_volume[0];
                y2VolKg = baseRef.part2_transition_volumes_kg.yr2_volume[0];
                combTrnKg = baseRef.part2_transition_volumes_kg.combined_volume[0];
            } else if (idx === 0 && !yf.isLockedActual) {
                const hScale = harvestPerFarmerKg / 4420;
                const colJAdj = Math.round(2614359 * (trF / 757) * hScale);
                wfVolKg = trF > 0 ? Math.round(colJAdj * (wfF / trF)) : 0;
                y1VolKg = trF > 0 ? Math.round(colJAdj * (y1F / trF)) : 0;
                y2VolKg = Math.max(0, colJAdj - wfVolKg - y1VolKg);
                combTrnKg = colJAdj;
            } else {
                wfVolKg = Math.round(wfF * harvestPerFarmerKg);
                y1VolKg = Math.round(y1F * harvestPerFarmerKg);
                y2VolKg = Math.round(y2F * harvestPerFarmerKg);
                combTrnKg = wfVolKg + y1VolKg + y2VolKg;
            }

            p2Kg.yr0_wf_volume.push(wfVolKg);
            p2Kg.yr1_volume.push(y1VolKg);
            p2Kg.yr2_volume.push(y2VolKg);
            p2Kg.combined_volume.push(combTrnKg);

            p2Mt.yr0_wf_volume.push(Number((wfVolKg / 1000).toFixed(1)));
            p2Mt.yr1_volume.push(Number((y1VolKg / 1000).toFixed(1)));
            p2Mt.yr2_volume.push(Number((y2VolKg / 1000).toFixed(1)));
            p2Mt.combined_volume.push(Number((combTrnKg / 1000).toFixed(1)));

            if (idx === 0 && yf.isLockedActual) {
                for (const vk of Object.keys(p2ByVarKg)) {
                    p2ByVarKg[vk].push(baseRef.part2_by_variety_kg[vk][0]);
                }
            } else {
                for (const vk of Object.keys(p2ByVarKg)) {
                    const sWf = stageShares ? stageShares.wf[idx][vk] : meta.variety_shares_pct.part2_transition_2022_2026_all5[vk];
                    const sY1 = stageShares ? stageShares.ibis_i[idx][vk] : meta.variety_shares_pct.part2_transition_2022_2026_all5[vk];
                    const sY2 = stageShares ? stageShares.ibis_ii[idx][vk] : meta.variety_shares_pct.part2_transition_2022_2026_all5[vk];
                    p2ByVarKg[vk].push(Math.round(wfVolKg * (sWf / 100) + y1VolKg * (sY1 / 100) + y2VolKg * (sY2 / 100)));
                }
            }

            // Incentive schedule (40% of 4 eligible varieties; Sticky Rice excluded)
            const incFarmKg = (idx === 0 && yf.isLockedActual) ? 4420 : harvestPerFarmerKg;
            const eligRatio = idx === 0 ? eligShare26Exact : eligShare5Exact;
            const all5BaseKg = Math.round(trF * incFarmKg);
            const stickyExclKg = Math.round(all5BaseKg * (1 - eligRatio));
            const elig4BaseKg = all5BaseKg - stickyExclKg;
            const elig40Kg = Math.round(elig4BaseKg * 0.40);

            const y0Khr = Math.round(wfF * incFarmKg * eligRatio * 0.40 * 200);
            const y1Khr = Math.round(y1F * incFarmKg * eligRatio * 0.40 * 200);
            const y2Khr = Math.round(y2F * incFarmKg * eligRatio * 0.40 * 250);
            const totIncKhr = y0Khr + y1Khr + y2Khr;

            inc.all5_base_volume_kg.push(all5BaseKg);
            inc.sticky_rice_excluded_kg.push(stickyExclKg);
            inc.eligible4_base_volume_kg.push(elig4BaseKg);
            inc.eligible_40pct_volume_kg.push(elig40Kg);
            inc.yr0_incentive_khr.push(y0Khr);
            inc.yr1_incentive_khr.push(y1Khr);
            inc.yr2_incentive_khr.push(y2Khr);
            inc.total_incentive_khr.push(totIncKhr);
            inc.yr0_incentive_usd.push(Number((y0Khr / fxRate).toFixed(2)));
            inc.yr1_incentive_usd.push(Number((y1Khr / fxRate).toFixed(2)));
            inc.yr2_incentive_usd.push(Number((y2Khr / fxRate).toFixed(2)));
            inc.total_incentive_usd.push(Number((totIncKhr / fxRate).toFixed(2)));
        }

        const modified = isConfigModified(cfg);
        const lastY = yearFactors[yearFactors.length - 1];

        return {
            label: modified ? 'Simulated Forecast' : 'Baseline Forecast',
            is_simulated: modified,
            years: YEARS.slice(),
            is_actual: YEARS.map((_, idx) => idx === 0 && cfg.lock2026),
            parameters: {
                nc_rate_pct: Number((100 - lastY.complianceTrnPct).toFixed(2)),
                retention_rate_pct: Number(lastY.complianceTrnPct.toFixed(2)),
                org_retention_rate_pct: Number(lastY.complianceOrgPct.toFixed(2)),
                annual_new_intake: lastY.farmerRegister,
                organic_selling_rate_pct: Number(((sellingPaddy[7] / (certOrgElig[7] || 1)) * 100).toFixed(2)),
                avg_ha_per_farmer: lastY.plantedAreaHa,
                avg_yield_mt_per_ha: lastY.baseYieldMtHa,
                farm_prod_kg_per_farmer: agronomyByYear[7].harvest_kg_per_farmer,
                transition_elig4_share_5yr_pct: 96.65,
                incentive_coverage_pct: 40.0,
                rate_wf_y1_khr: 200,
                rate_y2_khr: 250
            },
            year_factors: yearFactors,
            agronomy_by_year: agronomyByYear,
            wet_dry_breakdown: wetDryByYear,
            part1_supply_components: {
                existing_avg_kg_per_seller: existAvgKgArr,
                existing_yoy_growth_pct: existYoyPctArr,
                graduated_avg_kg_per_seller: gradAvgKgArr,
                blended_avg_kg_per_seller: blendAvgKgArr,
                existing_volume_kg: existVolKgArr,
                existing_volume_mt: existVolMtArr,
                graduated_volume_kg: gradVolKgArr,
                graduated_volume_mt: gradVolMtArr
            },
            part1_organic_purchases_kg: p1Kg,
            part1_organic_purchases_mt: p1Mt,
            part2_transition_volumes_kg: p2Kg,
            part2_transition_volumes_mt: p2Mt,
            part2_by_variety_kg: p2ByVarKg,
            farmers: {
                existing_organic_eligible: existingOrgElig,
                graduated_organic_eligible_pool: gradOrgEligPool,
                certified_organic_eligible: certOrgElig,
                existing_organic_selling: existingOrgSell,
                graduated_organic_selling: gradOrgSell,
                selling_paddy: sellingPaddy,
                non_selling_organic: nonSellingOrg,
                newly_graduated_eligible: newlyGradElig,
                transition_yr0: trnYr0,
                transition_yr1: trnYr1,
                transition_yr2: trnYr2,
                total_transition: totTrn,
                total_active: totActive,
                projected_nc_exits: projNcExits
            },
            incentive_commitments: inc
        };
    }

    // Sequential telescoping attribution for 2033 Organic Purchases (Dry-Eq MT) across 6 driver groups
    function computeWaterfall2033(cfg, forecastData) {
        const applyGroup = (targetCfg, keys, copyFlags = []) => {
            for (const f of copyFlags) targetCfg[f] = cfg[f];
            for (const k of keys) targetCfg.globals[k] = cfg.globals[k];
            for (const yr of YEARS.map(String)) {
                const srcOv = cfg.yearOverrides[yr];
                if (!srcOv) continue;
                for (const k of keys) {
                    if (srcOv[k] !== undefined) {
                        if (!targetCfg.yearOverrides[yr]) targetCfg.yearOverrides[yr] = {};
                        targetCfg.yearOverrides[yr][k] = srcOv[k];
                    }
                }
            }
        };

        const c0 = cloneDeep(DEFAULT_CONFIG);
        const c1 = cloneDeep(c0);
        applyGroup(c1, ['farmerRegister', 'compliancePct', 'complianceOrgPct', 'complianceTrnPct'], ['lock2026', 'splitCompliance']);
        const c2 = cloneDeep(c1);
        applyGroup(c2, ['plantedAreaHa', 'baseYieldMtHa'], []);
        const c3 = cloneDeep(c2);
        applyGroup(c3, ['weatherPct', 'soilCompostPct', 'transplantPct'], []);
        const c4 = cloneDeep(c3);
        applyGroup(c4, ['harvestLaborPct'], []);
        const c5 = cloneDeep(c4);
        applyGroup(c5, ['pricePremPct'], []);
        const c6 = cloneDeep(c5);
        applyGroup(c6, ['wetSharePct'], []);

        const mt2033 = (c) => Math.round(runModel(c, forecastData).part1_organic_purchases_mt.total[7]);
        const v0 = mt2033(c0);
        const v1 = mt2033(c1);
        const v2 = mt2033(c2);
        const v3 = mt2033(c3);
        const v4 = mt2033(c4);
        const v5 = mt2033(c5);
        const v6 = mt2033(c6);

        return {
            baseline_mt: v0,
            simulated_mt: v6,
            net_delta_mt: v6 - v0,
            steps: [
                { key: 'baseline', label: 'Baseline', delta: 0, start: 0, end: v0, isTotal: true },
                { key: 'pipeline', label: 'Register & Compliance', delta: v1 - v0, start: v0, end: v1, isTotal: false },
                { key: 'area_yield', label: 'Area & Yield', delta: v2 - v1, start: v1, end: v2, isTotal: false },
                { key: 'weather_soil_plant', label: 'Weather / Soil / Plant', delta: v3 - v2, start: v2, end: v3, isTotal: false },
                { key: 'harvest_labor', label: 'On-Time Harvest', delta: v4 - v3, start: v3, end: v4, isTotal: false },
                { key: 'price', label: 'Price Premium', delta: v5 - v4, start: v4, end: v5, isTotal: false },
                { key: 'wet_paddy', label: 'Wet Paddy', delta: v6 - v5, start: v5, end: v6, isTotal: false },
                { key: 'simulated', label: 'Simulated 2033', delta: v6 - v0, start: 0, end: v6, isTotal: true }
            ]
        };
    }

    let currentConfig = loadSavedConfig();

    function loadSavedConfig() {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.removeItem(LEGACY_KEY);
                const raw = localStorage.getItem(STORAGE_KEY);
                if (raw) return normalizeConfig(JSON.parse(raw));
            }
        } catch (_) { /* ignore */ }
        return cloneDeep(DEFAULT_CONFIG);
    }

    function saveConfigToStorage() {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(currentConfig));
                return true;
            }
        } catch (_) { /* ignore */ }
        return false;
    }

    function clearSavedConfig() {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.removeItem(STORAGE_KEY);
                localStorage.removeItem(LEGACY_KEY);
            }
        } catch (_) { /* ignore */ }
    }

    window.PaddySimulator = {
        YEARS,
        MOISTURE_SHRINK_PCT,
        DEFAULT_CONFIG,
        PRESETS,
        getConfig: () => currentConfig,
        setConfig: (nextCfg) => {
            currentConfig = normalizeConfig(nextCfg);
            return currentConfig;
        },
        resetToBaseline: () => {
            currentConfig = cloneDeep(DEFAULT_CONFIG);
            clearSavedConfig();
            return currentConfig;
        },
        applyPreset: (presetKey) => {
            const p = PRESETS[presetKey];
            if (!p) return currentConfig;
            currentConfig = normalizeConfig(p.patch());
            return currentConfig;
        },
        saveLocal: saveConfigToStorage,
        hasLocalSaved: () => {
            try {
                return typeof localStorage !== 'undefined' && Boolean(localStorage.getItem(STORAGE_KEY));
            } catch (_) {
                return false;
            }
        },
        isModified: () => isConfigModified(currentConfig),
        getYearFactors: (idx) => getEffectiveYearFactors(currentConfig, idx),
        compute: (forecastData) => {
            const scenario = runModel(currentConfig, forecastData);
            const baselineScenario = runModel(DEFAULT_CONFIG, forecastData);
            const waterfall = computeWaterfall2033(currentConfig, forecastData);
            return { scenario, baselineScenario, waterfall };
        },
        runWithConfig: (cfg, forecastData) => runModel(normalizeConfig(cfg), forecastData),
        computeWaterfallWithConfig: (cfg, forecastData) => computeWaterfall2033(normalizeConfig(cfg), forecastData)
    };
})();
