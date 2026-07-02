const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");
const multer = require("multer");
const path = require("path");

// Configure Multer for profile avatars
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "public/uploads/profiles/");
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, "avatar-" + uniqueSuffix + path.extname(file.originalname));
  },
});
const upload = multer({ storage: storage });

// Register
router.post("/register", async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;
    if (!name || !email || !password) {
      return res.json({ success: false, message: "All fields required" });
    }
    const [existing] = await db.execute(
      "SELECT id FROM users WHERE email = ?",
      [email],
    );
    if (existing.length > 0) {
      return res.json({ success: false, message: "Email already registered" });
    }
    const hashed = await bcrypt.hash(password, 10);
    const [result] = await db.execute(
      "INSERT INTO users (name, email, password, phone) VALUES (?, ?, ?, ?)",
      [name, email, hashed, phone || null],
    );
    const user = { id: result.insertId, name, email, role: "user", avatar: null, phone: phone || null, address: null };
    req.session.user = user;
    res.json({ success: true, message: "Account created!", user });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "Registration failed" });
  }
});

// Login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const [rows] = await db.execute("SELECT * FROM users WHERE email = ?", [
      email,
    ]);
    if (rows.length === 0) {
      return res.json({ success: false, message: "Invalid email or password" });
    }
    const user = rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.json({ success: false, message: "Invalid email or password" });
    }
    req.session.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      phone: user.phone,
      address: user.address
    };
    res.json({ success: true, user: req.session.user });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "Login failed" });
  }
});

// Logout
router.post("/logout", (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// Get current user
router.get("/me", requireAuth, (req, res) => {
  res.json({ success: true, user: req.session.user });
});

// Update profile
router.put("/profile", requireAuth, upload.single("avatar"), async (req, res) => {
  try {
    const { name, phone, address } = req.body;
    let avatarPath = req.session.user.avatar; // Keep current avatar by default

    // If a new file was uploaded, construct the path
    if (req.file) {
      avatarPath = "/uploads/profiles/" + req.file.filename;
    }

    await db.execute(
      "UPDATE users SET name = ?, phone = ?, address = ?, avatar = ? WHERE id = ?",
      [name, phone, address, avatarPath, req.session.user.id],
    );

    // Update session
    req.session.user.name = name;
    req.session.user.phone = phone;
    req.session.user.address = address;
    req.session.user.avatar = avatarPath;

    res.json({ success: true, message: "Profile updated", user: req.session.user });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "Update failed" });
  }
});

module.exports = router;
