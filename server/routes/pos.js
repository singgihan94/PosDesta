const express = require('express');
const db = require('../db').getDb();
const { authenticate } = require('../middleware/auth');
const { getLocalCompactDateStr } = require('../utils/date');

const router = express.Router();

// POST /api/pos/sale - Process a sale transaction
router.post('/sale', authenticate, async (req, res) => {
  try {
    const { payment_method_id, customer_name, discount_amount, cash_received, notes, items } = req.body;

    if (!items || !Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'Minimal 1 item.' });
    }
    if (!payment_method_id) {
      return res.status(400).json({ error: 'Metode pembayaran wajib.' });
    }

    const paymentMethod = await db.prepare('SELECT * FROM payment_methods WHERE id = ? AND is_active = 1').get(payment_method_id);
    if (!paymentMethod) {
      return res.status(400).json({ error: 'Metode pembayaran tidak valid atau tidak aktif.' });
    }

    const disc = Number(discount_amount || 0);
    if (isNaN(disc) || disc < 0) {
      return res.status(400).json({ error: 'Diskon tidak valid.' });
    }

    // Ensure there is an active shift
    const activeShift = await db.prepare("SELECT id FROM cashier_shifts WHERE cashier_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1").get(req.user.id);
    if (!activeShift) return res.status(403).json({ error: 'Kasir belum dibuka. Harap buka kasir terlebih dahulu.' });

    const today = getLocalCompactDateStr();

    const transaction = db.transaction(async () => {
      const seqRow = await db.prepare(
        "SELECT MAX(CAST(SUBSTR(invoice_no, 14) AS INTEGER)) as max_seq FROM sales WHERE invoice_no LIKE ?"
      ).get(`INV-${today}-%`);
      const nextSeq = (seqRow?.max_seq || 0) + 1;
      const invoice_no = `INV-${today}-${String(nextSeq).padStart(4, '0')}`;

      let subtotal = 0;
      let hppTotal = 0;
      const processedItems = [];

      for (const item of items) {
        const qty = Number(item.qty);
        if (!item.product_id || isNaN(qty) || qty <= 0) {
          const err = new Error('Jumlah item harus lebih dari 0.');
          err.status = 400;
          throw err;
        }

        const product = await db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id);
        if (!product) {
          const err = new Error(`Menu ID ${item.product_id} tidak ditemukan.`);
          err.status = 404;
          throw err;
        }

        // Validate required modifier groups if configured for this product
        const selectedOptIds = Array.isArray(item.modifier_option_ids) ? item.modifier_option_ids.map(Number) : [];
        const requiredGroups = await db.prepare(`
          SELECT mg.id, mg.name
          FROM product_modifier_groups pmg
          JOIN modifier_groups mg ON pmg.group_id = mg.id
          WHERE pmg.product_id = ? AND mg.is_active = 1 AND mg.is_required = 1
        `).all(item.product_id);

        for (const rg of requiredGroups) {
          const groupOpts = await db.prepare('SELECT id FROM modifier_options WHERE group_id = ? AND is_active = 1').all(rg.id);
          if (groupOpts.length > 0) {
            const groupOptIds = new Set(groupOpts.map(o => o.id));
            if (!selectedOptIds.some(id => groupOptIds.has(id))) {
              const err = new Error(`Modifier "${rg.name}" wajib dipilih untuk menu ${product.name}.`);
              err.status = 400;
              throw err;
            }
          }
        }

        // Calculate base price with modifiers
        let unitPrice = product.selling_price;
        let unitHpp = 0;

        // Track per-ingredient net quantity per 1 unit of product (including waste_pct and modifier deltas)
        const ingredientNetPerUnit = new Map();

        // Calculate HPP from recipe
        const recipe = await db.prepare(`
          SELECT pri.ingredient_id, pri.qty, pri.waste_pct, i.avg_cost, i.last_cost
          FROM product_recipe_items pri
          JOIN ingredients i ON pri.ingredient_id = i.id
          WHERE pri.product_id = ?
        `).all(item.product_id);

        for (const r of recipe) {
          const effectiveQty = r.qty * (1 + (r.waste_pct || 0) / 100);
          const unitCost = r.avg_cost || r.last_cost || 0;
          unitHpp += effectiveQty * unitCost;
          ingredientNetPerUnit.set(r.ingredient_id, (ingredientNetPerUnit.get(r.ingredient_id) || 0) + effectiveQty);
        }

        // Process modifiers
        const modifierDetails = [];
        if (selectedOptIds.length) {
          for (const optionId of selectedOptIds) {
            const option = await db.prepare('SELECT * FROM modifier_options WHERE id = ?').get(optionId);
            if (option) {
              unitPrice += option.price_adjustment;

              // Calculate HPP impact from modifier
              let modHpp = 0;
              const modRecipe = await db.prepare(`
                SELECT mori.ingredient_id, mori.qty_delta, i.avg_cost, i.last_cost
                FROM modifier_option_recipe_items mori
                JOIN ingredients i ON mori.ingredient_id = i.id
                WHERE mori.option_id = ?
              `).all(optionId);

              for (const r of modRecipe) {
                const unitCost = r.avg_cost || r.last_cost || 0;
                modHpp += r.qty_delta * unitCost;
                ingredientNetPerUnit.set(
                  r.ingredient_id,
                  (ingredientNetPerUnit.get(r.ingredient_id) || 0) + r.qty_delta
                );
              }

              unitHpp += modHpp;

              modifierDetails.push({
                option_id: optionId,
                option_name_snapshot: option.name,
                price_adjustment: option.price_adjustment,
                hpp_adjustment: modHpp
              });
            }
          }
        }

        const lineTotal = unitPrice * qty;
        const lineHpp = unitHpp * qty;
        const lineProfit = lineTotal - lineHpp;

        subtotal += lineTotal;
        hppTotal += lineHpp;

        processedItems.push({
          product_id: item.product_id,
          product_name: product.name,
          qty,
          unit_price: unitPrice,
          unit_hpp_snapshot: unitHpp,
          line_total: lineTotal,
          line_hpp: lineHpp,
          line_profit: lineProfit,
          notes: item.notes || null,
          modifiers: modifierDetails,
          ingredientNetPerUnit
        });
      }

      if (disc > subtotal) {
        const err = new Error('Diskon tidak boleh melebihi subtotal.');
        err.status = 400;
        throw err;
      }

      const total = subtotal - disc;
      const isCash = paymentMethod.name.trim().toLowerCase() === 'cash';
      const received = isCash ? Number(cash_received || 0) : Number(cash_received ?? total);

      if (isCash && (isNaN(received) || received < total)) {
        const err = new Error('Uang yang diterima kurang dari total pembayaran.');
        err.status = 400;
        throw err;
      }

      const profitTotal = total - hppTotal;
      const change = received - total;

      // Insert sale header
      const saleResult = await db.prepare(`
        INSERT INTO sales (invoice_no, cashier_id, shift_id, payment_method_id, customer_name, subtotal, discount_amount, total, hpp_total, profit_total, cash_received, change_amount, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(invoice_no, req.user.id, activeShift.id, payment_method_id, customer_name || null, subtotal, disc, total, hppTotal, profitTotal, received, change > 0 ? change : 0, notes || null);

      const saleId = saleResult.lastInsertRowid;

      // Insert sale items + modifiers + deduct stock
      const insertSaleItem = db.prepare(`
        INSERT INTO sale_items (sale_id, product_id, qty, unit_price, unit_hpp_snapshot, line_total, line_hpp, line_profit, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertModifier = db.prepare(`
        INSERT INTO sale_item_modifiers (sale_item_id, option_id, option_name_snapshot, price_adjustment, hpp_adjustment)
        VALUES (?, ?, ?, ?, ?)
      `);
      const deductStock = db.prepare('UPDATE ingredients SET current_stock = current_stock - ?, updated_at = datetime(\'now\',\'localtime\') WHERE id = ?');
      const insertMovement = db.prepare(
        'INSERT INTO stock_movements (ingredient_id, movement_type, qty_in, qty_out, balance_after, ref_type, ref_id, created_by, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );

      for (const pi of processedItems) {
        const siResult = await insertSaleItem.run(saleId, pi.product_id, pi.qty, pi.unit_price, pi.unit_hpp_snapshot, pi.line_total, pi.line_hpp, pi.line_profit, pi.notes);
        const saleItemId = siResult.lastInsertRowid;

        // Insert modifiers
        for (const mod of pi.modifiers) {
          await insertModifier.run(saleItemId, mod.option_id, mod.option_name_snapshot, mod.price_adjustment, mod.hpp_adjustment);
        }

        // Deduct net ingredient usage (base recipe + modifier deltas, clamped >= 0)
        for (const [ingredientId, netPerUnit] of pi.ingredientNetPerUnit.entries()) {
          const totalDeduct = Math.max(0, netPerUnit) * pi.qty;
          if (totalDeduct > 0) {
            await deductStock.run(totalDeduct, ingredientId);
            const ing = await db.prepare('SELECT current_stock FROM ingredients WHERE id = ?').get(ingredientId);
            await insertMovement.run(ingredientId, 'sale', 0, totalDeduct, ing.current_stock, 'sale', saleId, req.user.id, `Penjualan ${invoice_no}`);
          }
        }
      }

      // Return receipt data (strip internal Map)
      const receiptItems = processedItems.map(({ ingredientNetPerUnit, ...rest }) => rest);

      return {
        id: saleId,
        invoice_no,
        cashier: req.user.name,
        payment_method: paymentMethod.name,
        customer_name: customer_name || null,
        notes: notes || null,
        items: receiptItems,
        subtotal,
        discount_amount: disc,
        total,
        hpp_total: hppTotal,
        profit_total: profitTotal,
        cash_received: received,
        change_amount: change > 0 ? change : 0,
        sold_at: new Date().toISOString()
      };
    });

    const receipt = await transaction();
    res.status(201).json(receipt);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// GET /api/pos/payment-methods
router.get('/payment-methods', authenticate, async (req, res) => {
  try {
    const methods = await db.prepare('SELECT * FROM payment_methods WHERE is_active = 1').all();
    res.json(methods);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
