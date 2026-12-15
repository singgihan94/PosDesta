import { useState, useEffect } from 'react';
import { api, formatRp, resolveAssetUrl } from '../api';
import { Plus, Edit2, Trash2, X, Search, SlidersHorizontal } from 'lucide-react';

export default function MenuManager() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [menuModGroups, setMenuModGroups] = useState([]);
  const [globalTemplates, setGlobalTemplates] = useState([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [selectedModGroups, setSelectedModGroups] = useState([]);
  const [showQuickMod, setShowQuickMod] = useState(false);
  const [editingModGroup, setEditingModGroup] = useState(null);
  const [quickMod, setQuickMod] = useState({ name: '', optionsText: '', is_required: false, is_multiple: false });
  const [creatingMod, setCreatingMod] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ name: '', category_id: '', selling_price: '', sku: '', description: '' });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);

  useEffect(() => { load(); }, []);

  async function load() {
    const [p, c, gt] = await Promise.all([
      api.get('/api/products'),
      api.get('/api/categories'),
      api.get('/api/modifiers/groups?scope=global').catch(() => [])
    ]);
    setProducts(p);
    setCategories(c);
    setGlobalTemplates(Array.isArray(gt) ? gt : []);
  }

  function openNew() {
    setForm({ name: '', category_id: categories[0]?.id || '', selling_price: '', sku: '', description: '' });
    setMenuModGroups([]);
    setSelectedModGroups([]);
    setShowTemplates(false);
    setShowQuickMod(false);
    setEditingModGroup(null);
    setQuickMod({ name: '', optionsText: '', is_required: false, is_multiple: false });
    setEditing(null);
    setFile(null);
    setPreview(null);
    setShowModal(true);
  }

  async function openEdit(p) {
    setForm({ name: p.name, category_id: p.category_id, selling_price: p.selling_price, sku: p.sku || '', description: p.description || '' });
    setEditing(p);
    setFile(null);
    setPreview(p.image_url ? resolveAssetUrl(p.image_url) : null);
    setMenuModGroups([]);
    setSelectedModGroups([]);
    setShowTemplates(false);
    setShowQuickMod(false);
    setEditingModGroup(null);
    setQuickMod({ name: '', optionsText: '', is_required: false, is_multiple: false });
    setShowModal(true);
    try {
      const [prodGroups, links] = await Promise.all([
        api.get(`/api/modifiers/groups?product_id=${p.id}`),
        api.get(`/api/modifiers/product/${p.id}`)
      ]);
      setMenuModGroups(Array.isArray(prodGroups) ? prodGroups : []);
      setSelectedModGroups(links.map(l => l.group_id));
    } catch (err) {
      console.error('Failed to load product modifiers:', err);
    }
  }

  function toggleModGroup(groupId) {
    setSelectedModGroups(prev =>
      prev.includes(groupId) ? prev.filter(id => id !== groupId) : [...prev, groupId]
    );
  }

  function startEditModGroup(g) {
    setEditingModGroup(g);
    setQuickMod({
      name: g.name,
      optionsText: (g.options || []).map(o => o.price_adjustment ? `${o.name}:${o.price_adjustment}` : o.name).join(', '),
      is_required: !!g.is_required,
      is_multiple: !!g.is_multiple
    });
    setShowQuickMod(true);
  }

  async function handleDeleteModGroup(g) {
    if (!window.confirm(`Hapus grup opsi "${g.name}" dari menu ini?`)) return;
    if (g.id < 0) {
      // Unsaved group on a new product
      setMenuModGroups(prev => prev.filter(item => item.id !== g.id));
      setSelectedModGroups(prev => prev.filter(id => id !== g.id));
      if (editingModGroup?.id === g.id) {
        setEditingModGroup(null);
        setShowQuickMod(false);
      }
      return;
    }

    try {
      if (editing && g.product_id !== editing.id) {
        // Shared global template linked to this menu: just unlink from this menu!
        const remaining = selectedModGroups.filter(id => id !== g.id);
        await api.put(`/api/modifiers/product/${editing.id}`, {
          groups: remaining.map((gid, idx) => ({ group_id: gid, sort_order: idx }))
        });
        setMenuModGroups(prev => prev.filter(item => item.id !== g.id));
        setSelectedModGroups(remaining);
      } else {
        await api.delete(`/api/modifiers/groups/${g.id}`);
        setMenuModGroups(prev => prev.filter(item => item.id !== g.id));
        setSelectedModGroups(prev => prev.filter(id => id !== g.id));
      }
      if (editingModGroup?.id === g.id) {
        setEditingModGroup(null);
        setShowQuickMod(false);
      }
      load();
    } catch (err) {
      alert(err.message || 'Gagal menghapus grup opsi.');
    }
  }

  async function handleCloneTemplate(tpl) {
    setCreatingMod(true);
    try {
      const opts = (tpl.options || []).map(o => ({ name: o.name, price_adjustment: o.price_adjustment || 0 }));
      if (!editing) {
        const tempId = -Date.now();
        const cloned = { id: tempId, name: tpl.name, type: tpl.type || 'custom', is_required: !!tpl.is_required, is_multiple: !!tpl.is_multiple, options: opts };
        setMenuModGroups(prev => [...prev, cloned]);
        setSelectedModGroups(prev => [...prev, tempId]);
      } else {
        const createdGroup = await api.post('/api/modifiers/groups', {
          name: tpl.name,
          type: tpl.type || 'custom',
          is_required: !!tpl.is_required,
          is_multiple: !!tpl.is_multiple,
          product_id: editing.id
        });
        for (const opt of opts) {
          await api.post('/api/modifiers/options', {
            group_id: createdGroup.id,
            name: opt.name,
            price_adjustment: opt.price_adjustment
          });
        }
        const prodGroups = await api.get(`/api/modifiers/groups?product_id=${editing.id}`);
        setMenuModGroups(Array.isArray(prodGroups) ? prodGroups : []);
        setSelectedModGroups(prev => [...prev, createdGroup.id]);
      }
      setShowTemplates(false);
    } catch (err) {
      alert(err.message || 'Gagal menyalin template.');
    } finally {
      setCreatingMod(false);
    }
  }

  async function handleCreateQuickMod() {
    const groupName = quickMod.name.trim();
    const rawOpts = quickMod.optionsText.split(',').map(s => s.trim()).filter(Boolean);
    if (!groupName) return alert('Nama grup opsi wajib diisi.');
    if (!rawOpts.length) return alert('Isi minimal 1 pilihan opsi (pisahkan dengan koma).');

    const parsedOpts = rawOpts.map(raw => {
      const parts = raw.split(':');
      return {
        name: parts[0].trim(),
        price_adjustment: parts.length > 1 ? (parseFloat(parts[1]) || 0) : 0
      };
    }).filter(o => o.name);

    // If creating a new menu (no product.id yet), keep locally until menu is saved
    if (!editing) {
      if (editingModGroup) {
        setMenuModGroups(prev => prev.map(g => g.id === editingModGroup.id ? {
          ...g,
          name: groupName,
          is_required: quickMod.is_required,
          is_multiple: quickMod.is_multiple,
          options: parsedOpts
        } : g));
      } else {
        const tempId = -Date.now();
        setMenuModGroups(prev => [...prev, {
          id: tempId,
          name: groupName,
          type: 'custom',
          is_required: quickMod.is_required,
          is_multiple: quickMod.is_multiple,
          options: parsedOpts
        }]);
        setSelectedModGroups(prev => [...prev, tempId]);
      }
      setQuickMod({ name: '', optionsText: '', is_required: false, is_multiple: false });
      setEditingModGroup(null);
      setShowQuickMod(false);
      return;
    }

    setCreatingMod(true);
    try {
      if (editingModGroup) {
        await api.put(`/api/modifiers/groups/${editingModGroup.id}`, {
          name: groupName,
          type: editingModGroup.type || 'custom',
          is_required: quickMod.is_required,
          is_multiple: quickMod.is_multiple,
          is_active: 1
        });

        const existingOpts = editingModGroup.options || [];
        const targetNames = new Set(parsedOpts.map(o => o.name.toLowerCase()));

        for (const oldOpt of existingOpts) {
          if (!targetNames.has(oldOpt.name.toLowerCase())) {
            await api.delete(`/api/modifiers/options/${oldOpt.id}`);
          }
        }
        for (const opt of parsedOpts) {
          const match = existingOpts.find(o => o.name.toLowerCase() === opt.name.toLowerCase());
          if (match) {
            await api.put(`/api/modifiers/options/${match.id}`, {
              name: opt.name,
              price_adjustment: opt.price_adjustment,
              is_active: 1
            });
          } else {
            await api.post('/api/modifiers/options', {
              group_id: editingModGroup.id,
              name: opt.name,
              price_adjustment: opt.price_adjustment
            });
          }
        }
      } else {
        const createdGroup = await api.post('/api/modifiers/groups', {
          name: groupName,
          type: 'custom',
          is_required: quickMod.is_required,
          is_multiple: quickMod.is_multiple,
          product_id: editing.id
        });

        for (const opt of parsedOpts) {
          await api.post('/api/modifiers/options', {
            group_id: createdGroup.id,
            name: opt.name,
            price_adjustment: opt.price_adjustment
          });
        }
        setSelectedModGroups(prev => [...prev, createdGroup.id]);
      }

      const freshGroups = await api.get(`/api/modifiers/groups?product_id=${editing.id}`);
      setMenuModGroups(Array.isArray(freshGroups) ? freshGroups : []);
      setQuickMod({ name: '', optionsText: '', is_required: false, is_multiple: false });
      setEditingModGroup(null);
      setShowQuickMod(false);
    } catch (err) {
      alert(err.message || 'Gagal menyimpan grup opsi.');
    } finally {
      setCreatingMod(false);
    }
  }

  function handleFileChange(e) {
    const f = e.target.files[0];
    if (f) {
      setFile(f);
      setPreview(URL.createObjectURL(f));
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    try {
      const formData = new FormData();
      formData.append('name', form.name);
      formData.append('category_id', form.category_id);
      formData.append('selling_price', parseFloat(form.selling_price) || 0);
      formData.append('sku', form.sku);
      formData.append('description', form.description);
      if (file) formData.append('image', file);

      let productId;
      let finalSelectedIds = [...selectedModGroups];

      if (editing) {
        await api.put(`/api/products/${editing.id}`, formData);
        productId = editing.id;
      } else {
        const created = await api.post('/api/products', formData);
        productId = created.id;

        // Persist any temporary per-menu modifier groups created before saving the new menu
        const tempGroups = menuModGroups.filter(g => g.id < 0);
        const idMap = new Map();
        for (const tg of tempGroups) {
          const cg = await api.post('/api/modifiers/groups', {
            name: tg.name,
            type: tg.type || 'custom',
            is_required: tg.is_required,
            is_multiple: tg.is_multiple,
            product_id: productId
          });
          for (const opt of (tg.options || [])) {
            await api.post('/api/modifiers/options', {
              group_id: cg.id,
              name: opt.name,
              price_adjustment: opt.price_adjustment || 0
            });
          }
          idMap.set(tg.id, cg.id);
        }
        finalSelectedIds = finalSelectedIds.map(id => idMap.get(id) || id).filter(id => id > 0);
      }

      if (productId) {
        await api.put(`/api/modifiers/product/${productId}`, {
          groups: finalSelectedIds.map((gid, idx) => ({ group_id: gid, sort_order: idx }))
        });
      }

      setShowModal(false);
      load();
    } catch (err) {
      alert(err.message || 'Gagal menyimpan menu.');
    }
  }

  async function handleDelete(id) {
    if (!confirm('Hapus menu ini?')) return;
    await api.delete(`/api/products/${id}`); load();
  }

  async function toggleActive(p) {
    await api.put(`/api/products/${p.id}`, { ...p, is_active: p.is_active ? 0 : 1 }); load();
  }

  const filtered = products.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="animate-in">
      <div className="page-header">
        <h1 className="page-title">Menu</h1>
        <button className="btn btn-primary" onClick={openNew}><Plus size={16} /> Tambah Menu</button>
      </div>

      <div className="search-bar">
        <Search className="search-icon" size={18} />
        <input placeholder="Cari menu..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div className="table-container">
        <table className="table">
          <thead><tr>
            <th>Photo</th><th>SKU</th><th>Nama</th><th>Kategori</th><th>Harga Jual</th><th>Status</th><th>Aksi</th>
          </tr></thead>
          <tbody>
            {filtered.map(p => (
              <tr key={p.id}>
                <td>
                  {p.image_url ? (
                    <img src={resolveAssetUrl(p.image_url)} alt={p.name} style={{ width: 40, height: 40, borderRadius: 'var(--radius-sm)', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: 40, height: 40, borderRadius: 'var(--radius-sm)', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.6rem', color: 'var(--text-muted)' }}>No Pic</div>
                  )}
                </td>
                <td className="text-muted">{p.sku || '-'}</td>
                <td>
                  <div style={{ fontWeight: 600 }}>{p.name}</div>
                  {p.modifier_group_names && (
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      Opsi: {p.modifier_group_names}
                    </div>
                  )}
                </td>
                <td><span className="badge badge-gold">{p.category_name}</span></td>
                <td className="text-gold font-mono">{formatRp(p.selling_price)}</td>
                <td>
                  <button className={`badge ${p.is_active ? 'badge-success' : 'badge-danger'}`} onClick={() => toggleActive(p)} style={{ cursor: 'pointer', border: 'none' }}>
                    {p.is_active ? 'Aktif' : 'Nonaktif'}
                  </button>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-ghost btn-icon" onClick={() => openEdit(p)}><Edit2 size={14} /></button>
                    <button className="btn btn-ghost btn-icon" onClick={() => handleDelete(p.id)}><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editing ? 'Edit Menu' : 'Tambah Menu'}</h3>
              <button className="modal-close" onClick={() => setShowModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSave}>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Nama Menu *</label>
                    <input className="form-input" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">SKU</label>
                    <input className="form-input" value={form.sku} onChange={e => setForm({ ...form, sku: e.target.value })} />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Kategori *</label>
                    <select className="form-select" required value={form.category_id} onChange={e => setForm({ ...form, category_id: e.target.value })}>
                      <option value="">Pilih...</option>
                      {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Harga Jual (Rp) *</label>
                    <input className="form-input" type="number" required value={form.selling_price} onChange={e => setForm({ ...form, selling_price: e.target.value })} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Deskripsi</label>
                  <textarea className="form-textarea" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Photo Menu</label>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    {preview && <img src={preview} style={{ width: 64, height: 64, borderRadius: 'var(--radius-md)', objectFit: 'cover' }} alt="Preview" />}
                    <input type="file" accept="image/*" onChange={handleFileChange} />
                  </div>
                </div>

                <div className="form-group" style={{ marginTop: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0 }}>
                      <SlidersHorizontal size={14} /> Opsi Custom Khusus Menu Ini
                    </label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {globalTemplates.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setShowTemplates(v => !v)}
                        >
                          {showTemplates ? 'Tutup Template' : 'Salin Template'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          if (showQuickMod) {
                            setShowQuickMod(false);
                            setEditingModGroup(null);
                            setQuickMod({ name: '', optionsText: '', is_required: false, is_multiple: false });
                          } else {
                            setEditingModGroup(null);
                            setQuickMod({ name: '', optionsText: '', is_required: false, is_multiple: false });
                            setShowQuickMod(true);
                          }
                        }}
                      >
                        <Plus size={12} /> {showQuickMod ? 'Tutup' : 'Tambah Opsi'}
                      </button>
                    </div>
                  </div>

                  {showTemplates && globalTemplates.length > 0 && (
                    <div style={{ background: 'var(--bg-secondary)', padding: 10, borderRadius: 'var(--radius-sm)', border: '1px dashed var(--border-color)', marginBottom: 10 }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                        Klik untuk menyalin sebagai opsi khusus menu ini:
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {globalTemplates.map(tpl => (
                          <button
                            key={tpl.id}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={creatingMod}
                            onClick={() => handleCloneTemplate(tpl)}
                          >
                            + {tpl.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {showQuickMod && (
                    <div style={{ background: 'var(--bg-secondary)', padding: 12, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', marginBottom: 10 }}>
                      <div className="form-group" style={{ marginBottom: 8 }}>
                        <label className="form-label">Nama Grup Opsi *</label>
                        <input
                          className="form-input"
                          placeholder="Contoh: Varian Rasa Cuimie, Kuah, Topping, Suhu"
                          value={quickMod.name}
                          onChange={e => setQuickMod(prev => ({ ...prev, name: e.target.value }))}
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 8 }}>
                        <label className="form-label">Daftar Pilihan (pisah dengan koma) *</label>
                        <input
                          className="form-input"
                          placeholder="Contoh: Original, Yamin, Mala atau Telur:+4000, Pangsit:+3000"
                          value={quickMod.optionsText}
                          onChange={e => setQuickMod(prev => ({ ...prev, optionsText: e.target.value }))}
                        />
                        <small className="text-muted">Tambahkan <code>:harga</code> jika ada biaya ekstra (misal <code>Bakso Urat:+5000</code>).</small>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ display: 'flex', gap: 12, fontSize: '0.8rem' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                            <input type="checkbox" checked={quickMod.is_required} onChange={e => setQuickMod(prev => ({ ...prev, is_required: e.target.checked }))} /> Wajib pilih
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                            <input type="checkbox" checked={quickMod.is_multiple} onChange={e => setQuickMod(prev => ({ ...prev, is_multiple: e.target.checked }))} /> Pilih banyak
                          </label>
                        </div>
                        <button type="button" className="btn btn-primary btn-sm" onClick={handleCreateQuickMod} disabled={creatingMod}>
                          {creatingMod ? 'Menyimpan...' : (editingModGroup ? 'Simpan Perubahan' : 'Simpan Grup Opsi')}
                        </button>
                      </div>
                    </div>
                  )}

                  {menuModGroups.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--bg-secondary)', padding: 12, borderRadius: 'var(--radius-sm)', maxHeight: 170, overflowY: 'auto' }}>
                      {menuModGroups.map(g => {
                        const checked = selectedModGroups.includes(g.id);
                        return (
                          <div key={g.id} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: '0.85rem', flex: 1 }}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleModGroup(g.id)}
                                style={{ marginTop: 3, accentColor: 'var(--accent-gold)' }}
                              />
                              <div>
                                <span style={{ fontWeight: 600 }}>{g.name}</span>
                                {g.options?.length > 0 && (
                                  <span className="text-muted" style={{ marginLeft: 6, fontSize: '0.75rem' }}>
                                    ({g.options.map(o => o.price_adjustment ? `${o.name}: ${o.price_adjustment > 0 ? '+' : ''}${formatRp(o.price_adjustment)}` : o.name).join(', ')})
                                  </span>
                                )}
                              </div>
                            </label>
                            <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-icon"
                                title="Edit grup opsi"
                                onClick={() => startEditModGroup(g)}
                                style={{ padding: 4 }}
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-icon"
                                title="Hapus grup opsi dari menu ini"
                                onClick={() => handleDeleteModGroup(g)}
                                style={{ padding: 4, color: 'var(--danger)' }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-muted" style={{ fontSize: '0.8rem' }}>Menu ini belum memiliki opsi custom. Klik "+ Tambah Opsi" jika ingin menambahkan.</p>
                  )}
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
