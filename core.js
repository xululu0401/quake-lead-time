(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AppCore = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_INPUT = {
    epicenterKm: 25,
    depthKm: 12,
    stationKm: 18,
    latencySec: 6.0,
    vpKmS: 6.0,
    vsKmS: 3.5,
    goalLeadSec: 10
  };

  var PRESETS = [
    {
      id: 'default_blind',
      label: '默认虚构示例（25km 震中距 · 落入 31.4km 盲区）',
      note: '虚构工程示例：震源深 12 km、最近台站 18 km、系统延迟 6 s，25 km 处 S 波比预警早到 1.7 s',
      input: JSON.parse(JSON.stringify(DEFAULT_INPUT))
    },
    {
      id: 'mid_city_65',
      label: '中距城市示例（65km 震中距 · 提前 9.3s 预警）',
      note: '虚构工程示例：同一浅源参数下，65 km 处横波到达前约有 9.3 秒提前量',
      input: {
        epicenterKm: 65, depthKm: 12, stationKm: 18, latencySec: 6.0,
        vpKmS: 6.0, vsKmS: 3.5, goalLeadSec: 10
      }
    },
    {
      id: 'dense_net',
      label: '密集台网低延迟示例（台站 6km · 延迟 3s）',
      note: '虚构工程示例：台站加密且解算推送压到 3 s，盲区从 31.4 km 缩至 14.3 km',
      input: {
        epicenterKm: 25, depthKm: 12, stationKm: 6, latencySec: 3.0,
        vpKmS: 6.0, vsKmS: 3.5, goalLeadSec: 10
      }
    },
    {
      id: 'deep_focus',
      label: '中深源对照示例（震源深 60km · 垂直斜距拉长）',
      note: '虚构工程示例：震源较深时，即便在震中正上方（0 km）S 波也需 17.1 s 才到地表，往往无盲区',
      input: {
        epicenterKm: 15, depthKm: 60, stationKm: 20, latencySec: 6.0,
        vpKmS: 6.0, vsKmS: 3.5, goalLeadSec: 10
      }
    }
  ];

  function cloneInput(inp) {
    return {
      epicenterKm: inp.epicenterKm,
      depthKm: inp.depthKm,
      stationKm: inp.stationKm,
      latencySec: inp.latencySec,
      vpKmS: inp.vpKmS,
      vsKmS: inp.vsKmS,
      goalLeadSec: inp.goalLeadSec
    };
  }

  function isNum(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function validateInput(raw) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, errors: ['输入对象为空或格式不正确'] };
    }
    var errors = [];
    var epicenterKm = Number(raw.epicenterKm);
    if (!isNum(epicenterKm) || epicenterKm < 0 || epicenterKm > 500) {
      errors.push('震中距须在 0 到 500 km 之间');
    }
    var depthKm = Number(raw.depthKm);
    if (!isNum(depthKm) || depthKm < 1 || depthKm > 100) {
      errors.push('震源深度须在 1 到 100 km 之间');
    }
    var stationKm = Number(raw.stationKm);
    if (!isNum(stationKm) || stationKm < 0 || stationKm > 150) {
      errors.push('最近台站距震中须在 0 到 150 km 之间');
    }
    var latencySec = Number(raw.latencySec);
    if (!isNum(latencySec) || latencySec < 0.5 || latencySec > 30) {
      errors.push('解算与推送总延迟须在 0.5 到 30 秒之间');
    }
    var vpKmS = Number(raw.vpKmS);
    if (!isNum(vpKmS) || vpKmS < 4.0 || vpKmS > 9.0) {
      errors.push('P 波（纵波）速度须在 4.0 到 9.0 km/s 之间');
    }
    var vsKmS = Number(raw.vsKmS);
    if (!isNum(vsKmS) || vsKmS < 2.0 || vsKmS > 5.5) {
      errors.push('S 波（横波）速度须在 2.0 到 5.5 km/s 之间');
    }
    if (isNum(vpKmS) && isNum(vsKmS) && vpKmS <= vsKmS + 0.1) {
      errors.push('P 波速度必须严格高于 S 波速度（至少高 0.1 km/s）');
    }
    var goalLeadSec = Number(raw.goalLeadSec);
    if (!isNum(goalLeadSec) || goalLeadSec < 1 || goalLeadSec > 60) {
      errors.push('目标提前预警秒数须在 1 到 60 秒之间');
    }

    if (errors.length > 0) {
      return { ok: false, errors: errors };
    }
    return {
      ok: true,
      errors: [],
      input: {
        epicenterKm: epicenterKm,
        depthKm: depthKm,
        stationKm: stationKm,
        latencySec: latencySec,
        vpKmS: vpKmS,
        vsKmS: vsKmS,
        goalLeadSec: goalLeadSec
      }
    };
  }

  function evaluatePoint(inp, overrides) {
    var d = (overrides && overrides.epicenterKm != null) ? overrides.epicenterKm : inp.epicenterKm;
    var h = (overrides && overrides.depthKm != null) ? overrides.depthKm : inp.depthKm;
    var dSta = (overrides && overrides.stationKm != null) ? overrides.stationKm : inp.stationKm;
    var lat = (overrides && overrides.latencySec != null) ? overrides.latencySec : inp.latencySec;
    var vp = inp.vpKmS;
    var vs = inp.vsKmS;
    var goal = inp.goalLeadSec;

    var hypoKm = Math.sqrt(d * d + h * h);
    var staHypoKm = Math.sqrt(dSta * dSta + h * h);
    var tStaP = staHypoKm / vp;
    var tAlert = tStaP + lat;

    var tP = hypoKm / vp;
    var tS = hypoKm / vs;
    var gapPS = tS - tP;

    var leadS = tS - tAlert; // positive => warning arrives before S-wave
    var leadP = tP - tAlert;

    // Blind zone radius (epicentral distance where tS == tAlert)
    var blindHypoKm = vs * tAlert;
    var blindRadiusKm = blindHypoKm > h ? Math.sqrt(blindHypoKm * blindHypoKm - h * h) : 0;
    var inBlindZone = leadS <= 1e-9;

    // Distance needed to achieve goalLeadSec
    var goalHypoKm = vs * (tAlert + goal);
    var goalDistKm = goalHypoKm > h ? Math.sqrt(goalHypoKm * goalHypoKm - h * h) : 0;

    // Max latency to avoid blind zone at current distance d
    var maxLatNoBlind = tS - tStaP;
    // Max latency to achieve goalLeadSec at current distance d
    var maxLatForGoal = tS - tStaP - goal;

    var status;
    var tone;
    var verdictTitle;
    if (inBlindZone) {
      status = 'blind';
      tone = 'danger';
      verdictTitle = '处于预警盲区：S 波比预警早到 ' + Math.abs(leadS).toFixed(1) + ' 秒（盲区半径 ' + blindRadiusKm.toFixed(1) + ' km）';
    } else if (leadS < goal - 1e-9) {
      status = 'tight';
      tone = 'warn';
      verdictTitle = 'S 波前可提前 ' + leadS.toFixed(1) + ' 秒收到预警（低于目标 ' + goal + ' 秒，差 ' + (goal - leadS).toFixed(1) + ' 秒）';
    } else {
      status = 'enough';
      tone = 'safe';
      verdictTitle = 'S 波前可提前 ' + leadS.toFixed(1) + ' 秒收到预警（达到 ' + goal + ' 秒目标，余 ' + (leadS - goal).toFixed(1) + ' 秒）';
    }

    return {
      epicenterKm: d,
      depthKm: h,
      stationKm: dSta,
      latencySec: lat,
      hypoKm: hypoKm,
      staHypoKm: staHypoKm,
      tStaP: tStaP,
      tAlert: tAlert,
      tP: tP,
      tS: tS,
      gapPS: gapPS,
      leadS: leadS,
      leadP: leadP,
      blindHypoKm: blindHypoKm,
      blindRadiusKm: blindRadiusKm,
      inBlindZone: inBlindZone,
      distOutsideBlindKm: d - blindRadiusKm,
      goalDistKm: goalDistKm,
      maxLatNoBlind: maxLatNoBlind,
      maxLatForGoal: maxLatForGoal,
      status: status,
      tone: tone,
      verdictTitle: verdictTitle
    };
  }

  function buildSuggestions(inp, cur) {
    var list = [];
    // 1. Cut latency to 3.0 s if currently > 3.2 s and status is blind or tight
    if (cur.status !== 'enough' && inp.latencySec > 3.2) {
      var afterLat = evaluatePoint(inp, { latencySec: 3.0 });
      list.push({
        id: 'cut_latency_3s',
        title: '把解算与推送延迟压到 3.0 秒（盲区缩至 ' + afterLat.blindRadiusKm.toFixed(1) + ' km）',
        summary: '压缩 ' + (inp.latencySec - 3.0).toFixed(1) + ' 秒链路延迟后，当前 ' + inp.epicenterKm + ' km 处' +
          (afterLat.inBlindZone ? ('仍落盲区（差 ' + Math.abs(afterLat.leadS).toFixed(1) + ' 秒）') : ('转为提前 ' + afterLat.leadS.toFixed(1) + ' 秒预警')) + '。',
        patch: { latencySec: 3.0 }
      });
    }
    // 2. Densify station spacing to 5 km + 3 s latency if currently > 8 km
    if (cur.status !== 'enough' && (inp.stationKm > 8 || inp.latencySec > 3.2)) {
      var denseSta = Math.min(inp.stationKm, 5);
      var denseLat = Math.min(inp.latencySec, 3.0);
      var afterDense = evaluatePoint(inp, { stationKm: denseSta, latencySec: denseLat });
      if (denseSta !== inp.stationKm || denseLat !== inp.latencySec) {
        list.push({
          id: 'dense_net_5km',
          title: '台站加密到 ' + denseSta + ' km + 延迟 ' + denseLat.toFixed(1) + ' 秒（盲区缩至 ' + afterDense.blindRadiusKm.toFixed(1) + ' km）',
          summary: '更近的台站让首波提前 ' + (cur.tStaP - afterDense.tStaP).toFixed(1) + ' 秒触发；当前位置' +
            (afterDense.inBlindZone ? ('差 ' + Math.abs(afterDense.leadS).toFixed(1) + ' 秒出盲区') : ('可提前 ' + afterDense.leadS.toFixed(1) + ' 秒预警')) + '。',
          patch: { stationKm: denseSta, latencySec: denseLat }
        });
      }
    }
    // 3. Jump to goalDistKm to see where goalLeadSec is achieved
    if (cur.status !== 'enough' && cur.goalDistKm <= 500) {
      var targetD = Math.ceil(cur.goalDistKm);
      if (targetD > inp.epicenterKm) {
        var afterDist = evaluatePoint(inp, { epicenterKm: targetD });
        list.push({
          id: 'jump_goal_dist',
          title: '查看刚满 ' + inp.goalLeadSec + ' 秒预警的距离：震中距 ' + targetD + ' km',
          summary: '在现有台站与延迟不变时，震中距达到 ' + targetD + ' km 后 S 波前可提前 ' + afterDist.leadS.toFixed(1) + ' 秒收到预警。',
          patch: { epicenterKm: targetD }
        });
      }
    }
    return list;
  }

  function analyze(rawInput) {
    var val = validateInput(rawInput);
    if (!val.ok) {
      return { ok: false, errors: val.errors };
    }
    var inp = val.input;
    var cur = evaluatePoint(inp);

    var dists = [10, 25, 40, 60, 100, 150, 200];
    var distTable = dists.map(function (d) {
      var r = evaluatePoint(inp, { epicenterKm: d });
      return {
        epicenterKm: d,
        hypoKm: r.hypoKm,
        tP: r.tP,
        tS: r.tS,
        gapPS: r.gapPS,
        leadS: r.leadS,
        status: r.status,
        tone: r.tone
      };
    });

    var suggestions = buildSuggestions(inp, cur);

    return {
      ok: true,
      input: inp,
      current: cur,
      distTable: distTable,
      suggestions: suggestions
    };
  }

  return {
    DEFAULT_INPUT: DEFAULT_INPUT,
    PRESETS: PRESETS,
    cloneInput: cloneInput,
    validateInput: validateInput,
    evaluatePoint: evaluatePoint,
    analyze: analyze
  };
}));
