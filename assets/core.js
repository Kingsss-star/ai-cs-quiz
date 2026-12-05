/* 纯逻辑：判分与错误计数。浏览器与 Node 自检共用，避免两处实现走样 */
(function (g) {
  "use strict";

  function normFill(s) {
    s = String(s == null ? "" : s);
    s = s.replace(/[\uFF01-\uFF5E]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0);
    });
    s = s.replace(/\u3000/g, " ");
    s = s.replace(/\s+/g, "");
    s = s.replace(/[。．.，,；;：:、！!？?"'“”‘’（）()\[\]【】]/g, "");
    return s.toLowerCase();
  }

  var LET = "ABCD";

  function correctTextOf(q) {
    if (q.type === "single") return LET[q.answer] + "．" + q.options[q.answer];
    if (q.type === "judge") return q.answer ? "正确" : "错误";
    return q.answer[0];
  }

  /* 返回 { ok: true|false|null, correctText, given? }
     ok === null 表示该题需用户自判（多空填空） */
  function judge(q, sel, input) {
    var ct = correctTextOf(q);
    if (q.type === "single") return { ok: sel === q.answer, correctText: ct };
    if (q.type === "judge") return { ok: sel === (q.answer ? 1 : 0), correctText: ct };
    if (q.self) return { ok: null, correctText: ct };
    var got = normFill(input);
    var ok = q.answer.some(function (a) { return normFill(a) === got; });
    return { ok: ok, correctText: ct, given: String(input == null ? "" : input).trim() };
  }

  /* 记录一次作答：seen/right/wrong 只增；ws 连续答对计数（达 2 移出错题本） */
  function record(p, ok) {
    p.seen = (p.seen || 0) + 1;
    if (ok) { p.right = (p.right || 0) + 1; p.ws = (p.ws || 0) + 1; }
    else { p.wrong = (p.wrong || 0) + 1; p.ws = 0; }
    return p;
  }

  g.QCore = { normFill: normFill, correctTextOf: correctTextOf, judge: judge, record: record, LET: LET };
})(typeof window !== "undefined" ? window : globalThis);
