/*!
 * やぐらくんPro 埋め込み表示プログラム（yagura-render.js）
 * Web用データ（大会JSON）から、リンク付きのやぐら（SVG）を作る。
 * やぐらくんPro（yagura_pro.html）のプレビューと、公開用の表示ページ（index.html）で共通に使う。
 * ※ このファイルは yagura_pro.html の「表示用ファイルを書き出す」で出力される。直接編集しないこと。
 */
(function (root) {
  'use strict';

  var VERSION = '1.3.0';
  // ── 見た目の定数（やぐらくん本体の左側タイプと同じ値）──
  var HEADER_H = 80, NAME_W = 188;
  var RED = '#c0392b', GRAY = '#555';
  var DBL_FINAL_W_DEFAULT = 60;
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
    var isT5 = D.bracketType === 't5plus';
    var labels = (D.roundNames && D.roundNames.length === nr) ? D.roundNames : roundLabels(nr);
    // 5回戦以降タイプ：抽選が済んだ回戦までしか表示しない
    var shownR = isT5 ? Math.max(1, Math.min(nr, D.roundsShown || 1)) : nr;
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

    var W = 0, H = 0, minX = 0, maxX = 0, slots = [];
    var body = [], links2 = [];
    function line(x1, y1, x2, y2, c, w) {
      body.push('<line x1="' + r1(x1) + '" y1="' + r1(y1) + '" x2="' + r1(x2) + '" y2="' + r1(y2) + '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"/>');
    }
    function scoreText(x, y, v, red, anchor) {
      body.push('<text x="' + r1(x) + '" y="' + r1(y) + '" font-size="' + sfs + '" font-weight="bold" font-family="sans-serif" dominant-baseline="central"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + ' fill="' + (red ? RED : GRAY) + '">' + esc(v) + '</text>');
    }
    // 試合前の日付・球場（2行）。up=true で横棒の上、false で下。anchor='end' は縦線の左側に右揃え
    function schedText(key, mt, x, yM, up, anchor) {
      var sc = sched[key];
      if (!(opts.showSchedule && sc && !mt.winner && mt.team1 && mt.team2) || inTrim(x, yM)) return;
      var ya = up ? [yM - 17, yM - 6] : [yM + 13, yM + 24];
      [sc.date || '', sc.venue || ''].forEach(function (t, i) {
        if (!t) return;
        if (!anchor) maxX = Math.max(maxX, x + textW(t, 10.5) + 8); // 右端で切れないよう表示範囲を広げる
        body.push('<text class="yg-sched" x="' + r1(x) + '" y="' + r1(ya[i]) + '" font-size="10.5"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + ' fill="#777" stroke="#fff" stroke-width="3" paint-order="stroke">' + esc(t) + '</text>');
      });
    }
    function matchTitle(r, mt) {
      return mt.winner
        ? labels[r - 1] + '　' + mt.team1 + ' ' + mt.score1 + '－' + mt.score2 + ' ' + mt.team2 + '（詳報へ）'
        : labels[r - 1] + '　' + (mt.team1 || '') + '－' + (mt.team2 || '') + '（記事へ）';
    }
    function labelText(key, x, yM, anchor) {
      var lb = lbls[key];
      if (!lb || !lb.text) return;
      var lfs = lb.fontSize || 16;
      body.push('<text x="' + r1(x) + '" y="' + r1(yM + lfs * 0.35) + '" font-size="' + lfs + '" font-weight="bold" text-anchor="' + anchor + '" fill="#000">' + esc(lb.text) + '</text>');
    }
    var lbls = D.matchLabels || {};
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
    // boxRight を省略すると左側（従来どおり）。右の山では boxLeft から右へ並べる
    function teamCell(name, y, boxRight) {
      if (boxRight == null) boxRight = NAME_W - 5;
      var t = nameText(name, boxRight, y);
      var url = teamUrl(name), bx = boxRight - fs * nbc;
      if (!url || inTrim(bx + fs * nbc / 2, y)) return t;
      links2.push(aOpen(url, 'yg-team', name + 'の記事一覧へ') +
        '<rect class="yg-hit" x="' + r1(bx - 4) + '" y="' + r1(y - RH / 2) + '" width="' + r1(fs * nbc + 8) + '" height="' + RH + '" rx="4"/>' + t + '</a>');
      return '';
    }

    // ================= 左側タイプ =================
    function drawSingle() {
    // ── スロット（シード=1、通常=2）──
    slots = [];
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

    W = isT5 ? NAME_W + shownR * RW + (shownR === 4 ? 180 : 60) : NAME_W + (nr + 1) * RW + 160;
    H = HEADER_H + slots.length * RH + 50;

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
    for (var r = 1; r <= shownR; r++) {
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
        if (r < shownR) line(x, yM, roundX(r + 1), yM, oc, ow);
        else if (isT5 && r < nr) {
          if (mt.winner) line(x, yM, x + 20, yM, oc, ow); // 次の回戦は抽選前：線の先は空白
        }
        else {
          if (!isT5 || mt.winner) line(x, yM, x + 20, yM, oc, ow);
          if (mt.winner) {
            var champ = mt.winner === 1 ? mt.team1 : mt.team2, cw = textW(champ, cfs) + 16, bx2 = x + 24;
            var box = '<rect x="' + r1(bx2) + '" y="' + r1(yM - 17) + '" width="' + r1(cw) + '" height="34" rx="6" fill="#fff8e1" stroke="#f9a825" stroke-width="2"/>' +
              '<text x="' + r1(bx2 + 8) + '" y="' + r1(yM) + '" font-size="' + cfs + '" font-weight="bold" dominant-baseline="central" fill="' + RED + '">' + esc(champ) + '</text>';
            var cu = teamUrl(champ);
            if (cu && !inTrim(bx2 + cw / 2, yM)) links2.push(aOpen(cu, 'yg-team', champ + 'の記事一覧へ') + box + '</a>');
            else body.push(box);
          }
        }
        labelText(key, x - 6, yM, 'end');                       // 試合メモ
        schedText(key, mt, x + 5, yM, m2 % 2 === 0 || r === shownR); // 試合前の日付・球場（次の縦線と重ならない側）
        // 詳報（試合前は展望など）へのリンク
        if (mt.url && !inTrim(x, yM)) {
          var hy1 = Math.min(yT, yM - 16) - 4, hy2 = Math.max(yB, yM + 16) + 4;
          var tt = matchTitle(r, mt);
          links2.push(aOpen(matchUrl(mt.url), 'yg-match', tt) +
            '<rect class="yg-hit" x="' + r1(x - 10) + '" y="' + r1(hy1) + '" width="' + r1(Math.max(RW - 4, 30)) + '" height="' + r1(hy2 - hy1) + '" rx="5"/></a>');
        }
      }
    }

    }
    // ================= 両側タイプ（中央が決勝）=================
    function drawDouble() {
      var halfN = n / 2, halfR = Math.log2(halfN), totalR = nr;
      var lCnt = Math.floor(n / 4);           // 左の山の1回戦の試合数
      var FBW = L.finalBarW > 0 ? L.finalBarW : DBL_FINAL_W_DEFAULT;
      var lS = [], rS = [], m, mm;
      for (m = 0; m < lCnt; m++) {
        mm = M['1_' + m];
        if (mm && mm.isBye) lS.push({ type: 'seed', m: m }); else { lS.push({ type: 'team', idx: m * 2 }); lS.push({ type: 'team', idx: m * 2 + 1 }); }
      }
      for (m = lCnt; m < halfN; m++) {
        mm = M['1_' + m];
        if (mm && mm.isBye) rS.push({ type: 'seed', m: m }); else { rS.push({ type: 'team', idx: m * 2 }); rS.push({ type: 'team', idx: m * 2 + 1 }); }
      }
      var rows = Math.max(lS.length, rS.length);
      while (lS.length < rows) lS.push({ type: 'pad' });
      while (rS.length < rows) rS.push({ type: 'pad' });
      var offL = 0, offR = 0;
      function sY(si) { return HEADER_H + (si + 0.5) * RH; }
      function midY(r, ma) {
        if (r === 0) {
          var left = ma < lCnt * 2, sl = left ? lS : rS, si = -1;
          for (var i = 0; i < sl.length; i++) if (sl[i].type === 'team' && sl[i].idx === ma) { si = i; break; }
          return (si >= 0 ? sY(si) : HEADER_H + ((left ? ma : ma - lCnt * 2) + 0.5) * RH) + (left ? offL : offR);
        }
        if (r === 1) {
          var x = M['1_' + ma];
          if (!x) return HEADER_H + 0.5 * RH;
          if (x.isBye) {
            var lf = ma < lCnt, sl2 = lf ? lS : rS, sj = -1;
            for (var j = 0; j < sl2.length; j++) if (sl2[j].type === 'seed' && sl2[j].m === ma) { sj = j; break; }
            return (sj >= 0 ? sY(sj) : HEADER_H + 0.5 * RH) + (lf ? offL : offR);
          }
          return (midY(0, ma * 2) + midY(0, ma * 2 + 1)) / 2;
        }
        return (midY(r - 1, ma * 2) + midY(r - 1, ma * 2 + 1)) / 2;
      }
      // 左右の決勝進出の高さをそろえる
      offR = midY(halfR, 0) - midY(halfR, 1);
      W = 2 * NAME_W + 2 * halfR * RW + FBW * 2;
      H = HEADER_H + rows * RH + Math.max(0, offR) + 50;
      var CX = W / 2;
      function lX(r) { return NAME_W + r * RW; }
      function rX(r) { return W - NAME_W - r * RW; }
      function won(r1m, isTop) { return r1m && r1m.winner && ((r1m.winner === 1 && isTop) || (r1m.winner === 2 && !isTop)); }

      // 校名と入場線（左の山）
      lS.forEach(function (sl, si) {
        if (sl.type === 'pad') return;
        var y = sY(si) + offL;
        if (sl.type === 'seed') {
          var r2 = M['2_' + Math.floor(sl.m / 2)], w = won(r2, sl.m % 2 === 0);
          body.push(teamCell(M['1_' + sl.m].byeTeam || 'シード校', y));
          line(NAME_W, y, NAME_W + 2 * RW, y, w ? RED : GRAY, w ? wLW : bLW);
        } else {
          var w1 = won(M['1_' + Math.floor(sl.idx / 2)], sl.idx % 2 === 0);
          body.push(teamCell((D.teamNames || [])[sl.idx], y));
          line(NAME_W, y, lX(1), y, w1 ? RED : GRAY, w1 ? wLW : bLW);
        }
      });
      // 校名と入場線（右の山）：校名は枠の左端から並べる
      var rBoxRight = W - NAME_W + 5 + fs * nbc;
      rS.forEach(function (sl, si) {
        if (sl.type === 'pad') return;
        var y = sY(si) + offR;
        if (sl.type === 'seed') {
          var r2 = M['2_' + Math.floor(sl.m / 2)], w = won(r2, sl.m % 2 === 0);
          body.push(teamCell(M['1_' + sl.m].byeTeam || 'シード校', y, rBoxRight));
          line(W - NAME_W, y, rX(2), y, w ? RED : GRAY, w ? wLW : bLW);
        } else {
          var w1 = won(M['1_' + Math.floor(sl.idx / 2)], sl.idx % 2 === 0);
          body.push(teamCell((D.teamNames || [])[sl.idx], y, rBoxRight));
          line(W - NAME_W, y, rX(1), y, w1 ? RED : GRAY, w1 ? wLW : bLW);
        }
      });

      function vertical(x, yT, yB, yM, mt) {
        if (!mt.winner) line(x, yT, x, yB, GRAY, bLW);
        else if (mt.winner === 1) { line(x, yT, x, yM, RED, wLW); line(x, yM, x, yB, GRAY, bLW); }
        else { line(x, yT, x, yM, GRAY, bLW); line(x, yM, x, yB, RED, wLW); }
      }
      function matchLink(mt, r, x, yT, yB, yM, hx) {
        if (!mt.url || inTrim(x, yM)) return;
        var hy1 = Math.min(yT, yM - 16) - 4, hy2 = Math.max(yB, yM + 16) + 4;
        links2.push(aOpen(matchUrl(mt.url), 'yg-match', matchTitle(r, mt)) +
          '<rect class="yg-hit" x="' + r1(hx) + '" y="' + r1(hy1) + '" width="' + r1(Math.max(RW - 4, 30)) + '" height="' + r1(hy2 - hy1) + '" rx="5"/></a>');
      }
      // 各ラウンド（左右）
      for (var r = 1; r <= halfR; r++) {
        var cntL = lCnt / Math.pow(2, r - 1), cntR = (halfN - lCnt) / Math.pow(2, r - 1);
        for (var side = 0; side < 2; side++) {
          var cnt = side ? cntR : cntL, x = side ? rX(r) : lX(r);
          for (var k = 0; k < cnt; k++) {
            var ma = side ? cntL + k : k, key = r + '_' + ma, mt = M[key];
            if (!mt || (r === 1 && mt.isBye)) continue;
            var yT = midY(r - 1, ma * 2), yB = midY(r - 1, ma * 2 + 1), yM = (yT + yB) / 2;
            vertical(x, yT, yB, yM, mt);
            if (mt.score1 != null) {
              var half = sfs / 2 + 2, sy1 = Math.min(yT, yM - half), sy2 = Math.max(yB, yM + half);
              scoreText(side ? x - 5 : x + 5, sy1, mt.score1, mt.winner === 1, side ? 'end' : null);
              scoreText(side ? x - 5 : x + 5, sy2, mt.score2, mt.winner === 2, side ? 'end' : null);
            }
            var oc = mt.winner ? RED : GRAY, ow = mt.winner ? wLW : bLW;
            line(x, yM, r < halfR ? (side ? rX(r + 1) : lX(r + 1)) : CX, yM, oc, ow);
            labelText(key, side ? x + 6 : x - 4, yM, side ? 'start' : 'end');
            var up = ma % 2 === 0 || r === halfR;
            schedText(key, mt, side ? x - 5 : x + 5, yM, up, side ? 'end' : null);
            matchLink(mt, r, x, yT, yB, yM, side ? x - RW + 14 : x - 10);
          }
        }
      }

      // 決勝
      var fk = totalR + '_0', fm = M[fk];
      if (fm) {
        var yL = midY(halfR, 0), yR = midY(halfR, 1), yF = (yL + yR) / 2;
        vertical(CX, yL, yR, yF, fm);
        var champ = fm.winner ? (fm.winner === 1 ? fm.team1 : fm.team2) : null;
        var bw = 0, bh = 0;
        if (champ) { bw = textW(champ, cfs) + 16; bh = Math.max(34, cfs + 14); }
        if (fm.score1 != null && fm.score2 != null) {
          var gap = 6, t1 = String(fm.score1), t2 = String(fm.score2);
          var w1s = textW(t1, sfs), w2s = textW(t2, sfs), lBar = lX(halfR), rBar = rX(halfR);
          var fitL = (CX - bw / 2 - gap - w1s) >= (lBar + gap), fitR = (CX + bw / 2 + gap + w2s) <= (rBar - gap);
          var boxTop = yF - bh / 2 - 2, desc = sfs * 0.2;
          function fin(t, x, y, anchor, red) {
            body.push('<text x="' + r1(x) + '" y="' + r1(y - desc) + '" font-size="' + sfs + '" font-weight="bold" font-family="sans-serif" text-anchor="' + anchor + '" fill="' + (red ? RED : GRAY) + '">' + esc(t) + '</text>');
          }
          if (fitL) fin(t1, CX - bw / 2 - gap, yL - 3, 'end', fm.winner === 1);
          else fin(t1, Math.max(CX - bw / 2, lBar + gap), Math.min(yL - 3, boxTop), 'start', fm.winner === 1);
          if (fitR) fin(t2, CX + bw / 2 + gap, yR - 3, 'start', fm.winner === 2);
          else fin(t2, Math.min(CX + bw / 2, rBar - gap), Math.min(yR - 3, boxTop), 'end', fm.winner === 2);
        }
        if (champ) {
          body.push('<rect x="' + r1(CX - bw / 2) + '" y="' + r1(yF - bh / 2) + '" width="' + r1(bw) + '" height="' + r1(bh) + '" rx="6" fill="#fff8e1" stroke="#f9a825" stroke-width="2"/>' +
            '<text x="' + r1(CX) + '" y="' + r1(yF) + '" font-size="' + cfs + '" font-weight="bold" text-anchor="middle" dominant-baseline="central" fill="' + RED + '">' + esc(champ) + '</text>');
        }
        // 試合前：中央の上に「日付 球場」
        var fsc = sched[fk];
        if (opts.showSchedule && fsc && !fm.winner && fm.team1 && fm.team2 && !inTrim(CX, yF)) {
          var ft = ((fsc.date || '') + ' ' + (fsc.venue || '')).trim();
          if (ft) body.push('<text class="yg-sched" x="' + r1(CX) + '" y="' + r1(Math.min(yL, yR) - 8) + '" font-size="10.5" text-anchor="middle" fill="#777" stroke="#fff" stroke-width="3" paint-order="stroke">' + esc(ft) + '</text>');
        }
        // 決勝のリンク：優勝校の枠と中央の縦線のまわり → 決勝の詳報
        if (fm.url && !inTrim(CX, yF)) {
          var hw = Math.max(bw / 2, 20) + 6, hy1 = Math.min(yL, yF - bh / 2) - 6, hy2 = Math.max(yR, yF + bh / 2) + 6;
          links2.push(aOpen(matchUrl(fm.url), 'yg-match yg-final', matchTitle(totalR, fm)) +
            '<rect class="yg-hit" x="' + r1(CX - hw) + '" y="' + r1(hy1) + '" width="' + r1(hw * 2) + '" height="' + r1(hy2 - hy1) + '" rx="6"/></a>');
        }
      }
    }
    if (D.bracketType === 'double') drawDouble(); else drawSingle();

    // ── ブロック名（縦書き）──
    var blk = D.blocks;
    if (D.bracketType !== 'double' && blk && blk.show && blk.items && blk.items.length) {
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
    var titleSvg = (ttl && !tc.hidden) ? '<text x="' + r1(tc.x == null ? W / 2 : tc.x) + '" y="' + (tc.y != null ? tc.y : 52) + '" font-size="' + tfs2 + '" font-weight="bold" text-anchor="' + (tc.x == null ? 'middle' : 'start') + '" fill="#000">' + esc(ttl) + '</text>' : '';

    // ── 更新日時（設定でONのときだけ）──
    // 切り出し（この範囲だけ残す）
    var crop = D.cropRect && D.cropRect.x2 - D.cropRect.x1 >= 20 && D.cropRect.y2 - D.cropRect.y1 >= 20 ? D.cropRect : null;
    var hasUpd = !!(opts.showUpdated && D.updatedAt), hasRel = !!(D.relatedLink && D.relatedLink.url && D.relatedLink.text);
    var footY = crop ? crop.y2 + 22 : H - 14;               // 更新日時・関連リンクの文字の位置
    var footL = crop ? crop.x1 + 12 : Math.max(minX, 0) + 12; // 左端
    var footR = crop ? crop.x2 - 10 : W - 10;                // 右端
    var updSvg = '';
    if (opts.showUpdated && D.updatedAt) {
      var d = new Date(D.updatedAt);
      if (!isNaN(d)) {
        var txt = (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.getHours() + '時' + ('0' + d.getMinutes()).slice(-2) + '分更新';
        updSvg = '<text x="' + r1(footR) + '" y="' + r1(footY) + '" font-size="12" text-anchor="end" fill="#888">' + esc(txt) + '</text>';
      }
    }

    // ── やぐらの下の関連リンク（例：5回戦以降はこちら）──
    var relSvg = '', rel = D.relatedLink;
    if (rel && rel.url && rel.text) {
      var rx = footL, rfs = 14, rw = textW(rel.text, rfs);
      relSvg = aOpen(withParam(rel.url, tid ? tid + '_link' : ''), 'yg-rel', rel.text) +
        '<rect class="yg-hit" x="' + r1(rx - 4) + '" y="' + r1(footY - 20) + '" width="' + r1(rw + 26) + '" height="28" rx="4"/>' +
        '<text x="' + r1(rx) + '" y="' + r1(footY) + '" font-size="' + rfs + '" font-weight="bold" fill="#1a5fb4" text-decoration="underline">' + esc(rel.text) + ' ›</text></a>';
    }

    var vx = Math.floor(minX), vy = 0, VW = Math.ceil(Math.max(W, maxX)) - vx, VH = H;
    if (crop) { // 範囲の外は表示しない（更新日時・関連リンクがあれば範囲の下に1行足す）
      vx = Math.round(crop.x1); vy = Math.round(crop.y1); VW = Math.round(crop.x2 - crop.x1); VH = Math.round(crop.y2 - crop.y1) + (hasUpd || hasRel ? 32 : 0);
    }
    return '<svg class="yg-svg" xmlns="http://www.w3.org/2000/svg" viewBox="' + vx + ' ' + vy + ' ' + VW + ' ' + VH + '" width="' + VW + '" height="' + VH + '" role="img" aria-label="' + esc(ttl) + ' トーナメント表" font-family="' + esc(FONT) + '">' +
      '<rect x="' + vx + '" y="' + vy + '" width="' + VW + '" height="' + VH + '" fill="#fff"/>' +
      body.join('') + trimSvg + tpSvg + titleSvg +
      (crop && (hasUpd || hasRel)
        ? links2.join('') + '<rect x="' + vx + '" y="' + Math.round(crop.y2) + '" width="' + VW + '" height="40" fill="#fff"/>' + updSvg + relSvg // 範囲の下の行は白地にする
        : updSvg + links2.join('') + relSvg) + '</svg>';
  }

  // 表示用CSS（埋め込み先と干渉しないよう .yg- で始まるクラスだけに当てる）
  var CSS =
    '.yg-wrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;line-height:0;margin:0 auto}' +
    '.yg-wrap .yg-svg{display:block;height:auto;margin:0 auto}' +
    '.yg-wrap.yg-fit .yg-svg{width:100%}' +
    '.yg-wrap .yg-hit{fill:transparent}' +
    '.yg-wrap .yg-link{cursor:pointer}' +
    '.yg-wrap .yg-team:hover text{fill:#1a5fb4}' +
    '.yg-wrap .yg-rel:hover text{fill:#0b3d91}' +
    '.yg-wrap a.yg-team:hover .yg-hit{fill:rgba(26,95,180,.08)}' +
    '.yg-wrap .yg-match:hover .yg-hit,.yg-wrap .yg-match:focus .yg-hit{fill:rgba(249,168,37,.25);stroke:#f9a825;stroke-width:1.5}' +
    // 両側タイプ：幅が600px以下（スマホ）では原寸で表示し、横スクロールさせる
    '.yg-wrap.yg-wide{container-type:inline-size}' +
    '.yg-wrap .yg-hint{display:none;position:sticky;left:0;line-height:1.6;font-size:12px;color:#888;text-align:center;padding:2px 0 4px}' +
    '@container (max-width:600px){.yg-wrap .yg-svg{width:var(--yg-w)!important;max-width:none;margin:0}.yg-wrap .yg-hint{display:block}}';

  // fit:true（既定）= 幅に合わせて縮小、false = 原寸（全画面表示用）
  function wrapHtml(D, opt) {
    opt = opt || {};
    var svg = render(D, opt);
    var w = svg.match(/width="(\d+(?:\.\d+)?)"/)[1];
    var fit = opt.fit !== false, wide = D.bracketType === 'double';
    return '<style>' + CSS + '</style><div class="yg-wrap' + (fit ? ' yg-fit' : '') + (wide ? ' yg-wide' : '') + '" style="' +
      (fit ? 'max-width:' + w + 'px;' : '') + (wide ? '--yg-w:' + w + 'px' : '') + '">' +
      (wide ? '<div class="yg-hint">← 左右にスクロールできます →</div>' : '') + svg + '</div>';
  }

  var api = { version: VERSION, render: render, wrapHtml: wrapHtml, withParam: withParam, CSS: CSS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.YaguraRender = api;
})(this);
