import { useState, useEffect } from 'react';
import { api, formatRp } from '../api';
import { Plus, Edit2, Trash2, X, Package, Save } from 'lucide-react';

export default function Modifiers() {
  const [groups, setGroups] = useState([]);
  const [products, setProducts] = useState([]);
  const [filterProd, setFilterProd] = useState('all');
  const [ingredients, setIngredients] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', type: '', product_id: '', is_required: false, is_multiple: false });
  const [showOptModal, setShowOptModal] = useState(null);
  const [optForm, setOptForm] = useState({ name: '', price_adjustment: 0 });
  const [editingOpt, setEditingOpt] = useState(null);
  const [recipeModal, setRecipeModal] = useState(null);
  const [optRecipe, setOptRecipe] = useState([]);
  const [savingRecipe, setSavingRecipe] = useState(false);

  useEffect(() => { load(); }, []);
  async function load() {
    const [g, p, ing] = await Promise.all([
      api.get('/api/modifiers/groups'),
      api.get('/api/products').catch(() => []),
      api.get('/api/ingredients').catch(() => [])
    ]);
    setGroups(g);
    setProducts(Array.isArray(p) ? p : []);
    setIngredients(Array.isArray(ing) ? ing : []);
  }

  async function openOptRecipe(opt) {
    setRecipeModal(opt);
    try {
      const items = await api.get(`/api/modifiers/options/${opt.id}/recipe`);
      setOptRecipe(Array.isArray(items) ? items.map(r => ({ ingredient_id: r.ingredient_id, qty_delta: r.qty_delta })) : []);
    } catch {
      setOptRecipe([]);
    }
  }

  async function saveOptRecipe() {
    if (!recipeModal) return;
    setSavingRecipe(true);
    try {
      await api.put(`/api/modifiers/options/${recipeModal.id}/recipe`, {
        items: optRecipe
          .filter(r => r.ingredient_id && parseFloat(r.qty_delta) !== 0)
          .map(r => ({ ingredient_id: parseInt(r.ingredient_id), qty_delta: parseFloat(r.qty_delta) || 0 }))
      });
      setRecipeModal(null);
    } catch (err) {
      alert(err.message || 'Gagal menyimpan resep modifier.');
    } finally {
      setSavingRecipe(false);
    }
  }

  async function saveGroup(e) {
    e.preventDefault();
    const payload = { ...form, product_id: form.product_id ? parseInt(form.product_id) : null };
    if (editing) { await api.put(`/api/modifiers/groups/${editing.id}`, payload); }
    else { await api.post('/api/modifiers/groups', payload); }
    setShowModal(false); load();
  }

  async function deleteGroup(id) { if (confirm('Hapus modifier group?')) { await api.delete(`/api/modifiers/groups/${id}`); load(); } }

  async function saveOption(e) {
    e.preventDefault();
    const data = { ...optForm, price_adjustment: parseFloat(optForm.price_adjustment) || 0 };
    if (editingOpt) { await api.put(`/api/modifiers/options/${editingOpt.id}`, data); }
    else { await api.post('/api/modifiers/options', { ...data, group_id: showOptModal }); }
    setShowOptModal(null); setEditingOpt(null); load();
  }

  async function deleteOption(id) { if (confirm('Hapus option?')) { await api.delete(`/api/modifiers/options/${id}`); load(); } }

  const filteredGroups = groups.filter(g => {
    if (filterProd === 'all') return true;
    if (filterProd === 'global') return !g.product_id;
    return String(g.product_id) === filterProd;
  });

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Modifier</h1>
          <p className="text-muted" style={{ fontSize: '0.85rem', marginTop: 4 }}>
            Setiap menu memiliki grup opsinya sendiri-sendiri (atau pakai Template Global). Anda juga bisa menambahkannya langsung saat edit tiap menu di halaman <b>Menu</b>.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select className="form-select" value={filterProd} onChange={e => setFilterProd(e.target.value)} style={{ minWidth: 180 }}>
            <option value="all">Semua Menu &amp; Template</option>
            <option value="global">Template Global</option>
            {products.map(p => <option key={p.id} value={String(p.id)}>Menu: {p.name}</option>)}
          </select>
          <button className="btn btn-primary" onClick={() => { setForm({ name: '', type: '', product_id: filterProd !== 'all' && filterProd !== 'global' ? filterProd : '', is_required: false, is_multiple: false }); setEditing(null); setShowModal(true); }}><Plus size={16} /> Tambah Group</button>
        </div>
      </div>

      {filteredGroups.map(g => (
        <div key={g.id} className="card" style={{ marginBottom: 16 }}>
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span className="card-title">{g.name}</span>
              <span className={`badge ${g.product_name ? 'badge-info' : 'badge-gold'}`} style={{ fontSize: '0.7rem' }}>
                {g.product_name ? `Menu: ${g.product_name}` : 'Template Global'}
              </span>
              <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                {g.is_required ? 'Wajib' : 'Opsional'} • {g.is_multiple ? 'Pilih banyak' : 'Pilih satu'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => { setOptForm({ name: '', price_adjustment: 0 }); setEditingOpt(null); setShowOptModal(g.id); }}><Plus size={14} /> Option</button>
              <button className="btn btn-ghost btn-icon" onClick={() => { setForm({ name: g.name, type: g.type || '', product_id: g.product_id ? String(g.product_id) : '', is_required: !!g.is_required, is_multiple: !!g.is_multiple }); setEditing(g); setShowModal(true); }}><Edit2 size={14} /></button>
              <button className="btn btn-ghost btn-icon" onClick={() => deleteGroup(g.id)}><Trash2 size={14} /></button>
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {g.options?.map(opt => (
              <div key={opt.id} className="badge badge-gold" style={{ padding: '6px 12px', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', gap: 8, alignItems: 'center' }}>
                {opt.name} {opt.price_adjustment > 0 ? <span>+{formatRp(opt.price_adjustment)}</span> : opt.price_adjustment < 0 ? <span>{formatRp(opt.price_adjustment)}</span> : null}
                <button onClick={() => openOptRecipe(opt)} title="Atur pengaruh bahan/stok" style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}><Package size={12} /></button>
                <button onClick={() => { setOptForm({ name: opt.name, price_adjustment: opt.price_adjustment }); setEditingOpt(opt); setShowOptModal(g.id); }} title="Edit opsi" style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}><Edit2 size={12} /></button>
                <button onClick={() => deleteOption(opt.id)} title="Hapus opsi" style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: 0 }}><Trash2 size={12} /></button>
              </div>
            ))}
            {!g.options?.length && <span className="text-muted">Belum ada opsi.</span>}
          </div>
        </div>
      ))}

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><h3 className="modal-title">{editing ? 'Edit' : 'Tambah'} Modifier Group</h3><button className="modal-close" onClick={() => setShowModal(false)}><X size={20} /></button></div>
            <form onSubmit={saveGroup}>
              <div className="modal-body">
                <div className="form-group"><label className="form-label">Nama *</label><input className="form-input" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
                {!editing && (
                  <div className="form-group">
                    <label className="form-label">Khusus Menu</label>
                    <select className="form-select" value={form.product_id} onChange={e => setForm({ ...form, product_id: e.target.value })}>
                      <option value="">Template Global (bisa disalin ke menu mana saja)</option>
                      {products.map(p => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                    </select>
                  </div>
                )}
                <div className="form-group"><label className="form-label">Tipe</label><input className="form-input" placeholder="e.g. rasa, varian, topping, suhu, pedas" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} /></div>
                <div className="form-inline">
                  <label><input type="checkbox" checked={form.is_required} onChange={e => setForm({ ...form, is_required: e.target.checked })} /> Wajib pilih</label>
                  <label><input type="checkbox" checked={form.is_multiple} onChange={e => setForm({ ...form, is_multiple: e.target.checked })} /> Boleh pilih banyak</label>
                </div>
              </div>
              <div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Batal</button><button type="submit" className="btn btn-primary">Simpan</button></div>
            </form>
          </div>
        </div>
      )}

      {showOptModal && (
        <div className="modal-overlay" onClick={() => setShowOptModal(null)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-header"><h3 className="modal-title">{editingOpt ? 'Edit' : 'Tambah'} Option</h3><button className="modal-close" onClick={() => setShowOptModal(null)}><X size={20} /></button></div>
            <form onSubmit={saveOption}>
              <div className="modal-body">
                <div className="form-group"><label className="form-label">Nama *</label><input className="form-input" required value={optForm.name} onChange={e => setOptForm({ ...optForm, name: e.target.value })} /></div>
                <div className="form-group"><label className="form-label">Penyesuaian Harga (Rp)</label><input className="form-input" type="number" value={optForm.price_adjustment} onChange={e => setOptForm({ ...optForm, price_adjustment: e.target.value })} /></div>
              </div>
              <div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={() => setShowOptModal(null)}>Batal</button><button type="submit" className="btn btn-primary">Simpan</button></div>
            </form>
          </div>
        </div>
      )}

      {recipeModal && (
        <div className="modal-overlay" onClick={() => setRecipeModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Pengaruh Bahan: {recipeModal.name}</h3>
              <button className="modal-close" onClick={() => setRecipeModal(null)}><X size={20} /></button>
            </div>
            <div className="modal-body">
              <p className="text-muted" style={{ fontSize: '0.8rem', marginBottom: 12 }}>
                Opsional: atur penambahan (+) atau pengurangan (-) pemakaian bahan baku saat opsi ini dipilih (berpengaruh ke stok &amp; HPP).
              </p>
              <table className="table" style={{ marginBottom: 12 }}>
                <thead><tr><th>Bahan Baku</th><th>Selisih Qty (+/-)</th><th></th></tr></thead>
                <tbody>
                  {optRecipe.map((r, idx) => (
                    <tr key={idx}>
                      <td>
                        <select className="form-select" value={r.ingredient_id} onChange={e => setOptRecipe(prev => prev.map((row, i) => i === idx ? { ...row, ingredient_id: e.target.value } : row))}>
                          <option value="">Pilih bahan...</option>
                          {ingredients.map(ing => <option key={ing.id} value={ing.id}>{ing.name} ({ing.unit_code})</option>)}
                        </select>
                      </td>
                      <td>
                        <input
                          className="form-input"
                          type="number"
                          step="any"
                          placeholder="e.g. 1 atau -10"
                          value={r.qty_delta}
                          onChange={e => setOptRecipe(prev => prev.map((row, i) => i === idx ? { ...row, qty_delta: e.target.value } : row))}
                          style={{ width: 110 }}
                        />
                      </td>
                      <td>
                        <button className="btn btn-ghost btn-icon" onClick={() => setOptRecipe(prev => prev.filter((_, i) => i !== idx))}><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                  {optRecipe.length === 0 && (
                    <tr><td colSpan={3} className="text-center text-muted" style={{ padding: 16 }}>Tidak ada perubahan bahan baku.</td></tr>
                  )}
                </tbody>
              </table>
              <button className="btn btn-secondary btn-sm" onClick={() => setOptRecipe(prev => [...prev, { ingredient_id: '', qty_delta: 0 }])}>
                <Plus size={14} /> Tambah Bahan
              </button>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setRecipeModal(null)}>Batal</button>
              <button type="button" className="btn btn-primary" onClick={saveOptRecipe} disabled={savingRecipe}>
                <Save size={14} /> {savingRecipe ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
