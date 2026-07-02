const axios = require("axios");
const USE_FAKE_API = process.env.USE_FAKE_API === "true";

const express = require("express");
const router = express.Router();
const db = require("../db");
const { requireAdmin } = require("../middleware/auth");

// Dashboard analytics
router.get("/analytics", requireAdmin, async (req, res) => {
  try {
    const [[totalRevenue]] = await db.execute(
      'SELECT COALESCE(SUM(total),0) as revenue FROM orders WHERE payment_status="paid"',
    );
    const [[totalOrders]] = await db.execute(
      "SELECT COUNT(*) as count FROM orders",
    );
    const [[totalUsers]] = await db.execute(
      'SELECT COUNT(*) as count FROM users WHERE role="user"',
    );
    const [[totalProducts]] = await db.execute(
      'SELECT COUNT(*) as count FROM products WHERE status="active"',
    );
    const [[pendingOrders]] = await db.execute(
      'SELECT COUNT(*) as count FROM orders WHERE status="pending"',
    );
    const [[lowStock]] = await db.execute(
      'SELECT COUNT(*) as count FROM products WHERE stock < 10 AND status="active"',
    );

    // Monthly revenue (last 6 months)
    const [monthlyRevenue] = await db.execute(
      `SELECT DATE_FORMAT(created_at, '%Y-%m') as month, 
              SUM(total) as revenue, COUNT(*) as orders
       FROM orders WHERE created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
       GROUP BY month ORDER BY month`,
    );

    // Top products
    const [topProducts] = await db.execute(
      `SELECT p.name, p.image, SUM(oi.quantity) as sold, SUM(oi.price * oi.quantity) as revenue
       FROM order_items oi JOIN products p ON oi.product_id = p.id
       GROUP BY p.id ORDER BY sold DESC LIMIT 5`,
    );

    // Recent orders
    const [recentOrders] = await db.execute(
      `SELECT o.*, u.name as user_name FROM orders o JOIN users u ON o.user_id = u.id
       ORDER BY o.created_at DESC LIMIT 10`,
    );

    // Order status breakdown
    const [statusBreakdown] = await db.execute(
      "SELECT status, COUNT(*) as count FROM orders GROUP BY status",
    );

    res.json({
      success: true,
      stats: {
        revenue: totalRevenue.revenue,
        orders: totalOrders.count,
        users: totalUsers.count,
        products: totalProducts.count,
        pendingOrders: pendingOrders.count,
        lowStock: lowStock.count,
      },
      monthlyRevenue,
      topProducts,
      recentOrders,
      statusBreakdown,
    });
  } catch (err) {
    console.error(err);
    res.json({ success: false });
  }
});

// Get all users
router.get("/users", requireAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, search } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let where = 'WHERE role = "user"';
    let params = [];
    if (search) {
      where += " AND (name LIKE ? OR email LIKE ?)";
      params.push(`%${search}%`, `%${search}%`);
    }
    const [users] = await db.execute(
      `SELECT id, name, email, phone, role, created_at,
       (SELECT COUNT(*) FROM orders WHERE user_id = users.id) as order_count
       FROM users ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset],
    );
    const [[total]] = await db.execute(
      `SELECT COUNT(*) as count FROM users ${where}`,
      params,
    );
    res.json({ success: true, users, total: total.count });
  } catch (err) {
    res.json({ success: false });
  }
});

// Delete user
router.delete("/users/:id", requireAdmin, async (req, res) => {
  try {
    await db.execute('DELETE FROM users WHERE id = ? AND role != "admin"', [
      req.params.id,
    ]);
    res.json({ success: true, message: "User deleted" });
  } catch (err) {
    res.json({ success: false });
  }
});

// Update user
router.put("/users/:id", requireAdmin, async (req, res) => {
  try {
    const { name, email, role } = req.body;
    await db.execute(
      "UPDATE users SET name = ?, email = ?, role = ? WHERE id = ?",
      [name, email, role, req.params.id],
    );
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false });
  }
});

module.exports = router;
