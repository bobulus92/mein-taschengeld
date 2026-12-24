/* Mein Taschengeld – Webversion (PWA). Oberfläche, Daten nur lokal (localStorage).
 * Keine externen Requests, keine Werbung, kein Tracking. */
(function () {
  'use strict';
  var L = window.TGLogic;
  var STORE_KEY = 'mein-taschengeld-web';
  var app = document.getElementById('app');
  var nav = document.getElementById('bottomnav');
  var toastEl = document.getElementById('toast');
  var modal = document.getElementById('modal');

  var data = load();
  var view = 'home';           // home | entry | review | history | more | onboard
  var addingProfile = false;
  var entryTab = 'out';        // out | in | save
  var saveDir = 'in';          // in = ins Sparziel, out = zurücknehmen
  var entryCat = null;
  var reviewKind = 'week';
  var undoInfo = null;         // {profileId, tx, timer}
  var deferredInstall = null;
  var ob = { age: 0, rhythm: 'week', payday: 6 };
  var DAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  var DAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return { profiles: [], active: 0, lastBackupDay: 0, exportedDay: 0 };
      var d = JSON.parse(raw);
      if (!d || !Array.isArray(d.profiles)) throw new Error('kaputt');
      return d;
    } catch (e) {
      return { profiles: [], active: 0, lastBackupDay: 0, exportedDay: 0 };
    }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); }
    catch (e) { toast('Speichern hat nicht geklappt. Bitte mache eine Sicherung.'); }
  }
  function profile() { return L.currentProfile(data); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function catColor(cat) {
    if (cat.indexOf('Süßigkeiten') === 0) return '#ff6b6b';
    if (cat.indexOf('Spiele') === 0) return '#6c5ce7';
    if (cat.indexOf('Essen') === 0) return '#8d6e63';
    if (cat.indexOf('Kleidung') === 0) return '#42a5f5';
    if (cat.indexOf('Handy') === 0) return '#26a69a';
    if (cat.indexOf('Geschenk') === 0) return '#f06292';
    if (cat.indexOf('Freizeit') === 0 || cat.indexOf('Helfen') >= 0) return '#2eaf6e';
    if (cat.indexOf('Ausgehen') === 0) return '#ab47bc';
    if (cat.indexOf('Mobilität') === 0) return '#00897b';
    if (cat.indexOf('Schule') === 0) return '#ffa726';
    if (cat.indexOf('Verkauft') === 0) return '#42a5f5';
    if (cat.indexOf('Sparen') === 0 || cat.indexOf('Sparziel') === 0 ||
        cat.indexOf('Schon gespart') === 0) return '#e69a00';
    if (cat.indexOf('Taschengeld') === 0 || cat.indexOf('Startbestand') === 0) return '#0e7c7b';
    return '#78909c';
  }
  function dotHtml(cat, cls) {
    var c = catColor(cat);
    var soft = c + '33';
    return '<span class="' + (cls || 'dot') + '" style="background:' + soft + ';color:' + c + '" aria-hidden="true"></span>';
  }
  var toastTimer = null;
  function toast(msg, undoLabel, undoFn) {
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>' +
      (undoLabel ? '<button type="button" id="toast-undo">' + esc(undoLabel) + '</button>' : '');
    toastEl.classList.add('show');
    if (undoLabel && undoFn) {
      document.getElementById('toast-undo').addEventListener('click', function () {
        hideToast(); undoFn();
      });
    }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undoLabel ? 8000 : 3600);
  }
  function hideToast() { toastEl.classList.remove('show'); }

  function showModal(html) {
    modal.innerHTML = html;
    if (typeof modal.showModal === 'function') { if (!modal.open) modal.showModal(); }
    else modal.setAttribute('open', '');
  }
  function closeModal() {
    if (typeof modal.close === 'function' && modal.open) modal.close();
    else modal.removeAttribute('open');
  }

  function setView(v) {
    view = v;
    render();
    window.scrollTo(0, 0);
  }

  function render() {
    var p = profile();
    var onboard = !p || addingProfile;
    nav.hidden = onboard;
    nav.querySelectorAll('[data-nav]').forEach(function (b) {
      if (b.getAttribute('data-nav') === view) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    if (onboard) return renderOnboard();
    if (view === 'entry') return renderEntry();
    if (view === 'review') return renderReview();
    if (view === 'history') return renderHistory();
    if (view === 'more') return renderMore();
    return renderHome();
  }

  // ---------- Erster Start / neues Profil ----------
  function renderOnboard() {
    var ageLabels = ['8–12', '13–15', '16–18'];
    var html = '<h1>' + (addingProfile ? 'Neues Profil' : 'Hallo! Das ist dein Taschengeld.') + '</h1>' +
      '<p class="sub">Hier trägst du selbst ein, was du bekommst, ausgibst und sparst. ' +
      'Kein Konto, keine Werbung – alles bleibt in diesem Browser auf diesem Gerät. ' +
      'Profile sind getrennt, aber ohne Sperre nicht geheim: Wer das Gerät bedient, kann sie öffnen.</p>' +
      '<label class="field" for="ob-name">Wie heißt du?</label>' +
      '<input type="text" id="ob-name" autocomplete="off" placeholder="Dein Name">' +
      '<label class="field">Wie alt bist du?</label><div class="chips" id="ob-ages">' +
      ageLabels.map(function (l, i) {
        return '<button type="button" class="chip small" data-age="' + i + '" aria-pressed="' + (ob.age === i) + '">' + l + '</button>';
      }).join('') + '</div>' +
      '<label class="field" for="ob-amount">Wie viel Taschengeld bekommst du?</label>' +
      '<input type="text" id="ob-amount" inputmode="decimal" placeholder="z. B. 5,00">' +
      '<div class="chips" style="margin-top:12px" id="ob-rhythm">' +
      '<button type="button" class="chip small" data-rhythm="week" aria-pressed="' + (ob.rhythm === 'week') + '">Jede Woche</button>' +
      '<button type="button" class="chip small" data-rhythm="month" aria-pressed="' + (ob.rhythm === 'month') + '">Jeden Monat</button></div>';
    if (ob.rhythm === 'month') {
      html += '<label class="field" for="ob-payday">An welchem Tag im Monat?</label>' +
        '<input type="text" id="ob-payday" inputmode="numeric" placeholder="Tag, z. B. 1">' +
        '<p class="hint">Gibt es den Tag in einem Monat nicht, gilt der letzte Tag.</p>';
    } else {
      html += '<label class="field">An welchem Wochentag?</label><div class="chips" id="ob-days">' +
        DAY_SHORT.map(function (l, i) {
          return '<button type="button" class="chip small" data-day="' + (i + 1) + '" aria-pressed="' + (ob.payday === i + 1) + '">' + l + '</button>';
        }).join('') + '</div>';
    }
    html += '<label class="field">Hast du schon Geld? (kannst du leer lassen)</label>' +
      '<input type="text" id="ob-start-wallet" inputmode="decimal" placeholder="Im Geldbeutel, z. B. 10,00">' +
      '<div style="height:10px"></div>' +
      '<input type="text" id="ob-start-saved" inputmode="decimal" placeholder="Schon gespart, z. B. 20,00">' +
      '<label class="field">Hast du einen Wunsch, auf den du sparst? (kannst du leer lassen)</label>' +
      '<input type="text" id="ob-goal-name" placeholder="z. B. Neues Buch">' +
      '<div style="height:10px"></div>' +
      '<input type="text" id="ob-goal-amount" inputmode="decimal" placeholder="Was kostet es? z. B. 30,00">' +
      '<p class="error" id="ob-error"></p>' +
      '<div style="height:18px"></div>' +
      '<button type="button" class="btn btn-sun btn-block" id="ob-go">Los geht\'s</button>';
    if (addingProfile)
      html += '<div style="height:12px"></div><button type="button" class="btn btn-ghost btn-block" id="ob-cancel">Abbrechen</button>';
    app.innerHTML = html;

    function keepDraft() { /* Werte stehen in den Feldern; Chips rendern nur neu, also sichern */ }
    var draft = {};
    function snapshot() {
      ['ob-name','ob-amount','ob-payday','ob-start-wallet','ob-start-saved','ob-goal-name','ob-goal-amount']
        .forEach(function (id) { var el = document.getElementById(id); if (el) draft[id] = el.value; });
    }
    function restore() {
      Object.keys(draft).forEach(function (id) {
        var el = document.getElementById(id); if (el) el.value = draft[id];
      });
    }
    restore();
    app.querySelectorAll('[data-age]').forEach(function (b) {
      b.addEventListener('click', function () { snapshot(); ob.age = +b.getAttribute('data-age'); render(); });
    });
    app.querySelectorAll('[data-rhythm]').forEach(function (b) {
      b.addEventListener('click', function () { snapshot(); ob.rhythm = b.getAttribute('data-rhythm'); render(); });
    });
    app.querySelectorAll('[data-day]').forEach(function (b) {
      b.addEventListener('click', function () { snapshot(); ob.payday = +b.getAttribute('data-day'); render(); });
    });
    var cancel = document.getElementById('ob-cancel');
    if (cancel) cancel.addEventListener('click', function () { addingProfile = false; setView('home'); });

    document.getElementById('ob-go').addEventListener('click', function () {
      var err = document.getElementById('ob-error');
      function fail(msg, id) {
        err.textContent = msg; err.classList.add('show');
        var el = document.getElementById(id); if (el) el.focus();
      }
      var name = document.getElementById('ob-name').value.trim();
      if (!name) return fail('Bitte schreib deinen Namen hin.', 'ob-name');
      var allow = L.parseCents(document.getElementById('ob-amount').value);
      if (allow < 0) return fail('Bitte schreib dein Taschengeld als Zahl, z. B. 5,00', 'ob-amount');
      var goalText = document.getElementById('ob-goal-amount').value.trim();
      var goal = 0;
      if (goalText) {
        goal = L.parseCents(goalText);
        if (goal < 0) return fail('Der Wunsch-Preis ist keine Zahl, z. B. 30,00', 'ob-goal-amount');
      }
      function optAmount(id, label) {
        var v = document.getElementById(id).value.trim();
        if (!v) return 0;
        var c = L.parseCents(v);
        if (c < 0) { fail('Bitte schreib ' + label + ' als Zahl, z. B. 10,00', id); return -1; }
        return c;
      }
      var startW = optAmount('ob-start-wallet', 'den Geldbeutel-Betrag');
      if (startW < 0) return;
      var startS = optAmount('ob-start-saved', 'den gesparten Betrag');
      if (startS < 0) return;
      var payday = ob.payday;
      if (ob.rhythm === 'month') {
        var pd = document.getElementById('ob-payday').value.trim();
        payday = pd ? parseInt(pd, 10) : 1;
        if (isNaN(payday) || payday < 1 || payday > 31)
          return fail('Der Zahltag muss zwischen 1 und 31 liegen.', 'ob-payday');
      }
      var today = L.todayEpochDay();
      var p = L.newProfile();
      p.name = name; p.ageGroup = ob.age; p.allowanceCents = allow;
      p.rhythm = ob.rhythm; p.payday = payday;
      p.createdDay = today; p.allowanceStartDay = today;
      p.goalName = document.getElementById('ob-goal-name').value.trim();
      p.goalCents = goal;
      if (startW > 0) L.addTx(p, L.START, 'Startbestand', startW, today, '');
      if (startS > 0) L.addTx(p, L.START_SAVE, 'Schon gespart', startS, today, '');
      if (!data.lastBackupDay || data.lastBackupDay <= 0) data.lastBackupDay = today;
      data.profiles.push(p);
      data.active = data.profiles.length - 1;
      addingProfile = false;
      save();
      setView('home');
      toast('Hallo ' + name + '! Trag dein erstes Taschengeld ein, wenn du es bekommst.');
    });
  }

  // ---------- Start ----------
  function periodLabel(kind) { return kind === 'month' ? 'Diesen Monat' : 'Diese Woche'; }
  function renderHome() {
    var p = profile();
    var today = L.todayEpochDay();
    var hour = new Date().getHours();
    var greet = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';
    var kind = p.rhythm === 'month' ? 'month' : 'week';
    var range = L.fairRange(kind, today, 0);
    var spent = L.sumInRange(p, L.OUT, range[0], range[1]);
    var html = '<h1>' + greet + ', ' + esc(p.name) + '!</h1>' +
      '<p class="sub">So steht dein Taschengeld gerade:</p>';
    if (data.profiles.length > 1) {
      html += '<div class="profile-pick" aria-label="Profil wechseln">' +
        data.profiles.map(function (pr, i) {
          return '<button type="button" class="chip" data-profile="' + i + '" aria-pressed="' + (i === data.active) + '">' + esc(pr.name) + '</button>';
        }).join('') + '</div>';
    }
    html += '<section class="card hero"><div class="coin" aria-hidden="true">€</div>' +
      '<div class="label">Noch da</div><div class="big">' + L.fmt(L.availableCents(p)) + '</div>' +
      '<div class="meta">' + periodLabel(kind) + ' ausgegeben: ' + L.fmt(spent) +
      ' &nbsp;·&nbsp; Im Sparziel: ' + L.fmt(L.savedCents(p)) + '</div></section>';

    if (deferredInstall) {
      html += '<section class="card violet-soft install-banner show"><h3>Als App installieren?</h3>' +
        '<p style="margin:0 0 4px">Dann hast du ein eigenes Symbol im Launcher und die App geht auch offline.</p>' +
        '<div class="btn-row"><button type="button" class="btn btn-teal" id="install-btn">App installieren</button></div></section>';
    }

    var dues = L.openAllowanceDues(p, today);
    if (dues.length) {
      var oldest = dues[0];
      var when = oldest === today ? 'heute' :
        'vom ' + DAY_NAMES[L.dowMon1(oldest) - 1] + ' (' + L.fmtDateDe(oldest) + ')';
      html += '<section class="card sun-soft"><h3>Taschengeld-Zeit?</h3>' +
        '<p style="margin:0">Deine ' + L.fmt(p.allowanceCents) + ' ' + when + ' könnten dran sein. ' +
        'Trag sie ein, wenn du das Geld wirklich hast.' +
        (dues.length > 1 ? ' Es sind noch ' + dues.length + ' Zahlungen offen.' : '') + '</p>' +
        '<div class="btn-row"><button type="button" class="btn btn-sun" id="due-receive">Erhalten: ' + L.fmt(p.allowanceCents) + '</button>' +
        '<button type="button" class="btn btn-ghost" id="due-dismiss">Gab es nicht</button></div></section>';
    }

    if (L.backupDue(data, today)) {
      html += '<section class="card"><h3>Zeit für eine Sicherung?</h3>' +
        '<p style="margin:0">Deine letzte Sicherung ist über 30 Tage her. ' +
        'Speichere eine Sicherungsdatei, damit nichts verloren geht.</p>' +
        '<div class="btn-row"><button type="button" class="btn btn-teal" id="goto-backup">Zur Sicherung</button></div></section>';
    }

    html += goalCardHtml(p, today);

    var cats = L.categorySums(p, range[0], range[1]);
    if (cats.length && spent > 0) {
      var top = cats[0];
      html += '<section class="card violet-soft"><div style="font-weight:800;color:var(--violet)">Dein Aha ' +
        (kind === 'month' ? 'des Monats' : 'der Woche') + '</div>' +
        '<p style="margin:4px 0 0;font-weight:700">' + esc(top[0]) + ' ' +
        (top[0].indexOf('Süßigkeiten') === 0 ? 'waren' : 'war') + ' dein größter Posten: ' +
        L.fmt(top[1]) + ' (' + L.percent(top[1], spent) + ' %).</p></section>';
    } else if (p.txs.length) {
      html += '<section class="card violet-soft"><p style="margin:0;font-weight:700">' +
        'Ruhige ' + (kind === 'month' ? 'Zeit' : 'Woche') + ' – noch nichts ausgegeben. Stark!</p></section>';
    }

    var recent = p.txs.slice().sort(function (a, b) { return b.day - a.day || b.id - a.id; }).slice(0, 5);
    html += '<h2>Zuletzt eingetragen</h2>';
    if (!recent.length) {
      html += '<div class="card empty">Noch nichts eingetragen.<br>Tippe auf das große +, wenn du Geld bekommst oder ausgibst.</div>';
    } else {
      html += recent.map(function (t) { return txRowHtml(t); }).join('');
    }
    if (p.archivedGoals.length) {
      html += '<section class="card"><h3>Schon geschafft</h3>' +
        p.archivedGoals.slice().reverse().map(function (g) {
          return '<p style="margin:4px 0">★ ' + esc(g) + '</p>';
        }).join('') + '</section>';
    }
    app.innerHTML = html;
    bindHome(p, today);
  }

  function goalCardHtml(p, today) {
    var saved = L.savedCents(p);
    if (!p.goalCents && !p.goalName) {
      return '<section class="card"><h3>Mein Wunsch</h3>' +
        '<p style="margin:0">Du hast noch kein Sparziel. Gespart hast du ' + L.fmt(saved) + '.</p>' +
        '<div class="btn-row"><button type="button" class="btn btn-sun" id="goal-new">Wunsch festlegen</button></div></section>';
    }
    var pct = Math.round(L.goalFraction(p) * 100);
    var reached = p.goalCents > 0 && saved >= p.goalCents;
    var html = '<section class="card"><div class="goal-head">' + dotHtml('Sparziel', 'dot-ico') +
      '<div class="grow"><div style="color:var(--muted);font-weight:700;font-size:14px">Mein Wunsch</div>' +
      '<div style="font-size:21px;font-weight:800">' + esc(p.goalName || 'Sparziel') + '</div></div>' +
      '<div class="goal-amount">' + L.fmt(saved) + ' von ' + L.fmt(p.goalCents) + '</div></div>' +
      '<div class="progress" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100">' +
      '<div style="width:' + pct + '%"></div></div>';
    if (reached) {
      html += '<p class="ok-text" style="margin:0">Geschafft! Dein Wunsch ist bezahlt. Stark!</p>' +
        '<div class="btn-row"><button type="button" class="btn btn-sun" id="goal-bought">Wunsch gekauft</button>' +
        '<button type="button" class="btn btn-ghost" id="goal-archive">Neues Ziel</button></div>';
    } else {
      html += '<p class="ok-text" style="margin:0">' + pct + ' % geschafft – noch ' +
        L.fmt(Math.max(0, p.goalCents - saved)) + '. Weiter so!</p>' +
        '<div class="btn-row"><button type="button" class="btn btn-sun" id="goal-save">Geld ins Sparziel</button>' +
        '<button type="button" class="btn btn-ghost" id="goal-edit">Wunsch ändern</button></div>';
    }
    return html + '</section>';
  }

  function bindHome(p, today) {
    app.querySelectorAll('[data-profile]').forEach(function (b) {
      b.addEventListener('click', function () {
        data.active = +b.getAttribute('data-profile'); save(); render();
        toast('Hallo ' + profile().name + '!');
      });
    });
    var inst = document.getElementById('install-btn');
    if (inst) inst.addEventListener('click', function () {
      if (!deferredInstall) return;
      deferredInstall.prompt();
      deferredInstall.userChoice.then(function () { deferredInstall = null; render(); });
    });
    var rec = document.getElementById('due-receive');
    if (rec) rec.addEventListener('click', function () {
      L.receiveAllowance(p, today); save(); render();
      toast('Taschengeld eingetragen: ' + L.fmt(p.allowanceCents));
    });
    var dis = document.getElementById('due-dismiss');
    if (dis) dis.addEventListener('click', function () {
      L.dismissOldestDue(p, today); save(); render();
    });
    var gb = document.getElementById('goto-backup');
    if (gb) gb.addEventListener('click', function () { setView('more'); });
    bindGoalButtons(p, today);
    app.querySelectorAll('[data-tx]').forEach(function (row) {
      row.addEventListener('click', function () { setView('history'); });
    });
  }

  function bindGoalButtons(p, today) {
    var saveBtn = document.getElementById('goal-save');
    if (saveBtn) saveBtn.addEventListener('click', function () {
      entryTab = 'save'; saveDir = 'in'; entryCat = null; setView('entry');
    });
    var edit = document.getElementById('goal-edit') || document.getElementById('goal-new');
    if (edit) edit.addEventListener('click', function () { goalDialog(p); });
    var bought = document.getElementById('goal-bought');
    if (bought) bought.addEventListener('click', function () { buyWishDialog(p, today); });
    var arch = document.getElementById('goal-archive');
    if (arch) arch.addEventListener('click', function () {
      L.archiveGoal(p, today); save(); render(); goalDialog(p);
    });
  }

  function goalDialog(p) {
    showModal('<h2>Mein Wunsch</h2>' +
      '<label class="field" for="g-name">Worauf sparst du?</label>' +
      '<input type="text" id="g-name" value="' + esc(p.goalName) + '" placeholder="z. B. Neues Buch">' +
      '<label class="field" for="g-amount">Was kostet es?</label>' +
      '<input type="text" id="g-amount" inputmode="decimal" value="' +
      (p.goalCents ? (p.goalCents / 100).toFixed(2).replace('.', ',') : '') + '" placeholder="z. B. 30,00">' +
      '<p class="error" id="g-error"></p>' +
      '<div class="btn-row"><button type="button" class="btn btn-sun" id="g-save">Speichern</button>' +
      '<button type="button" class="btn btn-ghost" id="g-cancel">Abbrechen</button></div>');
    document.getElementById('g-cancel').addEventListener('click', closeModal);
    document.getElementById('g-save').addEventListener('click', function () {
      var name = document.getElementById('g-name').value.trim();
      var amtText = document.getElementById('g-amount').value.trim();
      var cents = amtText ? L.parseCents(amtText) : 0;
      if (cents < 0) {
        var e = document.getElementById('g-error');
        e.textContent = 'Der Preis ist keine Zahl, z. B. 30,00'; e.classList.add('show');
        return;
      }
      p.goalName = name; p.goalCents = cents;
      save(); closeModal(); render();
      toast(name ? 'Wunsch gespeichert: ' + name : 'Wunsch gespeichert.');
    });
  }

  function buyWishDialog(p, today) {
    var cats = L.expenseCategories(p.ageGroup);
    showModal('<h2>Wunsch gekauft: ' + esc(p.goalName || 'Sparziel') + '</h2>' +
      '<p>Zuerst kommt das Geld aus deinem Gesparten (' + L.fmt(L.savedCents(p)) +
      '), der Rest aus dem Geldbeutel. Übriges bleibt gespart.</p>' +
      '<label class="field" for="bw-price">Was hast du bezahlt?</label>' +
      '<input type="text" id="bw-price" inputmode="decimal" value="' +
      (p.goalCents / 100).toFixed(2).replace('.', ',') + '">' +
      '<label class="field" for="bw-cat">Kategorie</label>' +
      '<select id="bw-cat">' + cats.map(function (c) {
        return '<option' + (c === 'Sonstiges' ? ' selected' : '') + '>' + esc(c) + '</option>';
      }).join('') + '</select>' +
      '<p class="error" id="bw-error"></p>' +
      '<div class="btn-row"><button type="button" class="btn btn-sun" id="bw-go">Wunsch gekauft</button>' +
      '<button type="button" class="btn btn-ghost" id="bw-cancel">Abbrechen</button></div>');
    document.getElementById('bw-cancel').addEventListener('click', closeModal);
    document.getElementById('bw-go').addEventListener('click', function () {
      var price = L.parseCents(document.getElementById('bw-price').value);
      if (price <= 0) {
        var e = document.getElementById('bw-error');
        e.textContent = 'Bitte schreib den Preis als Zahl, z. B. 30,00'; e.classList.add('show');
        return;
      }
      var fromSaved = L.buyWish(p, price, document.getElementById('bw-cat').value, today, '');
      save(); closeModal(); render();
      toast('Wunsch gekauft! ' + L.fmt(fromSaved) + ' kamen aus dem Gesparten.');
    });
  }

  function txSign(t) {
    if (t.type === L.IN || t.type === L.START || t.type === L.UNSAVE) return '+';
    if (t.type === L.OUT || t.type === L.SAVE) return '−';
    return t.cents < 0 ? '−' : '+';
  }
  function txRowHtml(t) {
    var label = t.category;
    if (t.type === L.SAVE) label = 'Ins Sparziel';
    if (t.type === L.UNSAVE) label = 'Aus dem Sparziel';
    var meta = L.fmtDateDe(t.day) + (t.note ? ' · ' + t.note : '');
    var plus = txSign(t) === '+';
    return '<button type="button" class="tx-row" data-tx="' + t.id + '">' +
      dotHtml(t.category, 'dot-ico') +
      '<span class="grow"><span class="cat-name">' + esc(label) + '</span><br>' +
      '<span class="tx-meta">' + esc(meta) + '</span></span>' +
      '<span class="tx-amount' + (plus ? ' plus' : '') + '">' + txSign(t) + ' ' +
      L.fmt(Math.abs(t.cents)) + '</span></button>';
  }

  // ---------- Eintragen ----------
  function isoOfDay(day) {
    var a = L.ymd(day);
    return a.y + '-' + (a.m < 10 ? '0' : '') + a.m + '-' + (a.d < 10 ? '0' : '') + a.d;
  }
  function dayOfIso(s) {
    var parts = String(s || '').split('-');
    if (parts.length !== 3) return -1;
    return L.epochDayYmd(+parts[0], +parts[1], +parts[2]);
  }
  function renderEntry() {
    var p = profile();
    var today = L.todayEpochDay();
    var tabs = [['out', 'Ausgegeben'], ['in', 'Bekommen'], ['save', 'Sparen']];
    var html = '<h1>Was ist passiert?</h1><p class="sub">Noch da: ' + L.fmt(L.availableCents(p)) +
      ' · Im Sparziel: ' + L.fmt(L.savedCents(p)) + '</p>' +
      '<div class="chips" id="entry-tabs">' + tabs.map(function (t) {
        return '<button type="button" class="chip" data-tab="' + t[0] + '" aria-pressed="' +
          (entryTab === t[0]) + '">' + t[1] + '</button>';
      }).join('') + '</div>';
    if (entryTab === 'save') {
      html += '<div class="chips">' +
        '<button type="button" class="chip" data-savedir="in" aria-pressed="' + (saveDir === 'in') + '">Ins Sparziel legen</button>' +
        '<button type="button" class="chip" data-savedir="out" aria-pressed="' + (saveDir === 'out') + '">Zurücknehmen</button></div>' +
        '<section class="card"><h3>' + esc(p.goalName || 'Sparziel') + '</h3>' +
        '<p style="margin:0">Gespart: <strong>' + L.fmt(L.savedCents(p)) + '</strong>' +
        (p.goalCents ? ' von ' + L.fmt(p.goalCents) : '') + '</p>' +
        (p.goalCents ? '<div class="progress"><div style="width:' +
          Math.round(L.goalFraction(p) * 100) + '%"></div></div>' : '') + '</section>';
    } else {
      var cats = entryTab === 'out' ? L.expenseCategories(p.ageGroup) : L.incomeCategories(p.ageGroup);
      if (!entryCat || cats.indexOf(entryCat) < 0) entryCat = cats[0];
      html += '<h3>' + (entryTab === 'out' ? 'Wofür?' : 'Woher?') + '</h3><div class="cat-grid">' +
        cats.map(function (c) {
          return '<button type="button" class="cat" data-cat="' + esc(c) + '" aria-pressed="' +
            (entryCat === c) + '">' + dotHtml(c) + '<span>' + esc(c) + '</span></button>';
        }).join('') + '</div>';
    }
    html += '<div class="two-col"><div><label class="field" for="e-amount">Wie viel?</label>' +
      '<input type="text" class="amount" id="e-amount" inputmode="decimal" placeholder="0,00"></div>' +
      '<div><label class="field" for="e-date">Wann?</label>' +
      '<input type="date" id="e-date" value="' + isoOfDay(today) + '" max="' + isoOfDay(today) + '">' +
      '<p class="hint">Nachtragen geht, Zukunft nicht.</p></div></div>' +
      '<label class="field" for="e-note">Notiz (kannst du leer lassen)</label>' +
      '<input type="text" id="e-note" placeholder="z. B. Kaugummi am Kiosk">' +
      '<p class="error" id="e-error"></p>' +
      '<div style="height:16px"></div>' +
      '<button type="button" class="btn btn-sun btn-block" id="e-save">Speichern</button>';
    app.innerHTML = html;

    app.querySelectorAll('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () {
        entryTab = b.getAttribute('data-tab'); entryCat = null; render();
      });
    });
    app.querySelectorAll('[data-savedir]').forEach(function (b) {
      b.addEventListener('click', function () { saveDir = b.getAttribute('data-savedir'); render(); });
    });
    app.querySelectorAll('[data-cat]').forEach(function (b) {
      b.addEventListener('click', function () {
        entryCat = b.getAttribute('data-cat');
        app.querySelectorAll('[data-cat]').forEach(function (x) {
          x.setAttribute('aria-pressed', String(x.getAttribute('data-cat') === entryCat));
        });
        document.getElementById('e-amount').focus();
      });
    });
    var amountEl = document.getElementById('e-amount');
    amountEl.focus();
    amountEl.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') document.getElementById('e-save').click();
    });
    document.getElementById('e-save').addEventListener('click', function () {
      var err = document.getElementById('e-error');
      function fail(msg) { err.textContent = msg; err.classList.add('show'); }
      var cents = L.parseCents(amountEl.value);
      if (cents <= 0) { fail('Bitte schreib den Betrag als Zahl, z. B. 2,50'); amountEl.focus(); return; }
      var day = dayOfIso(document.getElementById('e-date').value);
      if (day <= 0) { fail('Bitte wähle ein Datum.'); return; }
      if (day > today) { fail('Das Datum liegt in der Zukunft. Nachtragen geht, Zukunft nicht.'); return; }
      var note = document.getElementById('e-note').value.trim();
      var type, category;
      if (entryTab === 'out') { type = L.OUT; category = entryCat; }
      else if (entryTab === 'in') { type = L.IN; category = entryCat; }
      else if (saveDir === 'in') { type = L.SAVE; category = 'Sparziel'; }
      else { type = L.UNSAVE; category = 'Sparziel'; }
      if (type === L.UNSAVE && cents > L.savedCents(p)) {
        fail('So viel ist nicht im Sparziel. Gespart hast du ' + L.fmt(L.savedCents(p)) + '.');
        return;
      }
      function doSave() {
        L.addTx(p, type, category, cents, day, note);
        save();
        entryCat = null;
        setView('home');
        toast(type === L.OUT ? 'Eingetragen: ' + category + ' ' + L.fmt(cents)
          : type === L.IN ? 'Eingetragen: +' + L.fmt(cents)
          : type === L.SAVE ? 'Ins Sparziel gelegt: ' + L.fmt(cents)
          : 'Zurückgenommen: ' + L.fmt(cents));
      }
      if (L.wouldGoNegative(p, type, cents)) {
        showModal('<h2>Fehlt noch eine Einnahme?</h2>' +
          '<p>Mit ' + L.fmt(cents) + ' wäre dein Geldbeutel im Minus ' +
          '(noch da: ' + L.fmt(L.availableCents(p)) + '). ' +
          'Vielleicht hast du eine Einnahme vergessen?</p>' +
          '<div class="btn-row" style="flex-direction:column;align-items:stretch">' +
          '<button type="button" class="btn btn-teal" id="neg-income">Einnahme nachtragen</button>' +
          '<button type="button" class="btn btn-sun" id="neg-save">Trotzdem speichern</button>' +
          '<button type="button" class="btn btn-ghost" id="neg-change">Betrag ändern</button></div>');
        document.getElementById('neg-income').addEventListener('click', function () {
          closeModal(); entryTab = 'in'; entryCat = null; render();
        });
        document.getElementById('neg-save').addEventListener('click', function () {
          closeModal(); doSave();
        });
        document.getElementById('neg-change').addEventListener('click', function () {
          closeModal(); amountEl.focus(); amountEl.select();
        });
        return;
      }
      doSave();
    });
  }

  // ---------- Rückblick ----------
  function rangeLabel(kind, range) {
    if (kind === 'month') {
      var a = L.ymd(range[0]);
      return '1. bis ' + L.ymd(range[1] - 1).d + '.' + a.m + '.';
    }
    return DAY_NAMES[L.dowMon1(range[0]) - 1] + ' bis ' + DAY_NAMES[L.dowMon1(range[1] - 1) - 1];
  }
  function renderReview() {
    var p = profile();
    var today = L.todayEpochDay();
    var cur = L.fairRange(reviewKind, today, 0);
    var prev = L.fairRange(reviewKind, today, -1);
    var spent = L.sumInRange(p, L.OUT, cur[0], cur[1]);
    var prevSpent = L.sumInRange(p, L.OUT, prev[0], prev[1]);
    var cats = L.categorySums(p, cur[0], cur[1]);
    var html = '<h1>Dein Rückblick</h1><p class="sub">Hier siehst du, wohin dein Geld geht. Nur für dich.</p>' +
      '<div class="chips">' +
      '<button type="button" class="chip" data-kind="week" aria-pressed="' + (reviewKind === 'week') + '">Diese Woche</button>' +
      '<button type="button" class="chip" data-kind="month" aria-pressed="' + (reviewKind === 'month') + '">Dieser Monat</button></div>' +
      '<section class="card"><div style="color:var(--muted);font-weight:700">Ausgegeben · ' +
      rangeLabel(reviewKind, cur) + '</div>' +
      '<div style="font-size:40px;font-weight:800">' + L.fmt(spent) + '</div>';
    if (prevSpent > 0 || spent > 0) {
      var diff = spent - prevSpent;
      html += '<div style="color:var(--teal);font-weight:700">' +
        (diff === 0 ? 'Genauso viel wie ' : L.fmt(Math.abs(diff)) + (diff < 0 ? ' weniger als ' : ' mehr als ')) +
        (reviewKind === 'month' ? 'im gleichen Abschnitt letzten Monat' : 'im gleichen Abschnitt letzte Woche') +
        ' (' + L.fmt(prevSpent) + ')</div>';
    }
    html += '</section>';
    if (!cats.length) {
      html += '<div class="card empty">In diesem Zeitraum hast du noch nichts ausgegeben.</div>';
    } else {
      html += '<section class="card">' + cats.map(function (c) {
        var pct = L.percent(c[1], spent);
        return '<div class="bar-row"><div class="bar-head"><span>' + esc(c[0]) + '</span>' +
          '<span>' + L.fmt(c[1]) + ' · ' + pct + ' %</span></div>' +
          '<div class="bar"><div style="width:' + pct + '%;background:' + catColor(c[0]) + '"></div></div></div>';
      }).join('') + '</section>';
      var top = cats[0];
      var topPct = L.percent(top[1], spent);
      var think;
      if (topPct >= 50)
        think = top[0] + ' sind mehr als die Hälfte. Ist es dir das wert – oder sparst du lieber etwas davon' +
          (p.goalName ? ' für ' + p.goalName : ' aufs Sparziel') + '?';
      else if (top[0].indexOf('Süßigkeiten') === 0)
        think = 'Süßigkeiten waren dein größter Posten. War jede Portion es wert?';
      else
        think = 'Dein größter Posten war ' + top[0] + '. Fühlt sich das gut an?';
      html += '<section class="card violet-soft"><div style="font-weight:800;color:var(--violet)">Zum Nachdenken</div>' +
        '<p style="margin:4px 0 0;font-weight:700">' + esc(think) + '</p></section>';
    }
    var b = L.badges(p);
    html += '<section class="card"><h3>Deine Meilensteine</h3>' +
      (b.length ? '<div class="badges">' + b.map(function (x) {
        return '<span class="badge-pill">★ ' + esc(x) + '</span>';
      }).join('') + '</div>'
        : '<p style="margin:0;color:var(--muted)">Noch keine – dein erster Eintrag zählt schon.</p>') +
      '</section>';
    app.innerHTML = html;
    app.querySelectorAll('[data-kind]').forEach(function (btn) {
      btn.addEventListener('click', function () { reviewKind = btn.getAttribute('data-kind'); render(); });
    });
  }

  // ---------- Verlauf ----------
  function renderHistory() {
    var p = profile();
    var txs = p.txs.slice().sort(function (a, b) { return b.day - a.day || b.id - a.id; });
    var html = '<h1>Verlauf</h1><p class="sub">Tippe auf einen Eintrag, um ihn zu ändern oder zu löschen.</p>';
    if (!txs.length) html += '<div class="card empty">Noch keine Einträge.</div>';
    else html += txs.map(txRowHtml).join('');
    app.innerHTML = html;
    app.querySelectorAll('[data-tx]').forEach(function (row) {
      row.addEventListener('click', function () {
        var id = +row.getAttribute('data-tx');
        var t = null;
        p.txs.forEach(function (x) { if (x.id === id) t = x; });
        if (t) editTxDialog(p, t);
      });
    });
  }
  function editTxDialog(p, t) {
    var today = L.todayEpochDay();
    var cats = t.type === L.OUT ? L.expenseCategories(p.ageGroup)
      : t.type === L.IN ? L.incomeCategories(p.ageGroup) : null;
    var signed = t.type === L.CORR || t.type === L.CORR_SAVE;
    showModal('<h2>Eintrag ändern</h2>' +
      '<p style="margin:0 0 4px"><strong>' + esc(t.category) + '</strong> · ' + L.fmtDateDe(t.day) + '</p>' +
      (cats ? '<label class="field" for="et-cat">Kategorie</label><select id="et-cat">' +
        (cats.indexOf(t.category) < 0 ? '<option selected>' + esc(t.category) + '</option>' : '') +
        cats.map(function (c) {
          return '<option' + (c === t.category ? ' selected' : '') + '>' + esc(c) + '</option>';
        }).join('') + '</select>' : '') +
      '<label class="field" for="et-amount">Betrag</label>' +
      '<input type="text" id="et-amount" inputmode="decimal" value="' +
      (Math.abs(t.cents) / 100).toFixed(2).replace('.', ',') + '">' +
      (signed ? '<p class="hint">Korrektur-Betrag: ' + L.fmt(t.cents) + ' (Vorzeichen bleibt).</p>' : '') +
      '<label class="field" for="et-date">Datum</label>' +
      '<input type="date" id="et-date" value="' + isoOfDay(t.day) + '" max="' + isoOfDay(today) + '">' +
      '<label class="field" for="et-note">Notiz</label>' +
      '<input type="text" id="et-note" value="' + esc(t.note) + '">' +
      '<p class="error" id="et-error"></p>' +
      '<div class="btn-row"><button type="button" class="btn btn-sun" id="et-save">Speichern</button>' +
      '<button type="button" class="btn btn-ghost" id="et-cancel">Abbrechen</button></div>' +
      '<div class="btn-row"><button type="button" class="btn btn-ghost" id="et-delete" style="color:#b3261e">Eintrag löschen</button></div>');
    document.getElementById('et-cancel').addEventListener('click', closeModal);
    document.getElementById('et-save').addEventListener('click', function () {
      var cents = L.parseCents(document.getElementById('et-amount').value);
      var err = document.getElementById('et-error');
      if (cents <= 0) { err.textContent = 'Bitte schreib den Betrag als Zahl, z. B. 2,50'; err.classList.add('show'); return; }
      var day = dayOfIso(document.getElementById('et-date').value);
      if (day <= 0 || day > today) { err.textContent = 'Das Datum geht so nicht (keine Zukunft).'; err.classList.add('show'); return; }
      if (cats) t.category = document.getElementById('et-cat').value;
      t.cents = signed && t.cents < 0 ? -cents : cents;
      t.day = day;
      t.note = document.getElementById('et-note').value.trim();
      save(); closeModal(); render();
      toast('Eintrag geändert.');
    });
    document.getElementById('et-delete').addEventListener('click', function () {
      var copy = JSON.parse(JSON.stringify(t));
      L.deleteTx(p, t.id);
      save(); closeModal(); render();
      toast('Eintrag gelöscht.', 'Rückgängig', function () {
        p.txs.push(copy); save(); render(); toast('Eintrag ist wieder da.');
      });
    });
  }

  // ---------- Mehr ----------
  function renderMore() {
    var p = profile();
    var ageLabels = ['8–12', '13–15', '16–18'];
    var rhythmText = p.rhythm === 'month'
      ? L.fmt(p.allowanceCents) + ' / Monat, am ' + p.payday + '.'
      : L.fmt(p.allowanceCents) + ' / Woche, ' + DAY_NAMES[p.payday - 1].toLowerCase() + 's';
    var backupText = data.lastBackupDay > 0
      ? 'Letzte Sicherung: ' + L.fmtDateDe(data.lastBackupDay)
      : 'Noch keine Sicherung gespeichert';
    app.innerHTML = '<h1>Mehr</h1><p class="sub">Profil, Sparziel, Nachzählen und Sicherung.</p>' +
      '<button type="button" class="menu-row" id="m-count">' + dotHtml('Taschengeld', 'dot-ico') +
      '<span class="grow"><span class="title">Geld nachzählen</span><br>' +
      '<span class="desc">Stimmt der Geldbeutel mit der App?</span></span><span class="chev">›</span></button>' +
      '<button type="button" class="menu-row" id="m-settings">' + dotHtml('Freizeit', 'dot-ico') +
      '<span class="grow"><span class="title">Name, Alter und Taschengeld</span><br>' +
      '<span class="desc">' + esc(p.name) + ' · ' + ageLabels[p.ageGroup] + ' · ' + esc(rhythmText) +
      '</span></span><span class="chev">›</span></button>' +
      '<button type="button" class="menu-row" id="m-goal">' + dotHtml('Sparziel', 'dot-ico') +
      '<span class="grow"><span class="title">Sparziel / Wunsch</span><br>' +
      '<span class="desc">' + (p.goalName ? esc(p.goalName) + ' · ' + L.fmt(p.goalCents) : 'Noch kein Wunsch') +
      '</span></span><span class="chev">›</span></button>' +
      '<button type="button" class="menu-row" id="m-profiles">' + dotHtml('Geschenke für andere', 'dot-ico') +
      '<span class="grow"><span class="title">Profile</span><br>' +
      '<span class="desc">' + data.profiles.length + (data.profiles.length === 1 ? ' Profil' : ' Profile') +
      ' · wechseln, neues Profil, löschen</span></span><span class="chev">›</span></button>' +
      '<h2 style="margin-top:22px">Sicherung</h2>' +
      '<p class="sub" style="margin-bottom:12px">' + esc(backupText) + '. ' +
      'Speichere eine Sicherungsdatei, zum Beispiel vor einem neuen Gerät. ' +
      'Sie ist nicht verschlüsselt und funktioniert auch in der Handy-App.</p>' +
      '<button type="button" class="menu-row" id="m-export">' + dotHtml('Spiele & Apps', 'dot-ico') +
      '<span class="grow"><span class="title">Sicherung speichern</span><br>' +
      '<span class="desc">Mein Profil oder alle</span></span><span class="chev">›</span></button>' +
      '<button type="button" class="menu-row" id="m-import">' + dotHtml('Spiele & Apps', 'dot-ico') +
      '<span class="grow"><span class="title">Sicherung einspielen</span><br>' +
      '<span class="desc">Zusammenführen oder ersetzen</span></span><span class="chev">›</span></button>' +
      '<input type="file" id="import-file" accept=".json,application/json" hidden>' +
      '<section class="card" style="margin-top:22px"><h3>Gut zu wissen</h3>' +
      '<p style="margin:0">Alles bleibt in diesem Browser auf diesem Gerät – kein Konto, keine Werbung. ' +
      'Profile sind getrennt, aber ohne Sperre nicht geheim. ' +
      'Wenn die Browserdaten gelöscht werden, ist alles weg – darum regelmäßig sichern.</p></section>';
    document.getElementById('m-count').addEventListener('click', function () { cashCountDialog(p); });
    document.getElementById('m-settings').addEventListener('click', function () { settingsDialog(p); });
    document.getElementById('m-goal').addEventListener('click', function () { goalDialog(p); });
    document.getElementById('m-profiles').addEventListener('click', profilesDialog);
    document.getElementById('m-export').addEventListener('click', exportDialog);
    var fileInput = document.getElementById('import-file');
    document.getElementById('m-import').addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files[0]) importFile(fileInput.files[0]);
      fileInput.value = '';
    });
  }

  function cashCountDialog(p) {
    showModal('<h2>Geld nachzählen</h2>' +
      '<p>Zähle dein Bargeld und schreib hin, wie viel wirklich da ist. ' +
      'Die App gleicht den Unterschied neutral aus – ohne Tadel.</p>' +
      '<label class="field" for="cc-wallet">Im Geldbeutel (App sagt: ' + L.fmt(L.availableCents(p)) + ')</label>' +
      '<input type="text" id="cc-wallet" inputmode="decimal" placeholder="Gezählt, z. B. 12,50">' +
      '<label class="field" for="cc-saved">Im Sparschwein (App sagt: ' + L.fmt(L.savedCents(p)) + ')</label>' +
      '<input type="text" id="cc-saved" inputmode="decimal" placeholder="Gezählt, z. B. 24,00">' +
      '<p class="hint">Ein Feld kannst du leer lassen, wenn du nur eins nachzählst.</p>' +
      '<p class="error" id="cc-error"></p>' +
      '<div class="btn-row"><button type="button" class="btn btn-sun" id="cc-go">Abgleichen</button>' +
      '<button type="button" class="btn btn-ghost" id="cc-cancel">Abbrechen</button></div>');
    document.getElementById('cc-cancel').addEventListener('click', closeModal);
    document.getElementById('cc-go').addEventListener('click', function () {
      function read(id) {
        var v = document.getElementById(id).value.trim();
        if (!v) return null;
        var c = L.parseCents(v);
        return c < 0 ? -1 : c;
      }
      var w = read('cc-wallet'), s = read('cc-saved');
      var err = document.getElementById('cc-error');
      if (w === -1 || s === -1) { err.textContent = 'Bitte schreib die Beträge als Zahlen, z. B. 12,50'; err.classList.add('show'); return; }
      if (w === null && s === null) { err.textContent = 'Schreib mindestens einen gezählten Betrag hin.'; err.classList.add('show'); return; }
      var diffs = L.applyCashCount(p, w, s, L.todayEpochDay());
      save(); closeModal(); render();
      if (diffs[0] === 0 && diffs[1] === 0) toast('Alles stimmt genau. Stark!');
      else toast('Abgeglichen. Jetzt stimmt die App mit deinem Geld überein.');
    });
  }

  function settingsDialog(p) {
    var ageLabels = ['8–12', '13–15', '16–18'];
    var age = p.ageGroup, rhythm = p.rhythm, payday = p.payday;
    function draw() {
      showModal('<h2>Name, Alter und Taschengeld</h2>' +
        '<label class="field" for="s-name">Name</label>' +
        '<input type="text" id="s-name" value="' + esc(p.name) + '">' +
        '<label class="field">Alter</label><div class="chips">' + ageLabels.map(function (l, i) {
          return '<button type="button" class="chip small" data-s-age="' + i + '" aria-pressed="' + (age === i) + '">' + l + '</button>';
        }).join('') + '</div>' +
        '<label class="field" for="s-amount">Taschengeld</label>' +
        '<input type="text" id="s-amount" inputmode="decimal" value="' +
        (p.allowanceCents / 100).toFixed(2).replace('.', ',') + '">' +
        '<div class="chips" style="margin-top:12px">' +
        '<button type="button" class="chip small" data-s-rhythm="week" aria-pressed="' + (rhythm === 'week') + '">Jede Woche</button>' +
        '<button type="button" class="chip small" data-s-rhythm="month" aria-pressed="' + (rhythm === 'month') + '">Jeden Monat</button></div>' +
        (rhythm === 'month'
          ? '<label class="field" for="s-payday">Tag im Monat (1–31)</label>' +
            '<input type="text" id="s-payday" inputmode="numeric" value="' + payday + '">'
          : '<label class="field">Wochentag</label><div class="chips">' + DAY_SHORT.map(function (l, i) {
              return '<button type="button" class="chip small" data-s-day="' + (i + 1) + '" aria-pressed="' + (payday === i + 1) + '">' + l + '</button>';
            }).join('') + '</div>') +
        '<p class="error" id="s-error"></p>' +
        '<div class="btn-row"><button type="button" class="btn btn-sun" id="s-save">Speichern</button>' +
        '<button type="button" class="btn btn-ghost" id="s-cancel">Abbrechen</button></div>');
      modal.querySelectorAll('[data-s-age]').forEach(function (b) {
        b.addEventListener('click', function () { age = +b.getAttribute('data-s-age'); keep(); draw(); });
      });
      modal.querySelectorAll('[data-s-rhythm]').forEach(function (b) {
        b.addEventListener('click', function () { rhythm = b.getAttribute('data-s-rhythm'); keep(); draw(); });
      });
      modal.querySelectorAll('[data-s-day]').forEach(function (b) {
        b.addEventListener('click', function () { payday = +b.getAttribute('data-s-day'); keep(); draw(); });
      });
      document.getElementById('s-cancel').addEventListener('click', closeModal);
      document.getElementById('s-save').addEventListener('click', function () {
        var err = document.getElementById('s-error');
        var name = document.getElementById('s-name').value.trim();
        if (!name) { err.textContent = 'Bitte schreib deinen Namen hin.'; err.classList.add('show'); return; }
        var cents = L.parseCents(document.getElementById('s-amount').value);
        if (cents < 0) { err.textContent = 'Bitte schreib dein Taschengeld als Zahl, z. B. 5,00'; err.classList.add('show'); return; }
        var pd = payday;
        if (rhythm === 'month') {
          pd = parseInt(document.getElementById('s-payday').value, 10);
          if (isNaN(pd) || pd < 1 || pd > 31) {
            err.textContent = 'Der Zahltag muss zwischen 1 und 31 liegen.'; err.classList.add('show'); return;
          }
        }
        p.name = name; p.ageGroup = age; p.allowanceCents = cents;
        p.rhythm = rhythm; p.payday = pd;
        if (!p.allowanceStartDay) p.allowanceStartDay = L.todayEpochDay();
        save(); closeModal(); render();
        toast('Gespeichert.');
      });
    }
    var draftName = null, draftAmount = null;
    function keep() {
      var n = document.getElementById('s-name'), a = document.getElementById('s-amount');
      if (n) draftName = n.value;
      if (a) draftAmount = a.value;
      setTimeout(function () {
        var n2 = document.getElementById('s-name'), a2 = document.getElementById('s-amount');
        if (n2 && draftName !== null) n2.value = draftName;
        if (a2 && draftAmount !== null) a2.value = draftAmount;
      }, 0);
    }
    draw();
  }

  function profilesDialog() {
    showModal('<h2>Profile</h2>' +
      data.profiles.map(function (pr, i) {
        return '<button type="button" class="menu-row" data-switch="' + i + '">' +
          dotHtml('Taschengeld', 'dot-ico') +
          '<span class="grow"><span class="title">' + esc(pr.name) + (i === data.active ? ' (aktiv)' : '') +
          '</span><br><span class="desc">Noch da: ' + L.fmt(L.availableCents(pr)) + '</span></span>' +
          '<span class="chev">›</span></button>';
      }).join('') +
      '<div class="btn-row"><button type="button" class="btn btn-sun" id="pr-new">Neues Profil</button>' +
      '<button type="button" class="btn btn-ghost" id="pr-close">Schließen</button></div>' +
      (data.profiles.length > 1
        ? '<div class="btn-row"><button type="button" class="btn btn-ghost" id="pr-delete" style="color:#b3261e">Aktives Profil löschen</button></div>'
        : ''));
    modal.querySelectorAll('[data-switch]').forEach(function (b) {
      b.addEventListener('click', function () {
        data.active = +b.getAttribute('data-switch');
        save(); closeModal(); setView('home');
        toast('Hallo ' + profile().name + '!');
      });
    });
    document.getElementById('pr-close').addEventListener('click', closeModal);
    document.getElementById('pr-new').addEventListener('click', function () {
      closeModal(); addingProfile = true; ob = { age: 0, rhythm: 'week', payday: 6 }; render();
      window.scrollTo(0, 0);
    });
    var del = document.getElementById('pr-delete');
    if (del) del.addEventListener('click', function () {
      var p = profile();
      showModal('<h2>Profil löschen?</h2><p>„' + esc(p.name) +
        '“ und alle Einträge dieses Profils werden gelöscht. Das geht nicht rückgängig zu machen.</p>' +
        '<div class="btn-row"><button type="button" class="btn btn-sun" id="pr-del-yes">Ja, löschen</button>' +
        '<button type="button" class="btn btn-ghost" id="pr-del-no">Abbrechen</button></div>');
      document.getElementById('pr-del-no').addEventListener('click', closeModal);
      document.getElementById('pr-del-yes').addEventListener('click', function () {
        data.profiles.splice(data.active, 1);
        data.active = 0;
        save(); closeModal(); setView('home');
        toast('Profil gelöscht.');
      });
    });
  }

  // ---------- Sicherung ----------
  function download(filename, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function exportDialog() {
    showModal('<h2>Sicherung speichern</h2><p>Was soll in die Sicherung?</p>' +
      '<div class="btn-row" style="flex-direction:column;align-items:stretch">' +
      '<button type="button" class="btn btn-teal" id="ex-mine">Nur mein Profil (' + esc(profile().name) + ')</button>' +
      '<button type="button" class="btn btn-sun" id="ex-all">Alle Profile</button>' +
      '<button type="button" class="btn btn-ghost" id="ex-cancel">Abbrechen</button></div>' +
      '<p class="hint">Die Datei ist nicht verschlüsselt. Bewahre sie sicher auf.</p>');
    document.getElementById('ex-cancel').addEventListener('click', closeModal);
    function doExport(only) {
      var today = L.todayEpochDay();
      data.lastBackupDay = today;
      var text = L.exportJson(data, only, today);
      save();
      download('Mein_Taschengeld_Sicherung_' + L.fmtDateDe(today).replace(/\./g, '-') + '.json', text);
      closeModal(); render();
      toast('Sicherung gespeichert. Bewahre die Datei sicher auf – sie ist nicht verschlüsselt.');
    }
    document.getElementById('ex-mine').addEventListener('click', function () { doExport(data.active); });
    document.getElementById('ex-all').addEventListener('click', function () { doExport(-1); });
  }
  function importFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var imported;
      try { imported = L.importJson(String(reader.result)); }
      catch (e) { toast(e.message || 'Die Sicherung konnte nicht gelesen werden.'); return; }
      var names = imported.profiles.map(function (pr) {
        return pr.name + ' (' + pr.txs.length + ' Einträge, noch da: ' + L.fmt(L.availableCents(pr)) + ')';
      }).join(', ');
      var when = imported.exportedDay > 0 ? ' vom ' + L.fmtDateDe(imported.exportedDay) : '';
      showModal('<h2>Sicherung einspielen?</h2>' +
        '<p>Sicherung' + when + ' mit: ' + esc(names) + '.</p>' +
        '<p><strong>Zusammenführen</strong> ersetzt nur Profile mit gleicher Kennung und lässt andere in Ruhe. ' +
        '<strong>Alles ersetzen</strong> wirft den jetzigen Stand weg.</p>' +
        '<div class="btn-row" style="flex-direction:column;align-items:stretch">' +
        '<button type="button" class="btn btn-teal" id="im-merge">Zusammenführen</button>' +
        '<button type="button" class="btn btn-sun" id="im-replace">Alles ersetzen</button>' +
        '<button type="button" class="btn btn-ghost" id="im-cancel">Abbrechen</button></div>');
      document.getElementById('im-cancel').addEventListener('click', closeModal);
      document.getElementById('im-merge').addEventListener('click', function () {
        var before = JSON.stringify(data);
        data = L.mergeImport(data, imported);
        save(); closeModal(); setView('home');
        toast('Sicherung eingespielt.', 'Rückgängig', function () {
          data = JSON.parse(before); save(); render(); toast('Alter Stand ist wieder da.');
        });
      });
      document.getElementById('im-replace').addEventListener('click', function () {
        var before = JSON.stringify(data);
        data = imported;
        save(); closeModal(); setView('home');
        toast('Sicherung eingespielt.', 'Rückgängig', function () {
          data = JSON.parse(before); save(); render(); toast('Alter Stand ist wieder da.');
        });
      });
    };
    reader.onerror = function () { toast('Die Datei konnte nicht gelesen werden.'); };
    reader.readAsText(file);
  }

  // ---------- Navigation / Installation / Offline ----------
  nav.querySelectorAll('[data-nav]').forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-nav');
      if (v === 'entry') { entryCat = null; }
      setView(v);
    });
  });
  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault();
    deferredInstall = ev;
    if (view === 'home' && profile()) render();
  });
  window.addEventListener('appinstalled', function () {
    deferredInstall = null;
    toast('App installiert. Du findest sie jetzt im Launcher.');
    if (view === 'home') render();
  });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline geht dann nicht */ });
    });
  }
  render();
})();
