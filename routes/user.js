const express = require("express");
const router = express.Router();
const db = require("../db");
const { requireAuth } = require("../middleware/auth");

// Get favorites
router.get("/favorites", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT p.* FROM favorites f JOIN products p ON f.product_id = p.id 
       WHERE f.user_id = ? AND p.status = "active"`,
      [req.session.user.id],
    );
    res.json({ success: true, favorites: rows });
  } catch (err) {
    res.json({ success: false });
  }
});

// Toggle favorite
router.post("/favorites/:product_id", requireAuth, async (req, res) => {
  try {
    const [existing] = await db.execute(
      "SELECT id FROM favorites WHERE user_id = ? AND product_id = ?",
      [req.session.user.id, req.params.product_id],
    );
    if (existing.length > 0) {
      await db.execute(
        "DELETE FROM favorites WHERE user_id = ? AND product_id = ?",
        [req.session.user.id, req.params.product_id],
      );
      res.json({ success: true, favorited: false });
    } else {
      await db.execute(
        "INSERT INTO favorites (user_id, product_id) VALUES (?, ?)",
        [req.session.user.id, req.params.product_id],
      );
      res.json({ success: true, favorited: true });
    }
  } catch (err) {
    res.json({ success: false });
  }
});

// Get cart
router.get("/cart", requireAuth, async (req, res) => {
  try {
    const [items] = await db.execute(
      `SELECT c.*, p.name, p.price, p.discount_price, p.image, p.stock, p.slug
       FROM cart c JOIN products p ON c.product_id = p.id WHERE c.user_id = ?`,
      [req.session.user.id],
    );
    res.json({ success: true, cart: items });
  } catch (err) {
    res.json({ success: false });
  }
});

// Add to cart
router.post("/cart/:product_id", requireAuth, async (req, res) => {
  try {
    const { quantity = 1 } = req.body;
    await db.execute(
      "INSERT INTO cart (user_id, product_id, quantity) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE quantity = quantity + ?",
      [req.session.user.id, req.params.product_id, quantity, quantity],
    );
    res.json({ success: true, message: "Added to cart" });
  } catch (err) {
    res.json({ success: false });
  }
});

// Update cart quantity
router.put("/cart/:product_id", requireAuth, async (req, res) => {
  try {
    const { quantity } = req.body;
    if (quantity <= 0) {
      await db.execute(
        "DELETE FROM cart WHERE user_id = ? AND product_id = ?",
        [req.session.user.id, req.params.product_id],
      );
    } else {
      await db.execute(
        "UPDATE cart SET quantity = ? WHERE user_id = ? AND product_id = ?",
        [quantity, req.session.user.id, req.params.product_id],
      );
    }
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false });
  }
});

// Remove from cart
router.delete("/cart/:product_id", requireAuth, async (req, res) => {
  try {
    await db.execute("DELETE FROM cart WHERE user_id = ? AND product_id = ?", [
      req.session.user.id,
      req.params.product_id,
    ]);
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false });
  }
});

module.exports = router;
