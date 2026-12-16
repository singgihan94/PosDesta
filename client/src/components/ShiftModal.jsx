import { useState } from 'react';
import { X, CheckCircle, AlertCircle, Printer, Bluetooth } from 'lucide-react';
import { api, formatRp } from '../api';
import { useShift } from '../context/ShiftContext';
import { useBluetooth } from '../context/BluetoothContext';
import { useTheme } from '../context/ThemeContext';
import { ShiftRecapContent, ShiftPrintSection } from './ShiftRecapModal';
import { buildShiftEscPosCommands } from '../utils/shiftPrint';
import BluetoothPrinterModal from './BluetoothPrinterModal';

export default function ShiftModal({ mode, onClose, onComplete }) {
  const { currentShift, checkCurrentShift } = useShift();
  const { btStatus, sendToPrinter } = useBluetooth();
  const { theme } = useTheme();
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [showBtModal, setShowBtModal] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);
  const [recap, setRecap] = useState(null);

  const isClose = mode === 'close';

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    
    try {
      const val = parseInt(amount);
      if (isNaN(val) || val < 0) {
        throw new Error('Masukkan nominal yang valid.');
      }

      if (isClose) {
        const res = await api.post('/api/shifts/end', { ending_cash: val, notes });
        setSummary(res.summary);
        setRecap(res.recap || null);
        await checkCurrentShift();
      } else {
        await api.post('/api/shifts/start', { starting_cash: val });
        await checkCurrentShift();
        if (onComplete) onComplete();
        onClose();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handlePrintRecap(forceBrowser = false) {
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

  // Quick cash buttons for input
  const quickCash = [0, 50000, 100000, 200000, 500000];

  return (
    <>
      <div className="modal-overlay" onClick={summary ? undefined : onClose}>
        <div className={`modal ${summary ? '' : 'modal-sm'}`} onClick={e => e.stopPropagation()} style={summary ? { maxWidth: 520 } : undefined}>
          <div className="modal-header">
            <h3 className="modal-title">
              {summary ? <><CheckCircle size={20} style={{ color: 'var(--success)', verticalAlign: 'middle', marginRight: 8 }}/>Shift Ditutup &amp; Rekap Kasir</> : 
              isClose ? 'Tutup Kasir' : 'Buka Kasir'}
            </h3>
            {!summary && <button className="modal-close" onClick={onClose}><X size={20} /></button>}
          </div>
          
          {summary ? (
            <>
              <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                <p className="text-muted" style={{ marginBottom: 12, fontSize: '0.85rem' }}>
                  Sesi kasir telah berakhir. Berikut rangkuman penjualan dari buka sampai tutup kasir (dapat dicetak ulang kapan saja di menu <b>Rekap Shift</b>):
                </p>
                {recap ? (
                  <ShiftRecapContent recap={recap} />
                ) : (
                  <div style={{ background: 'var(--bg-secondary)', padding: 16, borderRadius: 8 }}>
                    <div className="flex-between" style={{ marginBottom: 8 }}>
                      <span className="text-muted">Total Diharapkan di Laci:</span>
                      <span className="font-mono" style={{ fontWeight: 600 }}>{formatRp(summary.expected_ending_cash)}</span>
                    </div>
                    <div className="flex-between" style={{ marginBottom: 8 }}>
                      <span className="text-muted">Total Aktual yang Dihitung:</span>
                      <span className="font-mono" style={{ fontWeight: 600 }}>{formatRp(summary.ending_cash)}</span>
                    </div>
                    <div className="flex-between">
                      <span>Selisih Kas</span>
                      <span className="font-mono" style={{ fontWeight: 800, color: summary.selisih === 0 ? 'var(--success)' : 'var(--danger)' }}>
                        {formatRp(summary.selisih)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-footer" style={{ flexWrap: 'wrap', gap: 8 }}>
                {recap && btStatus !== 'connected' && (
                  <button className="btn btn-secondary" onClick={() => setShowBtModal(true)}>
                    <Bluetooth size={16} /> Hubungkan BT
                  </button>
                )}
                {recap && (
                  <button className="btn btn-secondary" onClick={() => handlePrintRecap(false)} disabled={printing}>
                    <Printer size={16} /> {printing ? 'Mencetak...' : (btStatus === 'connected' ? 'Cetak Thermal BT' : 'Cetak Rekap')}
                  </button>
                )}
                {recap && btStatus === 'connected' && (
                  <button className="btn btn-ghost btn-sm" onClick={() => handlePrintRecap(true)}>
                    Print Browser / PDF
                  </button>
                )}
                <button className="btn btn-primary" onClick={() => { if (onComplete) onComplete(); onClose(); }}>Tutup</button>
              </div>
            </>
          ) : (
          <form onSubmit={handleSubmit}>
            <div className="modal-body">
              {error && <div className="login-error"><AlertCircle size={16} style={{ display: 'inline', marginRight: 4 }} />{error}</div>}
              
              {isClose && currentShift && (
                <div style={{ background: 'var(--bg-secondary)', padding: 12, borderRadius: 8, marginBottom: 16, fontSize: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className="text-muted">Shift Dibuka:</span>
                    <span>{new Date(currentShift.start_time).toLocaleString('id-ID')}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="text-muted">Modal Awal:</span>
                    <span>{formatRp(currentShift.starting_cash)}</span>
                  </div>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">{isClose ? 'Total Uang Kas di Laci Saat Ini' : 'Uang Modal Awal Laci'}</label>
                <input 
                  type="number" 
                  className="form-input" 
                  placeholder="0" 
                  value={amount} 
                  onChange={e => setAmount(e.target.value)} 
                  autoFocus 
                  style={{ fontSize: '1.5rem', fontWeight: 700, textAlign: 'right', padding: '16px' }} 
                  required
                />
              </div>
              
              <div style={{ display: 'flex', gap: 6, marginBottom: 16, overflowX: 'auto', paddingBottom: 4 }}>
                {quickCash.map(v => (
                  <button key={v} type="button" className="btn btn-secondary btn-sm" style={{ flexShrink: 0 }} onClick={() => setAmount(String(v))}>{formatRp(v)}</button>
                ))}
              </div>

              {isClose && (
                <div className="form-group">
                  <label className="form-label">Catatan Penutupan (opsional)</label>
                  <input className="form-input" placeholder="Alasan selisih kas..." value={notes} onChange={e => setNotes(e.target.value)} />
                </div>
              )}

              {!isClose && (
                <p className="text-muted" style={{ fontSize: '0.75rem' }}>
                  Modal awal ini akan menjadi dasar perhitungan selisih kas saat Anda tutup kasir nanti.
                </p>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>Batal</button>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Menyimpan...' : (isClose ? 'Tutup Kasir' : 'Buka Kasir')}
              </button>
            </div>
          </form>
        )}
        </div>
      </div>

      <ShiftPrintSection recap={recap} storeName={theme?.storeName || 'Bakso Destadion'} />
      {showBtModal && <BluetoothPrinterModal onClose={() => setShowBtModal(false)} />}
    </>
  );
}
