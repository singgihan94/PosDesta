import { useState, useEffect } from 'react';
import { api, formatRp, formatDateTime } from '../api';
import { Printer, Eye, Clock, CheckCircle } from 'lucide-react';
import ShiftRecapModal from '../components/ShiftRecapModal';

export default function ShiftRecap() {
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedShiftId, setSelectedShiftId] = useState(null);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    try {
      const data = await api.get('/api/shifts/my-history');
      setShifts(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Rekap Penjualan Shift</h1>
          <p className="text-muted" style={{ fontSize: '0.85rem', marginTop: 4 }}>
            Rangkuman penjualan dari buka sampai tutup kasir untuk membantu rekap manual. Bisa dilihat dan dicetak kapan saja setelah tutup kasir.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex-center" style={{ height: 240 }}><div className="text-gold">Memuat riwayat shift...</div></div>
      ) : (
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Shift</th>
                <th>Waktu Buka</th>
                <th>Waktu Tutup</th>
                <th>Status</th>
                <th>Transaksi</th>
                <th>Total Penjualan</th>
                <th>Selisih Kas</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {shifts.map(s => {
                const selisih = s.status === 'closed' ? ((s.ending_cash ?? 0) - (s.expected_ending_cash ?? 0)) : null;
                return (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 600 }}>#{s.id}</td>
                    <td style={{ fontSize: '0.85rem' }}>{formatDateTime(s.start_time)}</td>
                    <td style={{ fontSize: '0.85rem' }}>{s.end_time ? formatDateTime(s.end_time) : '-'}</td>
                    <td>
                      {s.status === 'open' ? (
                        <span className="badge badge-success"><Clock size={11} style={{ marginRight: 4, verticalAlign: 'middle' }} />Aktif</span>
                      ) : (
                        <span className="badge badge-info"><CheckCircle size={11} style={{ marginRight: 4, verticalAlign: 'middle' }} />Selesai</span>
                      )}
                    </td>
                    <td className="font-mono">{s.total_transactions ?? '-'}</td>
                    <td className="font-mono text-gold">{s.status === 'closed' ? formatRp(s.total_sales || 0) : '-'}</td>
                    <td className="font-mono" style={{ fontWeight: 700, color: selisih === 0 ? 'var(--success)' : 'var(--danger)' }}>
                      {selisih !== null ? formatRp(selisih) : '-'}
                    </td>
                    <td>
                      <button className="btn btn-primary btn-sm" onClick={() => setSelectedShiftId(s.id)}>
                        <Printer size={14} /> Lihat &amp; Cetak Rekap
                      </button>
                    </td>
                  </tr>
                );
              })}
              {shifts.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center text-muted" style={{ padding: 48 }}>
                    Belum ada riwayat shift kasir.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {selectedShiftId && (
        <ShiftRecapModal shiftId={selectedShiftId} onClose={() => setSelectedShiftId(null)} />
      )}
    </div>
  );
}
