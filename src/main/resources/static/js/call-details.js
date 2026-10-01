/* Shared wording and server-based duration for the call panel and chat timeline. */
(function () {
    const terminal = ['ENDED', 'REJECTED', 'CANCELLED', 'MISSED', 'FAILED'];
    function seconds(call) {
        if (!call.connectedAt || !call.endedAt) return null;
        const value = call.durationSeconds ?? Math.floor((Date.parse(call.endedAt) - Date.parse(call.connectedAt)) / 1000);
        return Number.isFinite(value) ? Math.max(0, value) : null;
    }
    function duration(value) {
        const total = Math.max(0, Math.floor(value));
        const minutes = Math.floor(total / 60), rest = String(total % 60).padStart(2, '0');
        return minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${rest}`
            : `${String(minutes).padStart(2, '0')}:${rest}`;
    }
    function describe(call, userId) {
        const own = call.callerId === userId;
        const elapsed = seconds(call);
        const type = call.callType === 'VIDEO' ? 'video' : 'thoại';
        let label;
        if (elapsed !== null) label = `${call.status === 'FAILED' ? 'Kết nối bị gián đoạn' : 'Đã trò chuyện'} · ${duration(elapsed)}`;
        else label = ({
            MISSED: own ? 'Không có người trả lời' : 'Cuộc gọi nhỡ',
            CANCELLED: own ? 'Bạn đã hủy cuộc gọi' : 'Cuộc gọi nhỡ · Người gọi đã hủy',
            REJECTED: own ? 'Cuộc gọi bị từ chối' : 'Bạn đã từ chối cuộc gọi',
            FAILED: 'Không thể kết nối',
            ENDED: 'Đã kết thúc · Chưa kết nối'
        })[call.status] || 'Đang kết nối';
        return {title: `Cuộc gọi ${type} ${own ? 'đi' : 'đến'}`, label, elapsed,
            missed: !own && elapsed === null && ['MISSED', 'CANCELLED'].includes(call.status)};
    }
    window.CallDetails = {terminal, seconds, duration, describe};
})();
