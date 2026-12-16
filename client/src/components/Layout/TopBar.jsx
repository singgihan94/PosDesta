import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useBluetooth } from '../../context/BluetoothContext';
import BluetoothPrinterModal from '../BluetoothPrinterModal';
import { Menu, LogOut, Bluetooth } from 'lucide-react';

export default function TopBar({ title, onMenuToggle }) {
  const { logout, isStock } = useAuth();
  const { btStatus, btDeviceName } = useBluetooth();
  const [clock, setClock] = useState('');
  const [showBtModal, setShowBtModal] = useState(false);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setClock(now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <>
      <header className="app-topbar">
        <div className="topbar-left">
          <button className="menu-toggle" onClick={onMenuToggle}>
            <Menu size={22} />
          </button>
          <h2 className="topbar-title">{title}</h2>
        </div>
        <div className="topbar-right">
          {!isStock && (
            <button
              className="topbar-btn"
              onClick={() => setShowBtModal(true)}
              title={btStatus === 'connected' ? `Terhubung ke ${btDeviceName}` : 'Pilih & Hubungkan Printer Bluetooth'}
              style={btStatus === 'connected' ? { borderColor: 'var(--success)', color: 'var(--success)' } : undefined}
            >
              <Bluetooth size={14} />
              {btStatus === 'connected'
                ? (btDeviceName ? `BT: ${btDeviceName}` : 'BT Terhubung')
                : btStatus === 'connecting'
                ? 'Menghubungkan...'
                : 'Printer BT'}
            </button>
          )}
          <span className="topbar-clock">{clock}</span>
          <button className="topbar-btn" onClick={logout}>
            <LogOut size={14} />
            Logout
          </button>
        </div>
      </header>

      {showBtModal && <BluetoothPrinterModal onClose={() => setShowBtModal(false)} />}
    </>
  );
}
