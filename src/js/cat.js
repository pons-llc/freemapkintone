// kintoneで地図表示 Free版 | MIT License | (c) 2026 合同会社Pons (Pons.LLC) | https://www.pons-llc.com/kintone-plugins/map-display/free/
// 一覧画面の地図の右下で寝ている黒猫。
// ふだんは寝ていて（ときどきあくび、たまに少し散歩）、邪魔をしない。
// 利用者が困っていそうな場面（ピンが出ない・ページ送りした・地図を何度もクリックした等）でだけ一言声をかけ、
// クリックすると「使い方・ピンが出ないときの確認・こんなことできる？（Free版／有料版）」のヘルプを開く。
// map.js から window.ponsFreeMapCat.attach(地図の要素, ctx) で呼び出す。
(() => {
  'use strict';

  const PRODUCT_URL = 'https://www.pons-llc.com/kintone-plugins/map-display/';
  const STORE_KEY = 'ponsFreeMapCat'; // { rest: 日付, welcomed: true, notified: { キー: 日付 } }

  const loadStore = () => {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; }
  };
  const saveStore = (store) => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* 保存できなくても動作は続ける */ }
  };
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  };
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- ドット絵（28×19）：頭の大きいちび黒猫 ----------
  // O:輪郭 B:黒い毛 S:毛のツヤ E:目（黄色） W:目のハイライト K:瞳 P:耳の内側・鼻・口の中 R:口の奥 C:ほっぺ
  // M:口・閉じた目（明るいグレー） h:顔の中のヒゲ（明るいグレー） H:顔の外のヒゲ（地図の上でも見える濃いグレー） .:透明
  const PALETTE = {
    O: '#0e0e12', B: '#26262c', S: '#42424e', E: '#ffd23f', W: '#ffffff', K: '#0e0e12',
    P: '#ff9fb2', R: '#b03050', C: '#ff7a9a', M: '#d4d4de', h: '#d4d4de', H: '#6e6e7c',
  };
  const SPRITE_W = 28;
  const SPRITE_H = 19;

  // 顔（15×14）
  const FACE = [
    '.O...........O.',
    '.OO.........OO.',
    '.OPO.......OPO.', // 耳の内側はピンク
    '.OPPO.....OPPO.',
    'OBPBBOOOOOBBPBO',
    'OBBBBSBBBBBBBBO',
    'OBBWEBBBBBWEBBO', // 目（ハイライト付き）
    'OBBEKBBBBBEKBBO',
    'OBBEEBBBBBEEBBO',
    'OhCBBBBPBBBBChO', // ほっぺ・鼻・ヒゲの付け根
    'OBBBBMBMBMBBBBO', // ω の口
    'hOhBBBMBMBBBhOh', // 下のヒゲ（顔の中）
    '..OOBBBBBBBOO..',
    '....OOOOOOO....',
  ];
  const faceWith = (rows) => FACE.map((r, i) => (rows[i] !== undefined ? rows[i] : r));
  // にっこり目 ^^
  const FACE_SMILE = faceWith({ 6: 'OBBBMBBBBBMBBBO', 7: 'OBBMBMBBBMBMBBO', 8: 'OBBBBBBBBBBBBBO' });
  // 寝ている目 ‿‿
  const FACE_SLEEP = faceWith({ 6: 'OBBBBBBBBBBBBBO', 7: 'OBMBBMBBBMBBMBO', 8: 'OBBMMBBBBBMMBBO' });
  // あくび：ぎゅっと閉じた目 > < と大きく開けた口
  const FACE_YAWN = faceWith({
    6: 'OBBMBBBBBBBMBBO', 7: 'OBBBMBBBBBMBBBO', 8: 'OBBMBBBBBBBMBBO',
    10: 'OBBBBBPPPBBBBBO', 11: 'hOhBBBPRPBBBhOh', 12: '..OOBBPPPBBOO..',
  });
  // 両側に2マスずつヒゲを伸ばして頭（19×14）にする
  const WHISKER_ROWS = { 9: ['HH', 'HH'], 11: ['HH', 'HH'] };
  const toHead = (face) => face.map((row, i) => {
    const [l, r] = WHISKER_ROWS[i] || ['..', '..'];
    return l + row + r;
  });

  // 体と尻尾（28列、頭の下に隠れる部分も塗っておく）
  const pad = (s) => s + '.'.repeat(SPRITE_W - s.length);
  const BODY_TOP = [
    '',
    '.OO',
    'OSBO', // くるんと巻いた尻尾
    'OBO',
    'OBO',
    'OBO',
    'OBO',
    'OBO.OOOOOOOOOOOOOO',
    'OBOOBBSBBBBBBBBBBBO',
    '.OOBBBBBBBBBBBBBBBO',
    '..OBBBBBBBBBBBBBBBO',
    '..OBBBSBBBBBBBBBBBO',
    '..OBBBBBBBBBBBBBBBO',
    '..OBBBBBBBBBBBBBBBO',
    '..OBBBBBBBBBBBBBBBO',
    '...OBBBBBBBBBBBBBO',
  ].map(pad);
  // 歩くときの足（2コマ）と、座る・寝るときの足（たたむ）
  const LEGS_A = ['....OBBO.....OBBO', '...OBBO.......OBBO', '...OOOO.......OOOO'].map(pad);
  const LEGS_B = ['....OBBO...OBBO', '.....OBBO.OBBO', '.....OOOO.OOOO'].map(pad);
  const LEGS_TUCKED = ['....OOOOOOOOOOOOO', '', ''].map(pad);

  // 体の上に頭を重ねる。headY: 頭を下げる行数、shiftY: 全体を下げる行数（足をたたんだとき地面に合わせる）
  const HEAD_X = 9;
  const compose = (legs, face, headY = 0, shiftY = 0) => {
    const head = toHead(face);
    const rows = BODY_TOP.concat(legs).map((row, y) => {
      const headRow = head[y - headY];
      if (!headRow) return row;
      const cells = [...row];
      [...headRow].forEach((c, i) => {
        if (c === '.') return;
        // 顔の外のヒゲが黒い体に重なる所は、明るいグレーにして見えるようにする
        cells[HEAD_X + i] = (c === 'H' && cells[HEAD_X + i] !== '.') ? 'h' : c;
      });
      return cells.join('');
    });
    return Array(shiftY).fill(pad('')).concat(rows).slice(0, SPRITE_H);
  };

  const toSvgUrl = (rows) => {
    let rects = '';
    rows.forEach((row, y) => {
      [...row].forEach((c, x) => {
        if (PALETTE[c]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${PALETTE[c]}"/>`;
      });
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SPRITE_W} ${SPRITE_H}" shape-rendering="crispEdges">${rects}</svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  };
  const FRAMES = {
    walkA: toSvgUrl(compose(LEGS_A, FACE)),
    walkB: toSvgUrl(compose(LEGS_B, FACE)),
    standSmile: toSvgUrl(compose(LEGS_A, FACE_SMILE)),
    sit: toSvgUrl(compose(LEGS_TUCKED, FACE, 0, 2)),
    sitSmile: toSvgUrl(compose(LEGS_TUCKED, FACE_SMILE, 0, 2)),
    yawn: toSvgUrl(compose(LEGS_TUCKED, FACE_YAWN, 0, 2)),
    sleepA: toSvgUrl(compose(LEGS_TUCKED, FACE_SLEEP, 2, 2)), // 頭を下げて寝る
    sleepB: toSvgUrl(compose(LEGS_TUCKED, FACE_SLEEP, 3, 2)), // 寝息で頭が少し上下する
  };

  // ---------- ヘルプの内容 ----------
  const FAQ = [
    { id: 'all', q: '検索条件に合うレコードを全部、地図に出したい',
      free: 'いま一覧に表示しているページのレコードだけを地図に表示します。',
      paid: '「全件表示」ボタンで、検索条件に合うすべてのレコードを地図に表示できます。' },
    { id: 'geocode', q: '住所から緯度経度を自動で入れたい',
      free: 'レコードの追加・編集画面で、地図をクリックして位置を入れます。',
      paid: '住所フィールドから緯度経度を取得できます。一覧画面でまとめて取得することもできます。' },
    { id: 'popup', q: 'ピンをクリックして、レコードの内容や写真を見たい',
      free: 'ピンをクリックするとレコードを開きます。',
      paid: 'ピンのポップアップに、選んだフィールドの内容を表示できます。添付画像のプレビューもできます。' },
    { id: 'icon', q: 'ステータスなどでピンの色や形を変えたい',
      free: 'ピンはすべて同じ形・色です。',
      paid: 'フィールドの値ごとに、ピンの形と色を選べます。' },
    { id: 'create', q: '地図をクリックして、その場所のレコードを作りたい',
      free: '位置はレコードの追加・編集画面で入力します。',
      paid: '一覧画面の地図をクリックすると、その位置を入れた状態でレコード追加画面を開けます。' },
    { id: 'range', q: '地図に表示している範囲のレコードだけに絞り込みたい',
      free: '絞り込みは kintone の一覧の条件で行います。',
      paid: '「この範囲で検索」で、地図の表示範囲にあるレコードを検索できます。' },
    { id: 'route', q: '訪問先を順番に回るルートを調べたい',
      free: 'ルート検索はありません。',
      paid: 'ピンを選んでいき、その順番で回るルートを Google マップで開けます。' },
    { id: 'base', q: '航空写真やハザードマップで見たい',
      free: '背景は国土地理院の淡色地図です。',
      paid: '標準地図・航空写真・OpenStreetMap への切り替えや、ハザードマップの重ね合わせができます。' },
    { id: 'layer', q: '自社のデータ（GeoJSON）や地番を重ねて見たい',
      free: '重ねて表示する機能はありません。',
      paid: 'GeoJSON の独自レイヤーや、全国の地番マップを表示できます。' },
    { id: 'draw', q: '地図に線や範囲を書き込みたい',
      free: '図形の追加はありません。',
      paid: 'レコードごとに、点・線・面の図形を地図に追加できます。' },
  ];

  const COMPARISON = [
    ['一覧画面の地図（表示中のページのレコード）', true],
    ['ピンにマウスを重ねて情報を表示', true],
    ['追加・編集画面で地図クリックで緯度経度を入力', true],
    ['検索条件に合う全レコードを地図に表示', false],
    ['地図の表示範囲でレコードを検索', false],
    ['ルート検索', false],
    ['住所から緯度経度を取得（一覧での一括取得も）', false],
    ['フィールドの値でピンの形・色を出し分け', false],
    ['ピンのポップアップ（添付画像のプレビューも）', false],
    ['一覧の地図クリックでレコードを作成', false],
    ['背景地図の切り替え（標準地図・航空写真・OpenStreetMap など）', false],
    ['ハザードマップの重ね合わせ', false],
    ['独自レイヤー（GeoJSON）・地番マップの表示', false],
    ['地図に点・線・面の図形を追加', false],
  ];

  // ---------- ヘルプパネル ----------
  // ctx: { mobile, hoverLabel, total, shown, missing, countOutside(), fitAll() }
  const openHelp = (ctx, focusId, onHide) => {
    if (document.querySelector('.pons-cat-modal-overlay')) return;
    const tapOrClick = ctx.mobile ? 'タップ' : 'クリック';

    const howTo = [
      ctx.mobile
        ? 'ピンをタップすると、そのレコードを開きます。'
        : (ctx.hoverLabel
          ? `ピンにマウスを重ねると「${escapeHtml(ctx.hoverLabel)}」を表示します。クリックするとレコードを開きます（別のタブ）。`
          : 'ピンをクリックすると、そのレコードを別のタブで開きます。'),
      '地図に出るのは、<b>いま一覧に表示しているページのレコードだけ</b>です。ページを送ると地図も切り替わります。',
      `位置を登録・変更するには、レコードの追加・編集画面で地図を${tapOrClick}します。`,
      '地図はドラッグで移動、ホイール（スマホは2本指）で拡大・縮小できます。',
    ];

    const outside = ctx.countOutside();
    const diagnose = [];
    diagnose.push(`このページのレコード ${ctx.total} 件のうち、<b>${ctx.shown} 件</b>をピンで表示しています。`);
    if (ctx.missing > 0) diagnose.push(`<b>${ctx.missing} 件</b>は緯度・経度が空か、正しい数値でないため表示していません。レコードの編集画面で地図を${tapOrClick}して位置を入れてください。`);
    if (outside > 0) diagnose.push(`<b>${outside} 件</b>のピンは、いまの地図の表示範囲の外にあります。`);
    if (ctx.total === 0) diagnose.push('このページにはレコードがありません。一覧の絞り込み条件を確認してください。');

    const faqHtml = FAQ.map((f) => `
      <details class="pons-cat-faq" id="pons-cat-faq-${f.id}">
        <summary>${f.q}</summary>
        <dl>
          <dt>Free版</dt><dd>${f.free}</dd>
          <dt class="paid">有料版</dt><dd>${f.paid}</dd>
        </dl>
      </details>`).join('');

    const tableRows = COMPARISON.map(([label, free]) =>
      `<tr><td>${label}</td><td class="mark ${free ? 'yes' : 'no'}">${free ? '○' : '－'}</td><td class="mark yes">○</td></tr>`
    ).join('');

    const overlay = document.createElement('div');
    overlay.className = 'pons-cat-modal-overlay';
    overlay.innerHTML = `
      <div class="pons-cat-modal" role="dialog" aria-modal="true" aria-labelledby="pons-cat-modal-title">
        <div class="pons-cat-modal-head">
          <span class="pons-cat-modal-icon" style="background-image:${FRAMES.sitSmile}"></span>
          <h2 id="pons-cat-modal-title">どうしたにゃ？</h2>
          <button type="button" class="pons-cat-modal-x" aria-label="閉じる">×</button>
        </div>

        <section class="pons-cat-sec" id="pons-cat-sec-howto">
          <h3>この地図の使い方</h3>
          <ul>${howTo.map((t) => `<li>${t}</li>`).join('')}</ul>
        </section>

        <section class="pons-cat-sec" id="pons-cat-sec-diagnose">
          <h3>ピンが見つからないときは</h3>
          <ul>${diagnose.map((t) => `<li>${t}</li>`).join('')}</ul>
          ${ctx.shown > 0 ? '<button type="button" class="pons-cat-btn pons-cat-fit">このページのピンが全部見えるように表示する</button>' : ''}
        </section>

        <section class="pons-cat-sec" id="pons-cat-sec-faq">
          <h3>こんなこと、できる？</h3>
          ${faqHtml}
          <details class="pons-cat-faq pons-cat-compare">
            <summary>Free版と有料版の機能一覧</summary>
            <div class="pons-cat-modal-table-wrap">
              <table class="pons-cat-modal-table">
                <thead><tr><th>機能</th><th>Free版</th><th>有料版</th></tr></thead>
                <tbody>${tableRows}</tbody>
              </table>
            </div>
          </details>
        </section>

        <div class="pons-cat-modal-actions">
          <a class="pons-cat-modal-cta" href="${PRODUCT_URL}" target="_blank" rel="noopener noreferrer">有料版の詳しい説明を見る</a>
        </div>
        <button type="button" class="pons-cat-modal-rest">今日は猫を表示しない</button>
      </div>`;

    const close = () => {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    overlay.querySelector('.pons-cat-modal-x').addEventListener('click', close);
    const fitBtn = overlay.querySelector('.pons-cat-fit');
    if (fitBtn) fitBtn.addEventListener('click', () => { close(); ctx.fitAll(); });
    overlay.querySelector('.pons-cat-modal-rest').addEventListener('click', () => {
      const store = loadStore();
      store.rest = today();
      saveStore(store);
      close();
      onHide();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);

    // 声をかけた理由に合わせて、該当する所を開いて見せる
    const target = focusId && overlay.querySelector('#' + focusId);
    if (target) {
      if (target.tagName === 'DETAILS') target.open = true;
      target.classList.add('pons-cat-highlight');
      target.scrollIntoView({ block: 'center' });
    }
    overlay.querySelector('.pons-cat-modal-x').focus();
  };

  // ---------- 地図に猫を置く ----------
  const attach = (mapEl, ctx) => {
    if (!mapEl) return;
    const store = loadStore();
    if (store.rest === today()) return;

    const SCALE = 2;
    const W = SPRITE_W * SCALE;
    const H = SPRITE_H * SCALE;
    const BOTTOM = 24; // 右下の出典表示（高さ約18px）に重ならない高さで寝る
    const MARGIN_RIGHT = 6;
    const TICK_MS = 100;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const cat = document.createElement('button');
    cat.type = 'button';
    cat.className = 'pons-cat';
    cat.title = '使い方・できること';
    cat.setAttribute('aria-label', '地図の使い方と、できることを見る');
    cat.style.width = W + 'px';
    cat.style.height = H + 'px';
    cat.style.bottom = BOTTOM + 'px';

    const zzz = document.createElement('div');
    zzz.className = 'pons-cat-zzz' + (reduceMotion ? ' still' : '');
    zzz.innerHTML = '<span>z</span><span>z</span><span>Z</span>';
    zzz.style.bottom = (BOTTOM + H - 10) + 'px';

    const bubble = document.createElement('button');
    bubble.type = 'button';
    bubble.className = 'pons-cat-bubble';
    bubble.style.bottom = (BOTTOM + H + 6) + 'px';

    [cat, zzz, bubble].forEach((el) => mapEl.appendChild(el));
    if (window.L && L.DomEvent) {
      [cat, bubble].forEach((el) => {
        L.DomEvent.disableClickPropagation(el);
        L.DomEvent.disableScrollPropagation(el);
      });
    }

    const homeX = () => Math.max(0, mapEl.clientWidth - W - MARGIN_RIGHT);
    let x = homeX();
    let dir = -1; // 寝るときは地図の内側（左）を向く
    let state = 'sleep';
    let stateTick = 0;
    let tick = 0;
    let hovering = false;
    let walkTarget = x;
    // あくび → 7秒寝る → 散歩 → 7秒寝る → あくび … を繰り返す
    const REST_MS = 7000;
    let nextAction = 'yawn';
    let sleptAt = Date.now();
    let walkBubble = false; // 散歩中の「さわってみてにゃ」を出しているか
    let bubbleTicks = 0;
    let bubbleFocus = null;
    let spokeThisPage = false;

    const setState = (s) => {
      state = s;
      stateTick = 0;
      if (s === 'sleep') sleptAt = Date.now();
    };

    // 文字を入れて位置を決めてから表示する（途中の状態を見せず一気に出す）
    const showBubble = (text, ticks, focus) => {
      bubble.textContent = text;
      layout();
      bubble.classList.add('show');
      bubbleTicks = ticks;
      bubbleFocus = focus || null;
      walkBubble = false; // 別の吹き出しに置き換わったら、散歩から戻っても消さない
      if (state === 'sleep' || state === 'yawn') setState('sit');
    };
    const hideBubble = () => {
      bubble.classList.remove('show');
      bubbleTicks = 0;
      bubbleFocus = null;
    };

    // 困っていそうな場面でだけ声をかける（1ページにつき1回、同じ理由は1日1回まで）
    const notify = (key, text, focus, { once = false } = {}) => {
      if (spokeThisPage) return;
      const s = loadStore();
      s.notified = s.notified || {};
      if (once ? s.notified[key] : s.notified[key] === today()) return;
      s.notified[key] = once ? true : today();
      saveStore(s);
      spokeThisPage = true;
      showBubble(text, 80, focus);
    };

    const layout = () => {
      const mapW = mapEl.clientWidth;
      x = Math.min(Math.max(0, x), Math.max(0, mapW - W));
      cat.style.left = x + 'px';
      cat.style.transform = `scaleX(${dir < 0 ? -1 : 1})`;
      // 頭の上に Zzz（頭は向いている側にある）
      zzz.style.left = (dir < 0 ? x + 2 : x + W - 18) + 'px';
      const bw = bubble.offsetWidth;
      const catCenter = x + W / 2;
      const left = Math.min(Math.max(4, catCenter - bw / 2), Math.max(4, mapW - bw - 4));
      bubble.style.left = left + 'px';
      bubble.style.setProperty('--tail', Math.min(Math.max(12, catCenter - left), bw - 12) + 'px');
    };

    const frame = (name) => { cat.style.backgroundImage = FRAMES[name]; };

    const step = () => {
      if (!mapEl.isConnected) { clearInterval(timer); return; }
      if (document.hidden) return;
      tick++;
      stateTick++;

      if (hovering) {
        frame('sitSmile');
      } else if (state === 'sleep') {
        frame(Math.floor(tick / 12) % 2 ? 'sleepB' : 'sleepA');
        if (!reduceMotion) {
          const now = Date.now();
          if (now - sleptAt < REST_MS) {
            // 寝ている
          } else if (nextAction === 'yawn') {
            setState('yawn');
            nextAction = 'walk';
          } else {
            setState('wake');
            nextAction = 'yawn';
            walkTarget = Math.max(0, homeX() - (40 + Math.floor(Math.random() * 100)));
            // 散歩のたびに声をかける（ほかの声かけを表示中なら邪魔しない）
            if (bubbleTicks === 0) {
              showBubble('さわってみてにゃ', Infinity);
              walkBubble = true;
            }
          }
        }
      } else if (state === 'yawn') {
        frame(stateTick < 4 || stateTick > 16 ? 'sit' : 'yawn');
        if (stateTick > 22) setState('sleep');
      } else if (state === 'sit') {
        // 吹き出しを出している間は起きて座っている
        frame(tick % 40 < 2 ? 'sitSmile' : 'sit');
        if (bubbleTicks === 0 && stateTick > 20) setState('sleep');
      } else if (state === 'wake') {
        frame('sit');
        if (stateTick > 8) { dir = walkTarget < x ? -1 : 1; setState('walk'); }
      } else if (state === 'walk') {
        x += dir * 2;
        frame(Math.floor(tick / 3) % 2 ? 'walkB' : 'walkA');
        const arrived = dir < 0 ? x <= walkTarget : x >= walkTarget;
        if (arrived) {
          x = walkTarget;
          if (walkTarget === homeX()) {
            dir = -1;
            setState('sleep');
            if (walkBubble && !hovering) hideBubble();
            walkBubble = false;
          }
          else setState('look');
        }
      } else if (state === 'look') {
        // 散歩の途中でひと休みしてから戻る
        frame(stateTick > 8 && stateTick < 12 ? 'standSmile' : 'walkA');
        if (stateTick > 25) { walkTarget = homeX(); dir = 1; setState('walk'); }
      }

      if (bubbleTicks > 0 && !hovering && --bubbleTicks === 0) hideBubble();
      zzz.classList.toggle('show', state === 'sleep' && !hovering);
      layout();
    };

    const removeAll = () => {
      clearInterval(timer);
      [cat, zzz, bubble].forEach((el) => el.remove());
    };
    const open = () => {
      const focus = bubbleFocus;
      hideBubble();
      openHelp(ctx, focus, removeAll);
    };
    cat.addEventListener('mouseenter', () => {
      hovering = true;
      if (!bubble.classList.contains('show')) showBubble('使い方・できることを見る？', 1);
      layout();
    });
    cat.addEventListener('mouseleave', () => {
      hovering = false;
      if (bubbleTicks <= 1) hideBubble();
    });
    cat.addEventListener('click', open);
    bubble.addEventListener('click', open);

    frame('sleepA');
    const timer = setInterval(step, TICK_MS);
    layout();

    // ---------- 声をかける場面 ----------
    setTimeout(() => {
      if (!mapEl.isConnected) return;
      if (ctx.total > 0 && ctx.shown === 0) {
        // ピンが1つも出ていない：設定やデータの問題で困っている可能性が高い
        notify('noPins:' + ctx.viewId, 'ピンが1つも出てないにゃ…理由を見る？', 'pons-cat-sec-diagnose');
      } else if (ctx.offset > 0 && ctx.size > ctx.total) {
        // ページを送っている：全件を地図で見たい可能性が高い
        notify('paging', '地図に出るのは このページの分だけにゃ。全件まとめて出すには？', 'pons-cat-faq-all');
      } else if (!store.welcomed) {
        notify('welcome', '地図のことで困ったら、ぼくをクリックしてにゃ', null, { once: true });
        const s = loadStore();
        s.welcomed = true;
        saveStore(s);
      }
    }, 1500);

    // 何もない所を何度もクリック：クリックで何かできると思っている
    if (ctx.map) {
      let emptyClicks = 0;
      ctx.map.on('click', () => {
        if (++emptyClicks === 2) {
          notify('mapClick', '地図クリックでレコードを作るのは 有料版でできるにゃ', 'pons-cat-faq-create');
        }
      });
    }
  };

  window.ponsFreeMapCat = { attach };
})();
