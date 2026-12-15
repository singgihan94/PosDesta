import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useBluetooth } from '../../context/BluetoothContext';
import { Menu, LogOut, Bluetooth } from 'lucide-react';

export default function TopBar({ title, onMenuToggle }) {
  const { logout } = useAuth();
  const { btStatus, btDeviceName, connectBluetooth, disconnectBluetooth } = useBluetooth();
  const [clock, setClock] = useState('');

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setClock(now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  async function handleBluetoothClick() {
    if (btStatus === 'connected') {
      if (window.confirm(`Putuskan koneksi printer "${btDeviceName || 'Bluetooth'}"?`)) {
        await disconnectBluetooth();
      }
      return;
    }
    try {
      await connectBluetooth();
    } catch (err) {
      if (err.name !== 'NotFoundError' && !err.message?.includes('User cancelled')) {
        alert(`Gagal menghubungkan printer: ${err.message}`);
      }
    }
  }

  return (
    <header className="app-topbar">
      <div className="topbar-left">
        <button className="menu-toggle" onClick={onMenuToggle}>
          <Menu size={22} />
        </button>
        <h2 className="topbar-title">{title}</h2>
      </div>
      <div className="topbar-right">
        <button
          className="topbar-btn"
          onClick={handleBluetoothClick}
          disabled={btStatus === 'connecting'}
          title={btStatus === 'connected' ? `Terhubung ke ${btDeviceName}` : 'Hubungkan Printer Bluetooth'}
          style={btStatus === 'connected' ? { borderColor: 'var(--success)', color: 'var(--success)' } : undefined}
        >
          <Bluetooth size={14} />
          {btStatus === 'connected'
            ? (btDeviceName ? `BT: ${btDeviceName}` : 'BT Terhubung')
            : btStatus === 'connecting'
            ? 'Menghubungkan...'
            : 'Printer BT'}
        </button>
        <span className="topbar-clock">{clock}</span>
        <button className="topbar-btn" onClick={logout}>
          <LogOut size={14} />
          Logout
        </button>
      </div>
    </header>
  );
}
