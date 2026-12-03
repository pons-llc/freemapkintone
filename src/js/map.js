// kintoneで地図表示 Free版 | MIT License | (c) 2026 合同会社Pons (Pons.LLC) | https://www.pons-llc.com/kintone-plugins/map-display/free/
((PLUGIN_ID) => {
  'use strict';

  const config = kintone.plugin.app.getConfig(PLUGIN_ID);
  const LAT = config.latFieldCode;
  const LNG = config.lngFieldCode;
  if (!LAT || !LNG) return;

  const DEFAULT_CENTER = [Number(config.defaultLatValue) || 35.681, Number(config.defaultLngValue) || 139.767];
  const INDEX_ZOOM = Number(config.indexZoomValue) || 13;
  const DETAIL_ZOOM = Number(config.detailZoomValue) || 17;

  const isMobileEvent = (event) => event.type.startsWith('mobile.');
  const appApi = (event) => (isMobileEvent(event) ? kintone.mobile.app : kintone.app);

  const toLatLng = (record) => {
    const lat = Number(record[LAT] && record[LAT].value);
    const lng = Number(record[LNG] && record[LNG].value);
    if (!record[LAT] || !record[LNG] || record[LAT].value === '' || record[LNG].value === '') return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return [lat, lng];
  };

  // 背景は地理院淡色地図で固定
  const createMap = (container, center, zoom) => {
    const map = L.map(container).setView(center, zoom);
    L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png', {
      attribution: "<a href='https://maps.gsi.go.jp/development/ichiran.html' target='_blank'>国土地理院</a>",
      maxZoom: 18,
    }).addTo(map);
    // kintoneの描画完了後にサイズを再計算する
    setTimeout(() => map.invalidateSize(), 200);
    return map;
  };

  const createMapElement = (event, kind) => {
    const el = document.createElement('div');
    el.className = 'pons-free-map';
    const width = kind === 'index' ? (config.indexWidthValue || '65') : (config.detailWidthValue || '100');
    const height = kind === 'index' ? (config.indexHeightValue || '370') : (config.detailHeightValue || '370');
    el.style.width = isMobileEvent(event) ? '100%' : width + '%';
    el.style.height = height + 'px';
    return el;
  };

  const getCurrentPosition = () => new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('geolocation unsupported'));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve([pos.coords.latitude, pos.coords.longitude]),
      reject,
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });

  // ---------- 一覧画面: 表示中のレコードだけをピン表示 ----------
  const INDEX_MAP_ID = 'pons-free-index-map';
  let noDisplayViews = [];
  try { noDisplayViews = JSON.parse(config.noDisplay || '[]').map(String); } catch (e) { noDisplayViews = []; }

  kintone.events.on(['app.record.index.show', 'mobile.app.record.index.show'], (event) => {
    const old = document.getElementById(INDEX_MAP_ID);
    if (old) old.remove();

    if (event.viewType === 'calendar' || noDisplayViews.includes(String(event.viewId))) return event;

    const api = appApi(event);
    const space = api.getHeaderSpaceElement();
    if (!space) return event;

    const mapEl = createMapElement(event, 'index');
    mapEl.id = INDEX_MAP_ID;
    space.appendChild(mapEl);
    const map = createMap(mapEl, DEFAULT_CENTER, INDEX_ZOOM);

    const appId = api.getId();
    const mobile = isMobileEvent(event);

    // 一覧のURL（/k/123/ や /k/m/123/、ゲストスペースは /k/guest/5/123/ など）から
    // アプリIDまでを取り出し、レコードのURLを組み立てる
    const path = location.pathname;
    const appIdx = path.indexOf('/' + appId + '/');
    const base = appIdx >= 0 ? path.slice(0, appIdx + 1) : (mobile ? '/k/m/' : '/k/');

    const records = event.records || [];
    const markers = [];
    records.forEach((record) => {
      const latlng = toLatLng(record);
      if (!latlng) return;
      const marker = L.marker(latlng).addTo(map);
      markers.push(marker);

      const hoverField = config.popup && record[config.popup];
      const hoverText = hoverField && hoverField.value != null ? String(hoverField.value) : '';
      if (hoverText) {
        // bindTooltip は文字列を HTML として扱うため、テキストノードで渡す
        marker.bindTooltip(document.createTextNode(hoverText), { direction: 'top', offset: [0, -25] });
      }

      const recordUrl = mobile
        ? `${base}${appId}/show?record=${record.$id.value}`
        : `${base}${appId}/show#record=${record.$id.value}`;
      marker.on('click', () => {
        if (mobile) location.href = recordUrl;
        else window.open(recordUrl, '_blank');
      });
    });

    // 右下で寝ている猫（使い方・困ったときのヘルプ）
    if (window.ponsFreeMapCat) {
      window.ponsFreeMapCat.attach(mapEl, {
        mobile,
        map,
        viewId: event.viewId,
        hoverLabel: config.popup ? (config.popupLabel || config.popup) : '',
        total: records.length,
        shown: markers.length,
        missing: records.length - markers.length,
        offset: Number(event.offset) || 0,
        size: Number(event.size) || records.length,
        countOutside: () => {
          const bounds = map.getBounds();
          return markers.filter((m) => !bounds.contains(m.getLatLng())).length;
        },
        fitAll: () => {
          if (markers.length) map.fitBounds(L.featureGroup(markers).getBounds(), { padding: [30, 30], maxZoom: 17 });
        },
      });
    }

    return event;
  });

  // ---------- 詳細画面: レコードの位置を表示 ----------
  kintone.events.on([
    'app.record.detail.show', 'app.record.print.show',
    'mobile.app.record.detail.show',
  ], (event) => {
    const space = appApi(event).record.getSpaceElement(config.mapFieldCode);
    if (!space) return event;
    const latlng = toLatLng(event.record);
    const mapEl = createMapElement(event, 'detail');
    space.appendChild(mapEl);
    const map = createMap(mapEl, latlng || DEFAULT_CENTER, DETAIL_ZOOM);
    if (latlng) L.marker(latlng).addTo(map);
    return event;
  });

  // ---------- 追加・編集画面: 地図クリックで緯度経度を入力 ----------
  kintone.events.on([
    'app.record.create.show', 'app.record.edit.show',
    'mobile.app.record.create.show', 'mobile.app.record.edit.show',
  ], (event) => {
    const api = appApi(event);
    const space = api.record.getSpaceElement(config.mapFieldCode);
    if (!space) return event;

    const latlng = toLatLng(event.record);
    const mapEl = createMapElement(event, 'detail');
    space.appendChild(mapEl);
    const map = createMap(mapEl, latlng || DEFAULT_CENTER, DETAIL_ZOOM);
    let marker = latlng ? L.marker(latlng).addTo(map) : null;

    // 位置が未入力なら現在地を中心に（取得できなければ設定の初期位置のまま）
    if (!latlng) {
      getCurrentPosition()
        .then((pos) => { if (!marker) map.setView(pos, DETAIL_ZOOM); })
        .catch(() => { /* 初期位置のまま */ });
    }

    map.on('click', (e) => {
      if (marker) marker.setLatLng(e.latlng);
      else marker = L.marker(e.latlng).addTo(map);
      const rec = api.record.get();
      rec.record[LAT].value = String(e.latlng.lat);
      rec.record[LNG].value = String(e.latlng.lng);
      api.record.set(rec);
    });

    return event;
  });
})(kintone.$PLUGIN_ID);
