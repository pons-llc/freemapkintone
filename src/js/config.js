// kintoneで地図表示 Free版 | MIT License | (c) 2026 合同会社Pons (Pons.LLC) | https://www.pons-llc.com/kintone-plugins/map-display/free/
(async (PLUGIN_ID) => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const config = kintone.plugin.app.getConfig(PLUGIN_ID);
  const appId = kintone.app.getId();

  const latSelect = $('latselect');
  const lngSelect = $('lngselect');
  const tooltipSelect = $('tooltipField');
  const noDisplay = $('no-display');

  const textInputs = {
    defaultLatValue: $('latitude'),
    defaultLngValue: $('longitude'),
    indexWidthValue: $('indexWidth'),
    indexHeightValue: $('indexHeight'),
    detailWidthValue: $('detailWidth'),
    detailHeightValue: $('detailHeight'),
    mapFieldCode: $('mapfieldcode'),
  };
  Object.entries(textInputs).forEach(([key, el]) => { el.value = config[key] || ''; });

  // ズーム（地理院淡色地図は18まで）
  const zoomDefaults = { indexZoom: '13', detailZoom: '17' };
  Object.entries(zoomDefaults).forEach(([id, def]) => {
    const select = $(id);
    for (let z = 5; z <= 18; z++) select.add(new Option(String(z), String(z)));
    select.value = config[id + 'Value'] || def;
  });

  const addOption = (select, field, selectedCode) => {
    const opt = new Option(field.label, field.code);
    if (field.code === selectedCode) opt.selected = true;
    select.add(opt);
  };

  // フィールド一覧
  const fieldsResp = await kintone.api(kintone.api.url('/k/v1/preview/app/form/fields', true), 'GET', { app: appId });
  const fields = fieldsResp.properties;
  Object.values(fields).forEach((field) => {
    if (field.type === 'NUMBER' || field.type === 'SINGLE_LINE_TEXT') {
      addOption(latSelect, field, config.latFieldCode);
      addOption(lngSelect, field, config.lngFieldCode);
    }
    if (['SINGLE_LINE_TEXT', 'NUMBER', 'CALC', 'DATE', 'DATETIME', 'DROP_DOWN', 'RADIO_BUTTON', 'RECORD_NUMBER', 'LINK'].includes(field.type)) {
      addOption(tooltipSelect, field, config.popup);
    }
  });

  // ---------- 小数点以下の桁数チェック ----------
  // 緯度経度を数値フィールドに入れる場合、アプリの「数値と計算の精度」の小数部の桁数で保存値が丸められる。
  // フィールドの「小数点以下の表示桁数」(displayScale) は表示だけに影響する。
  const RECOMMENDED_DECIMALS = 6;
  const MIN_INTEGER_DIGITS = 3; // 経度の整数部（最大180）
  const precisionCheck = $('precisionCheck');
  const settingsUrl = kintone.api.url('/k/v1/preview/app/settings.json', true);
  let numberPrecision = null;
  try {
    numberPrecision = (await kintone.api(settingsUrl, 'GET', { app: appId })).numberPrecision || null;
  } catch (e) {
    console.warn('アプリの設定を取得できませんでした', e);
  }

  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const metersOf = (decimals) => {
    const m = 111000 / Math.pow(10, decimals);
    return m >= 1 ? `約${Math.round(m * 10) / 10}m` : `約${Math.round(m * 1000) / 10}cm`;
  };

  const renderPrecisionCheck = () => {
    const selected = [latSelect.value, lngSelect.value].filter(Boolean).map((code) => fields[code]).filter(Boolean);
    const numberFields = selected.filter((f) => f.type === 'NUMBER');
    precisionCheck.className = 'precision-check';
    precisionCheck.innerHTML = '';
    if (selected.length === 0) return;

    if (numberFields.length === 0) {
      precisionCheck.classList.add('info');
      precisionCheck.innerHTML = '文字列フィールドが選ばれています。値は丸められないので、小数点以下の桁数の設定は不要です。';
      return;
    }
    if (!numberPrecision) {
      precisionCheck.classList.add('info');
      precisionCheck.innerHTML = 'アプリの「数値と計算の精度」を取得できませんでした。下の説明を見て手動で確認してください。';
      return;
    }

    const digits = Number(numberPrecision.digits);
    const decimals = Number(numberPrecision.decimalPlaces);
    const problems = [];
    const notes = [];

    if (decimals < RECOMMENDED_DECIMALS) {
      problems.push(`アプリの［小数部の桁数］が <b>${decimals}</b> です。クリックした位置が<b>${metersOf(decimals)}単位に丸められて保存</b>されます（おすすめは${RECOMMENDED_DECIMALS}以上）。`);
    }
    if (digits - decimals < MIN_INTEGER_DIGITS) {
      problems.push(`アプリの［全体の桁数］${digits}・［小数部の桁数］${decimals} では整数部が${digits - decimals}桁しか入らず、経度（最大180）を保存できません。`);
    }
    numberFields.forEach((f) => {
      if (f.displayScale !== '' && f.displayScale != null && Number(f.displayScale) < Math.min(decimals, RECOMMENDED_DECIMALS)) {
        notes.push(`［${escapeHtml(f.label)}］の［小数点以下の表示桁数］が ${escapeHtml(f.displayScale)} です。保存値は変わりませんが、画面では${escapeHtml(f.displayScale)}桁で切り捨てて表示されます。空欄か${Math.max(decimals, RECOMMENDED_DECIMALS)}にするのがおすすめです。`);
      }
    });

    const current = `現在のアプリの設定：全体の桁数 ${digits}・小数部の桁数 ${decimals}（位置の細かさ ${metersOf(decimals)}）`;
    if (problems.length === 0) {
      precisionCheck.classList.add('ok');
      precisionCheck.innerHTML = `✓ 小数点以下の桁数は問題ありません。<br>${current}` +
        (notes.length ? `<ul>${notes.map((n) => `<li>${n}</li>`).join('')}</ul>` : '');
      return;
    }

    precisionCheck.classList.add('ng');
    const newDecimals = Math.max(decimals, RECOMMENDED_DECIMALS);
    const newDigits = Math.max(digits, newDecimals + MIN_INTEGER_DIGITS, 16);
    precisionCheck.innerHTML = `⚠ 緯度・経度が正しく保存されない設定です。<ul>${problems.concat(notes).map((p) => `<li>${p}</li>`).join('')}</ul>${current}<br>`;
    const fixBtn = document.createElement('button');
    fixBtn.type = 'button';
    fixBtn.className = 'kintoneplugin-button-normal';
    fixBtn.textContent = `おすすめの設定（全体の桁数 ${newDigits}・小数部の桁数 ${newDecimals}）に変更する`;
    fixBtn.addEventListener('click', async () => {
      if (!confirm(`アプリの「数値と計算の精度」を、全体の桁数 ${newDigits}・小数部の桁数 ${newDecimals} に変更します。\nこのアプリのほかの数値・計算フィールドにも適用されます。よろしいですか？`)) return;
      fixBtn.disabled = true;
      try {
        await kintone.api(settingsUrl, 'PUT', {
          app: appId,
          numberPrecision: { digits: String(newDigits), decimalPlaces: String(newDecimals), roundingMode: numberPrecision.roundingMode },
        });
        numberPrecision = { ...numberPrecision, digits: String(newDigits), decimalPlaces: String(newDecimals) };
        renderPrecisionCheck();
        alert('変更しました。この画面で［Save］を押したあと、アプリの設定画面で［アプリを更新］を押すと反映されます。');
      } catch (e) {
        console.error(e);
        alert('変更できませんでした。アプリの設定 →［高度な設定］→［数値と計算の精度］から手動で変更してください。');
        fixBtn.disabled = false;
      }
    });
    precisionCheck.appendChild(fixBtn);
  };
  latSelect.addEventListener('change', renderPrecisionCheck);
  lngSelect.addEventListener('change', renderPrecisionCheck);
  renderPrecisionCheck();

  // ---------- スペースの要素ID: フォームにあるものを候補に出し、存在しないIDなら警告 ----------
  const spacerIds = [];
  try {
    const layoutResp = await kintone.api(kintone.api.url('/k/v1/preview/app/form/layout', true), 'GET', { app: appId });
    const collect = (rows) => rows.forEach((row) => {
      if (row.type === 'GROUP') return collect(row.layout || []);
      (row.fields || []).forEach((f) => { if (f.type === 'SPACER' && f.elementId) spacerIds.push(f.elementId); });
    });
    collect(layoutResp.layout || []);
  } catch (e) {
    console.warn('フォームのレイアウトを取得できませんでした', e);
  }
  spacerIds.forEach((id) => $('spacerIds').appendChild(new Option(id, id)));
  const spacerHint = $('spacerHint');
  const renderSpacerHint = () => {
    const v = textInputs.mapFieldCode.value.trim();
    spacerHint.style.color = '';
    if (spacerIds.length === 0) {
      spacerHint.textContent = 'フォームに要素IDを設定した［スペース］フィールドがありません。フォームの設定でスペースを置き、要素IDを入力してください。';
      spacerHint.style.color = '#e67e22';
    } else if (v && !spacerIds.includes(v)) {
      spacerHint.textContent = `「${v}」という要素IDのスペースはフォームにありません。フォームにある要素ID：${spacerIds.join('、')}`;
      spacerHint.style.color = '#e74c3c';
    } else {
      spacerHint.textContent = `フォームにある要素ID：${spacerIds.join('、')}`;
    }
  };
  textInputs.mapFieldCode.addEventListener('input', renderSpacerHint);
  renderSpacerHint();

  // 地図を表示しない一覧
  let savedNoDisplay = [];
  try { savedNoDisplay = JSON.parse(config.noDisplay || '[]'); } catch (e) { savedNoDisplay = []; }
  const viewsResp = await kintone.api(kintone.api.url('/k/v1/preview/app/views', true), 'GET', { app: appId });
  Object.entries(viewsResp.views).forEach(([name, view]) => {
    const label = document.createElement('label');
    label.style.display = 'block';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = view.id;
    cb.checked = savedNoDisplay.includes(view.id);
    label.appendChild(cb);
    label.appendChild(document.createTextNode(' ' + name));
    noDisplay.appendChild(label);
  });

  // 初期位置指定用の地図
  const centerLat = Number(config.defaultLatValue) || 35.681;
  const centerLng = Number(config.defaultLngValue) || 139.767;
  const map = L.map('config-map').setView([centerLat, centerLng], 10);
  L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png', {
    attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank">国土地理院</a>',
    maxZoom: 18,
  }).addTo(map);
  let marker = (config.defaultLatValue && config.defaultLngValue) ? L.marker([centerLat, centerLng]).addTo(map) : null;
  map.on('click', (e) => {
    if (marker) map.removeLayer(marker);
    marker = L.marker(e.latlng).addTo(map);
    textInputs.defaultLatValue.value = e.latlng.lat;
    textInputs.defaultLngValue.value = e.latlng.lng;
  });

  $('submitButton').addEventListener('click', (e) => {
    e.preventDefault();
    if (!latSelect.value || !lngSelect.value) {
      alert('緯度・経度を入力するフィールドを選択してください。');
      return;
    }
    if (latSelect.value === lngSelect.value) {
      alert('緯度と経度には別々のフィールドを選択してください。');
      return;
    }
    const badSize = [...document.querySelectorAll('.size-input')].find((el) => el.value.trim() !== '' && !/^\d+$/.test(el.value.trim()));
    if (badSize) {
      alert('地図の大きさは半角数字のみで入力してください。');
      badSize.focus();
      return;
    }
    const lat = textInputs.defaultLatValue.value.trim();
    const lng = textInputs.defaultLngValue.value.trim();
    if ((lat || lng) && !(Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180 && lat !== '' && lng !== '')) {
      alert('地図の初期位置は、緯度（-90〜90）と経度（-180〜180）を半角数字で入力するか、地図をクリックして指定してください。');
      return;
    }
    if (!textInputs.mapFieldCode.value.trim()) {
      if (!confirm('スペースの要素IDが空です。このままだと詳細・追加・編集画面に地図が表示されません。保存しますか？')) return;
    }
    const newConfig = {
      latFieldCode: latSelect.value,
      lngFieldCode: lngSelect.value,
      popup: tooltipSelect.value,
      popupLabel: tooltipSelect.value ? (fields[tooltipSelect.value]?.label || tooltipSelect.value) : '',
      indexZoomValue: $('indexZoom').value,
      detailZoomValue: $('detailZoom').value,
      noDisplay: JSON.stringify([...noDisplay.querySelectorAll('input:checked')].map((cb) => cb.value)),
    };
    Object.entries(textInputs).forEach(([key, el]) => { newConfig[key] = el.value.trim(); });

    kintone.plugin.app.setConfig(newConfig, () => {
      alert('設定を保存しました。アプリを更新して、設定を反映してください。');
      window.location.href = '../../flow?app=' + appId;
    });
  });

  document.querySelector('.js-cancel-button').addEventListener('click', () => {
    window.location.href = '../../' + appId + '/plugin/';
  });
})(kintone.$PLUGIN_ID);
