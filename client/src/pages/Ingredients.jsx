import { useState, useEffect } from 'react';
import { api, formatRp, formatDateTime } from '../api';
import { Plus, Edit2, Trash2, X, Search, AlertTriangle, PackagePlus, History } from 'lucide-react';

export default function Ingredients() {
  const [items, setItems] = useState([]);
  const [units, setUnits] = useState([]);
  const [movements, setMovements] = useState([]);
  const [activeTab, setActiveTab] = useState('list');
  const [showModal, setShowModal] = useState(false);
  const [showStockModal, setShowStockModal] = useState(null);
  const [stockForm, setStockForm] = useState({ type: 'adjustment_in', qty: '', notes: '' });
  const [savingStock, setSavingStock] = useState(false);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ name: '', unit_id: '', current_stock: '', min_stock: '', last_cost: '' });

  useEffect(() => { load(); }, []);

  async function load() {
    const [i, u, m] = await Promise.all([
      api.get('/api/ingredients'),
      api.get('/api/units'),
      api.get('/api/reports/stock-movements?limit=100').catch(() => [])
    ]);
    setItems(i);
    setUnits(u);
    setMovements(Array.isArray(m) ? m : []);
  }

  function openNew() { setForm({ name: '', unit_id: units[0]?.id || '', current_stock: '0', min_stock: '0', last_cost: '0' }); setEditing(null); setShowModal(true); }
  function openEdit(i) { setForm({ name: i.name, unit_id: i.unit_id, current_stock: i.current_stock, min_stock: i.min_stock, last_cost: i.last_cost }); setEditing(i); setShowModal(true); }
  function openAdjustStock(i) {
    setStockForm({ type: 'adjustment_in', qty: '', notes: '' });
    setShowStockModal(i);
  }

  async function handleSave(e) {
    e.preventDefault();
    try {
      const unitId = parseInt(form.unit_id, 10);
      if (!unitId) return alert('Pilih satuan terlebih dahulu.');
      const lastCost = parseFloat(form.last_cost) || 0;
      const data = {
        ...form,
        name: form.name.trim(),
        unit_id: unitId,
        current_stock: parseFloat(form.current_stock) || 0,
        min_stock: parseFloat(form.min_stock) || 0,
        last_cost: lastCost,
        avg_cost: lastCost
      };
      if (editing) {
        await api.put(`/api/ingredients/${editing.id}`, data);
      } else {
        await api.post('/api/ingredients', data);
      }
      setShowModal(false);
      await load();
    } catch (err) {
      alert(err.message || 'Gagal menyimpan data bahan baku.');
    }
  }

  async function handleStockSubmit(e) {
    e.preventDefault();
    if (!showStockModal) return;
    const qtyVal = parseFloat(stockForm.qty);
    if (isNaN(qtyVal) || qtyVal < 0 || (stockForm.type !== 'opname' && qtyVal === 0)) {
      return alert('Masukkan jumlah stok yang valid.');
    }
    setSavingStock(true);
    try {
      await api.post('/api/reports/stock-adjustment', {
        ingredient_id: showStockModal.id,
        type: stockForm.type,
        qty: qtyVal,
        notes: stockForm.notes || undefined
      });
      setShowStockModal(null);
      await load();
    } catch (err) {
      alert(err.message || 'Gagal memperbarui stok.');
    } finally {
      setSavingStock(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('Hapus bahan ini?')) return;
    try { await api.delete(`/api/ingredients/${id}`); load(); } catch (err) { alert(err.message); }
  }

  const filtered = items.filter(i => i.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="animate-in">
      <div className="page-header">
        <h1 className="page-title">Bahan Baku &amp; Stok</h1>
        <button className="btn btn-primary" onClick={openNew}><Plus size={16} /> Tambah Bahan</button>
      </div>

      <div className="tabs" style={{ marginBottom: 16 }}>
        <button className={`tab ${activeTab === 'list' ? 'active' : ''}`} onClick={() => setActiveTab('list')}>
          Daftar Bahan ({items.length})
        </button>
        <button className={`tab ${activeTab === 'history' ? 'active' : ''}`} onClick={() => setActiveTab('history')}>
          <History size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />Riwayat Mutasi Stok
        </button>
      </div>

      {activeTab === 'list' ? (
        <>
          <div className="search-bar">
            <Search className="search-icon" size={18} />
            <input placeholder="Cari bahan..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>

          <div className="table-container">
            <table className="table">
              <thead><tr>
                <th>Nama</th><th>Satuan</th><th>Stok</th><th>Stok Min</th><th>Harga Terakhir</th><th>Harga Rata²</th><th>Status</th><th>Aksi</th>
              </tr></thead>
              <tbody>
                {filtered.map(i => {
                  const isLow = i.current_stock <= i.min_stock;
                  return (
                    <tr key={i.id}>
                      <td style={{ fontWeight: 600 }}>{i.name}</td>
                      <td>{i.unit_name} ({i.unit_code})</td>
                      <td className={`font-mono ${isLow ? 'text-danger' : ''}`} style={{ fontWeight: isLow ? 700 : 400 }}>
                        {isLow && <AlertTriangle size={14} style={{ marginRight: 4, verticalAlign: 'middle' }} />}
                        {i.current_stock}
                      </td>
                      <td className="font-mono text-muted">{i.min_stock}</td>
                      <td className="font-mono">{formatRp(i.last_cost)}</td>
                      <td className="font-mono">{formatRp(i.avg_cost)}</td>
                      <td><span className={`badge ${i.is_active ? 'badge-success' : 'badge-danger'}`}>{i.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-primary btn-sm" onClick={() => openAdjustStock(i)} title="Isi / Sesuaikan Stok">
                            <PackagePlus size={14} /> Isi Stok
                          </button>
                          <button className="btn btn-ghost btn-icon" onClick={() => openEdit(i)} title="Edit"><Edit2 size={14} /></button>
                          <button className="btn btn-ghost btn-icon" onClick={() => handleDelete(i.id)} title="Hapus"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="table-container">
          <table className="table">
            <thead><tr>
              <th>Waktu</th><th>Bahan</th><th>Tipe</th><th>Masuk</th><th>Keluar</th><th>Saldo Akhir</th><th>Oleh</th><th>Catatan</th>
            </tr></thead>
            <tbody>
              {movements.map(m => (
                <tr key={m.id}>
                  <td style={{ fontSize: '0.8rem' }}>{formatDateTime(m.created_at)}</td>
                  <td style={{ fontWeight: 600 }}>{m.ingredient_name}</td>
                  <td><span className="badge badge-info">{m.movement_type}</span></td>
                  <td className="font-mono text-success">{m.qty_in > 0 ? `+${m.qty_in} ${m.unit_code}` : '-'}</td>
                  <td className="font-mono text-danger">{m.qty_out > 0 ? `-${m.qty_out} ${m.unit_code}` : '-'}</td>
                  <td className="font-mono" style={{ fontWeight: 600 }}>{m.balance_after} {m.unit_code}</td>
                  <td>{m.user_name || '-'}</td>
                  <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{m.notes || '-'}</td>
                </tr>
              ))}
              {movements.length === 0 && (
                <tr><td colSpan={8} className="text-center text-muted" style={{ padding: 40 }}>Belum ada riwayat mutasi stok.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showStockModal && (
        <div className="modal-overlay" onClick={() => setShowStockModal(null)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Isi / Sesuaikan Stok</h3>
              <button className="modal-close" onClick={() => setShowStockModal(null)}><X size={20} /></button>
            </div>
            <form onSubmit={handleStockSubmit}>
              <div className="modal-body">
                <div style={{ background: 'var(--bg-secondary)', padding: 12, borderRadius: 8, marginBottom: 14 }}>
                  <div style={{ fontWeight: 700 }}>{showStockModal.name}</div>
                  <div className="text-muted" style={{ fontSize: '0.82rem' }}>
                    Stok saat ini: <span className="text-gold font-mono" style={{ fontWeight: 700 }}>{showStockModal.current_stock} {showStockModal.unit_code}</span>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Jenis Pencatatan</label>
                  <select className="form-select" value={stockForm.type} onChange={e => setStockForm({ ...stockForm, type: e.target.value })}>
                    <option value="adjustment_in">Tambah Stok Masuk (+)</option>
                    <option value="opname">Stock Opname (Set Stok Fisik)</option>
                    <option value="adjustment_out">Kurangi Stok (-)</option>
                    <option value="waste">Bahan Rusak / Terbuang (-)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">
                    {stockForm.type === 'opname'
                      ? `Jumlah Stok Fisik Baru (${showStockModal.unit_code}) *`
                      : `Jumlah (${showStockModal.unit_code}) *`}
                  </label>
                  <input
                    className="form-input"
                    type="number"
                    step="any"
                    min="0"
                    required
                    autoFocus
                    value={stockForm.qty}
                    onChange={e => setStockForm({ ...stockForm, qty: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Catatan (opsional)</label>
                  <input
                    className="form-input"
                    placeholder="Contoh: Restock harian, opname sore..."
                    value={stockForm.notes}
                    onChange={e => setStockForm({ ...stockForm, notes: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowStockModal(null)}>Batal</button>
                <button type="submit" className="btn btn-primary" disabled={savingStock}>
                  {savingStock ? 'Menyimpan...' : 'Simpan Stok'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editing ? 'Edit Bahan Baku' : 'Tambah Bahan Baku'}</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSave}>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Nama Bahan *</label>
                    <input className="form-input" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Satuan *</label>
                    <select className="form-select" required value={form.unit_id} onChange={e => setForm({ ...form, unit_id: e.target.value })}>
                      <option value="">Pilih...</option>
                      {units.map(u => <option key={u.id} value={u.id}>{u.name} ({u.code})</option>)}
                    </select>
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">{editing ? 'Stok Saat Ini' : 'Stok Awal'}</label>
                    <input className="form-input" type="number" step="any" disabled={!!editing} value={form.current_stock} onChange={e => setForm({ ...form, current_stock: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Stok Minimum</label>
                    <input className="form-input" type="number" step="any" value={form.min_stock} onChange={e => setForm({ ...form, min_stock: e.target.value })} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Harga Beli (Rp)</label>
                  <input className="form-input" type="number" disabled={!!editing} value={form.last_cost} onChange={e => setForm({ ...form, last_cost: e.target.value })} />
                  {editing && <small className="text-muted">Gunakan tombol "Isi Stok" untuk menambah stok, atau Pembelian untuk update harga beli.</small>}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Batal</button>
                <button type="submit" className="btn btn-primary">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
