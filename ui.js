(function () {
  'use strict';

  var Core = window.AppCore;
  var STORAGE_KEY = 'quake_lead_time_v1_state';

  var state = Core.cloneInput(Core.DEFAULT_INPUT);
  var lastUndoSnapshot = null;
  var lastUndoLabel = '';
  var lastResult = null;

  var els = {
    presetBar: document.getElementById('presetBar'),
    errorBanner: document.getElementById('errorBanner'),
    errorList: document.getElementById('errorList'),
    spVerdict: document.getElementById('spVerdict'),
    spClock: document.getElementById('spClock'),
    waveSvg: document.getElementById('waveSvg'),
    tlAlert: document.getElementById('tlAlert'),
    tlAlertSub: document.getElementById('tlAlertSub'),
    tlP: document.getElementById('tlP'),
    tlPSub: document.getElementById('tlPSub'),
    tlS: document.getElementById('tlS'),
    tlSSub: document.getElementById('tlSSub'),
    kpiBlind: document.getElementById('kpiBlind'),
    kpiBlindSub: document.getElementById('kpiBlindSub'),
    kpiGap: document.getElementById('kpiGap'),
    kpiGapSub: document.getElementById('kpiGapSub'),
    kpiGoalDist: document.getElementById('kpiGoalDist'),
    kpiGoalDistSub: document.getElementById('kpiGoalDistSub'),
    kpiMaxLat: document.getElementById('kpiMaxLat'),
    kpiMaxLatSub: document.getElementById('kpiMaxLatSub'),
    inpDist: document.getElementById('inpDist'),
    inpDepth: document.getElementById('inpDepth'),
    inpSta: document.getElementById('inpSta'),
    inpLat: document.getElementById('inpLat'),
    inpVp: document.getElementById('inpVp'),
    inpVs: document.getElementById('inpVs'),
    inpGoal: document.getElementById('inpGoal'),
    undoBar: document.getElementById('undoBar'),
    undoText: document.getElementById('undoText'),
    btnUndo: document.getElementById('btnUndo'),
    sugList: document.getElementById('sugList'),
    distBody: document.getElementById('distBody'),
    btnReset: document.getElementById('btnReset'),
    btnImportJson: document.getElementById('btnImportJson'),
    fileImport: document.getElementById('fileImport'),
    btnCsv: document.getElementById('btnCsv'),
    btnMd: document.getElementById('btnMd'),
    btnJson: document.getElementById('btnJson'),
    btnPng: document.getElementById('btnPng'),
    statusMsg: document.getElementById('statusMsg')
  };

  function setStatus(m) { els.statusMsg.textContent = m; }
  function fmt(n, d) { return (typeof n === 'number' && Number.isFinite(n)) ? n.toFixed(d) : '—'; }
  function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function saveLocal() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function loadLocal() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var parsed = JSON.parse(raw);
      var chk = Core.validateInput(parsed);
      if (chk.ok) { state = Core.cloneInput(chk.input); return true; }
    } catch (e) {}
    return false;
  }

  function syncInputs() {
    els.inpDist.value = String(state.epicenterKm);
    els.inpDepth.value = String(state.depthKm);
    els.inpSta.value = String(state.stationKm);
    els.inpLat.value = String(state.latencySec);
    els.inpVp.value = String(state.vpKmS);
    els.inpVs.value = String(state.vsKmS);
    els.inpGoal.value = String(state.goalLeadSec);
  }

  function readRawInputs() {
    function p(el) { var s = String(el.value).trim(); return s === '' ? NaN : Number(s); }
    return {
      epicenterKm: p(els.inpDist),
      depthKm: p(els.inpDepth),
      stationKm: p(els.inpSta),
      latencySec: p(els.inpLat),
      vpKmS: p(els.inpVp),
      vsKmS: p(els.inpVs),
      goalLeadSec: p(els.inpGoal)
    };
  }

  function setExportsEnabled(on) {
    els.btnCsv.disabled = !on;
    els.btnMd.disabled = !on;
    els.btnJson.disabled = !on;
    els.btnPng.disabled = !on;
  }

  function renderWaveSvg(res) {
    var W = 560, H = 250;
    var parts = ['<rect x="0" y="0" width="560" height="250" fill="#0f1722"/>'];
    if (!res || !res.ok) {
      parts.push('<text x="280" y="128" text-anchor="middle" fill="#fca5a5" font-size="13">参数无效，无法绘制剖面图</text>');
      els.waveSvg.innerHTML = parts.join('');
      return;
    }
    var inp = res.input;
    var c = res.current;
    var maxD = Math.max(80, inp.epicenterKm * 1.25, c.blindRadiusKm * 1.35, inp.stationKm * 1.35);
    var maxH = Math.max(40, inp.depthKm * 1.5);
    var x0 = 46, x1 = 532, surfY = 54, botY = 224;

    function sx(d) { return x0 + (d / maxD) * (x1 - x0); }
    function sy(h) { return surfY + (h / maxH) * (botY - surfY); }

    // Ground & underground layers
    parts.push('<rect x="0" y="' + surfY + '" width="560" height="' + (H - surfY) + '" fill="#15202e"/>');
    parts.push('<line x1="20" y1="' + surfY + '" x2="540" y2="' + surfY + '" stroke="#64748b" stroke-width="2"/>');

    // Blind zone strip on surface
    if (c.blindRadiusKm > 0.1) {
      var bx = sx(c.blindRadiusKm);
      parts.push('<rect x="' + x0 + '" y="' + (surfY - 8) + '" width="' + Math.max(2, bx - x0).toFixed(1) + '" height="8" fill="rgba(239,68,68,0.55)"/>');
      parts.push('<line x1="' + bx.toFixed(1) + '" y1="28" x2="' + bx.toFixed(1) + '" y2="' + surfY + '" stroke="#f87171" stroke-width="1.5" stroke-dasharray="3,3"/>');
      parts.push('<text x="' + bx.toFixed(1) + '" y="22" text-anchor="middle" fill="#fca5a5" font-size="10.5" font-family="monospace">盲区 ' + fmt(c.blindRadiusKm, 1) + 'km</text>');
    }

    // Focus point
    var fx = x0;
    var fy = sy(inp.depthKm);
    // Wavefront arcs at t = tAlert (if S-wave hasn't passed view, or show S blind arc)
    var rBlindPxX = (c.blindHypoKm / maxD) * (x1 - x0);
    var rBlindPxY = (c.blindHypoKm / maxH) * (botY - surfY);
    if (rBlindPxX > 2 && rBlindPxY > 2) {
      parts.push('<ellipse cx="' + fx + '" cy="' + fy.toFixed(1) + '" rx="' + rBlindPxX.toFixed(1) + '" ry="' + rBlindPxY.toFixed(1) + '" fill="none" stroke="rgba(239,68,68,0.45)" stroke-width="1.5" stroke-dasharray="5,4"/>');
    }

    // Station ray (P wave to station)
    var stX = sx(inp.stationKm);
    var uX = sx(inp.epicenterKm);
    var closeLabels = Math.abs(stX - uX) < 85;
    var stAnchor = closeLabels ? (stX <= uX ? 'end' : 'start') : 'middle';
    var stLabelX = closeLabels ? (stX <= uX ? Math.max(x0, stX - 4) : Math.min(x1, stX + 4)) : stX;
    if (closeLabels && stX <= uX && stLabelX < x0 + 55) stAnchor = 'start';
    var uAnchor = closeLabels ? (uX >= stX ? 'start' : 'end') : 'middle';
    var uLabelX = closeLabels ? (uX >= stX ? Math.min(x1, uX + 4) : Math.max(x0, uX - 4)) : Math.min(510, Math.max(70, uX));
    if (closeLabels && uX >= stX && uLabelX > x1 - 55) uAnchor = 'end';

    parts.push('<line x1="' + fx + '" y1="' + fy.toFixed(1) + '" x2="' + stX.toFixed(1) + '" y2="' + surfY + '" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="4,3"/>');
    parts.push('<polygon points="' + stX.toFixed(1) + ',' + (surfY - 12) + ' ' + (stX - 6).toFixed(1) + ',' + surfY + ' ' + (stX + 6).toFixed(1) + ',' + surfY + '" fill="#38bdf8"/>');
    parts.push('<text x="' + stLabelX.toFixed(1) + '" y="' + (surfY - 16) + '" text-anchor="' + stAnchor + '" fill="#7dd3fc" font-size="10.5">台站 ' + inp.stationKm + 'km</text>');

    // User ray (S wave to user)
    var uCol = c.status === 'blind' ? '#ef4444' : (c.status === 'tight' ? '#f59e0b' : '#22c55e');
    parts.push('<line x1="' + fx + '" y1="' + fy.toFixed(1) + '" x2="' + uX.toFixed(1) + '" y2="' + surfY + '" stroke="' + uCol + '" stroke-width="2"/>');
    parts.push('<circle cx="' + uX.toFixed(1) + '" cy="' + surfY + '" r="6" fill="' + uCol + '" stroke="#fff" stroke-width="1.5"/>');
    parts.push('<text x="' + uLabelX.toFixed(1) + '" y="' + (surfY - 16) + '" text-anchor="' + uAnchor + '" fill="#fff" font-size="11" font-weight="700">你 ' + inp.epicenterKm + 'km</text>');

    // Focus marker
    parts.push('<circle cx="' + fx + '" cy="' + fy.toFixed(1) + '" r="6" fill="#f59e0b" stroke="#fff" stroke-width="1.5"/>');
    parts.push('<text x="' + (fx + 10) + '" y="' + (fy + 4).toFixed(1) + '" fill="#fde68a" font-size="11" font-family="monospace">震源 h=' + inp.depthKm + 'km</text>');
    parts.push('<text x="' + x0 + '" y="' + (surfY + 14) + '" fill="#94a3b8" font-size="10" font-family="monospace">0 km (震中)</text>');
    parts.push('<text x="' + x1 + '" y="' + (surfY + 14) + '" text-anchor="end" fill="#94a3b8" font-size="10" font-family="monospace">' + Math.round(maxD) + ' km</text>');

    els.waveSvg.innerHTML = parts.join('');
  }

  function renderError(errors) {
    lastResult = null;
    els.errorBanner.classList.add('show');
    els.errorList.innerHTML = errors.map(function (e) { return '<li>' + escHtml(e) + '</li>'; }).join('');
    els.spVerdict.className = 'sp-verdict danger';
    els.spVerdict.textContent = '参数无效，已暂停核算';
    els.spClock.textContent = '—';
    renderWaveSvg(null);
    els.tlAlert.textContent = '—'; els.tlAlertSub.textContent = '';
    els.tlP.textContent = '—'; els.tlPSub.textContent = '';
    els.tlS.textContent = '—'; els.tlSSub.textContent = '';
    els.kpiBlind.textContent = '—'; els.kpiBlindSub.textContent = '';
    els.kpiGap.textContent = '—'; els.kpiGapSub.textContent = '';
    els.kpiGoalDist.textContent = '—'; els.kpiGoalDistSub.textContent = '';
    els.kpiMaxLat.textContent = '—'; els.kpiMaxLatSub.textContent = '';
    els.sugList.innerHTML = '<div class="sug-item"><p>请修正输入参数后查看缩短盲区建议。</p></div>';
    els.distBody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--muted);">参数无效，对照表已清空</td></tr>';
    setExportsEnabled(false);
  }

  function renderResult(res) {
    lastResult = res;
    var inp = res.input;
    var c = res.current;
    els.errorBanner.classList.remove('show');
    els.errorList.innerHTML = '';
    setExportsEnabled(true);

    els.spVerdict.className = 'sp-verdict ' + c.tone;
    els.spVerdict.textContent = c.verdictTitle;
    els.spClock.textContent = c.inBlindZone ? ('盲区 −' + fmt(Math.abs(c.leadS), 1) + ' s') : ('+' + fmt(c.leadS, 1) + ' s');

    renderWaveSvg(res);

    els.tlAlert.textContent = fmt(c.tAlert, 2) + ' s';
    els.tlAlertSub.textContent = 'P 波到台站 ' + fmt(c.tStaP, 2) + 's + 解算推送 ' + fmt(inp.latencySec, 1) + 's';

    els.tlP.textContent = fmt(c.tP, 2) + ' s';
    els.tlPSub.textContent = '斜距 ' + fmt(c.hypoKm, 1) + ' km ÷ ' + inp.vpKmS + ' km/s' + (c.leadP >= 0 ? ('（预警比 P 早 ' + fmt(c.leadP, 1) + 's）') : '（P 先到）');

    els.tlS.textContent = fmt(c.tS, 2) + ' s';
    els.tlSSub.textContent = '斜距 ' + fmt(c.hypoKm, 1) + ' km ÷ ' + inp.vsKmS + ' km/s';

    els.kpiBlind.textContent = c.blindRadiusKm > 0 ? (fmt(c.blindRadiusKm, 1) + ' km') : '0 km (无盲区)';
    els.kpiBlindSub.textContent = c.inBlindZone ? ('你距盲区边缘还差 ' + fmt(-c.distOutsideBlindKm, 1) + ' km') : ('你已在盲区外 ' + fmt(c.distOutsideBlindKm, 1) + ' km');

    els.kpiGap.textContent = fmt(c.gapPS, 2) + ' s';
    els.kpiGapSub.textContent = '本地纵横波天然时差';

    els.kpiGoalDist.textContent = fmt(c.goalDistKm, 1) + ' km';
    els.kpiGoalDistSub.textContent = '达到 ' + inp.goalLeadSec + ' s 预警所需震中距';

    els.kpiMaxLat.textContent = c.maxLatNoBlind > 0 ? (fmt(c.maxLatNoBlind, 2) + ' s') : '无法出盲区';
    els.kpiMaxLatSub.textContent = c.maxLatNoBlind > 0 ? '总延迟低于此值即可离开盲区' : 'S 波已先于台站 P 波到达';

    // Suggestions
    if (!res.suggestions || res.suggestions.length === 0) {
      els.sugList.innerHTML = '<div class="sug-item"><h4>当前位置已满足目标预警秒数</h4><p>可在右侧尝试切换更近的震中距或缩短震源深度，观察盲区如何变化。</p></div>';
    } else {
      els.sugList.innerHTML = res.suggestions.map(function (s, idx) {
        return '<div class="sug-item"><h4>' + escHtml(s.title) + '</h4><p>' + escHtml(s.summary) + '</p>' +
          '<button type="button" class="btn primary" data-sug-idx="' + idx + '">试改参数</button></div>';
      }).join('');
    }

    // Distance table
    els.distBody.innerHTML = res.distTable.map(function (r) {
      var isCur = Math.abs(r.epicenterKm - inp.epicenterKm) < 0.5;
      var stText = r.status === 'blind' ? '盲区' : (r.status === 'tight' ? '偏短' : '达标');
      var leadTxt = r.leadS <= 0 ? ('−' + fmt(Math.abs(r.leadS), 1) + 's') : ('+' + fmt(r.leadS, 1) + 's');
      return '<tr class="click-row' + (isCur ? ' cur-row' : '') + '" data-dist="' + r.epicenterKm + '">' +
        '<td>' + r.epicenterKm + ' km</td>' +
        '<td>' + fmt(r.tP, 1) + ' s</td>' +
        '<td>' + fmt(r.tS, 1) + ' s</td>' +
        '<td>' + leadTxt + '</td>' +
        '<td><span class="pill ' + r.tone + '">' + stText + '</span></td>' +
        '</tr>';
    }).join('');
  }

  function recompute(persist) {
    var raw = readRawInputs();
    var res = Core.analyze(raw);
    if (!res.ok) { renderError(res.errors); return; }
    state = Core.cloneInput(res.input);
    if (persist !== false) saveLocal();
    renderResult(res);
  }

  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function csvSafe(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+@\t\r]/.test(s)) s = "'" + s;
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCsv() {
    if (!lastResult || !lastResult.ok) return;
    var lines = [['震中距(km)', '震源斜距(km)', 'P波到达(s)', 'S波到达(s)', 'P-S间隔(s)', 'S波前预警(s)', '状态'].map(csvSafe).join(',')];
    lastResult.distTable.forEach(function (r) {
      lines.push([r.epicenterKm, r.hypoKm.toFixed(2), r.tP.toFixed(2), r.tS.toFixed(2), r.gapPS.toFixed(2), r.leadS.toFixed(2), r.status].map(csvSafe).join(','));
    });
    triggerDownload(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }), 'quake-lead-time-tiers.csv');
    setStatus('已导出 CSV（10–200 km 震中距预警对照表）。');
  }

  function exportMd() {
    if (!lastResult || !lastResult.ok) return;
    var inp = lastResult.input;
    var c = lastResult.current;
    var md = [
      '# 震波到前看几秒 — 地震 P/S 波时差与预警盲区核算报告',
      '',
      '> 提示：默认参数为虚构工程示例，采用均匀半空间恒定波速近似，不接入真实台网，不替代官方地震预警终端。',
      '',
      '## 当前位置核算',
      '- 参数：震中距 ' + inp.epicenterKm + ' km · 震源深度 ' + inp.depthKm + ' km · 最近台站 ' + inp.stationKm + ' km · 总延迟 ' + inp.latencySec + ' s · Vp=' + inp.vpKmS + ' / Vs=' + inp.vsKmS + ' km/s',
      '- 预警落地时刻：' + fmt(c.tAlert, 2) + ' s（P波到台 ' + fmt(c.tStaP, 2) + ' s + 延迟 ' + inp.latencySec + ' s）',
      '- 本地震波到达：P 波 ' + fmt(c.tP, 2) + ' s · S 波 ' + fmt(c.tS, 2) + ' s（P–S 间隔 ' + fmt(c.gapPS, 2) + ' s）',
      '- **结论**：' + c.verdictTitle,
      '- 盲区半径：' + fmt(c.blindRadiusKm, 1) + ' km · 达到 ' + inp.goalLeadSec + ' s 预警需在 ' + fmt(c.goalDistKm, 1) + ' km 以外',
      '',
      '## 10–200 km 震中距对照',
      '| 震中距 | P 波到达 | S 波到达 | S 波前预警 | 状态 |',
      '|---|---|---|---|---|'
    ];
    lastResult.distTable.forEach(function (r) {
      md.push('| ' + r.epicenterKm + ' km | ' + fmt(r.tP, 1) + ' s | ' + fmt(r.tS, 1) + ' s | ' + fmt(r.leadS, 1) + ' s | ' + r.status + ' |');
    });
    triggerDownload(new Blob([md.join('\n')], { type: 'text/markdown;charset=utf-8' }), 'quake-lead-time-report.md');
    setStatus('已导出 Markdown 核算报告。');
  }

  function exportJson() {
    if (!lastResult || !lastResult.ok) return;
    var c = lastResult.current;
    var payload = {
      app: 'quake-lead-time',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      input: lastResult.input,
      summary: {
        tAlert: Number(c.tAlert.toFixed(3)),
        tP: Number(c.tP.toFixed(3)),
        tS: Number(c.tS.toFixed(3)),
        leadS: Number(c.leadS.toFixed(3)),
        blindRadiusKm: Number(c.blindRadiusKm.toFixed(2)),
        goalDistKm: Number(c.goalDistKm.toFixed(2)),
        status: c.status
      }
    };
    triggerDownload(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }), 'quake-lead-time-backup.json');
    setStatus('已导出 JSON 备份。');
  }

  function wrapText(ctx, text, maxW) {
    var lines = [], cur = '';
    for (var i = 0; i < text.length; i++) {
      var t = cur + text[i];
      if (ctx.measureText(t).width > maxW && cur.length > 0) { lines.push(cur); cur = text[i]; } else { cur = t; }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function exportPng() {
    if (!lastResult || !lastResult.ok) return;
    var inp = lastResult.input;
    var c = lastResult.current;
    var W = 1080, H = 1350;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f3f5f8';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#1c2836';
    ctx.fillRect(0, 0, W, 224);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 24px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('地震 P/S 波时差 · 预警盲区与可用避险秒数核算卡', 64, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('震波到前看几秒', 64, 144);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '22px monospace';
    ctx.fillText('震中距 ' + inp.epicenterKm + 'km | 深度 ' + inp.depthKm + 'km | 台站 ' + inp.stationKm + 'km | 延迟 ' + inp.latencySec + 's', 64, 192);

    var vBg = c.tone === 'danger' ? '#fee2e2' : (c.tone === 'warn' ? '#fef3c7' : '#dcfce7');
    var vInk = c.tone === 'danger' ? '#b91c1c' : (c.tone === 'warn' ? '#b45309' : '#15803d');
    ctx.fillStyle = vBg;
    ctx.fillRect(64, 254, W - 128, 92);
    ctx.fillStyle = vInk;
    ctx.font = 'bold 27px -apple-system, "PingFang SC", sans-serif';
    wrapText(ctx, c.verdictTitle, W - 176).slice(0, 2).forEach(function (ln, idx) {
      ctx.fillText(ln, 88, 294 + idx * 34);
    });

    var kpis = [
      { l: '预警落地时刻 (发报完成)', v: fmt(c.tAlert, 2) + ' s', s: 'P 波到台 ' + fmt(c.tStaP, 2) + 's + 延迟 ' + inp.latencySec + 's' },
      { l: 'S 波到达你的位置', v: fmt(c.tS, 2) + ' s', s: 'P 波到达 ' + fmt(c.tP, 2) + 's · 间隔 ' + fmt(c.gapPS, 2) + 's' },
      { l: '预警盲区半径 (震中距)', v: fmt(c.blindRadiusKm, 1) + ' km', s: c.inBlindZone ? '当前位置处于盲区内' : '当前已在盲区外' },
      { l: '满足 ' + inp.goalLeadSec + ' s 预警最小距离', v: fmt(c.goalDistKm, 1) + ' km', s: '出盲区最大允许延迟 ' + fmt(c.maxLatNoBlind, 1) + 's' }
    ];
    for (var i = 0; i < 4; i++) {
      var bx = 64 + (i % 2) * 488;
      var by = 374 + Math.floor(i / 2) * 146;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, by, 464, 126);
      ctx.strokeStyle = '#cfd8e3';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, 464, 126);
      ctx.fillStyle = '#526173';
      ctx.font = '21px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(kpis[i].l, bx + 22, by + 36);
      ctx.fillStyle = '#141c24';
      ctx.font = 'bold 36px monospace';
      ctx.fillText(kpis[i].v, bx + 22, by + 84);
      ctx.fillStyle = '#64748b';
      ctx.font = '18px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(kpis[i].s, bx + 22, by + 112);
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(64, 686, W - 128, 520);
    ctx.strokeStyle = '#cfd8e3';
    ctx.strokeRect(64, 686, W - 128, 520);
    ctx.fillStyle = '#141c24';
    ctx.font = 'bold 24px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('10–200 km 不同震中距下的预警秒数对照', 90, 730);

    lastResult.distTable.forEach(function (r, idx) {
      var ry = 782 + idx * 60;
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 21px monospace';
      ctx.fillText(r.epicenterKm + ' km', 90, ry);
      ctx.fillStyle = '#141c24';
      ctx.font = '20px monospace';
      ctx.fillText('P ' + fmt(r.tP, 1) + 's   |   S ' + fmt(r.tS, 1) + 's   |   预警 ' + (r.leadS <= 0 ? ('-' + fmt(Math.abs(r.leadS), 1) + 's') : ('+' + fmt(r.leadS, 1) + 's')), 230, ry);
      var st = r.status === 'blind' ? '盲区' : (r.status === 'tight' ? '偏短' : '达标');
      ctx.fillStyle = r.tone === 'safe' ? '#15803d' : (r.tone === 'warn' ? '#b45309' : '#b91c1c');
      ctx.textAlign = 'right';
      ctx.fillText(st, W - 90, ry);
      ctx.textAlign = 'left';
    });

    ctx.fillStyle = '#526173';
    ctx.font = '19px -apple-system, "PingFang SC", sans-serif';
    var foot = '声明：默认数值为虚构工程示例，采用均匀半空间恒定波速近似；不接入真实台网，不替代官方地震预警终端。';
    wrapText(ctx, foot, W - 128).slice(0, 2).forEach(function (ln, li) {
      ctx.fillText(ln, 64, 1252 + li * 28);
    });

    canvas.toBlob(function (blob) {
      if (!blob) return;
      triggerDownload(blob, 'quake-lead-time-card.png');
      setStatus('已导出 1080×1350 预警时序卡 PNG。');
    }, 'image/png');
  }

  Core.PRESETS.forEach(function (p) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.textContent = p.label;
    btn.title = p.note;
    btn.addEventListener('click', function () {
      lastUndoSnapshot = null;
      els.undoBar.classList.remove('show');
      state = Core.cloneInput(p.input);
      syncInputs();
      recompute(true);
      setStatus('已切换场景：' + p.label);
    });
    els.presetBar.appendChild(btn);
  });

  [els.inpDist, els.inpDepth, els.inpSta, els.inpLat, els.inpVp, els.inpVs, els.inpGoal].forEach(function (el) {
    el.addEventListener('input', function () { recompute(true); });
    el.addEventListener('change', function () { recompute(true); });
  });

  els.sugList.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button[data-sug-idx]');
    if (!btn || !lastResult || !lastResult.ok) return;
    var sug = lastResult.suggestions[Number(btn.getAttribute('data-sug-idx'))];
    if (!sug || !sug.patch) return;
    lastUndoSnapshot = Core.cloneInput(state);
    lastUndoLabel = sug.title;
    Object.keys(sug.patch).forEach(function (k) { state[k] = sug.patch[k]; });
    syncInputs();
    recompute(true);
    els.undoText.textContent = '已试改：' + lastUndoLabel;
    els.undoBar.classList.add('show');
    setStatus('已试改参数并重算。');
  });

  els.btnUndo.addEventListener('click', function () {
    if (!lastUndoSnapshot) return;
    state = Core.cloneInput(lastUndoSnapshot);
    lastUndoSnapshot = null;
    els.undoBar.classList.remove('show');
    syncInputs();
    recompute(true);
    setStatus('已撤销上次试改，恢复原参数。');
  });

  els.distBody.addEventListener('click', function (ev) {
    var tr = ev.target.closest('tr[data-dist]');
    if (!tr) return;
    els.inpDist.value = tr.getAttribute('data-dist');
    recompute(true);
    setStatus('已切至震中距 ' + tr.getAttribute('data-dist') + ' km。');
  });

  els.btnReset.addEventListener('click', function () {
    lastUndoSnapshot = null;
    els.undoBar.classList.remove('show');
    state = Core.cloneInput(Core.DEFAULT_INPUT);
    syncInputs();
    recompute(true);
    setStatus('已恢复默认虚构工程示例。');
  });

  els.btnImportJson.addEventListener('click', function () {
    els.fileImport.value = '';
    els.fileImport.click();
  });

  els.fileImport.addEventListener('change', function () {
    var f = els.fileImport.files && els.fileImport.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ''));
        var cand = parsed && parsed.input ? parsed.input : parsed;
        var chk = Core.validateInput(cand);
        if (!chk.ok) {
          setStatus('导入失败：JSON 参数无效（' + chk.errors[0] + '），已保留当前输入。');
          return;
        }
        state = Core.cloneInput(chk.input);
        lastUndoSnapshot = null;
        els.undoBar.classList.remove('show');
        syncInputs();
        recompute(true);
        setStatus('已导入 JSON 备份并重算。');
      } catch (e) {
        setStatus('导入失败：文件不是合法的 JSON 格式，已保留当前输入。');
      }
    };
    reader.readAsText(f, 'utf-8');
  });

  els.btnCsv.addEventListener('click', exportCsv);
  els.btnMd.addEventListener('click', exportMd);
  els.btnJson.addEventListener('click', exportJson);
  els.btnPng.addEventListener('click', exportPng);

  var restored = loadLocal();
  syncInputs();
  recompute(false);
  setStatus(restored ? '已从本机浏览器恢复上次保存的震波预警配置。' : '当前加载默认虚构工程示例（25 km 震中距 · 落入 31.4 km 盲区）。');
})();
