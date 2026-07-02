const express = require("express");
const router = express.Router();
const db = require("../db");
const { requireAuth, requireAdmin } = require("../middleware/auth");

function generateOrderNumber() {
  return (
    "TS" + Date.now().toString().slice(-8) + Math.floor(Math.random() * 100)
  );
}

// Create order
router.post("/", requireAuth, async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const { items, shipping_address, payment_method, notes } = req.body;
    if (!items || !items.length)
      return res.json({ success: false, message: "No items" });

    let subtotal = 0;
    for (const item of items) {
      const [rows] = await conn.execute(
        "SELECT price, discount_price, stock FROM products WHERE id = ?",
        [item.product_id],
      );
      if (!rows.length || rows[0].stock < item.quantity) {
        await conn.rollback();
        return res.json({
          success: false,
          message: `Insufficient stock for product ${item.product_id}`,
        });
      }
      const price = rows[0].discount_price || rows[0].price;
      subtotal += price * item.quantity;
    }

    const shipping = subtotal > 100 ? 0 : 9.99;
    const tax = subtotal * 0.1;
    const total = subtotal + shipping + tax;
    const order_number = generateOrderNumber();

    const [orderResult] = await conn.execute(
      `INSERT INTO orders (order_number, user_id, total, subtotal, shipping, tax, status, payment_method, shipping_address, notes)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
      [
        order_number,
        req.session.user.id,
        total,
        subtotal,
        shipping,
        tax,
        payment_method || "qr",
        shipping_address,
        notes || null,
      ],
    );

    for (const item of items) {
      const [rows] = await conn.execute(
        "SELECT price, discount_price, name, image FROM products WHERE id = ?",
        [item.product_id],
      );
      const p = rows[0];
      const price = p.discount_price || p.price;
      await conn.execute(
        "INSERT INTO order_items (order_id, product_id, name, price, quantity, image) VALUES (?, ?, ?, ?, ?, ?)",
        [
          orderResult.insertId,
          item.product_id,
          p.name,
          price,
          item.quantity,
          p.image,
        ],
      );
      await conn.execute("UPDATE products SET stock = stock - ? WHERE id = ?", [
        item.quantity,
        item.product_id,
      ]);
    }

    // Clear cart
    await conn.execute("DELETE FROM cart WHERE user_id = ?", [
      req.session.user.id,
    ]);
    await conn.commit();
    res.json({
      success: true,
      order_number,
      order_id: orderResult.insertId,
      total,
    });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.json({ success: false, message: "Order failed" });
  } finally {
    conn.release();
  }
});

// Get user orders
router.get("/my", requireAuth, async (req, res) => {
  try {
    const [orders] = await db.execute(
      "SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC",
      [req.session.user.id],
    );
    for (const order of orders) {
      const [items] = await db.execute(
        "SELECT * FROM order_items WHERE order_id = ?",
        [order.id],
      );
      order.items = items;
    }
    res.json({ success: true, orders });
  } catch (err) {
    res.json({ success: false });
  }
});

// Get single order
router.get("/:id", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT * FROM orders WHERE id = ? AND user_id = ?",
      [req.params.id, req.session.user.id],
    );
    if (!rows.length)
      return res.json({ success: false, message: "Order not found" });
    const [items] = await db.execute(
      "SELECT * FROM order_items WHERE order_id = ?",
      [rows[0].id],
    );
    res.json({ success: true, order: { ...rows[0], items } });
  } catch (err) {
    res.json({ success: false });
  }
});

// ADMIN: Get all orders
router.get("/admin/all", requireAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let where = status ? "WHERE o.status = ?" : "";
    const params = status ? [status] : [];
    const [orders] = await db.execute(
      `SELECT o.*, u.name as user_name, u.email as user_email 
       FROM orders o JOIN users u ON o.user_id = u.id 
       ${where} ORDER BY o.created_at DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset],
    );
    res.json({ success: true, orders });
  } catch (err) {
    res.json({ success: false });
  }
});

// ADMIN: Update order status
router.put("/admin/:id/status", requireAdmin, async (req, res) => {
  try {
    const { status, payment_status } = req.body;
    await db.execute(
      "UPDATE orders SET status = ?, payment_status = ? WHERE id = ?",
      [status, payment_status, req.params.id],
    );
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false });
  }
});

module.exports = router;
