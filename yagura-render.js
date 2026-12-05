/*!
 * やぐらくん 埋め込み表示（テスト版）
 * データ(JSON) → リンク付きSVG を生成する。
 * 使い方：
 *   <div id="yagura-sample"></div>
 *   <script src=".../yagura-render.js" data-json=".../sample-data.json" data-target="yagura-sample"></script>
 */
(function (root) {
  'use strict';

  // ── 見た目の定数（tournament.html の左側タイプに合わせる）──
  var HEADER_H = 80, NAME_W = 188;
  var RED = '#c0392b', GRAY = '#555';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function teamNameFs(n) { return n > 128 ? 15 : n > 64 ? 16 : n > 32 ? 17 : n > 16 ? 18 : 19; }
  function scoreFs(n) { return n > 64 ? 14 : n > 16 ? 16 : 18; }
  function winLW(n) { return n > 64 ? 2.5 : n > 32 ? 3 : 4; }
  function baseLW(n) { return n > 64 ? 1 : 1.5; }
  function roundLabels(nr) {
    var a = [];
    for (var i = 0; i < nr; i++) a.push(i === nr - 1 ? '決勝' : i === nr - 2 ? '準決勝' : (i + 1) + '回戦');
    return a;
  }

  function render(D) {
    var n = D.numTeams, nr = Math.log2(n);
    var RW = D.roundW || 50, RH = D.baseRH || 30;
    var fs = teamNameFs(n), sfs = scoreFs(n), nbc = D.nameBoxChars || 8;
    var M = D.matches, links = D.teamLinks || {};
    var labels = roundLabels(nr);

    // スロット（シード=1、通常=2）
    var slots = [];
    for (var m = 0; m < n / 2; m++) {
      var mm = M['1_' + m];
      if (mm && mm.isBye) slots.push({ type: 'seed', m: m });
      else { slots.push({ type: 'team', idx: m * 2 }); slots.push({ type: 'team', idx: m * 2 + 1 }); }
    }
    function slotY(si) { return HEADER_H + (si + 0.5) * RH; }
    function teamY(idx) { for (var i = 0; i < slots.length; i++) if (slots[i].type === 'team' && slots[i].idx === idx) return slotY(i); return null; }
    function seedY(m) { for (var i = 0; i < slots.length; i++) if (slots[i].type === 'seed' && slots[i].m === m) return slotY(i); return null; }
    function midY(r, m) {
      if (r === 0) return teamY(m);
      if (r === 1) { var x = M['1_' + m]; return x && x.isBye ? seedY(m) : (teamY(m * 2) + teamY(m * 2 + 1)) / 2; }
      return (midY(r - 1, m * 2) + midY(r - 1, m * 2 + 1)) / 2;
    }
    function roundX(r) { return NAME_W + r * RW; }

    var W = NAME_W + (nr + 1) * RW + 160;
    var H = HEADER_H + slots.length * RH + 50;
    var out = [];
    var lineSvg = function (x1, y1, x2, y2, c, w) {
      out.push('<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"/>');
    };

    // 校名（均等割り）。全角1文字=fs幅とみなして1文字ずつ x を指定する（フォント差に強い）
    function nameText(name, boxRight, y) {
      var chars = Array.from(name || ''), boxW = fs * nbc, boxLeft = boxRight - boxW;
      var base = ' y="' + y + '" font-size="' + fs + '" dominant-baseline="central"';
      if (chars.length === 1) return '<text x="' + (boxLeft + boxW / 2) + '"' + base + ' text-anchor="middle">' + esc(name) + '</text>';
      if (chars.length > Math.round(nbc)) // 長い校名は扁平に圧縮
        return '<text x="' + boxLeft + '"' + base + ' textLength="' + boxW + '" lengthAdjust="spacingAndGlyphs">' + esc(name) + '</text>';
      var gap = (boxW - chars.length * fs) / (chars.length - 1), xs = [];
      for (var i = 0; i < chars.length; i++) xs.push((boxLeft + i * (fs + gap)).toFixed(1));
      return '<text x="' + xs.join(' ') + '"' + base + '>' + esc(name) + '</text>';
    }
    // 校名＋リンク（タップ範囲は行の高さいっぱい）
    function teamCell(name, y) {
      var t = nameText(name, NAME_W - 5, y);
      var url = links[name];
      if (!url) return '<g class="yg-team">' + t + '</g>';
      var hit = '<rect class="yg-hit" x="' + (NAME_W - 5 - fs * nbc - 4) + '" y="' + (y - RH / 2) + '" width="' + (fs * nbc + 8) + '" height="' + RH + '" rx="4"/>';
      return '<a class="yg-link yg-team" href="' + esc(url) + '" target="_top"><title>' + esc(name) + 'の記事一覧へ</title>' + hit + t + '</a>';
    }

    out.push('<svg class="yg-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(D.name) + ' トーナメント表" font-family="\'Hiragino Kaku Gothic ProN\',\'Hiragino Sans\',Meiryo,\'Noto Sans JP\',sans-serif">');
    out.push('<rect width="100%" height="100%" fill="#fff"/>');
    // 大会名
    out.push('<text x="' + W / 2 + '" y="52" font-size="20" font-weight="bold" text-anchor="middle" fill="#000">' + esc(D.name) + '</text>');

    // ラウンド見出し
    for (var r0 = 1; r0 <= nr; r0++)
      out.push('<text x="' + roundX(r0) + '" y="' + (HEADER_H - 8) + '" font-size="11" text-anchor="middle" fill="#999">' + labels[r0 - 1] + '</text>');

    // 校名と入場線
    for (var si = 0; si < slots.length; si++) {
      var s = slots[si], y = slotY(si);
      if (s.type === 'seed') {
        var bm = M['1_' + s.m], r2 = M['2_' + Math.floor(s.m / 2)], top = s.m % 2 === 0;
        var won = r2 && r2.winner && ((top && r2.winner === 1) || (!top && r2.winner === 2));
        out.push(teamCell(bm.byeTeam || 'シード校', y));
        lineSvg(NAME_W, y, roundX(2), y, won ? RED : GRAY, won ? winLW(n) : baseLW(n));
      } else {
        var r1 = M['1_' + Math.floor(s.idx / 2)], isTop = s.idx % 2 === 0;
        var w1 = r1 && r1.winner && ((r1.winner === 1 && isTop) || (r1.winner === 2 && !isTop));
        out.push(teamCell(D.teamNames[s.idx], y));
        lineSvg(NAME_W, y, roundX(1), y, w1 ? RED : GRAY, w1 ? winLW(n) : baseLW(n));
      }
    }

    // 各試合
    var hits = [];
    for (var r = 1; r <= nr; r++) {
      var cnt = n / Math.pow(2, r), x = roundX(r);
      for (var m2 = 0; m2 < cnt; m2++) {
        var key = r + '_' + m2, mt = M[key];
        if (r === 1 && mt.isBye) continue;
        var yT = midY(r - 1, m2 * 2), yB = midY(r - 1, m2 * 2 + 1), yM = (yT + yB) / 2;
        // 縦線
        if (!mt.winner) lineSvg(x, yT, x, yB, GRAY, baseLW(n));
        else if (mt.winner === 1) { lineSvg(x, yT, x, yM, RED, winLW(n)); lineSvg(x, yM, x, yB, GRAY, baseLW(n)); }
        else { lineSvg(x, yT, x, yM, GRAY, baseLW(n)); lineSvg(x, yM, x, yB, RED, winLW(n)); }
        // スコア
        if (mt.score1 != null) {
          var half = sfs / 2 + 2, sy1 = Math.min(yT, yM - half), sy2 = Math.max(yB, yM + half);
          out.push('<text x="' + (x + 5) + '" y="' + sy1 + '" font-size="' + sfs + '" font-weight="bold" dominant-baseline="central" fill="' + (mt.winner === 1 ? RED : GRAY) + '">' + mt.score1 + '</text>');
          out.push('<text x="' + (x + 5) + '" y="' + sy2 + '" font-size="' + sfs + '" font-weight="bold" dominant-baseline="central" fill="' + (mt.winner === 2 ? RED : GRAY) + '">' + mt.score2 + '</text>');
        }
        // 横線（勝ち上がり）
        var oc = mt.winner ? RED : GRAY, ow = mt.winner ? winLW(n) : baseLW(n);
        if (r < nr) lineSvg(x, yM, roundX(r + 1), yM, oc, ow);
        else {
          lineSvg(x, yM, x + 20, yM, oc, ow);
          if (mt.winner) {
            var champ = mt.winner === 1 ? mt.team1 : mt.team2, cw = Array.from(champ).length * 22 + 16;
            var box = '<rect x="' + (x + 24) + '" y="' + (yM - 17) + '" width="' + cw + '" height="34" rx="6" fill="#fff8e1" stroke="#f9a825" stroke-width="2"/>' +
              '<text x="' + (x + 32) + '" y="' + yM + '" font-size="22" font-weight="bold" dominant-baseline="central" fill="' + RED + '">' + esc(champ) + '</text>';
            out.push(links[champ] ? '<a class="yg-link" href="' + esc(links[champ]) + '" target="_top"><title>' + esc(champ) + 'の記事一覧へ</title>' + box + '</a>' : box);
          }
        }
        // 詳報リンク（縦線〜スコアを囲む範囲。最低高さ32px）
        if (mt.url) {
          var hy1 = Math.min(yT, yM - 16) - 4, hy2 = Math.max(yB, yM + 16) + 4;
          hits.push('<a class="yg-link yg-match" href="' + esc(mt.url) + '" target="_top"><title>' +
            esc(labels[r - 1] + '　' + mt.team1 + ' ' + mt.score1 + '－' + mt.score2 + ' ' + mt.team2 + '（詳報へ）') + '</title>' +
            '<rect class="yg-hit" x="' + (x - 10) + '" y="' + hy1 + '" width="' + (RW - 4) + '" height="' + (hy2 - hy1) + '" rx="5"/></a>');
        }
      }
    }
    out.push(hits.join('')); // 詳報リンクは最前面
    out.push('</svg>');
    return out.join('');
  }

  // 表示用CSS（埋め込み先のCSSと干渉しないよう .yg- で始まるクラスだけに当てる）
  var CSS =
    '.yg-wrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;line-height:0}' +
    '.yg-wrap .yg-svg{display:block;width:100%;height:auto;margin:0 auto}' +
    '.yg-wrap .yg-hit{fill:transparent}' +
    '.yg-wrap .yg-link{cursor:pointer}' +
    '.yg-wrap .yg-team:hover text{fill:#1a5fb4}' +
    '.yg-wrap a.yg-team:hover .yg-hit{fill:rgba(26,95,180,.08)}' +
    '.yg-wrap .yg-match:hover .yg-hit,.yg-wrap .yg-match:focus .yg-hit{fill:rgba(249,168,37,.25);stroke:#f9a825;stroke-width:1.5}';

  function wrapHtml(D) {
    var svg = render(D);
    var maxW = svg.match(/width="(\d+(?:\.\d+)?)"/)[1];
    return '<style>' + CSS + '</style><div class="yg-wrap" style="max-width:' + maxW + 'px;margin:0 auto">' + svg + '</div>';
  }

  var api = { render: render, wrapHtml: wrapHtml, CSS: CSS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.YaguraRender = api;

  // ── <script data-json data-target> で読み込まれたときの自動表示 ──
  var me = document.currentScript;
  if (me && me.getAttribute('data-json')) {
    var target = document.getElementById(me.getAttribute('data-target') || 'yagura');
    var url = me.getAttribute('data-json');
    url += (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(); // 更新がすぐ反映されるようキャッシュ回避
    fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { target.innerHTML = wrapHtml(d); })
      .catch(function (e) { target.textContent = 'トーナメント表を読み込めませんでした（' + e.message + '）'; });
  }
})(this);
