function fRp(num) {
  return (num || 0).toLocaleString('id-ID');
}

function padRow(left, right, width = 32) {
  const r = String(right);
  let l = String(left);
  if (l.length + r.length + 1 > width) {
    l = l.slice(0, Math.max(1, width - r.length - 1));
  }
  const spaces = Math.max(1, width - l.length - r.length);
  return `${l}${' '.repeat(spaces)}${r}\n`;
}

export function buildShiftEscPosCommands(recap, storeName = 'Bakso Destadion') {
  const encoder = new TextEncoder();
  const ESC = 0x1B;
  const GS = 0x1D;
  const fmtDt = (dt) => (dt ? new Date(dt).toLocaleString('id-ID') : '-');

  const cmds = [
    new Uint8Array([ESC, 0x40]),
    new Uint8Array([ESC, 0x61, 0x01]),
    new Uint8Array([ESC, 0x45, 0x01]),
    new Uint8Array([GS, 0x21, 0x11]),
    encoder.encode(`${storeName}\n`),
    new Uint8Array([GS, 0x21, 0x00]),
    encoder.encode('REKAP SHIFT KASIR\n'),
    new Uint8Array([ESC, 0x45, 0x00]),
    encoder.encode('--------------------------------\n'),
    new Uint8Array([ESC, 0x61, 0x00]),
    encoder.encode(`Shift  : #${recap.shift?.id || '-'}\n`),
    encoder.encode(`Kasir  : ${recap.cashier_name || '-'}\n`),
    encoder.encode(`Buka   : ${fmtDt(recap.start_time)}\n`),
    encoder.encode(`Tutup  : ${fmtDt(recap.end_time)}\n`),
    encoder.encode('--------------------------------\n'),
    new Uint8Array([ESC, 0x45, 0x01]),
    encoder.encode('REKAP KAS LACI\n'),
    new Uint8Array([ESC, 0x45, 0x00]),
    encoder.encode(padRow('Modal Awal', fRp(recap.starting_cash))),
    encoder.encode(padRow('Penjualan Tunai', fRp(recap.cash_sales))),
    encoder.encode(padRow('Kas Seharusnya', fRp(recap.expected_ending_cash))),
    encoder.encode(padRow('Kas Aktual', fRp(recap.ending_cash ?? 0))),
    encoder.encode(padRow('Selisih Kas', fRp(recap.selisih ?? 0))),
    encoder.encode('--------------------------------\n'),
    new Uint8Array([ESC, 0x45, 0x01]),
    encoder.encode('RINGKASAN PENJUALAN\n'),
    new Uint8Array([ESC, 0x45, 0x00]),
    encoder.encode(padRow('Trx Sukses', String(recap.total_transactions || 0))),
    encoder.encode(padRow('Trx Void', String(recap.void_count || 0))),
    encoder.encode(padRow('Omzet Kotor', fRp(recap.gross_sales))),
    encoder.encode(padRow('Diskon', fRp(recap.total_discount))),
    new Uint8Array([ESC, 0x45, 0x01]),
    encoder.encode(padRow('TOTAL BERSIH', fRp(recap.total_sales))),
    new Uint8Array([ESC, 0x45, 0x00]),
    encoder.encode('--------------------------------\n'),
    new Uint8Array([ESC, 0x45, 0x01]),
    encoder.encode('PER METODE BAYAR\n'),
    new Uint8Array([ESC, 0x45, 0x00]),
  ];

  for (const pm of (recap.payment_breakdown || [])) {
    cmds.push(encoder.encode(padRow(`${pm.method} (${pm.tx_count}x)`, fRp(pm.total))));
  }

  cmds.push(encoder.encode('--------------------------------\n'));
  cmds.push(new Uint8Array([ESC, 0x45, 0x01]));
  cmds.push(encoder.encode('MENU TERJUAL\n'));
  cmds.push(new Uint8Array([ESC, 0x45, 0x00]));

  for (const item of (recap.items_sold || [])) {
    cmds.push(encoder.encode(padRow(`${item.qty_sold}x ${item.product_name}`, fRp(item.total_amount))));
  }

  if (recap.notes) {
    cmds.push(encoder.encode('--------------------------------\n'));
    cmds.push(encoder.encode(`Catatan: ${recap.notes}\n`));
  }

  cmds.push(encoder.encode('--------------------------------\n'));
  cmds.push(new Uint8Array([ESC, 0x61, 0x01]));
  cmds.push(encoder.encode(`Dicetak: ${new Date().toLocaleString('id-ID')}\n\n\n\n`));
  cmds.push(new Uint8Array([GS, 0x56, 0x00]));
  return cmds;
}
