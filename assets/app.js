/* 人工智能与计算科学 A · 刷题主逻辑 */
(function () {
  "use strict";

  var QB = window.QBANK;
  var app = document.getElementById("app");
  if (!QB || !QB.questions || !QB.questions.length) {
    app.innerHTML = '<div class="empty"><div class="mk">!</div><div>题库加载失败</div>' +
      '<div class="sm" style="margin-top:6px">请确认 data/questions.js 存在</div></div>';
    return;
  }

  var Q = QB.questions;
  var BY = {};
  Q.forEach(function (q) { BY[q.id] = q; });
  var LET = "ABCD";
  var TOTAL = Q.length;
  var CNT = window.QBANK.counts;
  var CHS = window.QBANK.chapters || [];
  function chTitle(no) {
    var c = CHS.filter(function (x) { return x.no === no; })[0];
    return c ? "第" + c.no + "章 " + c.name : "第" + no + "章";
  }
  function chStat(no) {
    var r = 0, t = 0, seen = 0;
    Q.forEach(function (q) {
      if (q.chapter !== no) return;
      var p = P(q.id);
      r += p.right; t += p.right + p.wrong;
      if (p.seen) seen++;
    });
    return { r: r, t: t, seen: seen, acc: t ? Math.round(r / t * 100) : null };
  }

  var K = {
    prog: "aiq.prog.v1", daily: "aiq.daily.v1",
    cfg: "aiq.cfg.v1", exam: "aiq.exam.v1", cur: "aiq.cursor.v1",
    expOpen: "aiq.expopen.v1"
  };

  /* ---------------- 存储 ---------------- */
  var storeOK = true;
  function load(k, d) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }
    catch (e) { storeOK = false; return d; }
  }
  function save(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { storeOK = false; }
  }

  var prog = load(K.prog, {}) || {};
  var daily = load(K.daily, {}) || {};
  var cfg = Object.assign({
    auto: true, shuffle: false, sound: true,
    skin: "cinnabar", theme: "light", font: 16,
    pass: 60, minutes: 0, revealInExam: false
  }, load(K.cfg, {}) || {});
  var examHist = load(K.exam, []) || [];
  var cursor = load(K.cur, "") || "";

  function saveP() { save(K.prog, prog); }
  function saveCfg() { save(K.cfg, cfg); }
  function P(id) {
    var p = prog[id];
    if (!p) { p = { seen: 0, right: 0, wrong: 0, ws: 0, fav: false }; prog[id] = p; }
    if (typeof p.seen !== "number") p.seen = 0;
    if (typeof p.right !== "number") p.right = 0;
    if (typeof p.wrong !== "number") p.wrong = 0;
    if (typeof p.ws !== "number") p.ws = 0;
    return p;
  }
  function dkey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function bumpDaily(ok) {
    var k = dkey();
    var d = daily[k] || { n: 0, r: 0 };
    d.n++; if (ok) d.r++;
    daily[k] = d;
    save(K.daily, daily);
  }

  /* ---------------- 判分（实现见 assets/core.js，与 Node 自检共用） ---------------- */
  var CORE = window.QCore;
  function normFill(s) { return CORE.normFill(s); }
  function correctTextOf(q) { return CORE.correctTextOf(q); }
  function judge(q, sel, input) { return CORE.judge(q, sel, input); }

  /* ---------------- 状态 ---------------- */
  var view = "home";
  var S = { mode: "", label: "", queue: [], i: 0, locked: false, sel: null, input: "", startAt: 0, exam: null };

  function labelOf(mode) {
    var TN = { single: "单选题", judge: "判断题", fill: "填空题" };
    return ({ seq: "顺序刷题", random: "随机刷题", smart: "智能刷题", wrong: "错题重刷",
      fav: "收藏练习", exam: "模拟考" })[mode] ||
      (S.chapter ? chTitle(S.chapter) : (TN[S.typeFilter] ? TN[S.typeFilter] + "专项" : "刷题"));
  }

  function allIds() { return Q.map(function (q) { return q.id; }); }
  function wrongIds() {
    return allIds().filter(function (id) { return P(id).wrong > 0 && P(id).ws < 2; });
  }
  function favIds() { return allIds().filter(function (id) { return P(id).fav; }); }

  function shuffleArr(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function makeQueue(mode) {
    var ids;
    if (mode === "seq") {
      ids = allIds();          // 始终原始顺序，不旋转
    } else if (mode === "random") {
      ids = shuffleArr(allIds());
    } else if (mode === "smart") {
      ids = allIds().slice().sort(function (a, b) {
        var pa = P(a), pb = P(b);
        var wa = pa.wrong * 4 + (pa.seen ? (1 - pa.right / pa.seen) * 3 : 2);
        var wb = pb.wrong * 4 + (pb.seen ? (1 - pb.right / pb.seen) * 3 : 2);
        return wb - wa;
      });
    } else if (mode === "wrong") {
      ids = wrongIds().sort(function (x, y) { return P(y).wrong - P(x).wrong; });
    } else if (mode === "wrongch") {
      ids = wrongIds().filter(function (id) { return BY[id].chapter === S.chapter; })
        .sort(function (x, y) { return P(y).wrong - P(x).wrong; });
    } else if (mode === "fav") {
      ids = favIds();
    } else if (mode === "chapter") {
      ids = Q.filter(function (q) { return q.chapter === S.chapter; }).map(function (q) { return q.id; });
      if (cfg.shuffle) ids = shuffleArr(ids);
    } else if (mode === "type") {
      ids = Q.filter(function (q) { return q.type === S.typeFilter; }).map(function (q) { return q.id; });
      if (cfg.shuffle) ids = shuffleArr(ids);
    } else {
      ids = allIds();
    }
    return ids.map(function (id) { return { id: id, sel: null, input: "", answered: false, ok: null, asked: false }; });
  }

  function makeExam() {
    function pick(type, n) {
      var pool = Q.filter(function (q) { return q.type === type; }).map(function (q) { return q.id; });
      return shuffleArr(pool).slice(0, n);
    }
    var sIds = pick("single", 30), jIds = pick("judge", 15), fIds = pick("fill", 5);
    var order = shuffleArr(sIds.concat(jIds, fIds));
    var queue = order.map(function (id) { return { id: id, sel: null, input: "", answered: false, ok: null, asked: false }; });
    var pts = { single: 2, judge: 2, fill: 2 };
    return { queue: queue, pts: pts, started: Date.now(), submitted: false };
  }

  function start(mode, label, typeFilter, chapter) {
    if (typeFilter) S.typeFilter = typeFilter;
    if (chapter) S.chapter = chapter;
    if (mode === "exam") {
      var ex = makeExam();
      S = { mode: "exam", label: "模拟考", queue: ex.queue, i: 0, locked: false,
        sel: null, input: "", startAt: Date.now(), exam: ex };
    } else {
      var q = makeQueue(mode);
      if (!q.length) { toast("这里还没有题"); return; }
      var i0 = 0;
      if (mode === "seq") {
        // 接着上次：定位到第一道尚未作答的题；全部答完则回到第 1 题
        for (var _i = 0; _i < q.length; _i++) {
          if (!P(q[_i].id).seen) { i0 = _i; break; }
        }
      }
      S = { mode: mode, label: label || labelOf(mode), queue: q, i: i0, locked: false,
        sel: null, input: "", startAt: Date.now(), exam: null };
    }
    view = "quiz";
    render();
    window.scrollTo(0, 0);
  }

  function cur() { return S.queue[S.i]; }
  function curQ() { var it = cur(); return it ? BY[it.id] : null; }
  function isExam() { return S.mode === "exam"; }
  function revealNow() { return !isExam() || cfg.revealInExam || (S.exam && S.exam.submitted); }

  /* ---------------- 渲染工具 ---------------- */
  var ICON = { home: "◧", quiz: "✎", wrong: "✗", stats: "▤", me: "⚙" };

  function expHTML(q) {
    var e = q && q.exp;
    if (!e) return "";
    if (typeof e === "string") {
      return '<div class="exp exp-fold"><details><summary>查看解析</summary>' +
        '<div class="ec">' + esc(e) + "</div></details></div>";
    }
    var h = '<div class="exp exp-fold"><details><summary>查看解析' +
      (e.point ? '<span class="ep-t">' + esc(e.point) + "</span>" : "") +
      '</summary><div class="ec">' + esc(e.core || "") + "</div>";
    if (e.opts) {
      var right = q.type === "single" ? "ABCD"[q.answer] : "";
      h += '<div class="eo-wrap">';
      ["A", "B", "C", "D"].forEach(function (L) {
        if (!e.opts[L]) return;
        var ok = L === right;
        h += '<div class="eo' + (ok ? " ok" : "") + '"><b>' + L + "</b>" + esc(e.opts[L]) + "</div>";
      });
      h += "</div>";
    }
    if (e.point) h += '<div class="ep">考点：' + esc(e.point) + "</div>";
    return h + "</details></div>";
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function toast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove("on"); }, 1600);
  }
  function beep(ok) {
    if (!cfg.sound) return;
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      beep._c = beep._c || new C();
      var ctx = beep._c, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "square";
      o.frequency.value = ok ? 880 : 220;
      g.gain.value = 0.05;
      o.connect(g); g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.08);
    } catch (e) { /* 忽略 */ }
  }
  function stamp(ok) {
    var d = document.createElement("div");
    d.className = "stamp " + (ok ? "y" : "n") + " go";
    d.textContent = ok ? "✓" : "✗";
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 700);
  }

  function progressPct() {
    var seen = Q.filter(function (q) { return P(q.id).seen > 0; }).length;
    return { seen: seen, pct: Math.round(seen / TOTAL * 100) };
  }
  function accPct() {
    var r = 0, w = 0;
    Q.forEach(function (q) { var p = P(q.id); r += p.right; w += p.wrong; });
    return (r + w) ? Math.round(r / (r + w) * 100) : 0;
  }

  /* ---------------- 作答 ---------------- */
  function answer(it, sel, input) {
    var q = BY[it.id];
    var res = judge(q, sel, input);
    it.sel = sel;
    it.input = input;
    it.asked = true;
    if (res.ok === null) {     // 多空填空：等用户自判
      it.answered = false;
      it.pending = true;
      it.correctText = res.correctText;
      render();
      return;
    }
    it.ok = res.ok;
    it.answered = true;
    it.correctText = res.correctText;
    it.given = res.given;
    var p = P(it.id);
    CORE.record(p, res.ok);
    p.last = !!res.ok;        // 记住最近一次的对错，供答题卡持久显示
    bumpDaily(res.ok);
    saveP();
    if (S.mode === "seq") { cursor = it.id; save(K.cur, cursor); }
    beep(res.ok);
    stamp(res.ok);
    render();
    if (res.ok && cfg.auto && !isExam()) {
      var _q = S.queue, _i = S.i;
      setTimeout(function () {
        // 仍停在同一题、且已作答才自动前进
        if (S.queue === _q && S.i === _i && it.answered) next();
      }, 700);
    }
  }

  function selfJudge(wrongTag) {
    var it = cur();
    if (!it || !it.pending) return;
    var ok = !wrongTag;
    it.pending = false;
    it.ok = ok;
    it.answered = true;
    var p = P(it.id);
    CORE.record(p, ok);
    bumpDaily(ok);
    saveP();
    beep(ok);
    stamp(ok);
    render();
  }

  function next() {
    if (S.i + 1 >= S.queue.length) {
      if (isExam()) { finishExam(); return; }
      view = "summary";
      render();
      window.scrollTo(0, 0);
      return;
    }
    S.i++;
    S.sel = null; S.input = "";
    render();
    window.scrollTo(0, 0);
  }
  function prev() {
    if (S.i === 0) return;
    S.i--;
    render();
    window.scrollTo(0, 0);
  }

  /* ---------------- 视图：首页 ---------------- */
  function vHome() {
    var pr = progressPct();
    var today = daily[dkey()] || { n: 0, r: 0 };
    var wN = wrongIds().length;
    var h = "";
    h += '<div class="hero"><h1>人工智能与计算科学<br><span class="hl">刷题</span>·' + TOTAL + '</h1>' +
      '<span class="sub">BIT · 2026 · 选择题 / 判断题 / 填空题</span>' +
      '<div class="kpis">' +
      "<div><b>" + pr.seen + "</b><span>已答 / " + TOTAL + "</span></div>" +
      "<div><b>" + accPct() + "%</b><span>正确率</span></div>" +
      "<div><b>" + today.n + "</b><span>今日已答</span></div>" +
      "</div></div>";

    h += '<h2 class="sec">开始</h2><div class="stack">' +
      '<button class="btn pri wide" data-go="seq">顺序刷题　' + (cursor ? "接着上次" : "从头开始") + "</button>" +
      '<div class="grid2">' +
      '<button class="btn" data-go="random">随机刷题</button>' +
      '<button class="btn" data-go="smart">智能刷题</button>' +
      "</div>" +
      '<button class="btn wide" data-go="wrong">错题重刷' + (wN ? "（" + wN + " 题）" : "（暂无）") + "</button>" +
      "</div>";

    h += '<h2 class="sec">专项练习</h2><div class="grid2" style="gap:10px">' +
      '<button class="btn sm" data-type="single">单选 ' + CNT.single + '</button>' +
      '<button class="btn sm" data-type="judge">判断 ' + CNT.judge + '</button>' +
      "</div>" +
      '<button class="btn sm wide" style="margin-top:10px" data-type="fill">填空 ' + CNT.fill + '</button>';

    h += '<h2 class="sec">按章节复习</h2><div class="stack ch-grid">';
    CHS.forEach(function (c) {
      var st = chStat(c.no);
      var pc = st.acc === null ? "未作答" : "正确率 " + st.acc + "%";
      h += '<button class="btn wide ch-btn" data-ch="' + c.no + '">' +
        '<span class="ch-name">第' + c.no + '章 ' + c.name + '</span>' +
        '<span class="ch-meta">' + c.count + " 题 · " + pc + "</span></button>";
    });
    h += "</div>";

    h += '<h2 class="sec">模拟考</h2><div class="card">' +
      '<div class="row"><div class="grow"><div style="font-weight:700">30 单选 + 15 判断 + 5 填空</div>' +
      '<div class="xs mut">满分 100 · 及格线 ' + cfg.pass + " · " +
      (cfg.minutes ? cfg.minutes + " 分钟" : "不限时") + "</div></div>" +
      '<button class="btn pri sm" data-go="exam">开考</button></div></div>';

    h += '<h2 class="sec">进度</h2><div class="card">' +
      '<div class="bar"><span class="nm">已覆盖</span><span class="bg"><i style="width:' + pr.pct + '%"></i></span>' +
      '<span class="n">' + pr.pct + "%</span></div>" +
      '<div class="xs mut" style="margin-top:8px">题库共 ' + TOTAL + " 题：单选 " + QB.counts.single +
      " · 判断 " + QB.counts.judge + " · 填空 " + QB.counts.fill + "</div></div>";
    return h;
  }
  function bindHome() {
    document.querySelectorAll("[data-go]").forEach(function (b) {
      b.onclick = function () { start(b.dataset.go); };
    });
    document.querySelectorAll("[data-type]").forEach(function (b) {
      b.onclick = function () { start("type", "", b.dataset.type); };
    });
    document.querySelectorAll("[data-ch]").forEach(function (b) {
      b.onclick = function () { start("chapter", "", "", Number(b.dataset.ch)); };
    });
  }

  /* ---------------- 视图：答题 ---------------- */
  function vQuiz() {
    var it = cur();
    if (!it) return '<div class="empty">没有题</div>';
    var q = BY[it.id];
    var p = P(it.id);
    var n = S.queue.length;
    var shown = revealNow() && it.answered;
    var h = "";

    h += '<div class="qtop">' +
      '<button class="nav" id="prev"' + (S.i === 0 ? " disabled" : "") + ">←</button>" +
      '<div class="track"><i style="width:' + Math.round((S.i + 1) / n * 100) + '%"></i></div>' +
      '<span class="count"><b>' + (S.i + 1) + "</b>/" + n + "</span>" +
      '<button class="nav" id="sheet">▦</button></div>';

    h += '<div class="qcard"><div class="tags">' +
      '<span class="tag t1">' + ({ single: "单选", judge: "判断", fill: "填空" })[q.type] + "</span>" +
      '<span class="tag">' + esc(chTitle(q.chapter)) + "</span>" +
      '<span class="tag">' + esc(q.src) + "</span>" +
      (p.wrong > 0 ? '<span class="tag hot">错 ' + p.wrong + " 次</span>" : "") +
      (p.fav ? '<span class="tag t2">★ 已收藏</span>' : "") +
      "</div>";
    h += '<div class="stem"><span class="no">' + (S.i + 1) + " / " + n + " · " + esc(S.label) + "</span>" +
      esc(q.stem) + "</div>";

    if (q.type === "single") {
      h += '<div class="opts">';
      q.options.forEach(function (o, i) {
        var c = "opt";
        if (shown) {
          c += " lock";
          if (i === q.answer) c += " ok";
          else if (it.sel === i) c += " no";
        } else if (it.sel === i) c += " sel";
        h += '<button class="' + c + '" data-opt="' + i + '"><span class="k">' + LET[i] + "</span>" +
          '<span class="v">' + esc(o) + "</span></button>";
      });
      h += "</div>";
    } else if (q.type === "judge") {
      h += '<div class="opts">';
      [[1, "正确", "✓"], [0, "错误", "✗"]].forEach(function (x) {
        var i = x[0] === 1 ? 0 : 1;
        var val = x[0];
        var c = "opt";
        if (shown) {
          c += " lock";
          if ((q.answer ? 1 : 0) === val) c += " ok";
          else if (it.sel === val) c += " no";
        } else if (it.sel === val) c += " sel";
        h += '<button class="' + c + '" data-judge="' + val + '"><span class="k">' + x[2] + "</span>" +
          '<span class="v">' + x[1] + "</span></button>";
      });
      h += "</div>";
    } else {
      h += '<div class="fillbox"><input id="fillIn" type="text" placeholder="在此输入答案，回车提交" ' +
        (it.answered || it.pending ? "disabled" : "") +
        ' value="' + esc(it.input || "") + '"></div>';
      if (!it.answered && !it.pending) {
        h += '<div style="margin-top:10px"><button class="btn pri wide" id="fillGo">提交答案</button></div>';
      }
    }

    // 判定面板：只要作答过就出现，且永远包含正确答案
    if (it.pending) {
      h += '<div class="verdict"><div class="vt">' + "对照答案自判" + "</div>" +
        '<div class="ansrow"><span class="k">参考答案：</span>' + esc(it.correctText) + "</div>" +
        expHTML(q) +
        '<div class="stack" style="margin-top:10px"><div class="grid2">' +
        '<button class="btn sm" id="selfOk">算我对</button>' +
        '<button class="btn sm" id="selfNo">算我错</button></div></div></div>';
    } else if (shown) {
      var okk = it.ok;
      h += '<div class="verdict"><div class="vt ' + (okk ? "y" : "n") + '">' +
        (okk ? "✓ 答对了" : "✗ 答错了") + "</div>" +
        '<div class="ansrow"><span class="k">正确答案：</span>' + esc(it.correctText) + "</div>";
      h += expHTML(q);
      if (q.type === "fill" && it.given) {
        h += '<div class="xs mut" style="margin-top:6px">你的答案：' + esc(it.given) + "</div>";
      }
      h += '<div class="vmeta">' +
        '<span class="pill ' + (okk ? "g" : "r") + '">' + (okk ? "+1 答对" : "+1 答错") + "</span>" +
        '<span class="pill">' + (p.wrong > 0 ? "本题累计错 " + p.wrong + " 次" : "本题尚未答错") + "</span>" +
        '<span class="pill">' + esc(q.src) + "</span>" +
        "</div></div>";
    }

    h += "</div>";
    return h;
  }

  function bindQuiz() {
    var it = cur();
    if (!it) return;
    var q = BY[it.id];
    var pv = document.getElementById("prev");
    if (pv) pv.onclick = prev;
    var sh = document.getElementById("sheet");
    if (sh) sh.onclick = openSheet;

    if (!it.answered && !it.pending) {
      document.querySelectorAll("[data-opt]").forEach(function (b) {
        b.onclick = function () { answer(it, Number(b.dataset.opt), ""); };
      });
      document.querySelectorAll("[data-judge]").forEach(function (b) {
        b.onclick = function () { answer(it, Number(b.dataset.judge), ""); };
      });
      var fi = document.getElementById("fillIn");
      var fg = document.getElementById("fillGo");
      if (fi && fg) {
        fg.onclick = function () { answer(it, null, fi.value); };
        fi.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); answer(it, null, fi.value); } };
      }
    }
    var so = document.getElementById("selfOk");
    if (so) so.onclick = function () { selfJudge(false); };
    var sn = document.getElementById("selfNo");
    if (sn) sn.onclick = function () { selfJudge(true); };

    var dock = document.getElementById("dock");
    if (!dock) return;
    if (it.answered || it.pending) {
      var last = S.i + 1 >= S.queue.length;
      dock.innerHTML = '<div class="in"><button class="btn pri wide" id="cont">' +
        (last ? (isExam() ? "交卷" : "查看结果") : "下一题") + "</button></div>";
      document.getElementById("cont").onclick = next;
    } else {
      dock.innerHTML = "";
    }
  }

  /* ---------------- 答题卡 ---------------- */
  function openSheet() {
    var exam = isExam() && !(S.exam && S.exam.submitted);
    var h = '<div class="modal"><div class="row"><b class="grow">答题卡</b>' +
      '<span class="xs mut">' + (exam ? "实心=已答" : "绿=对 红=错") + "</span>" +
      '<button class="btn sm gh" id="mclose">关闭</button></div><div class="keys">';
    S.queue.forEach(function (it, i) {
      var c = [];
      if (it.answered) {
        c.push(it.ok ? "r" : "w");
      } else if (!exam) {
        var pp = P(it.id);
        if (pp.seen) {
          // 老数据没有 last 字段，用"是否错过"推断
          var good = typeof pp.last === "boolean" ? pp.last : (pp.wrong === 0 && pp.right > 0);
          var bad = typeof pp.last === "boolean" ? !pp.last : (pp.wrong > 0);
          if (good) c.push("r");
          else if (bad) c.push("w");
        }
      }
      if (i === S.i) c.push("cur");
      h += '<button class="' + c.join(" ") + '" data-j="' + i + '">' + (i + 1) + "</button>";
    });
    h += "</div></div>";
    var m = document.getElementById("modal");
    m.innerHTML = '<div class="mask">' + h + "</div>";
    document.getElementById("mclose").onclick = closeModal;
    m.querySelectorAll("[data-j]").forEach(function (b) {
      b.onclick = function () {
        S.i = Number(b.dataset.j);
        closeModal(); render(); window.scrollTo(0, 0);
      };
    });
  }
  function closeModal() { document.getElementById("modal").innerHTML = ""; }

  /* ---------------- 汇总 ---------------- */
  function vSummary() {
    var done = S.queue.filter(function (x) { return x.answered; }).length;
    var right = S.queue.filter(function (x) { return x.answered && x.ok; }).length;
    var acc = done ? Math.round(right / done * 100) : 0;
    var miss = S.queue.filter(function (x) { return x.answered && !x.ok; });
    S._miss = miss;
    var sec = Math.round((Date.now() - S.startAt) / 1000);
    var h = '<div class="card"><div class="k4">' +
      "<div><b>" + acc + "%</b><span>正确率</span></div>" +
      "<div><b>" + done + "/" + S.queue.length + "</b><span>已答/总题</span></div>" +
      "<div><b>" + miss.length + "</b><span>答错</span></div>" +
      "<div><b>" + Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0") + "</b><span>用时</span></div>" +
      "</div></div>" +
      '<div class="stack" style="margin-top:14px">' +
      '<button class="btn pri wide" id="again">再来一组</button>' +
      (miss.length ? '<button class="btn wide" id="redo">重刷错题（' + miss.length + "）</button>" : "") +
      '<button class="btn gh wide" id="home">返回首页</button></div>';
    return h;
  }
  function bindSummary() {
    var a = document.getElementById("again");
    if (a) a.onclick = function () { start(S.mode === "summary" ? "random" : S.mode, "", S.typeFilter); };
    var r = document.getElementById("redo");
    if (r) r.onclick = function () {
      var ids = S._miss.map(function (x) { return x.id; });
      S = { mode: "wrong", label: "本轮错题", queue: ids.map(function (id) {
        return { id: id, sel: null, input: "", answered: false, ok: null }; }),
        i: 0, locked: false, sel: null, input: "", startAt: Date.now(), exam: null };
      view = "quiz"; render();
    };
    var hm = document.getElementById("home");
    if (hm) hm.onclick = function () { view = "home"; render(); };
  }

  /* ---------------- 模拟考交卷 ---------------- */
  function finishExam() {
    var ex = S.exam;
    if (!ex) { view = "home"; render(); return; }
    ex.submitted = true;
    var got = 0, full = 0;
    S.queue.forEach(function (it) {
      var q = BY[it.id];
      var pt = ex.pts[q.type] || 2;
      full += pt;
      if (it.ok) got += pt;
    });
    ex.got = got; ex.full = full;
    examHist.push({ at: Date.now(), got: got, full: full });
    examHist = examHist.slice(-40);
    save(K.exam, examHist);
    view = "examResult";
    render();
    window.scrollTo(0, 0);
  }
  function vExamResult() {
    var ex = S.exam || { got: 0, full: 100 };
    var pass = ex.got >= cfg.pass;
    var h = '<div class="hero"><h1>' + ex.got + '<span style="font-size:.5em"> / ' + ex.full + "</span></h1>" +
      '<span class="sub">' + (pass ? "已达及格线 " : "未达及格线 ") + cfg.pass + " 分</span></div>";
    var miss = S.queue.filter(function (x) { return !x.ok; });
    h += '<h2 class="sec">错题（' + miss.length + "）</h2>";
    if (!miss.length) h += '<div class="empty">全对，很强</div>';
    else {
      miss.forEach(function (it) {
        var q = BY[it.id];
        h += '<div class="item"><div class="s">' + esc(q.stem) + "</div>" +
          '<div class="m"><span class="pill r">错 ' + P(q.id).wrong + " 次</span>" +
          '<span class="pill">正确答案 ' + esc(correctTextOf(q)) + "</span></div>" +
          expHTML(q) + "</div>";
      });
    }
    h += '<div class="stack" style="margin-top:16px">' +
      '<button class="btn pri wide" id="redoMiss">重做错题</button>' +
      '<button class="btn gh wide" id="home2">返回首页</button></div>';
    return h;
  }
  function bindExamResult() {
    var a = document.getElementById("redoMiss");
    if (a) a.onclick = function () {
      var ids = S.queue.filter(function (x) { return !x.ok; }).map(function (x) { return x.id; });
      if (!ids.length) { toast("没有错题"); return; }
      S = { mode: "wrong", label: "模考错题", queue: ids.map(function (id) {
        return { id: id, sel: null, input: "", answered: false, ok: null }; }),
        i: 0, locked: false, sel: null, input: "", startAt: Date.now(), exam: null };
      view = "quiz"; render();
    };
    var b = document.getElementById("home2");
    if (b) b.onclick = function () { view = "home"; render(); };
  }

  /* ---------------- 错题本 ---------------- */
  function vWrong() {
    var all = wrongIds().map(function (id) { return BY[id]; });
    if (!all.length) {
      return '<div class="empty"><div class="mk">✓</div><div>错题本是空的</div>' +
        '<div class="sm" style="margin-top:6px">答错的题会自动进来，连续答对 2 次移出</div></div>';
    }
    // 按章分组，组内按错误次数降序
    var byCh = {};
    all.forEach(function (q) {
      (byCh[q.chapter] = byCh[q.chapter] || []).push(q);
    });
    var h = '<div class="card"><div class="row"><div class="grow">' +
      '<div style="font-weight:700">错题 · ' + all.length + " 题</div>" +
      '<div class="xs mut">连续答对 2 次自动移出，历史错误次数保留</div></div>' +
      '<button class="btn pri sm" id="runWrong">开始重刷</button></div></div>';

    h += '<h2 class="sec">按章节</h2><div class="stack ch-grid">';
    Object.keys(byCh).map(Number).sort(function (x, y) { return x - y; }).forEach(function (no) {
      var arr = byCh[no].slice().sort(function (x, y) { return P(y.id).wrong - P(x.id).wrong; });
      var top = P(arr[0].id).wrong;
      h += '<button class="btn wide ch-btn" data-chw="' + no + '">' +
        '<span class="ch-name">第' + no + '章 ' + (CHS.filter(function (c) { return c.no === no; })[0] || {}).name +
        '</span><span class="ch-meta">' + arr.length + " 题 · 最多错 " + top + " 次</span></button>";
    });
    h += "</div>";

    h += '<div class="xs mut" style="margin-top:10px">点章节：只刷该章错题，按错误次数从多到少；' +
      "点上方「开始重刷」：全部错题，同样按错误次数排序。</div>";
    return h;
  }

  function bindWrong() {
    var rw = document.getElementById("runWrong");
    if (rw) rw.onclick = function () { start("wrong"); };
    document.querySelectorAll("[data-chw]").forEach(function (b) {
      b.onclick = function () { start("wrongch", "", "", Number(b.dataset.chw)); };
    });
    document.querySelectorAll("[data-one]").forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.one;
        S = { mode: "wrong", label: "单题重做", queue: [{ id: id, sel: null, input: "", answered: false, ok: null }],
          i: 0, locked: false, sel: null, input: "", startAt: Date.now(), exam: null };
        view = "quiz"; render();
      };
    });
    document.querySelectorAll("[data-del]").forEach(function (b) {
      b.onclick = function () {
        var p = P(b.dataset.del);
        p.ws = 2; saveP(); render(); toast("已移出错题本（历史错误次数保留）");
      };
    });
  }

  /* ---------------- 统计 ---------------- */
  function vStats() {
    var R = 0, W = 0, done = 0;
    var byType = { single: [0, 0], judge: [0, 0], fill: [0, 0] };
    Q.forEach(function (q) {
      var p = P(q.id);
      R += p.right; W += p.wrong;
      if (p.seen) done++;
      byType[q.type][0] += p.right;
      byType[q.type][1] += p.right + p.wrong;
    });
    var acc = (R + W) ? Math.round(R / (R + W) * 100) : 0;
    var h = '<div class="k4">' +
      "<div><b>" + R + "</b><span>累计答对</span></div>" +
      "<div><b>" + W + "</b><span>累计答错</span></div>" +
      "<div><b>" + acc + "%</b><span>总正确率</span></div>" +
      "<div><b>" + done + "/" + TOTAL + "</b><span>已答过</span></div></div>";

    h += '<h2 class="sec">分题型正确率</h2><div class="card"><div class="bars">';
    [["single", "单选题"], ["judge", "判断题"], ["fill", "填空题"]].forEach(function (x) {
      var r = byType[x[0]][0], t = byType[x[0]][1];
      var pc = t ? Math.round(r / t * 100) : 0;
      h += '<div class="bar"><span class="nm">' + x[1] + "</span>" +
        '<span class="bg"><i style="width:' + pc + '%"></i></span>' +
        '<span class="n">' + (t ? pc + "%" : "—") + "</span></div>";
    });
    h += "</div></div>";

    h += '<h2 class="sec">分章节正确率</h2><div class="card"><div class="bars">';
    CHS.forEach(function (c) {
      var st = chStat(c.no);
      var pc = st.acc === null ? 0 : st.acc;
      h += '<div class="bar"><span class="nm">第' + c.no + "章</span>" +
        '<span class="bg"><i style="width:' + pc + '%"></i></span>' +
        '<span class="n">' + (st.acc === null ? "—" : pc + "%") + "</span></div>";
    });
    h += "</div></div>";

    var days = [];
    var now = new Date(); now.setHours(0, 0, 0, 0);
    for (var i = 6; i >= 0; i--) {
      var d = new Date(now); d.setDate(d.getDate() - i);
      days.push({ d: d, n: (daily[dkey(d)] || {}).n || 0 });
    }
    var mx = Math.max.apply(null, [1].concat(days.map(function (x) { return x.n; })));
    h += '<h2 class="sec">最近 7 天</h2><div class="card"><div class="spark">';
    days.forEach(function (x) {
      h += '<div title="' + dkey(x.d) + "：" + x.n + ' 题"><i style="height:' +
        Math.max(2, Math.round(x.n / mx * 50)) + 'px"></i><span>' +
        (x.d.getMonth() + 1) + "/" + x.d.getDate() + "</span></div>";
    });
    h += "</div></div>";

    var hot = Q.filter(function (q) { return P(q.id).wrong > 0; })
      .sort(function (a, b) { return P(b.id).wrong - P(a.id).wrong; }).slice(0, 10);
    h += '<h2 class="sec">最常错的题</h2>';
    if (!hot.length) h += '<div class="card sm mut">还没有答错记录</div>';
    else {
      h += '<div class="card">';
      hot.forEach(function (q) {
        h += '<div class="item"><div class="s">' + esc(q.stem) + "</div>" +
          '<div class="m"><span class="pill r">错 ' + P(q.id).wrong + " 次</span>" +
          '<span class="pill">' + ({ single: "单选", judge: "判断", fill: "填空" })[q.type] + "</span>" +
          '<span class="pill">' + esc(q.src) + "</span></div></div>";
      });
      h += "</div>";
    }
    h += '<div style="margin-top:16px"><button class="btn dg wide" id="reset">清空全部记录</button></div>';
    return h;
  }
  function bindStats() {
    var b = document.getElementById("reset");
    if (b) b.onclick = function () {
      if (!confirm("清空全部刷题记录？错题本与统计会归零，题库不变。")) return;
      prog = {}; daily = {}; examHist = []; cursor = "";
      saveP(); save(K.daily, daily); save(K.exam, []); save(K.cur, "");
      render(); toast("已清空");
    };
  }

  /* ---------------- 设置 ---------------- */
  function vMe() {
    function sw(k, t, d) {
      return '<button class="sw" data-tg="' + k + '"><span class="tx"><span>' + t + "</span>" +
        (d ? '<span class="d">' + d + "</span>" : "") + '</span><span class="tg ' +
        (cfg[k] ? "on" : "") + '"></span></button>';
    }
    var h = '<h2 class="sec">刷题</h2><div class="card">' +
      sw("auto", "答对自动下一题", "答错时停留") +
      sw("shuffle", "选项乱序", "防止背位置（仅练习模式）") +
      sw("sound", "答题音效") +
      "</div>";

    

    h += '<h2 class="sec">模拟考</h2><div class="card">' +
      '<label class="f">及格线</label><input type="number" id="pass" min="0" max="100" value="' + cfg.pass + '">' +
      '<label class="f">时长（分钟，0 = 不限时）</label>' +
      '<input type="number" id="minutes" min="0" max="180" value="' + cfg.minutes + '">' +
      sw("revealInExam", "模拟考中即时揭晓答案", "默认关闭，交卷后统一看") +
      "</div>";

    var SKINS = [
      ["cinnabar", "朱砂", "#F1EADC", "#1E1A14", "#B23A2B"],
      ["amber", "琥珀", "#F3EEE1", "#1F1B13", "#A2611C"],
      ["moss", "墨绿", "#EFEDE3", "#1B1F1A", "#14524A"],
      ["terminal", "终端", "#0C1210", "#39D353", "#39D353"]
    ];
    h += '<h2 class="sec">外观</h2><div class="card">' +
      '<div class="skins">' +
      SKINS.map(function (s) {
        return '<button class="sk ' + (cfg.skin === s[0] ? "on" : "") + '" data-sk="' + s[0] + '">' +
          '<span class="pv" style="background:' + s[2] + ';border-color:' + s[3] + '"><i style="background:' + s[4] + '"></i></span>' +
          s[1] + "</button>";
      }).join("") +
      "</div>" +
      '<label class="f">正文字号 ' + cfg.font + "px</label>" +
      '<input type="range" id="font" min="14" max="21" step="1" value="' + cfg.font + '">' +
      "</div>";

    h += '<h2 class="sec">数据</h2><div class="card">' +
      '<div class="sm mut">' + TOTAL + " 题 · 已刷 " +
      Q.filter(function (q) { return P(q.id).seen; }).length + " 题 · 错题 " + wrongIds().length + " 题</div>" +
      '<div class="sm mut" style="margin-top:5px">' + (storeOK ? "进度存在本机浏览器" : "⚠ 本地存储不可用，刷新即丢失") + "</div>" +
      '<div class="grid2" style="margin-top:12px">' +
      '<button class="btn sm" id="exp">导出备份</button>' +
      '<button class="btn sm" id="imp">恢复备份</button></div></div>';

    h += '<h2 class="sec">快捷键（电脑）</h2><div class="card sm mut">' +
      "<div><code>A</code>–<code>D</code> 或 <code>1</code>–<code>4</code> 选择</div>" +
      "<div><code>←</code> 上一题　<code>Enter</code> 下一题</div></div>";
    return h;
  }
  function bindMe() {
    document.querySelectorAll("[data-sk]").forEach(function (b) {
      b.onclick = function () { cfg.skin = b.dataset.sk; saveCfg(); applyTheme(); render(); };
    });
    document.querySelectorAll("[data-tg]").forEach(function (t) {
      t.onclick = function () { cfg[t.dataset.tg] = !cfg[t.dataset.tg]; saveCfg(); render(); };
    });
    var pf = document.getElementById("pass");
    if (pf) pf.onchange = function () { cfg.pass = Math.max(0, Math.min(100, Number(pf.value) || 60)); saveCfg(); toast("及格线 " + cfg.pass); };
    var mn = document.getElementById("minutes");
    if (mn) mn.onchange = function () { cfg.minutes = Math.max(0, Number(mn.value) || 0); saveCfg(); toast(cfg.minutes ? cfg.minutes + " 分钟" : "不限时"); };
    var fr = document.getElementById("font");
    if (fr) {
      fr.oninput = function () {
        cfg.font = Number(fr.value);
        document.documentElement.style.setProperty("--fs", cfg.font + "px");
        var lb = fr.previousElementSibling;
        if (lb) lb.textContent = "正文字号 " + cfg.font + "px";
      };
      fr.onchange = saveCfg;
    }
    var ex = document.getElementById("exp");
    if (ex) ex.onclick = exportBackup;
    var im = document.getElementById("imp");
    if (im) im.onclick = importBackup;
  }

  function exportBackup() {
    var text = JSON.stringify({ app: "ai-quiz", v: 1, prog: prog, daily: daily, cfg: cfg, exam: examHist, cursor: cursor }, null, 1);
    try {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      a.download = "刷题记录-" + dkey() + ".json";
      document.body.appendChild(a); a.click();
      setTimeout(function () { a.remove(); }, 2000);
      toast("已导出");
    } catch (e) { toast("导出失败"); }
  }
  function importBackup() {
    var inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".json,application/json";
    inp.onchange = function () {
      var f = inp.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var d;
        try { d = JSON.parse(String(rd.result)); } catch (e) { d = null; }
        if (!d || typeof d !== "object") { toast("文件格式不对"); return; }
        if (!confirm("恢复备份会覆盖本机现有进度，继续？")) return;
        if (d.prog && typeof d.prog === "object") prog = d.prog;
        if (d.daily && typeof d.daily === "object") daily = d.daily;
        if (d.cfg && typeof d.cfg === "object") cfg = Object.assign(cfg, d.cfg);
        if (Array.isArray(d.exam)) examHist = d.exam;
        if (typeof d.cursor === "string") cursor = d.cursor;
        saveP(); save(K.daily, daily); saveCfg(); save(K.exam, examHist); save(K.cur, cursor);
        applyTheme(); render(); toast("已恢复");
      };
      rd.readAsText(f, "utf-8");
    };
    inp.click();
  }

  /* ---------------- 路由 ---------------- */
  function render() {
    var h = "";
    if (view === "home") h = vHome();
    else if (view === "quiz") h = vQuiz();
    else if (view === "summary") h = vSummary();
    else if (view === "examResult") h = vExamResult();
    else if (view === "wrong") h = vWrong();
    else if (view === "stats") h = vStats();
    else if (view === "me") h = vMe();
    app.innerHTML = '<div class="wrap">' + h + "</div>";

    var dock = document.getElementById("dock");
    if (view !== "quiz") dock.innerHTML = "";

    if (view === "home") bindHome();
    else if (view === "quiz") bindQuiz();
    else if (view === "summary") bindSummary();
    else if (view === "examResult") bindExamResult();
    else if (view === "wrong") bindWrong();
    else if (view === "stats") bindStats();
    else if (view === "me") bindMe();

    document.querySelectorAll(".tabs button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.v === view ||
        (view === "quiz" && b.dataset.v === "home") ||
        (view === "summary" && b.dataset.v === "home") ||
        (view === "examResult" && b.dataset.v === "home"));
    });
    if (!storeOK) {
      app.insertAdjacentHTML("afterbegin",
        '<div class="card" style="border-color:var(--warn);margin-bottom:12px">' +
        '<div class="sm" style="color:var(--warn)">本地存储不可用，关闭页面后进度会丢失</div></div>');
    }
  }

  /* ---------------- 主题 / 键盘 ---------------- */
  function applyTheme() {
    var OK = ["cinnabar", "amber", "moss", "terminal"];
    if (OK.indexOf(cfg.skin) < 0) cfg.skin = "cinnabar";
    document.documentElement.setAttribute("data-skin", cfg.skin);
    document.documentElement.setAttribute("data-theme", cfg.theme);
    document.documentElement.style.setProperty("--fs", cfg.font + "px");
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", ({ cinnabar: "#B23A2B", amber: "#8E5416", moss: "#14524A", terminal: "#0C1210" })[cfg.skin] || "#B23A2B");
  }

  document.addEventListener("keydown", function (e) {
    if (document.getElementById("modal").innerHTML) {
      if (e.key === "Escape") closeModal();
      return;
    }
    if (view !== "quiz") return;
    var it = cur(); if (!it) return;
    var q = BY[it.id];
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) {
      if (e.key === "Enter") { e.preventDefault(); var c = document.getElementById("cont"); if (c) c.click(); }
      return;
    }
    if (e.key === "ArrowLeft") { var p = document.getElementById("prev"); if (p && !p.disabled) p.click(); return; }
    if (e.key === "Enter") { var c2 = document.getElementById("cont"); if (c2) c2.click(); return; }
    if (it.answered || it.pending) return;
    var i = -1;
    if (/^[a-dA-D]$/.test(e.key)) i = e.key.toUpperCase().charCodeAt(0) - 65;
    else if (/^[1-4]$/.test(e.key)) i = Number(e.key) - 1;
    if (q.type === "single" && i >= 0 && i < 4) answer(it, i, "");
    else if (q.type === "judge" && (i === 0 || i === 1)) answer(it, i === 0 ? 1 : 0, "");
  });

  document.querySelectorAll(".tabs button").forEach(function (b) {
    b.onclick = function () {
      view = b.dataset.v;
      render();
      window.scrollTo(0, 0);
      if (view === "home" && S.queue.length && !S.locked) { /* 保留当前队列 */ }
    };
  });

  var _chip = document.querySelector(".chip");
  if (_chip) _chip.textContent = TOTAL + " 题";
  applyTheme();
  render();
})();
