import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, Bluetooth } from 'lucide-react';
import { api, formatRp, formatDateTime } from '../api';
import { useBluetooth } from '../context/BluetoothContext';
import { useTheme } from '../context/ThemeContext';
import { buildShiftEscPosCommands } from '../utils/shiftPrint';
import BluetoothPrinterModal from './BluetoothPrinterModal';

export function ShiftRecapContent({ recap }) {
  if (!recap) return null;

  return (
    <div>
      <div style={{ background: 'var(--bg-secondary)', padding: 12, borderRadius: 8, marginBottom: 12, fontSize: '0.82rem' }}>
        <div className="flex-between" style={{ marginBottom: 4 }}>
          <span className="text-muted">Shift / Kasir</span>
          <span style={{ fontWeight: 600 }}>#{recap.shift?.id} • {recap.cashier_name}</span>
        </div>
        <div className="flex-between" style={{ marginBottom: 4 }}>
          <span className="text-muted">Waktu Buka</span>
          <span>{formatDateTime(recap.start_time)}</span>
        </div>
        <div className="flex-between">
          <span className="text-muted">Waktu Tutup</span>
          <span>{recap.end_time ? formatDateTime(recap.end_time) : 'Masih Aktif'}</span>
        </div>
      </div>

      {/* Ringkasan Kas */}
      <div style={{ background: 'var(--bg-secondary)', padding: 12, borderRadius: 8, marginBottom: 12, fontSize: '0.85rem' }}>
        <div style={{ fontWeight: 700, marginBottom: 8, fontSize: '0.8rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
          Rekap Kas Laci
        </div>
        <div className="flex-between" style={{ marginBottom: 4 }}>
          <span className="text-muted">Modal Awal</span>
          <span className="font-mono">{formatRp(recap.starting_cash)}</span>
        </div>
        <div className="flex-between" style={{ marginBottom: 4 }}>
          <span className="text-muted">Penjualan Tunai (Cash)</span>
          <span className="font-mono">{formatRp(recap.cash_sales)}</span>
        </div>
        <div className="flex-between" style={{ marginBottom: 4 }}>
          <span className="text-muted">Kas Seharusnya di Laci</span>
          <span className="font-mono" style={{ fontWeight: 600 }}>{formatRp(recap.expected_ending_cash)}</span>
        </div>
        {recap.ending_cash !== null && recap.ending_cash !== undefined && (
          <>
            <div className="flex-between" style={{ marginBottom: 4 }}>
              <span className="text-muted">Kas Aktual Dihitung</span>
              <span className="font-mono" style={{ fontWeight: 600 }}>{formatRp(recap.ending_cash)}</span>
            </div>
            <div className="flex-between" style={{ paddingTop: 6, borderTop: '1px solid var(--border-color)' }}>
              <span style={{ fontWeight: 700 }}>Selisih Kas</span>
              <span className="font-mono" style={{ fontWeight: 800, color: recap.selisih === 0 ? 'var(--success)' : 'var(--danger)' }}>
                {formatRp(recap.selisih)}
              </span>
            </div>
          </>
        )}
      </div>

      {/* Ringkasan Penjualan & Metode Bayar */}
      <div style={{ background: 'var(--bg-secondary)', padding: 12, borderRadius: 8, marginBottom: 12, fontSize: '0.85rem' }}>
        <div style={{ fontWeight: 700, marginBottom: 8, fontSize: '0.8rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
          Ringkasan Penjualan ({recap.total_transactions} Trx{recap.void_count > 0 ? ` • ${recap.void_count} Void` : ''})
        </div>
        {recap.payment_breakdown?.map((pm, idx) => (
          <div key={idx} className="flex-between" style={{ marginBottom: 4 }}>
            <span className="text-muted">{pm.method} ({pm.tx_count}x)</span>
            <span className="font-mono">{formatRp(pm.total)}</span>
          </div>
        ))}
        {recap.total_discount > 0 && (
          <div className="flex-between" style={{ marginBottom: 4 }}>
            <span className="text-muted">Total Diskon</span>
            <span className="font-mono text-danger">-{formatRp(recap.total_discount)}</span>
          </div>
        )}
        <div className="flex-between" style={{ paddingTop: 6, borderTop: '1px solid var(--border-color)' }}>
          <span style={{ fontWeight: 700 }}>Total Penjualan Bersih</span>
          <span className="font-mono text-gold" style={{ fontWeight: 800 }}>{formatRp(recap.total_sales)}</span>
        </div>
      </div>

      {/* Rincian Item Terjual */}
      <div style={{ background: 'var(--bg-secondary)', padding: 12, borderRadius: 8, fontSize: '0.82rem' }}>
        <div style={{ fontWeight: 700, marginBottom: 8, fontSize: '0.8rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
          Menu Terjual (Buka - Tutup)
        </div>
        {recap.items_sold?.length ? (
          <div style={{ maxHeight: 190, overflowY: 'auto' }}>
            {recap.items_sold.map((it, i) => (
              <div key={i} className="flex-between" style={{ padding: '4px 0', borderBottom: '1px solid var(--border-light)' }}>
                <span><b>{it.qty_sold}x</b> {it.product_name}</span>
                <span className="font-mono">{formatRp(it.total_amount)}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-muted">Tidak ada item terjual pada shift ini.</div>
        )}
      </div>

      {recap.notes && (
        <div style={{ marginTop: 10, fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
          Catatan: {recap.notes}
        </div>
      )}
    </div>
  );
}

export function ShiftPrintSection({ recap, storeName }) {
  if (!recap || typeof document === 'undefined') return null;
  return createPortal(
    <div id="shift-print-section" className="no-print-display">
      <div className="receipt-print">
        <div className="center">
          <h2 style={{ margin: '0 0 2px 0' }}>{storeName}</h2>
          <p style={{ margin: 0, fontWeight: 'bold', fontSize: '9pt' }}>REKAP SHIFT KASIR</p>
        </div>
        <div className="divider" />
        <div style={{ fontSize: '8pt' }}>
          <div>Shift : #{recap.shift?.id}</div>
          <div>Kasir : {recap.cashier_name}</div>
          <div>Buka  : {formatDateTime(recap.start_time)}</div>
          <div>Tutup : {recap.end_time ? formatDateTime(recap.end_time) : '-'}</div>
        </div>
        <div className="divider" />
        <div style={{ fontWeight: 'bold', fontSize: '8.5pt', marginBottom: 2 }}>REKAP KAS LACI</div>
        <div className="row"><span>Modal Awal</span><span>{formatRp(recap.starting_cash)}</span></div>
        <div className="row"><span>Penjualan Tunai</span><span>{formatRp(recap.cash_sales)}</span></div>
        <div className="row"><span>Kas Seharusnya</span><span>{formatRp(recap.expected_ending_cash)}</span></div>
        {recap.ending_cash !== null && recap.ending_cash !== undefined && (
          <>
            <div className="row"><span>Kas Aktual</span><span>{formatRp(recap.ending_cash)}</span></div>
            <div className="row total"><span>Selisih Kas</span><span>{formatRp(recap.selisih)}</span></div>
          </>
        )}
        <div className="divider" />
        <div style={{ fontWeight: 'bold', fontSize: '8.5pt', marginBottom: 2 }}>RINGKASAN PENJUALAN</div>
        <div className="row"><span>Trx Sukses / Void</span><span>{recap.total_transactions} / {recap.void_count}</span></div>
        {recap.payment_breakdown?.map((pm, idx) => (
          <div key={idx} className="row">
            <span>{pm.method} ({pm.tx_count}x)</span>
            <span>{formatRp(pm.total)}</span>
          </div>
        ))}
        {recap.total_discount > 0 && (
          <div className="row"><span>Diskon</span><span>-{formatRp(recap.total_discount)}</span></div>
        )}
        <div className="row total"><span>TOTAL BERSIH</span><span>{formatRp(recap.total_sales)}</span></div>
        <div className="divider" />
        <div style={{ fontWeight: 'bold', fontSize: '8.5pt', marginBottom: 2 }}>MENU TERJUAL</div>
        {recap.items_sold?.map((it, idx) => (
          <div key={idx} className="row">
            <span style={{ flex: 1 }}>{it.qty_sold}x {it.product_name}</span>
            <span>{formatRp(it.total_amount)}</span>
          </div>
        ))}
        {recap.notes && (
          <>
            <div className="divider" />
            <div style={{ fontSize: '8pt' }}>Catatan: {recap.notes}</div>
          </>
        )}
        <div className="footer">
          <div className="divider" />
          <p>Dicetak: {new Date().toLocaleString('id-ID')}</p>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function ShiftRecapModal({ shiftId, initialRecap, onClose }) {
  const [recap, setRecap] = useState(initialRecap || null);
  const [loading, setLoading] = useState(!initialRecap);
  const [printing, setPrinting] = useState(false);
  const [showBtModal, setShowBtModal] = useState(false);
  const { btStatus, sendToPrinter } = useBluetooth();
  const { theme } = useTheme();

  useEffect(() => {
    if (!initialRecap && shiftId) {
      setLoading(true);
      api.get(`/api/shifts/${shiftId}/summary`)
        .then(setRecap)
        .catch(err => alert(err.message || 'Gagal memuat rekap shift.'))
        .finally(() => setLoading(false));
    }
  }, [shiftId, initialRecap]);

  async function handlePrint(forceBrowser = false) {
    if (!recap) return;
    if (!forceBrowser && btStatus === 'connected') {
      setPrinting(true);
      try {
        const cmds = buildShiftEscPosCommands(recap, theme?.storeName || 'Bakso Destadion');
        await sendToPrinter(cmds);
        alert('Rekap shift berhasil dicetak ke printer Bluetooth.');
      } catch (err) {
        console.error('Bluetooth shift print failed:', err);
        window.print();
      } finally {
        setPrinting(false);
      }
      return;
    }
    window.print();
  }

  return (
    <>
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 540 }}>
          <div className="modal-header">
            <h3 className="modal-title">Rangkuman Penjualan Shift</h3>
            <button className="modal-close" onClick={onClose}><X size={20} /></button>
          </div>
          <div className="modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
            {loading ? (
              <div className="text-center text-muted" style={{ padding: 30 }}>Memuat rangkuman shift...</div>
            ) : (
              <ShiftRecapContent recap={recap} />
            )}
          </div>
          <div className="modal-footer" style={{ flexWrap: 'wrap', gap: 8 }}>
            {btStatus !== 'connected' && (
              <button className="btn btn-secondary" onClick={() => setShowBtModal(true)}>
                <Bluetooth size={16} /> Hubungkan BT
              </button>
            )}
            <button className="btn btn-secondary" onClick={() => handlePrint(false)} disabled={loading || printing || !recap}>
              <Printer size={16} /> {printing ? 'Mencetak...' : (btStatus === 'connected' ? 'Cetak Thermal BT' : 'Cetak Rekap')}
            </button>
            {btStatus === 'connected' && (
              <button className="btn btn-ghost btn-sm" onClick={() => handlePrint(true)} disabled={loading || !recap}>
                Print Browser / PDF
              </button>
            )}
            <button className="btn btn-primary" onClick={onClose}>Tutup</button>
          </div>
        </div>
      </div>

      <ShiftPrintSection recap={recap} storeName={theme?.storeName || 'Bakso Destadion'} />
      {showBtModal && <BluetoothPrinterModal onClose={() => setShowBtModal(false)} />}
    </>
  );
}
