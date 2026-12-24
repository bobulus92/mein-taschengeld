/* Mein Taschengeld – reine Rechenlogik (Webversion).
 * Portierung der Android-Logic.java (V1.2). Alle Beträge in ganzen Cent.
 * Datenformat identisch zur Android-Sicherung Format 2 (liest auch Format 1),
 * damit Sicherungen zwischen Handy-App und Webversion austauschbar sind.
 * Läuft im Browser (window.TGLogic) und in Node (module.exports) für Tests. */
(function (global) {
  'use strict';

  var IN = 'in', OUT = 'out', SAVE = 'save', UNSAVE = 'unsave';
  var START = 'start', START_SAVE = 'startSave', CORR = 'corr', CORR_SAVE = 'corrSave';
  var TYPES = [IN, OUT, SAVE, UNSAVE, START, START_SAVE, CORR, CORR_SAVE];
  var MAX_CENTS = 100000000;

  function uuid() {
    if (global.crypto && global.crypto.randomUUID) return global.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  function newProfile() {
    return {
      id: uuid(), name: '', ageGroup: 0, allowanceCents: 0, rhythm: 'week',
      payday: 1, createdDay: 0, allowanceStartDay: 0, dismissedDays: [],
      goalName: '', goalCents: 0, archivedGoals: [], txs: [], nextId: 1
    };
  }
  function copyProfile(p) { return JSON.parse(JSON.stringify(p)); }
  function addTx(p, type, category, cents, epochDay, note) {
    var t = { id: p.nextId++, type: type, category: category, cents: cents, day: epochDay, note: note || '' };
    p.txs.push(t);
    return t;
  }
  function deleteTx(p, id) {
    for (var i = 0; i < p.txs.length; i++)
      if (p.txs[i].id === id) { p.txs.splice(i, 1); return true; }
    return false;
  }
  function currentProfile(d) {
    if (!d.profiles.length) return null;
    if (d.active < 0 || d.active >= d.profiles.length) d.active = 0;
    return d.profiles[d.active];
  }

  // ---- Kategorien je Altersgruppe ----
  function expenseCategories(ageGroup) {
    var c = ['Süßigkeiten & Snacks', ageGroup === 0 ? 'Spiele & Spielzeug' : 'Spiele & Apps'];
    if (ageGroup >= 1) c.push('Essen unterwegs');
    c.push('Kleidung');
    if (ageGroup >= 1) c.push('Handy');
    c.push('Geschenke für andere', 'Freizeit');
    if (ageGroup >= 1) c.push('Ausgehen mit Freunden');
    if (ageGroup >= 2) c.push('Mobilität');
    c.push('Schule', 'Sonstiges');
    return c;
  }
  function incomeCategories(ageGroup) {
    return ['Taschengeld', 'Geschenk', ageGroup === 0 ? 'Helfen' : 'Job & Helfen', 'Verkauft', 'Sonstiges'];
  }

  // ---- Bestand ----
  function availableCents(p) {
    var sum = 0;
    p.txs.forEach(function (t) {
      if (t.type === IN || t.type === START || t.type === UNSAVE) sum += t.cents;
      else if (t.type === OUT || t.type === SAVE) sum -= t.cents;
      else if (t.type === CORR) sum += t.cents;
    });
    return sum;
  }
  function savedCents(p) {
    var sum = 0;
    p.txs.forEach(function (t) {
      if (t.type === SAVE || t.type === START_SAVE) sum += t.cents;
      else if (t.type === UNSAVE) sum -= t.cents;
      else if (t.type === CORR_SAVE) sum += t.cents;
    });
    return sum;
  }
  function goalFraction(p) {
    if (p.goalCents <= 0) return 0;
    return Math.max(0, Math.min(1, savedCents(p) / p.goalCents));
  }
  function wouldGoNegative(p, type, cents) {
    var delta = 0;
    if (type === OUT || type === SAVE) delta = -cents;
    else if (type === IN || type === UNSAVE || type === START || type === CORR) delta = cents;
    return availableCents(p) + delta < 0;
  }

  // ---- Geld nachzählen ----
  function applyCashCount(p, countedWallet, countedSaved, epochDay) {
    var diffWallet = 0, diffSaved = 0;
    if (countedWallet !== null && countedWallet !== undefined) {
      diffWallet = countedWallet - availableCents(p);
      if (diffWallet !== 0) addTx(p, CORR, 'Korrektur Geldbeutel', diffWallet, epochDay, 'Nachgezählt');
    }
    if (countedSaved !== null && countedSaved !== undefined) {
      diffSaved = countedSaved - savedCents(p);
      if (diffSaved !== 0) addTx(p, CORR_SAVE, 'Korrektur Sparschwein', diffSaved, epochDay, 'Nachgezählt');
    }
    return [diffWallet, diffSaved];
  }

  // ---- Wunsch gekauft ----
  function archiveGoal(p, epochDay) {
    if (p.goalCents > 0 || (p.goalName && p.goalName.trim())) {
      var name = p.goalName && p.goalName.trim() ? p.goalName.trim() : 'Sparziel';
      p.archivedGoals.push(name + ' · ' + fmt(p.goalCents) + ' · ' + fmtDateDe(epochDay));
    }
    p.goalName = ''; p.goalCents = 0;
  }
  function buyWish(p, priceCents, category, epochDay, note) {
    var fromSaved = Math.min(Math.max(0, savedCents(p)), priceCents);
    var wish = (p.goalName || '').trim();
    if (fromSaved > 0)
      addTx(p, UNSAVE, 'Sparziel', fromSaved, epochDay, wish ? 'Wunsch gekauft: ' + wish : 'Wunsch gekauft');
    addTx(p, OUT, category, priceCents, epochDay,
      note && note.trim() ? note.trim() : (wish || 'Wunsch gekauft'));
    archiveGoal(p, epochDay);
    return fromSaved;
  }

  // ---- Datum: EpochDay wie Java LocalDate.toEpochDay() ----
  function epochDayOf(date) { // lokale Mitternacht
    return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  }
  function todayEpochDay() { return epochDayOf(new Date()); }
  function dateOfEpochDay(day) { // UTC-Datum, nur für Kalender-Rechnung
    return new Date(day * 86400000);
  }
  function ymd(day) {
    var d = dateOfEpochDay(day);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
  }
  function epochDayYmd(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
  function dowMon1(day) { // Mo=1 .. So=7
    var js = dateOfEpochDay(day).getUTCDay(); // So=0
    return js === 0 ? 7 : js;
  }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function mondayOf(day) { return day - (dowMon1(day) - 1); }

  // ---- Perioden ----
  function periodRange(kind, refDay, offset) {
    if (kind === 'month') {
      var a = ymd(refDay);
      var total = a.y * 12 + (a.m - 1) + offset;
      var y = Math.floor(total / 12), m = total % 12 + 1;
      var start = epochDayYmd(y, m, 1);
      var t2 = total + 1;
      return [start, epochDayYmd(Math.floor(t2 / 12), t2 % 12 + 1, 1)];
    }
    var mon = mondayOf(refDay) + offset * 7;
    return [mon, mon + 7];
  }
  function fairRange(kind, todayDay, offset) {
    if (kind === 'month') {
      var a = ymd(todayDay);
      var total = a.y * 12 + (a.m - 1) + offset;
      var y = Math.floor(total / 12), m = total % 12 + 1;
      var start = epochDayYmd(y, m, 1);
      var days = Math.min(a.d, daysInMonth(y, m));
      return [start, start + days];
    }
    var mon = mondayOf(todayDay) + offset * 7;
    return [mon, mon + dowMon1(todayDay)];
  }
  function sumInRange(p, type, fromDay, toDayExcl) {
    var sum = 0;
    p.txs.forEach(function (t) {
      if (t.type === type && t.day >= fromDay && t.day < toDayExcl) sum += t.cents;
    });
    return sum;
  }
  function categorySums(p, fromDay, toDayExcl) {
    var m = {};
    p.txs.forEach(function (t) {
      if (t.type !== OUT || t.day < fromDay || t.day >= toDayExcl) return;
      m[t.category] = (m[t.category] || 0) + t.cents;
    });
    return Object.keys(m).map(function (k) { return [k, m[k]]; })
      .sort(function (a, b) { return b[1] - a[1]; });
  }
  function percent(part, total) {
    if (total <= 0) return 0;
    return Math.round(part * 100 / total);
  }

  // ---- Taschengeld-Zahltag / offene Zahlungen ----
  function lastAllowanceDay(p) {
    var last = -1;
    p.txs.forEach(function (t) {
      if (t.type === IN && t.category === 'Taschengeld') last = Math.max(last, t.day);
    });
    return last;
  }
  function dueOnOrAfter(p, fromDay) {
    if (p.rhythm === 'month') {
      var day = Math.max(1, Math.min(31, p.payday));
      var a = ymd(fromDay);
      var cand = epochDayYmd(a.y, a.m, Math.min(day, daysInMonth(a.y, a.m)));
      if (cand < fromDay) {
        var total = a.y * 12 + a.m; // nächster Monat (m ist 1-basiert)
        var y = Math.floor(total / 12), m = total % 12 + 1;
        cand = epochDayYmd(y, m, Math.min(day, daysInMonth(y, m)));
      }
      return cand;
    }
    var dow = Math.max(1, Math.min(7, p.payday));
    return fromDay + ((dow - dowMon1(fromDay) + 7) % 7);
  }
  function openAllowanceDues(p, todayDay) {
    var open = [];
    if (p.allowanceCents <= 0) return open;
    var anchor = p.allowanceStartDay;
    if (anchor <= 0) {
      var last = lastAllowanceDay(p);
      if (last > 0) anchor = last;
      else if (p.txs.length) {
        anchor = Infinity;
        p.txs.forEach(function (t) { anchor = Math.min(anchor, t.day); });
      } else { open.push(todayDay); return open; }
    }
    var due = dueOnOrAfter(p, anchor);
    for (var i = 0; i < 520 && due <= todayDay; i++) {
      var next = dueOnOrAfter(p, due + 1);
      var settled = p.dismissedDays.indexOf(due) >= 0;
      if (!settled) {
        for (var j = 0; j < p.txs.length; j++) {
          var t = p.txs[j];
          if (t.type === IN && t.category === 'Taschengeld' && t.day >= due && t.day < next) {
            settled = true; break;
          }
        }
      }
      if (!settled) open.push(due);
      due = next;
    }
    return open;
  }
  function receiveAllowance(p, todayDay) {
    addTx(p, IN, 'Taschengeld', p.allowanceCents, todayDay, '');
  }
  function dismissOldestDue(p, todayDay) {
    var open = openAllowanceDues(p, todayDay);
    if (!open.length) return false;
    p.dismissedDays.push(open[0]);
    return true;
  }
  function backupDue(d, todayDay) {
    if (!d.lastBackupDay || d.lastBackupDay <= 0) return false;
    var anyTx = d.profiles.some(function (p) { return p.txs.length > 0; });
    return anyTx && todayDay - d.lastBackupDay >= 30;
  }

  // ---- Meilensteine ----
  function badges(p) {
    var b = [];
    if (p.txs.length) b.push('Erste Buchung');
    var saved = false, weeks = {};
    p.txs.forEach(function (t) {
      if (t.type === SAVE || t.type === START_SAVE) saved = true;
      weeks[mondayOf(t.day)] = true;
    });
    if (saved) b.push('Erstes Sparen');
    if (p.txs.length >= 10) b.push('10 Buchungen');
    if (p.txs.length >= 50) b.push('50 Buchungen');
    if (Object.keys(weeks).length >= 4) b.push('4 Wochen dabei');
    if (p.archivedGoals.length || (p.goalCents > 0 && savedCents(p) >= p.goalCents))
      b.push('Sparziel erreicht');
    return b;
  }

  // ---- Beträge und Daten ----
  function parseCents(s) {
    if (s === null || s === undefined) return -1;
    s = String(s).trim().replace(/€/g, '').trim().replace(/\s/g, '');
    if (!s) return -1;
    s = s.replace(/\./g, ',');
    var comma = s.indexOf(',');
    if (comma < 0) {
      if (!/^\d+$/.test(s)) return -1;
      return parseInt(s, 10) * 100;
    }
    var a = s.slice(0, comma), b = s.slice(comma + 1);
    if (b.length > 2) return -1;
    if (a === '') a = '0';
    if (!/^\d+$/.test(a) || (b !== '' && !/^\d+$/.test(b))) return -1;
    while (b.length < 2) b += '0';
    return parseInt(a, 10) * 100 + (b === '' ? 0 : parseInt(b, 10));
  }
  function fmt(cents) {
    var abs = Math.abs(cents);
    var euros = String(Math.floor(abs / 100));
    var out = '';
    for (var i = 0; i < euros.length; i++) {
      if (i > 0 && (euros.length - i) % 3 === 0) out += '.';
      out += euros[i];
    }
    var c = abs % 100;
    return (cents < 0 ? '−' : '') + out + ',' + (c < 10 ? '0' : '') + c + ' €';
  }
  function parseDateDe(s, todayDay) {
    if (!s) return -1;
    var parts = String(s).trim().split('.');
    var today = ymd(todayDay);
    var day = parseInt(parts[0], 10);
    var month = parts.length > 1 && parts[1].trim() !== '' ? parseInt(parts[1], 10) : today.m;
    var year = parts.length > 2 && parts[2].trim() !== '' ? parseInt(parts[2], 10) : today.y;
    if (isNaN(day) || isNaN(month) || isNaN(year)) return -1;
    if (year < 100) year += 2000;
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return -1;
    return epochDayYmd(year, month, day);
  }
  function fmtDateDe(day) {
    var a = ymd(day);
    return a.d + '.' + a.m + '.' + a.y;
  }

  // ---- Sicherung Format 2 (identisch zur Android-App) ----
  function exportJson(d, onlyProfile, exportedDay) {
    if (onlyProfile === undefined) onlyProfile = -1;
    if (exportedDay === undefined) exportedDay = todayEpochDay();
    var profiles = [];
    d.profiles.forEach(function (p, i) {
      if (onlyProfile >= 0 && i !== onlyProfile) return;
      profiles.push({
        id: p.id, name: p.name, ageGroup: p.ageGroup,
        allowanceCents: p.allowanceCents, rhythm: p.rhythm, payday: p.payday,
        createdDay: p.createdDay, allowanceStartDay: p.allowanceStartDay,
        dismissedDays: p.dismissedDays.slice(),
        goalName: p.goalName, goalCents: p.goalCents,
        archivedGoals: p.archivedGoals.slice(), nextId: p.nextId,
        txs: p.txs.map(function (t) {
          return { id: t.id, type: t.type, category: t.category, cents: t.cents, day: t.day, note: t.note };
        })
      });
    });
    return JSON.stringify({
      app: 'Mein Taschengeld', version: 2, appVersion: 'Web 1.0',
      exportedDay: exportedDay, active: onlyProfile >= 0 ? 0 : d.active,
      lastBackupDay: d.lastBackupDay || 0, profiles: profiles
    }, null, 2);
  }

  function asLong(o, def) { return typeof o === 'number' && isFinite(o) ? Math.trunc(o) : def; }
  function asString(o) { return o === null || o === undefined ? '' : String(o); }

  function importJson(text) {
    var root;
    try { root = JSON.parse(text); } catch (e) { throw new Error('Keine Sicherung'); }
    if (!root || typeof root !== 'object' || Array.isArray(root)) throw new Error('Keine Sicherung');
    if (String(root.app) !== 'Mein Taschengeld')
      throw new Error('Das ist keine Taschengeld-Sicherung');
    var version = asLong(root.version, 1);
    if (version > 2) throw new Error('Diese Sicherung ist von einer neueren App-Version.');
    var d = { profiles: [], active: asLong(root.active, 0),
              lastBackupDay: asLong(root.lastBackupDay, 0),
              exportedDay: asLong(root.exportedDay, 0) };
    if (!Array.isArray(root.profiles) || !root.profiles.length)
      throw new Error('Sicherung enthält kein Profil');
    var profileIds = {}, maxDay = todayEpochDay() + 366;
    root.profiles.forEach(function (pm) {
      if (!pm || typeof pm !== 'object') throw new Error('Sicherung ist beschädigt');
      var p = newProfile();
      var pid = asString(pm.id).trim();
      if (pid) p.id = pid;
      if (profileIds[p.id]) throw new Error('Sicherung enthält ein Profil doppelt');
      profileIds[p.id] = true;
      p.name = asString(pm.name).trim();
      if (!p.name) throw new Error('Ein Profil in der Sicherung hat keinen Namen');
      p.ageGroup = Math.max(0, Math.min(2, asLong(pm.ageGroup, 0)));
      p.allowanceCents = asLong(pm.allowanceCents, 0);
      if (p.allowanceCents < 0 || p.allowanceCents > MAX_CENTS)
        throw new Error('Taschengeld-Betrag in der Sicherung ist ungültig');
      p.rhythm = asString(pm.rhythm) === 'month' ? 'month' : 'week';
      p.payday = asLong(pm.payday, 0);
      p.createdDay = asLong(pm.createdDay, 0);
      p.allowanceStartDay = asLong(pm.allowanceStartDay, 0);
      if (Array.isArray(pm.dismissedDays))
        pm.dismissedDays.forEach(function (o) { p.dismissedDays.push(asLong(o, 0)); });
      p.goalName = asString(pm.goalName);
      p.goalCents = asLong(pm.goalCents, 0);
      if (p.goalCents < 0 || p.goalCents > MAX_CENTS)
        throw new Error('Sparziel-Betrag in der Sicherung ist ungültig');
      if (Array.isArray(pm.archivedGoals))
        pm.archivedGoals.forEach(function (o) { p.archivedGoals.push(asString(o)); });
      p.nextId = Math.max(1, asLong(pm.nextId, 1));
      var txIds = {};
      if (Array.isArray(pm.txs)) {
        pm.txs.forEach(function (tm) {
          if (!tm || typeof tm !== 'object') throw new Error('Sicherung ist beschädigt');
          var t = { id: asLong(tm.id, 0), type: asString(tm.type),
                    category: asString(tm.category), cents: asLong(tm.cents, 0),
                    day: asLong(tm.day, -1), note: asString(tm.note) };
          if (t.id <= 0 || txIds[t.id]) throw new Error('Sicherung enthält einen Eintrag doppelt');
          txIds[t.id] = true;
          if (TYPES.indexOf(t.type) < 0) throw new Error('Sicherung enthält eine unbekannte Buchungsart');
          var signed = t.type === CORR || t.type === CORR_SAVE;
          if (signed ? (t.cents === 0 || Math.abs(t.cents) > MAX_CENTS)
                     : (t.cents <= 0 || t.cents > MAX_CENTS))
            throw new Error('Ein Betrag in der Sicherung ist ungültig');
          if (t.day <= 0 || t.day > maxDay) throw new Error('Ein Datum in der Sicherung ist ungültig');
          p.txs.push(t);
          p.nextId = Math.max(p.nextId, t.id + 1);
        });
      }
      if (version < 2 || p.payday <= 0) {
        var last = lastAllowanceDay(p);
        if (last > 0) {
          var a = ymd(last);
          p.payday = p.rhythm === 'month' ? a.d : dowMon1(last);
          if (p.allowanceStartDay <= 0) p.allowanceStartDay = last;
        } else {
          p.payday = 1;
          if (p.allowanceStartDay <= 0 && p.txs.length) {
            var earliest = Infinity;
            p.txs.forEach(function (t) { earliest = Math.min(earliest, t.day); });
            p.allowanceStartDay = earliest;
          }
        }
      }
      p.payday = p.rhythm === 'month'
        ? Math.max(1, Math.min(31, p.payday))
        : Math.max(1, Math.min(7, p.payday));
      d.profiles.push(p);
    });
    if (d.active < 0 || d.active >= d.profiles.length) d.active = 0;
    return d;
  }

  function mergeImport(current, imported) {
    var out = { profiles: current.profiles.map(copyProfile),
                active: 0, lastBackupDay: current.lastBackupDay || 0, exportedDay: 0 };
    var newActive = Math.max(0, Math.min(current.active, Math.max(0, out.profiles.length - 1)));
    imported.profiles.forEach(function (ip, i) {
      var found = -1;
      out.profiles.forEach(function (p, j) { if (p.id === ip.id) found = j; });
      if (found >= 0) out.profiles[found] = copyProfile(ip);
      else { out.profiles.push(copyProfile(ip)); found = out.profiles.length - 1; }
      if (i === imported.active) newActive = found;
    });
    out.active = out.profiles.length ? newActive : 0;
    return out;
  }

  var api = {
    IN: IN, OUT: OUT, SAVE: SAVE, UNSAVE: UNSAVE, START: START, START_SAVE: START_SAVE,
    CORR: CORR, CORR_SAVE: CORR_SAVE,
    newProfile: newProfile, copyProfile: copyProfile, addTx: addTx, deleteTx: deleteTx,
    currentProfile: currentProfile,
    expenseCategories: expenseCategories, incomeCategories: incomeCategories,
    availableCents: availableCents, savedCents: savedCents, goalFraction: goalFraction,
    wouldGoNegative: wouldGoNegative, applyCashCount: applyCashCount,
    buyWish: buyWish, archiveGoal: archiveGoal,
    epochDayOf: epochDayOf, todayEpochDay: todayEpochDay, ymd: ymd,
    epochDayYmd: epochDayYmd, dowMon1: dowMon1, daysInMonth: daysInMonth, mondayOf: mondayOf,
    periodRange: periodRange, fairRange: fairRange, sumInRange: sumInRange,
    categorySums: categorySums, percent: percent,
    lastAllowanceDay: lastAllowanceDay, openAllowanceDues: openAllowanceDues,
    receiveAllowance: receiveAllowance, dismissOldestDue: dismissOldestDue,
    backupDue: backupDue, badges: badges,
    parseCents: parseCents, fmt: fmt, parseDateDe: parseDateDe, fmtDateDe: fmtDateDe,
    exportJson: exportJson, importJson: importJson, mergeImport: mergeImport
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.TGLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
