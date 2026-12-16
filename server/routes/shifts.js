const express = require('express');
const db = require('../db').getDb();
const { authenticate, requireRole, requirePermission } = require('../middleware/auth');

const router = express.Router();

// GET /api/shifts/current - Get active shift for current user
router.get('/current', authenticate, async (req, res) => {
  try {
    const shift = await db.prepare(`SELECT * FROM cashier_shifts WHERE cashier_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1`).get(req.user.id);
    res.json({ shift: shift || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/shifts/start - Start a new shift
router.post('/start', authenticate, async (req, res) => {
  try {
    const { starting_cash } = req.body;
    if (typeof starting_cash !== 'number' || starting_cash < 0) {
      return res.status(400).json({ error: 'Uang modal awal (starting cash) tidak valid.' });
    }

    // Check if there's already an open shift
    const existing = await db.prepare(`SELECT * FROM cashier_shifts WHERE cashier_id = ? AND status = 'open'`).get(req.user.id);
    if (existing) {
      return res.status(400).json({ error: 'Anda masih memiliki shift yang terbuka.' });
    }

    const result = await db.prepare(`
      INSERT INTO cashier_shifts (cashier_id, starting_cash, status)
      VALUES (?, ?, 'open')
    `).run(req.user.id, starting_cash);

    const shift = await db.prepare('SELECT * FROM cashier_shifts WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ shift });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Helper: build detailed sales & cash recap for a shift
async function buildShiftRecap(shiftId) {
  const shift = await db.prepare(`
    SELECT s.*, u.name as cashier_name
    FROM cashier_shifts s
    JOIN users u ON s.cashier_id = u.id
    WHERE s.id = ?
  `).get(shiftId);
  if (!shift) return null;

  const totals = await db.prepare(`
    SELECT
      COUNT(id) as total_transactions,
      COALESCE(SUM(subtotal), 0) as gross_sales,
      COALESCE(SUM(discount_amount), 0) as total_discount,
      COALESCE(SUM(total), 0) as total_sales
    FROM sales
    WHERE shift_id = ? AND status = 'success'
  `).get(shiftId);

  const voidSummary = await db.prepare(`
    SELECT COUNT(id) as void_count, COALESCE(SUM(total), 0) as void_total
    FROM sales
    WHERE shift_id = ? AND status = 'void'
  `).get(shiftId);

  const paymentBreakdown = await db.prepare(`
    SELECT
      pm.name as method,
      COUNT(s.id) as tx_count,
      COALESCE(SUM(s.total), 0) as total,
      COALESCE(SUM(s.cash_received - s.change_amount), 0) as collected_total
    FROM sales s
    JOIN payment_methods pm ON s.payment_method_id = pm.id
    WHERE s.shift_id = ? AND s.status = 'success'
    GROUP BY pm.id
    ORDER BY total DESC
  `).all(shiftId);

  const itemsSold = await db.prepare(`
    SELECT
      p.name as product_name,
      SUM(si.qty) as qty_sold,
      COALESCE(SUM(si.line_total), 0) as total_amount
    FROM sale_items si
    JOIN sales s ON si.sale_id = s.id
    JOIN products p ON si.product_id = p.id
    WHERE s.shift_id = ? AND s.status = 'success'
    GROUP BY p.id
    ORDER BY qty_sold DESC, p.name ASC
  `).all(shiftId);

  const cashRow = paymentBreakdown.find(p => String(p.method || '').trim().toLowerCase() === 'cash');
  const cashSales = cashRow ? cashRow.collected_total : 0;
  const expectedEndingCash = shift.expected_ending_cash ?? (shift.starting_cash + cashSales);
  const endingCash = shift.ending_cash;
  const selisih = endingCash !== null && endingCash !== undefined ? endingCash - expectedEndingCash : null;

  return {
    shift,
    cashier_name: shift.cashier_name,
    start_time: shift.start_time,
    end_time: shift.end_time,
    status: shift.status,
    starting_cash: shift.starting_cash,
    cash_sales: cashSales,
    expected_ending_cash: expectedEndingCash,
    ending_cash: endingCash,
    selisih,
    notes: shift.notes,
    total_transactions: totals.total_transactions || 0,
    gross_sales: totals.gross_sales || 0,
    total_discount: totals.total_discount || 0,
    total_sales: totals.total_sales || 0,
    void_count: voidSummary.void_count || 0,
    void_total: voidSummary.void_total || 0,
    payment_breakdown: paymentBreakdown,
    items_sold: itemsSold
  };
}

// POST /api/shifts/end - End current shift
router.post('/end', authenticate, async (req, res) => {
  try {
    const { ending_cash, notes } = req.body;
    if (typeof ending_cash !== 'number' || ending_cash < 0) {
      return res.status(400).json({ error: 'Uang aktual saat tutup (ending cash) wajib diisi.' });
    }

    const shift = await db.prepare(`SELECT * FROM cashier_shifts WHERE cashier_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1`).get(req.user.id);
    if (!shift) {
      return res.status(404).json({ error: 'Tidak ada shift aktif.' });
    }

    // Calculate sales during this shift (excluding voided sales)
    const salesData = await db.prepare(`
      SELECT COUNT(id) as total_tx, SUM(total) as revenue
      FROM sales 
      WHERE shift_id = ? AND cashier_id = ? AND status = 'success'
    `).get(shift.id, req.user.id);

    const totalTx = salesData.total_tx || 0;
    
    const cashSalesData = await db.prepare(`
      SELECT SUM(s.cash_received - s.change_amount) as real_cash
      FROM sales s
      JOIN payment_methods pm ON s.payment_method_id = pm.id
      WHERE s.shift_id = ? AND s.cashier_id = ? AND s.status = 'success' AND LOWER(pm.name) = 'cash'
    `).get(shift.id, req.user.id);
    
    // total revenue is all methods, but expected cash only adds cash collected
    const totalSales = salesData.revenue || 0;
    const receivedCash = cashSalesData.real_cash || 0;

    const expected_ending_cash = shift.starting_cash + receivedCash;

    await db.prepare(`
      UPDATE cashier_shifts
      SET end_time = datetime('now', 'localtime'),
          ending_cash = ?,
          expected_ending_cash = ?,
          total_sales = ?,
          total_transactions = ?,
          status = 'closed',
          notes = ?
      WHERE id = ?
    `).run(ending_cash, expected_ending_cash, totalSales, totalTx, notes || null, shift.id);

    const recap = await buildShiftRecap(shift.id);

    res.json({
      message: 'Shift berhasil ditutup',
      shift: recap.shift,
      summary: {
        expected_ending_cash,
        ending_cash,
        selisih: ending_cash - expected_ending_cash
      },
      recap
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/shifts/my-history - Current user's closed/open shift history (for post-close recap)
router.get('/my-history', authenticate, async (req, res) => {
  try {
    const shifts = await db.prepare(`
      SELECT s.*, u.name as cashier_name
      FROM cashier_shifts s
      JOIN users u ON s.cashier_id = u.id
      WHERE s.cashier_id = ?
      ORDER BY s.id DESC
      LIMIT 50
    `).all(req.user.id);
    res.json(shifts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/shifts/:id/summary - Detailed sales & cash recap for a shift (owner or shift cashier)
router.get('/:id/summary', authenticate, async (req, res) => {
  try {
    const shiftId = Number(req.params.id);
    if (isNaN(shiftId)) return res.status(400).json({ error: 'ID shift tidak valid.' });

    const recap = await buildShiftRecap(shiftId);
    if (!recap) return res.status(404).json({ error: 'Shift tidak ditemukan.' });

    if (recap.shift.cashier_id !== req.user.id && req.user.role !== 'admin') {
      const user = await db.prepare('SELECT permissions FROM users WHERE id = ?').get(req.user.id);
      const perms = JSON.parse(user?.permissions || '[]');
      if (!perms.includes('manage_users')) {
        return res.status(403).json({ error: 'Anda tidak memiliki akses ke rekap shift ini.' });
      }
    }

    res.json(recap);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/shifts (admin or manage_users) - History
router.get('/', authenticate, requirePermission('manage_users'), async (req, res) => {
  try {
    const shifts = await db.prepare(`
      SELECT s.*, u.name as cashier_name
      FROM cashier_shifts s
      JOIN users u ON s.cashier_id = u.id
      ORDER BY s.id DESC
      LIMIT 100
    `).all();
    res.json(shifts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/shifts/:id (admin) - Delete a shift record
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    
    // Optional: check if shift is still open? Usually we delete history.
    // If it's open, maybe we shouldn't allow deleting without closing first?
    // But owner probably knows what they are doing.
    
    await db.prepare('DELETE FROM cashier_shifts WHERE id = ?').run(id);
    res.json({ message: 'Data performa kasir berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

