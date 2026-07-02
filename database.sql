-- TechStore Database Schema
-- Run this SQL in your MySQL server

CREATE DATABASE IF NOT EXISTS techstore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE techstore;

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('user','admin') DEFAULT 'user',
  avatar VARCHAR(255) DEFAULT NULL,
  phone VARCHAR(20) DEFAULT NULL,
  address TEXT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Categories table
CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  icon VARCHAR(50) DEFAULT 'box',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Products table
CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  slug VARCHAR(200) UNIQUE NOT NULL,
  description TEXT,
  short_desc VARCHAR(500),
  price DECIMAL(10,2) NOT NULL,
  discount_price DECIMAL(10,2) DEFAULT NULL,
  stock INT DEFAULT 0,
  category_id INT,
  brand VARCHAR(100),
  image VARCHAR(255) DEFAULT NULL,
  images JSON DEFAULT NULL,
  specs JSON DEFAULT NULL,
  rating DECIMAL(3,2) DEFAULT 0,
  review_count INT DEFAULT 0,
  is_featured TINYINT(1) DEFAULT 0,
  status ENUM('active','inactive') DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
);

-- Orders table
CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(20) UNIQUE NOT NULL,
  user_id INT NOT NULL,
  total DECIMAL(10,2) NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  shipping DECIMAL(10,2) DEFAULT 0,
  tax DECIMAL(10,2) DEFAULT 0,
  status ENUM('pending','processing','shipped','delivered','cancelled') DEFAULT 'pending',
  payment_method VARCHAR(50) DEFAULT 'qr',
  payment_status ENUM('pending','paid','failed') DEFAULT 'pending',
  shipping_address TEXT,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Order items table
CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  name VARCHAR(200) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  quantity INT NOT NULL,
  image VARCHAR(255),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
);

-- Favorites table
CREATE TABLE IF NOT EXISTS favorites (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_fav (user_id, product_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- Reviews table
CREATE TABLE IF NOT EXISTS reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- Cart table (persistent cart)
CREATE TABLE IF NOT EXISTS cart (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_cart (user_id, product_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

-- Seed: Categories
INSERT INTO categories (name, slug, icon) VALUES
('PC Components', 'pc-components', 'cpu'),
('Keyboards', 'keyboards', 'keyboard'),
('Mice', 'mice', 'mouse-pointer'),
('Graphics Cards', 'graphics-cards', 'monitor'),
('Laptops', 'laptops', 'laptop'),
('Monitors', 'monitors', 'tv'),
('Headsets', 'headsets', 'headphones'),
('Storage', 'storage', 'hard-drive');

-- Seed: Admin user (password: admin123)
INSERT INTO users (name, email, password, role) VALUES
('Admin', 'admin@techstore.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin');

-- Seed: Products
INSERT INTO products (name, slug, description, short_desc, price, discount_price, stock, category_id, brand, image, specs, is_featured) VALUES
('Mechanical Gaming Keyboard RGB', 'mechanical-gaming-keyboard-rgb', 'Professional mechanical keyboard with Cherry MX switches and full RGB backlighting. Perfect for gaming and typing enthusiasts who demand the best tactile feedback.', 'RGB mechanical keyboard with Cherry MX switches', 89.99, 69.99, 150, 2, 'Corsair', 'https://images.unsplash.com/photo-1541140532154-b024d705b90a?w=500', '{"switches":"Cherry MX Red","layout":"TKL","backlight":"RGB","connectivity":"USB-C","battery":null}', 1),
('Pro Gaming Mouse 16000 DPI', 'pro-gaming-mouse-16000-dpi', 'Ultra-precise gaming mouse with 16000 DPI sensor, 7 programmable buttons, and ergonomic design for extended gaming sessions.', 'High-precision gaming mouse with 16000 DPI', 59.99, 44.99, 200, 3, 'Logitech', 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=500', '{"dpi":"16000","buttons":7,"weight":"95g","sensor":"HERO 25K","rgb":true}', 1),
('NVIDIA RTX 4070 Super 12GB', 'nvidia-rtx-4070-super-12gb', 'Next-generation GPU with DLSS 3 and ray tracing support. Dominate 1440p gaming with this powerhouse graphics card.', 'RTX 4070 Super with 12GB GDDR6X memory', 599.99, 549.99, 45, 4, 'NVIDIA', 'https://images.unsplash.com/photo-1591488320449-011701bb6704?w=500', '{"memory":"12GB GDDR6X","cores":7168,"tdp":"220W","ports":"3x DP 1.4, 1x HDMI 2.1","dlss":"3.5"}', 1),
('ASUS ROG Gaming Laptop 15"', 'asus-rog-gaming-laptop-15', 'Powerful gaming laptop with RTX 4060, Intel i7-13700H, 16GB RAM, and 144Hz display for on-the-go gaming performance.', 'ROG gaming laptop with RTX 4060 and 144Hz', 1299.99, 1149.99, 30, 5, 'ASUS', 'https://images.unsplash.com/photo-1603302576837-37561b2e2302?w=500', '{"cpu":"Intel i7-13700H","gpu":"RTX 4060","ram":"16GB DDR5","storage":"512GB NVMe","display":"15.6\\" 144Hz FHD"}', 1),
('AMD Ryzen 9 7900X Processor', 'amd-ryzen-9-7900x', 'High-performance 12-core processor with PCIe 5.0 support. Ideal for gaming, streaming, and content creation workloads.', '12-core Ryzen 9 for extreme performance', 399.99, 349.99, 80, 1, 'AMD', 'https://images.unsplash.com/photo-1555617778-02518510b9b5?w=500', '{"cores":12,"threads":24,"base_clock":"4.7 GHz","boost_clock":"5.6 GHz","tdp":"170W","socket":"AM5"}', 1),
('Samsung 27" 4K 144Hz Monitor', 'samsung-27-4k-144hz-monitor', 'Stunning 4K IPS display with 144Hz refresh rate and 1ms GTG response time. HDR600 support for breathtaking visuals.', '27" 4K IPS monitor with 144Hz and HDR600', 449.99, 399.99, 60, 6, 'Samsung', 'https://images.unsplash.com/photo-1527443224154-c4a573d5af39?w=500', '{"panel":"IPS","resolution":"3840x2160","refresh":"144Hz","response":"1ms","hdr":"HDR600","ports":"2x HDMI 2.1, 1x DP 1.4"}', 1),
('WD Black SN850X 1TB NVMe', 'wd-black-sn850x-1tb', 'Ultra-fast PCIe 4.0 NVMe SSD with 7300 MB/s read speeds. Perfect for PS5 expansion and high-end PC builds.', 'PCIe 4.0 NVMe SSD with 7300 MB/s read speed', 119.99, 99.99, 120, 8, 'Western Digital', 'https://images.unsplash.com/photo-1601737487795-dab272f52420?w=500', '{"capacity":"1TB","interface":"PCIe 4.0 NVMe","read":"7300 MB/s","write":"6600 MB/s","form_factor":"M.2 2280"}', 0),
('HyperX Cloud III Gaming Headset', 'hyperx-cloud-iii-gaming-headset', 'Premium gaming headset with 53mm angled drivers, DTS Headphone:X Spatial Audio, and ultra-comfortable memory foam ear cushions.', 'Flagship gaming headset with spatial audio', 99.99, 79.99, 90, 7, 'HyperX', 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500', '{"drivers":"53mm angled","connectivity":"USB + 3.5mm","frequency":"10Hz-21kHz","microphone":"detachable","surround":"DTS 7.1"}', 0),
('Corsair Vengeance DDR5 32GB', 'corsair-vengeance-ddr5-32gb', '32GB DDR5 kit running at 5600MHz with Intel XMP 3.0 support. Low latency design for ultimate gaming performance.', '32GB DDR5 5600MHz gaming RAM kit', 129.99, 109.99, 100, 1, 'Corsair', 'https://images.unsplash.com/photo-1562976540-1502c2145851?w=500', '{"capacity":"32GB (2x16GB)","speed":"DDR5-5600","latency":"CL36","voltage":"1.25V","xmp":"XMP 3.0"}', 0),
('Logitech MX Master 3S Mouse', 'logitech-mx-master-3s', 'The ultimate productivity mouse with MagSpeed electromagnetic scrolling, 8K DPI sensor, and quiet clicks. Works on any surface including glass.', 'Premium productivity mouse with 8000 DPI', 99.99, 89.99, 75, 3, 'Logitech', 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?w=500', '{"dpi":"8000","buttons":7,"battery":"70 days","scroll":"MagSpeed","connectivity":"Bluetooth + USB-C"}', 0),
('Keychron K2 Pro Wireless Keyboard', 'keychron-k2-pro-wireless', 'Compact 75% wireless mechanical keyboard with hot-swappable switches, per-key RGB, and Mac/Windows compatibility.', '75% hot-swap wireless mechanical keyboard', 99.99, 84.99, 65, 2, 'Keychron', 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=500', '{"layout":"75%","switches":"Gateron G Pro","wireless":"Bluetooth 5.1","battery":"4000mAh","hotswap":true}', 0),
('MSI RTX 4060 Ti Gaming X Trio', 'msi-rtx-4060-ti-gaming-x', 'Excellent 1080p/1440p GPU with DLSS 3 support, triple-fan cooling, and factory overclock for extra performance headroom.', 'RTX 4060 Ti with triple-fan cooling', 449.99, 419.99, 55, 4, 'MSI', 'https://images.unsplash.com/photo-1592664474496-8f2227db4f5e?w=500', '{"memory":"8GB GDDR6","cores":4352,"tdp":"165W","ports":"3x DP 1.4a, 1x HDMI 2.1","cooling":"Triple Fan"}', 0);