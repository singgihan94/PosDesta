const express = require('express');
const db = require('../db').getDb();
const { authenticate, requirePermission } = require('../middleware/auth');

const router = express.Router();

// ─── MODIFIER GROUPS ────────────────────────────────────────────────

// GET /api/modifiers/groups
router.get('/groups', authenticate, async (req, res) => {
  try {
    const { product_id, scope } = req.query;
    let sql = `
      SELECT mg.*, p.name as product_name
      FROM modifier_groups mg
      LEFT JOIN products p ON mg.product_id = p.id
      WHERE mg.is_active = 1
    `;
    const params = [];

    if (product_id) {
      sql += ` AND (mg.product_id = ? OR mg.id IN (SELECT group_id FROM product_modifier_groups WHERE product_id = ?))`;
      params.push(product_id, product_id);
    } else if (scope === 'global') {
      sql += ` AND mg.product_id IS NULL`;
    }

    sql += ' ORDER BY mg.name';
    const groups = await db.prepare(sql).all(...params);
    const optionStmt = db.prepare('SELECT * FROM modifier_options WHERE group_id = ? AND is_active = 1 ORDER BY name');
    const result = await Promise.all(groups.map(async g => ({ ...g, options: await optionStmt.all(g.id) })));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/modifiers/groups
router.post('/groups', authenticate, requirePermission('manage_menu'), async (req, res) => {
  try {
    const { name, type, is_required, is_multiple, product_id } = req.body;
    if (!name) return res.status(400).json({ error: 'Nama group wajib.' });
    const prodId = product_id ? Number(product_id) : null;
    const result = await db.prepare(
      'INSERT INTO modifier_groups (name, type, is_required, is_multiple, product_id) VALUES (?, ?, ?, ?, ?)'
    ).run(name, type || null, is_required ? 1 : 0, is_multiple ? 1 : 0, prodId);

    if (prodId && result.lastInsertRowid) {
      const existingLink = await db.prepare('SELECT id FROM product_modifier_groups WHERE product_id = ? AND group_id = ?').get(prodId, result.lastInsertRowid);
      if (!existingLink) {
        await db.prepare('INSERT INTO product_modifier_groups (product_id, group_id, sort_order) VALUES (?, ?, 0)').run(prodId, result.lastInsertRowid);
      }
    }

    res.status(201).json({ id: result.lastInsertRowid, name, product_id: prodId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/modifiers/groups/:id
router.put('/groups/:id', authenticate, requirePermission('manage_menu'), async (req, res) => {
  try {
    const { name, type, is_required, is_multiple, is_active } = req.body;
    await db.prepare(
      'UPDATE modifier_groups SET name=?, type=?, is_required=?, is_multiple=?, is_active=? WHERE id=?'
    ).run(name, type, is_required ? 1 : 0, is_multiple ? 1 : 0, is_active ?? 1, req.params.id);
    res.json({ message: 'Group berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/modifiers/groups/:id
router.delete('/groups/:id', authenticate, requirePermission('manage_menu'), async (req, res) => {
  try {
    const groupId = req.params.id;
    const usedInSales = await db.prepare(`
      SELECT sim.id
      FROM sale_item_modifiers sim
      JOIN modifier_options mo ON sim.option_id = mo.id
      WHERE mo.group_id = ?
      LIMIT 1
    `).get(groupId);

    if (usedInSales) {
      await db.transaction(async () => {
        await db.prepare('UPDATE modifier_groups SET is_active = 0 WHERE id = ?').run(groupId);
        await db.prepare('UPDATE modifier_options SET is_active = 0 WHERE group_id = ?').run(groupId);
        await db.prepare('DELETE FROM product_modifier_groups WHERE group_id = ?').run(groupId);
      })();
      return res.json({ message: 'Group dinonaktifkan (sudah pernah dipakai pada histori transaksi).' });
    }

    await db.prepare('DELETE FROM modifier_groups WHERE id = ?').run(groupId);
    res.json({ message: 'Group berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── MODIFIER OPTIONS ───────────────────────────────────────────────

// POST /api/modifiers/options
router.post('/options', authenticate, requirePermission('manage_menu'), async (req, res) => {
  try {
    const { group_id, name, price_adjustment } = req.body;
    if (!group_id || !name) return res.status(400).json({ error: 'Group dan nama wajib.' });
    const result = await db.prepare(
      'INSERT INTO modifier_options (group_id, name, price_adjustment) VALUES (?, ?, ?)'
    ).run(group_id, name, price_adjustment || 0);
    res.status(201).json({ id: result.lastInsertRowid, name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/modifiers/options/:id
router.put('/options/:id', authenticate, requirePermission('manage_menu'), async (req, res) => {
  try {
    const { name, price_adjustment, is_active } = req.body;
    await db.prepare('UPDATE modifier_options SET name=?, price_adjustment=?, is_active=? WHERE id=?')
      .run(name, price_adjustment || 0, is_active ?? 1, req.params.id);
    res.json({ message: 'Option berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/modifiers/options/:id
router.delete('/options/:id', authenticate, requirePermission('manage_menu'), async (req, res) => {
  try {
    const optId = req.params.id;
    const usedInSales = await db.prepare('SELECT id FROM sale_item_modifiers WHERE option_id = ? LIMIT 1').get(optId);
    if (usedInSales) {
      await db.prepare('UPDATE modifier_options SET is_active = 0 WHERE id = ?').run(optId);
      return res.json({ message: 'Option dinonaktifkan (sudah pernah dipakai pada histori transaksi).' });
    }
    await db.prepare('DELETE FROM modifier_options WHERE id = ?').run(optId);
    res.json({ message: 'Option berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── MODIFIER OPTION RECIPE ITEMS ───────────────────────────────────

// GET /api/modifiers/options/:optionId/recipe
router.get('/options/:optionId/recipe', authenticate, async (req, res) => {
  try {
    const items = await db.prepare(`
      SELECT mori.*, i.name as ingredient_name, u.code as unit_code
      FROM modifier_option_recipe_items mori
      JOIN ingredients i ON mori.ingredient_id = i.id
      JOIN units u ON i.unit_id = u.id
      WHERE mori.option_id = ?
    `).all(req.params.optionId);
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/modifiers/options/:optionId/recipe
router.put('/options/:optionId/recipe', authenticate, requirePermission('manage_menu'), async (req, res) => {
  try {
    const { items } = req.body; // [{ ingredient_id, qty_delta }]
    const deleteStmt = db.prepare('DELETE FROM modifier_option_recipe_items WHERE option_id = ?');
    const insertStmt = db.prepare(
      'INSERT INTO modifier_option_recipe_items (option_id, ingredient_id, qty_delta) VALUES (?, ?, ?)'
    );

    await db.transaction(async () => {
      await deleteStmt.run(req.params.optionId);
      if (items && items.length) {
        for (const item of items) {
          await insertStmt.run(req.params.optionId, item.ingredient_id, item.qty_delta);
        }
      }
    })();

    res.json({ message: 'Resep modifier berhasil disimpan.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PRODUCT-MODIFIER LINK ─────────────────────────────────────────

// GET /api/modifiers/product/:productId
router.get('/product/:productId', authenticate, async (req, res) => {
  try {
    const links = await db.prepare(`
      SELECT pmg.*, mg.name as group_name, mg.type, mg.is_required, mg.is_multiple
      FROM product_modifier_groups pmg
      JOIN modifier_groups mg ON pmg.group_id = mg.id
      WHERE pmg.product_id = ?
      ORDER BY pmg.sort_order
    `).all(req.params.productId);
    res.json(links);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/modifiers/product/:productId
router.put('/product/:productId', authenticate, requirePermission('manage_menu'), async (req, res) => {
  try {
    const productId = Number(req.params.productId);
    const { groups } = req.body; // [{ group_id, sort_order }]
    const deleteStmt = db.prepare('DELETE FROM product_modifier_groups WHERE product_id = ?');
    const insertStmt = db.prepare(
      'INSERT INTO product_modifier_groups (product_id, group_id, sort_order) VALUES (?, ?, ?)'
    );

    await db.transaction(async () => {
      await deleteStmt.run(productId);
      if (groups && groups.length) {
        for (let i = 0; i < groups.length; i++) {
          const g = groups[i];
          const grp = await db.prepare('SELECT id, product_id FROM modifier_groups WHERE id = ? AND is_active = 1').get(g.group_id);
          if (grp && (!grp.product_id || grp.product_id === productId)) {
            await insertStmt.run(productId, g.group_id, g.sort_order ?? i);
          }
        }
      }
    })();

    res.json({ message: 'Modifier product berhasil disimpan.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
