import { useState } from 'react';
import { Bluetooth, Printer, Wifi, X, AlertCircle, CheckCircle, RefreshCw } from 'lucide-react';
import { useBluetooth } from '../context/BluetoothContext';
import { useTheme } from '../context/ThemeContext';

export default function BluetoothPrinterModal({ onClose }) {
  const { btStatus, btDeviceName, connectBluetooth, disconnectBluetooth, sendToPrinter } = useBluetooth();
  const { theme } = useTheme();
  const [message, setMessage] = useState(null);
  const [testing, setTesting] = useState(false);

  const supportsWebBluetooth = typeof navigator !== 'undefined' && !!navigator.bluetooth;

  async function handleConnect(filterPrintersOnly = false) {
    setMessage(null);
    try {
      const name = await connectBluetooth({ filterPrintersOnly });
      setMessage({ type: 'success', text: `Berhasil terhubung ke printer "${name}".` });
    } catch (err) {
      if (err.name === 'NotFoundError' || err.message?.toLowerCase().includes('cancelled')) {
        setMessage({
          type: 'error',
          text: 'Pemilihan printer dibatalkan atau printer tidak terdeteksi. Pastikan printer menyala, Bluetooth HP/laptop aktif, dan berada di dekat perangkat.'
        });
      } else {
        setMessage({ type: 'error', text: err.message || 'Gagal menghubungkan printer Bluetooth.' });
      }
    }
  }

  async function handleDisconnect() {
    setMessage(null);
    await disconnectBluetooth();
    setMessage({ type: 'success', text: 'Koneksi printer diputuskan.' });
  }

  async function handleTestPrint() {
    setMessage(null);
    setTesting(true);
    try {
      const encoder = new TextEncoder();
      const storeName = theme?.storeName || 'Bakso Destadion';
      const ESC = 0x1B;
      const GS = 0x1D;

      const cmds = [
        new Uint8Array([ESC, 0x40]),
        new Uint8Array([ESC, 0x61, 0x01]),
        new Uint8Array([ESC, 0x45, 0x01]),
        new Uint8Array([GS, 0x21, 0x11]),
        encoder.encode(`${storeName}\n`),
        new Uint8Array([GS, 0x21, 0x00]),
        new Uint8Array([ESC, 0x45, 0x00]),
        encoder.encode('================================\n'),
        encoder.encode('Test Print Printer Kasir OK!\n'),
        encoder.encode(`${new Date().toLocaleString('id-ID')}\n`),
        encoder.encode('================================\n\n\n\n'),
        new Uint8Array([GS, 0x56, 0x00]),
      ];

      await sendToPrinter(cmds);
      setMessage({ type: 'success', text: 'Test print berhasil dikirim ke printer!' });
    } catch (err) {
      setMessage({ type: 'error', text: `Gagal test print: ${err.message}` });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Printer size={18} /> Printer Bluetooth Kasir
          </h3>
          <button className="modal-close" onClick={onClose}><X size={20} /></button>
        </div>

        <div className="modal-body">
          <div style={{
            padding: 18,
            borderRadius: 12,
            background: btStatus === 'connected'
              ? 'var(--success-bg)'
              : btStatus === 'connecting'
                ? 'var(--warning-bg)'
                : 'var(--bg-secondary)',
            textAlign: 'center',
            marginBottom: 16,
            border: `1px solid ${btStatus === 'connected' ? 'rgba(74,222,128,0.25)' : 'var(--border-color)'}`
          }}>
            <div style={{ marginBottom: 6 }}>
              {btStatus === 'connected' ? (
                <Wifi size={30} style={{ color: 'var(--success)' }} />
              ) : btStatus === 'connecting' ? (
                <Bluetooth size={30} style={{ color: 'var(--warning)' }} />
              ) : (
                <Bluetooth size={30} style={{ color: 'var(--text-muted)' }} />
              )}
            </div>
            <div style={{ fontWeight: 700, marginBottom: 2 }}>
              {btStatus === 'connected'
                ? `Terhubung: ${btDeviceName}`
                : btStatus === 'connecting'
                  ? 'Membuka pilihan printer...'
                  : 'Printer Belum Terhubung'}
            </div>
            <div className="text-muted" style={{ fontSize: '0.8rem' }}>
              {btStatus === 'connected'
                ? 'Siap mencetak struk langsung dari kasir'
                : 'Pilih printer thermal 58mm yang akan dihubungkan'}
            </div>
          </div>

          {!supportsWebBluetooth && (
            <div className="login-error" style={{ marginBottom: 12 }}>
              <AlertCircle size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Browser ini tidak mendukung Web Bluetooth. Gunakan <b>Google Chrome</b> atau <b>Microsoft Edge</b> (tidak mendukung Safari iOS / browser bawaan WA).
            </div>
          )}

          {message && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                marginBottom: 12,
                fontSize: '0.82rem',
                background: message.type === 'success' ? 'var(--success-bg)' : 'var(--danger-bg)',
                color: message.type === 'success' ? 'var(--success)' : 'var(--danger)',
                border: `1px solid ${message.type === 'success' ? 'rgba(74,222,128,0.25)' : 'rgba(248,113,113,0.25)'}`,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8
              }}
            >
              {message.type === 'success' ? <CheckCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} /> : <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />}
              <span>{message.text}</span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {btStatus === 'connected' ? (
              <>
                <button className="btn btn-primary" onClick={handleTestPrint} disabled={testing}>
                  <Printer size={16} /> {testing ? 'Mencetak...' : 'Test Print Struk'}
                </button>
                <button className="btn btn-secondary" onClick={() => handleConnect(false)} disabled={btStatus === 'connecting'}>
                  <RefreshCw size={16} /> Ganti Printer Lain
                </button>
                <button className="btn btn-secondary" onClick={handleDisconnect} style={{ color: 'var(--danger)' }}>
                  <Bluetooth size={16} /> Putuskan Koneksi
                </button>
              </>
            ) : (
              <>
                <button
                  className="btn btn-primary"
                  onClick={() => handleConnect(false)}
                  disabled={!supportsWebBluetooth || btStatus === 'connecting'}
                >
                  <Bluetooth size={16} /> {btStatus === 'connecting' ? 'Memindai...' : 'Pilih Printer Kasir (Semua BT)'}
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleConnect(true)}
                  disabled={!supportsWebBluetooth || btStatus === 'connecting'}
                >
                  Filter Khusus Printer Thermal
                </button>
              </>
            )}
          </div>

          <div style={{ marginTop: 14, padding: 12, borderRadius: 8, background: 'var(--bg-secondary)', fontSize: '0.76rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
            <b>Tips koneksi kasir:</b>
            <ul style={{ paddingLeft: 18, marginTop: 4 }}>
              <li>Gunakan <b>Chrome / Edge</b> via <b>HTTPS</b>, lalu nyalakan Bluetooth (dan izin Lokasi di Android).</li>
              <li>Klik <b>Pilih Printer Kasir</b> lalu pilih nama printer Anda di jendela popup browser.</li>
              <li>Jika printer Anda tipe Bluetooth Classic lama (tidak mendukung BLE), tetap bisa cetak lewat tombol <b>Cetak Struk</b> (via aplikasi print Android / Print Service).</li>
            </ul>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose} style={{ width: '100%' }}>Tutup</button>
        </div>
      </div>
    </div>
  );
}
