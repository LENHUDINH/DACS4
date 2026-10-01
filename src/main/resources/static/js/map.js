/* Distance map: Leaflet with OpenStreetMap tiles.
   Tiles are a progressive enhancement: without Internet the circles, the connecting
   line, the scale bar, and the distance still render on a schematic grid background.
   External file so the Content-Security-Policy can keep script-src 'self'. */
(function () {
    const root = document.querySelector('[data-match-id]');
    if (!root) return;
    const matchId = Number(root.dataset.matchId);
    const mapNode = document.querySelector('[data-map]');
    const summary = document.querySelector('[data-map-summary]');
    const tilesNote = document.querySelector('[data-map-tiles-note]');
    const ME_COLOR = '#922e46';
    const OTHER_COLOR = '#3f7d8c';

    function showError(error) {
        App.renderProblem(document.querySelector('[data-page-error]'), error);
    }

    document.addEventListener('DOMContentLoaded', async () => {
        try {
            const data = await App.api(`/api/matches/${matchId}/location`);
            const me = data.hasMyLocation ? [data.myLatitude, data.myLongitude] : null;
            const other = data.hasOtherLocation ? [data.otherLatitude, data.otherLongitude] : null;

            if (!me && !other) {
                summary.textContent = 'Chưa có đủ vị trí để vẽ bản đồ.';
                mapNode.replaceChildren(App.node('div', 'Cả hai cần lưu vị trí gần đúng trong phần chỉnh sửa hồ sơ.', 'map-empty'));
                return;
            }

            const map = L.map(mapNode, {scrollWheelZoom: false, attributionControl: true, zoomControl: true});
            let tilesFailed = false;
            const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 18,
                attribution: '&copy; OpenStreetMap'
            });
            tiles.on('tileerror', () => {
                if (tilesFailed) return;
                tilesFailed = true;
                mapNode.classList.add('map-no-tiles');
                if (tilesNote) tilesNote.classList.remove('d-none');
            });
            tiles.addTo(map);
            L.control.scale({metric: true, imperial: false, position: 'bottomleft'}).addTo(map);

            const points = [];
            if (me) {
                L.circle(me, {radius: data.radiusKm * 1000, color: ME_COLOR, weight: 2, fillColor: ME_COLOR, fillOpacity: .18})
                    .addTo(map).bindTooltip('Vùng của bạn');
                points.push(me);
            }
            if (other) {
                L.circle(other, {radius: data.radiusKm * 1000, color: OTHER_COLOR, weight: 2, fillColor: OTHER_COLOR, fillOpacity: .18})
                    .addTo(map).bindTooltip(data.otherName || 'Đối phương');
                points.push(other);
            }

            if (me && other) {
                L.polyline([me, other], {color: '#746c68', weight: 2, dashArray: '6 6'}).addTo(map);
                const middle = [(me[0] + other[0]) / 2, (me[1] + other[1]) / 2];
                L.marker(middle, {interactive: false, icon: L.divIcon({className: 'map-distance-label', html: distanceLabel(data)})}).addTo(map);
                map.fitBounds(L.latLngBounds([me, other]).pad(0.45));
                summary.textContent = data.distanceHidden
                    ? `${data.otherName || 'Đối phương'} đã bật ẩn khoảng cách chính xác. Vùng hiển thị rộng hơn bình thường.`
                    : `Ước tính khoảng ${data.distanceKm} km giữa hai vùng.`;
            } else {
                map.setView(me || other, 11);
                summary.textContent = me
                    ? 'Đối phương chưa lưu vị trí nên chỉ hiển thị vùng của bạn.'
                    : 'Bạn chưa lưu vị trí nên chỉ hiển thị vùng của đối phương.';
            }
        } catch (error) {
            showError(error);
            summary.textContent = 'Không tải được khoảng cách.';
            mapNode.replaceChildren();
        }
    });

    function distanceLabel(data) {
        if (data.distanceHidden) return '<span class="map-chip">Đã ẩn</span>';
        return `<span class="map-chip">~${data.distanceKm} km</span>`;
    }
})();
