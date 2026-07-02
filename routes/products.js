const express = require("express");
const router = express.Router();
const db = require("../db");
const axios = require("axios");
const USE_FAKE_API = process.env.USE_FAKE_API === "true";
const { requireAdmin } = require("../middleware/auth");
// Get all products with filters
router.get("/", async (req, res) => {
  if (USE_FAKE_API) {
    const { data } = await axios.get("https://dummyjson.com/products?limit=100");
    let products = data.products.map(p => ({
      id: p.id,
      name: p.title,
      slug: p.title.toLowerCase().replace(/\s+/g, "-"),
      description: p.description,
      short_desc: p.description,
      price: p.price,
      discount_price: p.discountPercentage
        ? p.price - (p.price * p.discountPercentage / 100)
        : null,
      stock: p.stock,
      brand: p.brand,
      image: p.thumbnail,
      rating: p.rating,
      status: "active",
      is_featured: p.rating >= 4.5,
      category_name: p.category,
      category_slug: p.category
    }));
    return res.json({
      success: true,
      products,
      total: products.length,
      page: 1,
      pages: 1
    });
  }
  // Existing MySQL code stays exactly as it is
});
// Get single product
router.get("/:slug", async (req, res) => {
  try {
    // ===========================
    // DEMO MODE (DummyJSON)
    // ===========================
    if (USE_FAKE_API) {
      const { data } = await axios.get(
        "https://dummyjson.com/products?limit=100"
      );
      const products = data.products.map((p) => ({
        id: p.id,
        name: p.title,
        slug: p.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, ""),
        description: p.description,
        short_desc: p.description,
        price: p.price,
        discount_price: p.discountPercentage
          ? +(p.price * (1 - p.discountPercentage / 100)).toFixed(2)
          : null,
        stock: p.stock,
        category_id: p.category,
        category_name: p.category,
        category_slug: p.category,
        brand: p.brand,
        image: p.thumbnail,
        rating: p.rating,
        status: "active",
        is_featured: p.rating >= 4.5,
        specs: {},
      }));
      const product = products.find(
        (p) => p.slug === req.params.slug
      );
      if (!product) {
        return res.json({
          success: false,
          message: "Product not found",
        });
      }
      const related = products
        .filter(
          (p) =>
            p.category_slug === product.category_slug &&
            p.id !== product.id
        )
        .slice(0, 4);
      return res.json({
        success: true,
        product,
        related,
      });
    }
    // ===========================
    // MYSQL MODE (Original Code)
    // ===========================
    const [rows] = await db.execute(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
FROM products p
LEFT JOIN categories c ON p.category_id = c.id
WHERE p.slug = ? AND p.status = "active"`,
      [req.params.slug]
    );
    if (!rows.length) {
      return res.json({
        success: false,
        message: "Product not found",
      });
    }
    const [related] = await db.execute(
      `SELECT *
FROM products
WHERE category_id = ?
AND id != ?
AND status = "active"
LIMIT 4`,
      [rows[0].category_id, rows[0].id]
    );
    res.json({
      success: true,
      product: rows[0],
      related,
    });
  } catch (err) {
    console.error(err);
    res.json({
      success: false,
      message: "Failed to fetch product",
    });
  }
});
// Get single product by ID
router.get("/id/:id", async (req, res) => {
  try {
    if (USE_FAKE_API) {
      const { data } = await axios.get(
        `https://dummyjson.com/products/${req.params.id}`
      );

      return res.json({
        success: true,
        product: {
          id: data.id,
          name: data.title,
          slug: data.title.toLowerCase().replace(/\s+/g, "-"),
          description: data.description,
          short_desc: data.description,
          price: data.price,
          discount_price: data.discountPercentage
            ? data.price - (data.price * data.discountPercentage / 100)
            : null,
          stock: data.stock,
          brand: data.brand,
          image: data.thumbnail,
          rating: data.rating,
          status: "active",
          category_name: data.category,
          category_slug: data.category,
          specs: {}
        }
      });
    }
    // if (!rows.length)
    //   return res.json({ success: false, message: "Product not found" });
    // res.json({ success: true, product: rows[0] });
  } catch (err) {
    res.json({ success: false, message: "Failed to fetch product" });
  }
});
// Get categories
router.get("/meta/categories", async (req, res) => {
  try {
    const [cats] = await db.execute(
      `SELECT c.*, COUNT(p.id) as product_count
FROM categories c LEFT JOIN products p ON c.id = p.category_id AND p.status = "active"
GROUP BY c.id ORDER BY c.name`,
    );
    res.json({ success: true, categories: cats });
  } catch (err) {
    res.json({ success: false });
  }
});
// ADMIN: Create category
router.post("/meta/categories", requireAdmin, async (req, res) => {
  try {
    const { name, icon } = req.body;
    if (!name) return res.json({ success: false, message: "Category name is required" });
    // Auto-generate slug
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Math.floor(Math.random() * 1000);
    await db.execute(
      "INSERT INTO categories (name, slug, icon) VALUES (?, ?, ?)",
      [name, slug, icon || 'box']
    );
    res.json({ success: true, message: "Category created" });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "Failed to create category" });
  }
});
// ADMIN: Update category
router.put("/meta/categories/:id", requireAdmin, async (req, res) => {
  try {
    const { name, icon } = req.body;
    if (!name) return res.json({ success: false, message: "Category name is required" });
    // Auto-generate slug
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Math.floor(Math.random() * 1000);
    await db.execute(
      "UPDATE categories SET name = ?, slug = ?, icon = ? WHERE id = ?",
      [name, slug, icon || 'box', req.params.id]
    );
    res.json({ success: true, message: "Category updated" });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "Failed to update category" });
  }
});
// ADMIN: Delete category
router.delete("/meta/categories/:id", requireAdmin, async (req, res) => {
  try {
    // Optionally we can set category_id to NULL for products, but ON DELETE SET NULL handles this in SQL.
    await db.execute("DELETE FROM categories WHERE id = ?", [req.params.id]);
    res.json({ success: true, message: "Category deleted" });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "Failed to delete category" });
  }
});
// ADMIN: Create product
router.post("/", requireAdmin, async (req, res) => {
  try {
    const {
      name,
      description,
      short_desc,
      price,
      discount_price,
      stock,
      category_id,
      brand,
      image,
      specs,
      is_featured,
    } = req.body;
    const slug =
      name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now();
    await db.execute(
      `INSERT INTO products (name, slug, description, short_desc, price, discount_price, stock, category_id, brand, image, specs, is_featured)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        slug,
        description,
        short_desc,
        price,
        discount_price || null,
        stock || 0,
        category_id || null,
        brand,
        image,
        JSON.stringify(specs || {}),
        is_featured ? 1 : 0,
      ],
    );
    res.json({ success: true, message: "Product created" });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "Failed to create product" });
  }
});
// ADMIN: Update product
router.put("/:id", requireAdmin, async (req, res) => {
  try {
    const {
      name,
      description,
      short_desc,
      price,
      discount_price,
      stock,
      category_id,
      brand,
      image,
      is_featured,
      status,
    } = req.body;
    await db.execute(
      `UPDATE products SET name=?, description=?, short_desc=?, price=?, discount_price=?, stock=?,
category_id=?, brand=?, image=?, is_featured=?, status=? WHERE id=?`,
      [
        name,
        description,
        short_desc,
        price,
        discount_price || null,
        stock,
        category_id || null,
        brand,
        image,
        is_featured ? 1 : 0,
        status || "active",
        req.params.id,
      ],
    );
    res.json({ success: true, message: "Product updated" });
  } catch (err) {
    res.json({ success: false, message: "Failed to update product" });
  }
});
// ADMIN: Delete product
router.delete("/:id", requireAdmin, async (req, res) => {
  try {
    await db.execute('UPDATE products SET status = "inactive" WHERE id = ?', [
      req.params.id,
    ]);
    res.json({ success: true, message: "Product removed" });
  } catch (err) {
    res.json({ success: false });
  }
});
module.exports = router;