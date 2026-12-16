import { useState, useEffect } from 'react';
import { api } from '../api';
import { Plus, Edit2, X, ShieldCheck, Trash2 } from 'lucide-react';

const availablePermissions = [
  { id: 'manage_menu', label: 'Kelola Menu' },
  { id: 'manage_stock', label: 'Kelola Stok & Supplier' },
  { id: 'manage_recipes', label: 'Kelola Resep & HPP' },
  { id: 'manage_purchases', label: 'Kelola Pembelian' },
  { id: 'view_reports', label: 'Lihat Laporan' },
  { id: 'manage_users', label: 'Kelola Pengguna' },
  { id: 'manage_settings', label: 'Kelola Pengaturan Toko' },
];

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'cashier', is_active: 1, permissions: [] });

  useEffect(() => { load(); }, []);
  async function load() { setUsers(await api.get('/api/users')); }

  async function handleSave(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const data = {
        ...form,
        name: form.name.trim(),
        email: form.email.trim()
      };
      if (!data.password && editing) delete data.password;
      if (data.role === 'admin') {
        data.permissions = [];
      } else if (data.role === 'stock') {
        data.permissions = (data.permissions || []).filter(p => p !== 'manage_stock' && p !== 'manage_purchases');
      } else if (data.role === 'cashier') {
        data.permissions = (data.permissions || []).filter(p => p !== 'manage_stock');
      }
      if (editing) { 
        await api.put(`/api/users/${editing.id}`, data); 
        alert('User berhasil diperbarui!');
      }
      else { 
        await api.post('/api/users', data); 
        alert('User berhasil ditambahkan!');
      }
      setShowModal(false); 
      load();
    } catch (err) {
      alert(err.message || 'Gagal menyimpan data.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(u) {
    try {
      await api.put(`/api/users/${u.id}`, { ...u, is_active: u.is_active ? 0 : 1 });
      load();
    } catch (err) {
      alert(err.message || 'Gagal mengubah status pengguna.');
    }
  }

  async function handleDelete(u) {
    if (!window.confirm(`Hapus pengguna ${u.name}?`)) return;
    try {
      await api.delete(`/api/users/${u.id}`);
      alert('Pengguna berhasil dihapus.');
      load();
    } catch (err) {
      alert(err.message || 'Gagal menghapus pengguna.');
    }
  }

  function handlePermissionToggle(permId) {
    setForm(prev => {
      const perms = prev.permissions.includes(permId)
        ? prev.permissions.filter(p => p !== permId)
        : [...prev.permissions, permId];
      return { ...prev, permissions: perms };
    });
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <h1 className="page-title">Manajemen Pengguna</h1>
        <button className="btn btn-primary" onClick={() => { setForm({ name: '', email: '', password: '', role: 'cashier', is_active: 1, permissions: [] }); setEditing(null); setShowModal(true); }}><Plus size={16} /> Tambah</button>
      </div>
      <div className="table-container">
        <table className="table">
          <thead><tr><th>Nama</th><th>Email</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id}>
                <td style={{ fontWeight: 600 }}>{u.name}</td>
                <td>{u.email}</td>
                <td>
                  <span className={`badge ${u.role === 'admin' ? 'badge-gold' : u.role === 'stock' ? 'badge-success' : 'badge-info'}`}>
                    {u.role === 'admin' ? 'Owner' : u.role === 'stock' ? 'Petugas Stok' : 'Kasir'}
                  </span>
                  {u.role === 'stock' && (
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      Stok, Supplier &amp; Pembelian
                    </div>
                  )}
                  {u.role === 'cashier' && (
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      Kasir POS, Rekap Shift &amp; Stok
                    </div>
                  )}
                  {u.role !== 'admin' && u.permissions?.length > 0 && (
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 4 }}>
                       {u.permissions.length} akses tambahan
                    </div>
                  )}
                </td>
                <td>
                  <button className={`badge ${u.is_active ? 'badge-success' : 'badge-danger'}`} onClick={() => toggleActive(u)} style={{ cursor: 'pointer', border: 'none' }}>
                    {u.is_active ? 'Aktif' : 'Nonaktif'}
                  </button>
                </td>
                <td>
                  <button className="btn btn-ghost btn-icon" onClick={() => { setForm({ name: u.name, email: u.email, password: '', role: u.role, is_active: u.is_active, permissions: u.permissions || [] }); setEditing(u); setShowModal(true); }}><Edit2 size={14} /></button>
                  <button className="btn btn-ghost btn-icon" style={{ color: 'var(--danger-color)' }} onClick={() => handleDelete(u)}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 600 }}>
            <div className="modal-header"><h3 className="modal-title">{editing ? 'Edit' : 'Tambah'} Pengguna</h3><button className="modal-close" onClick={() => setShowModal(false)}><X size={20} /></button></div>
            <form onSubmit={handleSave} autoComplete="off">
              <div className="modal-body overflow-auto" style={{ maxHeight: '70vh' }}>
                <div className="form-row">
                  <div className="form-group"><label className="form-label">Nama *</label><input className="form-input" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
                  <div className="form-group"><label className="form-label">Email *</label><input className="form-input" type="email" required autoComplete="off" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div>
                </div>
                <div className="form-row">
                  <div className="form-group"><label className="form-label">{editing ? 'Password Baru (kosongkan jika tidak diubah)' : 'Password *'}</label><input className="form-input" type="password" autoComplete="new-password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required={!editing} /></div>
                  <div className="form-group"><label className="form-label">Role *</label>
                    <select className="form-select" value={form.role} onChange={e => {
                      const nextRole = e.target.value;
                      setForm(prev => ({
                        ...prev,
                        role: nextRole,
                        permissions: nextRole === 'admin'
                          ? []
                          : nextRole === 'stock'
                          ? prev.permissions.filter(p => p !== 'manage_stock' && p !== 'manage_purchases')
                          : nextRole === 'cashier'
                          ? prev.permissions.filter(p => p !== 'manage_stock')
                          : prev.permissions
                      }));
                    }}>
                      <option value="admin">Owner / Admin</option>
                      <option value="cashier">Kasir</option>
                      <option value="stock">Petugas Stok</option>
                    </select>
                  </div>
                </div>

                {form.role === 'stock' && (
                  <div style={{ marginTop: 12, padding: 12, background: 'var(--success-bg)', border: '1px solid rgba(74, 222, 128, 0.25)', borderRadius: 10, fontSize: '0.82rem' }}>
                    <b>Petugas Stok</b> otomatis memiliki akses untuk mengisi &amp; menyesuaikan stok bahan baku, mengelola supplier, serta mencatat pembelian bahan masuk (tanpa akses kasir POS &amp; laporan omzet).
                  </div>
                )}

                {form.role === 'cashier' && (
                  <div style={{ marginTop: 12, padding: 12, background: 'var(--info-bg, rgba(20, 184, 166, 0.1))', border: '1px solid rgba(20, 184, 166, 0.25)', borderRadius: 10, fontSize: '0.82rem' }}>
                    <b>Kasir</b> otomatis memiliki akses <b>POS Kasir</b>, <b>Transaksi</b>, <b>Rekap Shift</b>, serta <b>Kelola Stok &amp; Supplier</b>.
                  </div>
                )}

                {form.role !== 'admin' && (
                  <div style={{ marginTop: 24 }}>
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                      <ShieldCheck size={18} style={{ color: 'var(--accent-gold)' }} /> Hak Akses Tambahan (Opsional)
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: 'var(--bg-secondary)', padding: 16, borderRadius: 12 }}>
                      {availablePermissions
                        .filter(perm => !(form.role === 'stock' && (perm.id === 'manage_stock' || perm.id === 'manage_purchases')))
                        .filter(perm => !(form.role === 'cashier' && perm.id === 'manage_stock'))
                        .map(perm => (
                        <label key={perm.id} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.9rem' }}>
                          <input 
                            type="checkbox" 
                            checked={form.permissions.includes(perm.id)} 
                            onChange={() => handlePermissionToggle(perm.id)} 
                            style={{ width: 16, height: 16, accentColor: 'var(--accent-gold)' }}
                          />
                          {perm.label}
                        </label>
                      ))}
                    </div>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 8 }}>
                      💡 Centang fitur tambahan yang boleh diakses oleh pengguna ini.
                    </p>
                  </div>
                )}
              </div>
              <div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Batal</button><button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan'}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
