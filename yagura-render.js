/*!
 * やぐらくんPro 埋め込み表示プログラム（yagura-render.js）
 * Web用データ（大会JSON）から、リンク付きのやぐら（SVG）を作る。
 * やぐらくんPro（yagura_pro.html）のプレビューと、公開用の表示ページ（index.html）で共通に使う。
 * ※ このファイルは yagura_pro.html の「表示用ファイルを書き出す」で出力される。直接編集しないこと。
 */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';
  // ── 見た目の定数（やぐらくん本体の左側タイプと同じ値）──
  var HEADER_H = 80, NAME_W = 188;
  var RED = '#c0392b', GRAY = '#555';
  var FONT = "'Hiragino Kaku Gothic ProN','Hiragino Sans',Meiryo,'Noto Sans JP',sans-serif";

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function r1(v) { return Math.round(v * 10) / 10; }
  // 文字幅の見積もり（全角=1文字分、半角=0.6文字分、空白=0.3文字分）
  function textW(s, fs) {
    var w = 0, a = Array.from(String(s || ''));
    for (var i = 0; i < a.length; i++) {
      var c = a[i].charCodeAt(0);
      w += c === 32 ? 0.3 : (c < 0x2E80 ? 0.6 : 1);
    }
    return w * fs;
  }
  // URL に計測用パラメータ（?yagura=大会ID_team など）を付ける
  function withParam(url, value) {
    if (!url || !value) return url;
    var hash = '', i = url.indexOf('#');
    if (i >= 0) { hash = url.slice(i); url = url.slice(0, i); }
    return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'yagura=' + encodeURIComponent(value) + hash;
  }
  function roundLabels(nr) {
    if (nr === 3) return ['1回戦', '準決勝', '決勝'];
    if (nr === 4) return ['1回戦', '2回戦', '準決勝', '決勝'];
    var a = [];
    for (var i = 0; i < nr; i++) a.push(i === nr - 1 ? '決勝' : i === nr - 2 ? '準決勝' : (i + 1) + '回戦');
    return a;
  }

  function render(D, opt) {
    opt = opt || {};
    var target = opt.target || '_top';
    var L = D.layout || {};
    var n = D.numTeams, nr = Math.log2(n);
    var RW = L.roundW > 0 ? L.roundW : 50, RH = L.baseRH > 0 ? L.baseRH : 30;
    var fs = L.fontSize > 0 ? L.fontSize : (n > 128 ? 15 : n > 64 ? 16 : n > 32 ? 17 : n > 16 ? 18 : 19);
    var sfs = L.scoreFontSize > 0 ? L.scoreFontSize : (n > 64 ? 14 : n > 16 ? 16 : 18);
    var cfs = L.champFontSize > 0 ? L.champFontSize : (n > 16 ? 19 : 22);
    var nbc = L.nameBoxChars > 0 ? L.nameBoxChars : 8;
    var wLW = n > 64 ? 2.5 : n > 32 ? 3 : 4, bLW = n > 64 ? 1 : 1.5;
    var M = D.matches || {}, links = D.teamLinks || {}, opts = D.options || {}, sched = D.schedule || {};
    var tid = D.trackingId || D.id || '';
    var labels = roundLabels(nr);
    var trims = D.trimRects || [];
    function inTrim(x, y) {
      for (var i = 0; i < trims.length; i++) { var t = trims[i]; if (x >= t.x1 && x <= t.x2 && y >= t.y1 && y <= t.y2) return true; }
      return false;
    }
    function teamUrl(name) { return links[name] ? withParam(links[name], tid ? tid + '_team' : '') : null; }
    function matchUrl(u) { return u ? withParam(u, tid ? tid + '_match' : '') : null; }
    function aOpen(url, cls, title) {
      return '<a class="yg-link ' + cls + '" href="' + esc(url) + '" target="' + target + '"' + (target === '_blank' ? ' rel="noopener"' : '') + '><title>' + esc(title) + '</title>';
    }

    // ── スロット（シード=1、通常=2）──
    var slots = [];
    for (var m = 0; m < n / 2; m++) {
      var mm = M['1_' + m];
      if (mm && mm.isBye) slots.push({ type: 'seed', m: m });
      else { slots.push({ type: 'team', idx: m * 2 }); slots.push({ type: 'team', idx: m * 2 + 1 }); }
    }
    function slotY(si) { return HEADER_H + (si + 0.5) * RH; }
    function teamY(idx) { for (var i = 0; i < slots.length; i++) if (slots[i].type === 'team' && slots[i].idx === idx) return slotY(i); return HEADER_H + (idx + 0.5) * RH; }
    function seedY(m) { for (var i = 0; i < slots.length; i++) if (slots[i].type === 'seed' && slots[i].m === m) return slotY(i); return null; }
    function midY(r, m) {
      if (r === 0) return teamY(m);
      if (r === 1) { var x = M['1_' + m]; return x && x.isBye ? seedY(m) : (teamY(m * 2) + teamY(m * 2 + 1)) / 2; }
      return (midY(r - 1, m * 2) + midY(r - 1, m * 2 + 1)) / 2;
    }
    function roundX(r) { return NAME_W + r * RW; }

    var W = NAME_W + (nr + 1) * RW + 160;
    var H = HEADER_H + slots.length * RH + 50;
    var minX = 0;
    var body = [], links2 = [];
    function line(x1, y1, x2, y2, c, w) {
      body.push('<line x1="' + r1(x1) + '" y1="' + r1(y1) + '" x2="' + r1(x2) + '" y2="' + r1(y2) + '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"/>');
    }

    // ── 校名（均等割り）：全角1文字=fs幅とみなし1文字ずつ位置を指定 ──
    function nameText(name, boxRight, y) {
      var chars = Array.from(name || ''), boxW = fs * nbc, boxLeft = boxRight - boxW;
      var base = ' y="' + r1(y) + '" font-size="' + fs + '" dominant-baseline="central" fill="#222"';
      if (!chars.length) return '';
      if (chars.length === 1) return '<text x="' + r1(boxLeft + boxW / 2) + '"' + base + ' text-anchor="middle">' + esc(name) + '</text>';
      if (textW(name, fs) > boxW * 0.97 || chars.length > Math.round(nbc))
        return '<text x="' + r1(boxLeft) + '"' + base + ' textLength="' + r1(boxW) + '" lengthAdjust="spacingAndGlyphs">' + esc(name) + '</text>';
      var ws = chars.map(function (c) { return textW(c, fs); }), tot = ws.reduce(function (a, b) { return a + b; }, 0);
      var gap = (boxW - tot) / (chars.length - 1), xs = [], cx = boxLeft;
      for (var i = 0; i < chars.length; i++) { xs.push(r1(cx)); cx += ws[i] + gap; }
      return '<text x="' + xs.join(' ') + '"' + base + '>' + esc(name) + '</text>';
    }
    function teamCell(name, y) {
      var t = nameText(name, NAME_W - 5, y);
      var url = teamUrl(name), bx = NAME_W - 5 - fs * nbc;
      if (!url || inTrim(bx + fs * nbc / 2, y)) return t;
      links2.push(aOpen(url, 'yg-team', name + 'の記事一覧へ') +
        '<rect class="yg-hit" x="' + r1(bx - 4) + '" y="' + r1(y - RH / 2) + '" width="' + r1(fs * nbc + 8) + '" height="' + RH + '" rx="4"/>' + t + '</a>');
      return '';
    }

    // ── 校名と入場線 ──
    for (var si = 0; si < slots.length; si++) {
      var s = slots[si], y = slotY(si);
      if (s.type === 'seed') {
        var bm = M['1_' + s.m], r2 = M['2_' + Math.floor(s.m / 2)], top = s.m % 2 === 0;
        var won = r2 && r2.winner && ((top && r2.winner === 1) || (!top && r2.winner === 2));
        body.push(teamCell(bm.byeTeam || 'シード校', y));
        line(NAME_W, y, roundX(2), y, won ? RED : GRAY, won ? wLW : bLW);
      } else {
        var rm = M['1_' + Math.floor(s.idx / 2)], isTop = s.idx % 2 === 0;
        var w1 = rm && rm.winner && ((rm.winner === 1 && isTop) || (rm.winner === 2 && !isTop));
        body.push(teamCell((D.teamNames || [])[s.idx], y));
        line(NAME_W, y, roundX(1), y, w1 ? RED : GRAY, w1 ? wLW : bLW);
      }
    }

    // ── 各試合 ──
    var lbls = D.matchLabels || {};
    for (var r = 1; r <= nr; r++) {
      var cnt = n / Math.pow(2, r), x = roundX(r);
      for (var m2 = 0; m2 < cnt; m2++) {
        var key = r + '_' + m2, mt = M[key];
        if (!mt || (r === 1 && mt.isBye)) continue;
        var yT = midY(r - 1, m2 * 2), yB = midY(r - 1, m2 * 2 + 1), yM = (yT + yB) / 2;
        if (!mt.winner) line(x, yT, x, yB, GRAY, bLW);
        else if (mt.winner === 1) { line(x, yT, x, yM, RED, wLW); line(x, yM, x, yB, GRAY, bLW); }
        else { line(x, yT, x, yM, GRAY, bLW); line(x, yM, x, yB, RED, wLW); }
        if (mt.score1 != null) {
          var half = sfs / 2 + 2, sy1 = Math.min(yT, yM - half), sy2 = Math.max(yB, yM + half);
          body.push('<text x="' + r1(x + 5) + '" y="' + r1(sy1) + '" font-size="' + sfs + '" font-weight="bold" font-family="sans-serif" dominant-baseline="central" fill="' + (mt.winner === 1 ? RED : GRAY) + '">' + esc(mt.score1) + '</text>');
          body.push('<text x="' + r1(x + 5) + '" y="' + r1(sy2) + '" font-size="' + sfs + '" font-weight="bold" font-family="sans-serif" dominant-baseline="central" fill="' + (mt.winner === 2 ? RED : GRAY) + '">' + esc(mt.score2) + '</text>');
        }
        var oc = mt.winner ? RED : GRAY, ow = mt.winner ? wLW : bLW;
        if (r < nr) line(x, yM, roundX(r + 1), yM, oc, ow);
        else {
          line(x, yM, x + 20, yM, oc, ow);
          if (mt.winner) {
            var champ = mt.winner === 1 ? mt.team1 : mt.team2, cw = textW(champ, cfs) + 16, bx2 = x + 24;
            var box = '<rect x="' + r1(bx2) + '" y="' + r1(yM - 17) + '" width="' + r1(cw) + '" height="34" rx="6" fill="#fff8e1" stroke="#f9a825" stroke-width="2"/>' +
              '<text x="' + r1(bx2 + 8) + '" y="' + r1(yM) + '" font-size="' + cfs + '" font-weight="bold" dominant-baseline="central" fill="' + RED + '">' + esc(champ) + '</text>';
            var cu = teamUrl(champ);
            if (cu && !inTrim(bx2 + cw / 2, yM)) links2.push(aOpen(cu, 'yg-team', champ + 'の記事一覧へ') + box + '</a>');
            else body.push(box);
          }
        }
        // 試合メモ
        var lb = lbls[key];
        if (lb && lb.text) {
          var lfs = lb.fontSize || 16;
          body.push('<text x="' + r1(x - 6) + '" y="' + r1(yM + lfs * 0.35) + '" font-size="' + lfs + '" font-weight="bold" text-anchor="end" fill="#000">' + esc(lb.text) + '</text>');
        }
        // 試合前の日付・球場（設定でONのときだけ）
        var sc = sched[key];
        if (opts.showSchedule && sc && !mt.winner && mt.team1 && mt.team2 && !inTrim(x, yM)) {
          var up = m2 % 2 === 0 || r === nr; // 次の縦線と重ならない側に置く
          var l1 = sc.date || '', l2 = sc.venue || '';
          var ya = up ? [yM - 17, yM - 6] : [yM + 13, yM + 24];
          [l1, l2].forEach(function (t, i) {
            if (t) body.push('<text class="yg-sched" x="' + r1(x + 5) + '" y="' + r1(ya[i]) + '" font-size="10.5" fill="#777" stroke="#fff" stroke-width="3" paint-order="stroke">' + esc(t) + '</text>');
          });
        }
        // 詳報（試合前は展望など）へのリンク
        if (mt.url && !inTrim(x, yM)) {
          var hy1 = Math.min(yT, yM - 16) - 4, hy2 = Math.max(yB, yM + 16) + 4;
          var tt = mt.winner
            ? labels[r - 1] + '　' + mt.team1 + ' ' + mt.score1 + '－' + mt.score2 + ' ' + mt.team2 + '（詳報へ）'
            : labels[r - 1] + '　' + (mt.team1 || '') + '－' + (mt.team2 || '') + '（記事へ）';
          links2.push(aOpen(matchUrl(mt.url), 'yg-match', tt) +
            '<rect class="yg-hit" x="' + r1(x - 10) + '" y="' + r1(hy1) + '" width="' + r1(Math.max(RW - 4, 30)) + '" height="' + r1(hy2 - hy1) + '" rx="5"/></a>');
        }
      }
    }

    // ── ブロック名（縦書き）──
    var blk = D.blocks;
    if (blk && blk.show && blk.items && blk.items.length) {
      var nameLeft = NAME_W - 5 - fs * nbc, lbw = 27, lcx = nameLeft - 8 - lbw / 2, s0 = 0;
      minX = Math.min(minX, lcx - lbw / 2 - 4);
      blk.items.forEach(function (it) {
        var size = Math.max(1, parseInt(it.size, 10) || 1), endSi = Math.min(s0 + size - 1, slots.length - 1);
        var yTop = HEADER_H + s0 * RH, yBot = HEADER_H + (endSi + 1) * RH, cy = (yTop + yBot) / 2, bh = yBot - yTop;
        body.push('<rect x="' + r1(lcx - lbw / 2) + '" y="' + r1(yTop + 4) + '" width="' + lbw + '" height="' + r1(bh - 8) + '" rx="6" fill="rgba(210,210,210,0.9)" stroke="#bbb" stroke-width="0.5"/>');
        var raw = it.name || '', segs = [], ci = 0;
        while (ci < raw.length) {
          var ch = raw[ci];
          if (/[0-9０-９]/.test(ch)) {
            var run = ch; ci++;
            while (ci < raw.length && /[0-9０-９]/.test(raw[ci])) { run += raw[ci]; ci++; }
            segs.push(run.length >= 2 ? { num: run.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }) } : { ch: run });
          } else { segs.push({ ch: ch }); ci++; }
        }
        if (segs.length) {
          var bfs = Math.max(7, Math.min(14, Math.floor((bh / segs.length - 1) * 0.75))), chH = bfs + 2, yc = cy - segs.length * chH / 2 + bfs * 0.85;
          segs.forEach(function (sg) {
            if (sg.ch) body.push('<text x="' + r1(lcx) + '" y="' + r1(yc) + '" font-size="' + bfs + '" font-weight="bold" text-anchor="middle" fill="#333">' + esc(sg.ch) + '</text>');
            else body.push('<text x="' + r1(lcx) + '" y="' + r1(yc) + '" font-size="' + Math.max(6, Math.min(bfs, Math.floor(lbw * 0.8))) + '" font-weight="bold" font-family="sans-serif" text-anchor="middle" fill="#333">' + esc(sg.num) + '</text>');
            yc += chH;
          });
        }
        s0 += size;
      });
    }

    // ── トリミング（白で隠す）──
    var trimSvg = trims.map(function (t) {
      return '<rect x="' + r1(t.x1) + '" y="' + r1(t.y1) + '" width="' + r1(t.x2 - t.x1) + '" height="' + r1(t.y2 - t.y1) + '" fill="#fff"/>';
    }).join('');

    // ── 3位決定戦 ──
    var tpSvg = '', tp = D.thirdPlace;
    if (tp && tp.enabled) {
      var tfs = tp.fontSize || 20, tx = tp.x != null ? tp.x : Math.max(W - 220, 20), ty = tp.y != null ? tp.y : 80;
      var tlabel = tp.label || '3位決定戦', res = null;
      if (tp.team1 || tp.team2) res = (tp.team1 || '') + ((tp.score1 != null && tp.score2 != null) ? '  ' + tp.score1 + ' - ' + tp.score2 + '  ' : '  vs  ') + (tp.team2 || '');
      var bw = Math.max(textW(tlabel, tfs), res ? textW(res, tfs) : 0), tcx = tx + bw / 2;
      var inner = '<text x="' + r1(tcx) + '" y="' + ty + '" font-size="' + tfs + '" font-weight="bold" text-anchor="middle" fill="#000">' + esc(tlabel) + '</text>' +
        (res ? '<text x="' + r1(tcx) + '" y="' + (ty + Math.round(tfs * 1.5)) + '" font-size="' + tfs + '" text-anchor="middle" fill="#222" xml:space="preserve" style="white-space:pre">' + esc(res) + '</text>' : '');
      if (tp.url) {
        tpSvg = aOpen(matchUrl(tp.url), 'yg-match yg-third', tlabel + '（記事へ）') +
          '<rect class="yg-hit" x="' + r1(tx - 6) + '" y="' + r1(ty - tfs - 4) + '" width="' + r1(bw + 12) + '" height="' + r1(tfs * 2.9) + '" rx="5"/>' + inner + '</a>';
      } else tpSvg = inner;
    }

    // ── 大会名 ──
    var tc = D.titleConfig || {}, ttl = tc.text || D.name || '';
    var tfs2 = tc.fontSize > 0 ? tc.fontSize : (n > 64 ? 18 : n > 16 ? 19 : 20);
    var titleSvg = ttl ? '<text x="' + r1(tc.x == null ? W / 2 : tc.x) + '" y="' + (tc.y != null ? tc.y : 52) + '" font-size="' + tfs2 + '" font-weight="bold" text-anchor="' + (tc.x == null ? 'middle' : 'start') + '" fill="#000">' + esc(ttl) + '</text>' : '';

    // ── 更新日時（設定でONのときだけ）──
    var updSvg = '';
    if (opts.showUpdated && D.updatedAt) {
      var d = new Date(D.updatedAt);
      if (!isNaN(d)) {
        var txt = (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.getHours() + '時' + ('0' + d.getMinutes()).slice(-2) + '分更新';
        updSvg = '<text x="' + (W - 10) + '" y="' + (H - 14) + '" font-size="12" text-anchor="end" fill="#888">' + esc(txt) + '</text>';
      }
    }

    var vx = Math.floor(minX), VW = W - vx;
    return '<svg class="yg-svg" xmlns="http://www.w3.org/2000/svg" viewBox="' + vx + ' 0 ' + VW + ' ' + H + '" width="' + VW + '" height="' + H + '" role="img" aria-label="' + esc(ttl) + ' トーナメント表" font-family="' + esc(FONT) + '">' +
      '<rect x="' + vx + '" y="0" width="' + VW + '" height="' + H + '" fill="#fff"/>' +
      body.join('') + trimSvg + tpSvg + titleSvg + updSvg + links2.join('') + '</svg>';
  }

  // 表示用CSS（埋め込み先と干渉しないよう .yg- で始まるクラスだけに当てる）
  var CSS =
    '.yg-wrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;line-height:0;margin:0 auto}' +
    '.yg-wrap .yg-svg{display:block;height:auto;margin:0 auto}' +
    '.yg-wrap.yg-fit .yg-svg{width:100%}' +
    '.yg-wrap .yg-hit{fill:transparent}' +
    '.yg-wrap .yg-link{cursor:pointer}' +
    '.yg-wrap .yg-team:hover text{fill:#1a5fb4}' +
    '.yg-wrap a.yg-team:hover .yg-hit{fill:rgba(26,95,180,.08)}' +
    '.yg-wrap .yg-match:hover .yg-hit,.yg-wrap .yg-match:focus .yg-hit{fill:rgba(249,168,37,.25);stroke:#f9a825;stroke-width:1.5}';

  // fit:true（既定）= 幅に合わせて縮小、false = 原寸（全画面表示用）
  function wrapHtml(D, opt) {
    opt = opt || {};
    var svg = render(D, opt);
    var w = svg.match(/width="(\d+(?:\.\d+)?)"/)[1];
    var fit = opt.fit !== false;
    return '<style>' + CSS + '</style><div class="yg-wrap' + (fit ? ' yg-fit' : '') + '" style="' + (fit ? 'max-width:' + w + 'px' : '') + '">' + svg + '</div>';
  }

  var api = { version: VERSION, render: render, wrapHtml: wrapHtml, withParam: withParam, CSS: CSS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.YaguraRender = api;
})(this);
