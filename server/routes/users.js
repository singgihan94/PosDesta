const express = require('express');
const bcrypt = require('bcryptjs');
const dbModule = require('../db');
const db = dbModule.getDb();
const { authenticate, requirePermission } = require('../middleware/auth');

const router = express.Router();

const ROLE_HIDDEN_DEFAULT_PERMS = {
  stock: ['manage_stock', 'manage_purchases'],
  cashier: ['manage_stock']
};

function normalizeUserPermissions(role, permissions) {
  if (role === 'admin') return [];
  const unique = Array.from(new Set(Array.isArray(permissions) ? permissions : []));
  const defaults = ROLE_HIDDEN_DEFAULT_PERMS[role] || [];
  return defaults.length ? unique.filter(p => !defaults.includes(p)) : unique;
}

// GET /api/users
router.get('/', authenticate, requirePermission('manage_users'), async (req, res) => {
  try {
    const users = await db.prepare('SELECT id, name, email, role, is_active, created_at, permissions FROM users ORDER BY id').all();
    res.json(users.map(u => {
      let parsed = [];
      try { parsed = JSON.parse(u.permissions || '[]'); } catch {}
      return {
        ...u,
        permissions: Array.isArray(parsed) ? parsed : []
      };
    }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/users
router.post('/', authenticate, requirePermission('manage_users'), async (req, res) => {
  try {
    const { name, email, password, role, permissions } = req.body;
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanName || !cleanEmail || !password || !role) {
      return res.status(400).json({ error: 'Semua field wajib diisi.' });
    }
    if (!['admin', 'cashier', 'stock'].includes(role)) {
      return res.status(400).json({ error: 'Role tidak valid.' });
    }
    if (req.user.role !== 'admin' && role === 'admin') {
      return res.status(403).json({ error: 'Hanya Owner yang dapat membuat akun Owner/Admin.' });
    }
    const hash = bcrypt.hashSync(password, 10);
    const normalizedPerms = normalizeUserPermissions(role, permissions);
    const permsStr = JSON.stringify(normalizedPerms);

    const insertUser = () =>
      db.prepare('INSERT INTO users (name, email, password_hash, role, permissions) VALUES (?, ?, ?, ?, ?)')
        .run(cleanName, cleanEmail, hash, role, permsStr);

    let result;
    try {
      result = await insertUser();
    } catch (insertErr) {
      // Self-heal legacy CHECK(role IN ('admin','cashier')) DB constraint on first attempt if needed
      if (insertErr.message?.includes('CHECK constraint failed')) {
        await dbModule.ensureUsersStockRole();
        result = await insertUser();
      } else {
        throw insertErr;
      }
    }

    res.status(201).json({ id: result.lastInsertRowid, name: cleanName, email: cleanEmail, role, permissions: normalizedPerms });
  } catch (err) {
    if (err.message?.includes('UNIQUE')) {
      return res.status(400).json({ error: 'Email sudah terdaftar.' });
    }
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/users/:id
router.put('/:id', authenticate, requirePermission('manage_users'), async (req, res) => {
  try {
    const { name, email, role, is_active, password, permissions } = req.body;
    const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
    if (!user) return res.status(404).json({ error: 'User tidak ditemukan.' });

    if (req.user.role !== 'admin' && (user.role === 'admin' || role === 'admin')) {
      return res.status(403).json({ error: 'Hanya Owner yang dapat mengubah akun Owner/Admin.' });
    }

    if (role && !['admin', 'cashier', 'stock'].includes(role)) {
      return res.status(400).json({ error: 'Role tidak valid.' });
    }
    const nextRole = role || user.role;
    const nextActive = is_active ?? user.is_active;

    if (user.id === req.user.id && !nextActive) {
      return res.status(400).json({ error: 'Tidak dapat menonaktifkan akun Anda sendiri.' });
    }
    if (user.role === 'admin' && (nextRole !== 'admin' || !nextActive)) {
      const activeAdmins = (await db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin' AND is_active = 1").get()).count;
      if (activeAdmins <= 1) {
        return res.status(400).json({ error: 'Tidak dapat menonaktifkan atau menurunkan satu-satunya akun Owner aktif.' });
      }
    }

    const cleanName = name !== undefined ? String(name).trim() : user.name;
    if (!cleanName) {
      return res.status(400).json({ error: 'Nama pengguna tidak boleh kosong.' });
    }
    const cleanEmail = email ? String(email).trim().toLowerCase() : user.email;
    let existingPerms = [];
    try { existingPerms = JSON.parse(user.permissions || '[]'); } catch {}
    const effectivePerms = permissions !== undefined ? permissions : existingPerms;
    const permsStr = JSON.stringify(normalizeUserPermissions(nextRole, effectivePerms));

    const updateUser = async () => {
      if (password) {
        const hash = bcrypt.hashSync(password, 10);
        await db.prepare('UPDATE users SET name=?, email=?, password_hash=?, role=?, is_active=?, permissions=?, updated_at=datetime(\'now\',\'localtime\') WHERE id=?')
          .run(cleanName, cleanEmail, hash, nextRole, nextActive, permsStr, Number(req.params.id));
      } else {
        await db.prepare('UPDATE users SET name=?, email=?, role=?, is_active=?, permissions=?, updated_at=datetime(\'now\',\'localtime\') WHERE id=?')
          .run(cleanName, cleanEmail, nextRole, nextActive, permsStr, Number(req.params.id));
      }
    };

    try {
      await updateUser();
    } catch (updateErr) {
      if (updateErr.message?.includes('CHECK constraint failed')) {
        await dbModule.ensureUsersStockRole();
        await updateUser();
      } else {
        throw updateErr;
      }
    }

    res.json({ message: 'User berhasil diperbarui.' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(400).json({ error: 'Email sudah digunakan oleh pengguna lain.' });
    }
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/users/:id
router.delete('/:id', authenticate, requirePermission('manage_users'), async (req, res) => {
  try {
    const user = await db.prepare('SELECT id, role FROM users WHERE id = ?').get(req.params.id);
    if (!user) return res.status(404).json({ error: 'User tidak ditemukan.' });

    // Prevent deleting self or the only admin
    if (user.id === req.user.id) {
      return res.status(400).json({ error: 'Tidak dapat menghapus akun Anda sendiri.' });
    }
    if (user.role === 'admin') {
      const adminCount = (await db.prepare('SELECT COUNT(*) as count FROM users WHERE role = "admin"').get()).count;
      if (adminCount <= 1) {
        return res.status(400).json({ error: 'Tidak dapat menghapus satu-satunya akun Owner.' });
      }
    }

    // Since SQLite with strict foreign keys might reject this if the user has transactions,
    // we should just soft delete or handle the error gracefully. For now, try hard delete.
    try {
      await db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
      res.json({ message: 'User berhasil dihapus.' });
    } catch (e) {
      if (e.message.includes('FOREIGN KEY constraint failed')) {
         // Soft delete if they have related transactions
         await db.prepare('UPDATE users SET is_active = 0, email = email || "-deleted-" || id WHERE id = ?').run(req.params.id);
         res.json({ message: 'User memiliki riwayat transaksi, akun telah dinonaktifkan secara permanen.' });
      } else {
         throw e;
      }
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
