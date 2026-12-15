import { createContext, useContext, useState } from 'react';

const BluetoothContext = createContext(null);

const PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '00001101-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000fff0-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000af30-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
];

const PRINTER_CHARS = [
  '00002af1-0000-1000-8000-00805f9b34fb',
  'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
  '49535343-8841-43f4-a8d4-ecbe34729bb3',
  '0000ff02-0000-1000-8000-00805f9b34fb',
  '0000ffe1-0000-1000-8000-00805f9b34fb',
  '0000fff2-0000-1000-8000-00805f9b34fb',
  '0000ae01-0000-1000-8000-00805f9b34fb',
];

async function findWritableCharacteristic(server) {
  for (const sUuid of PRINTER_SERVICES) {
    try {
      const service = await server.getPrimaryService(sUuid);
      for (const cUuid of PRINTER_CHARS) {
        try {
          const ch = await service.getCharacteristic(cUuid);
          if (ch.properties.write || ch.properties.writeWithoutResponse) {
            return ch;
          }
        } catch { /* try next */ }
      }
      const chars = await service.getCharacteristics();
      for (const c of chars) {
        if (c.properties.write || c.properties.writeWithoutResponse) {
          return c;
        }
      }
    } catch { /* try next service */ }
  }

  try {
    const allServices = await server.getPrimaryServices();
    for (const service of allServices) {
      const chars = await service.getCharacteristics();
      for (const c of chars) {
        if (c.properties.write || c.properties.writeWithoutResponse) {
          return c;
        }
      }
    }
  } catch { /* ignore */ }

  return null;
}

export function BluetoothProvider({ children }) {
  const [btDevice, setBtDevice] = useState(null);
  const [btServer, setBtServer] = useState(null);
  const [btCharacteristic, setBtCharacteristic] = useState(null);
  const [btStatus, setBtStatus] = useState('disconnected'); // disconnected, connecting, connected
  const [btDeviceName, setBtDeviceName] = useState('');

  async function connectBluetooth(options = {}) {
    if (!navigator.bluetooth) {
      throw new Error('Browser ini tidak mendukung Web Bluetooth. Gunakan Google Chrome atau Microsoft Edge via HTTPS.');
    }

    const { filterPrintersOnly = false } = options;

    setBtStatus('connecting');
    try {
      const requestOpts = filterPrintersOnly
        ? {
            filters: [
              { services: ['000018f0-0000-1000-8000-00805f9b34fb'] },
              { services: ['e7810a71-73ae-499d-8c15-faa9aef0c3f2'] },
              { services: ['49535343-fe7d-4ae5-8fa9-9fafd205e455'] },
              { services: ['0000ff00-0000-1000-8000-00805f9b34fb'] },
            ],
            optionalServices: PRINTER_SERVICES,
          }
        : {
            acceptAllDevices: true,
            optionalServices: PRINTER_SERVICES,
          };

      const device = await navigator.bluetooth.requestDevice(requestOpts);

      setBtDevice(device);
      setBtDeviceName(device.name || 'Printer Thermal');

      device.addEventListener('gattserverdisconnected', () => {
        setBtStatus('disconnected');
        setBtCharacteristic(null);
        setBtServer(null);
      });

      const server = await device.gatt.connect();
      setBtServer(server);

      const characteristic = await findWritableCharacteristic(server);
      if (!characteristic) {
        if (device.gatt.connected) device.gatt.disconnect();
        throw new Error('Perangkat terhubung, tetapi tidak ditemukan layanan cetak (BLE Write). Pastikan Anda memilih printer thermal BLE yang sesuai.');
      }

      setBtCharacteristic(characteristic);
      setBtStatus('connected');
      return device.name || 'Printer Thermal';
    } catch (err) {
      setBtStatus('disconnected');
      throw err;
    }
  }

  async function disconnectBluetooth() {
    if (btDevice?.gatt?.connected) {
      btDevice.gatt.disconnect();
    }
    setBtStatus('disconnected');
    setBtDevice(null);
    setBtServer(null);
    setBtCharacteristic(null);
    setBtDeviceName('');
  }

  async function sendToPrinter(cmds) {
    let activeChar = btCharacteristic;
    if (btDevice && !btDevice.gatt?.connected) {
      const server = await btDevice.gatt.connect();
      setBtServer(server);
      activeChar = await findWritableCharacteristic(server);
      if (activeChar) {
        setBtCharacteristic(activeChar);
        setBtStatus('connected');
      }
    }
    if (!activeChar) throw new Error('Printer belum terhubung! Silakan hubungkan printer Bluetooth terlebih dahulu.');

    for (const cmd of cmds) {
      for (let i = 0; i < cmd.length; i += 20) {
        const chunk = cmd.slice(i, i + 20);
        if (activeChar.properties.writeWithoutResponse) {
          await activeChar.writeValueWithoutResponse(chunk);
        } else {
          await activeChar.writeValueWithResponse(chunk);
        }
        await new Promise(r => setTimeout(r, 30));
      }
    }
  }

  return (
    <BluetoothContext.Provider value={{
      btDevice, btStatus, btDeviceName,
      connectBluetooth, disconnectBluetooth, sendToPrinter
    }}>
      {children}
    </BluetoothContext.Provider>
  );
}

export function useBluetooth() {
  const ctx = useContext(BluetoothContext);
  if (!ctx) throw new Error('useBluetooth must be inside BluetoothProvider');
  return ctx;
}
