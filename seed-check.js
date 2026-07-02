const mysql = require("mysql2/promise");
require("dotenv").config();
const fs = require("fs");
const path = require("path");

async function run() {
  const connectionConfig = {
    host: process.env.DB_HOST || "localhost",
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
  };

  console.log("Connecting to MySQL at " + connectionConfig.host + "...");
  let connection;
  try {
    connection = await mysql.createConnection(connectionConfig);
    console.log("✅ Connected to MySQL server successfully!");
  } catch (err) {
    console.error("❌ Failed to connect to MySQL server. Please make sure MySQL is running and your .env credentials are correct.");
    console.error("Error details:", err.message);
    process.exit(1);
  }

  try {
    // 1. Create database if not exists
    console.log("Ensuring database '" + (process.env.DB_NAME || "techstore") + "' exists...");
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME || "techstore"}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    await connection.query(`USE \`${process.env.DB_NAME || "techstore"}\`;`);

    // 2. Read database.sql schema and seed it if needed
    console.log("Checking if products table exists...");
    const [tables] = await connection.query("SHOW TABLES LIKE 'products'");
    
    if (tables.length === 0) {
      console.log("Table 'products' does not exist. Initializing database schema from database.sql...");
      const sqlFile = fs.readFileSync(path.join(__dirname, "database.sql"), "utf8");
      
      // Split the statements by semicolon
      const statements = sqlFile
        .split(/;(?=(?:[^'"`]*['"`][^'"`]*['"`])*[^'"`]*$)/)
        .map(s => s.trim())
        .filter(s => s.length > 0);

      for (const statement of statements) {
        try {
          await connection.query(statement);
        } catch (e) {
          if (!statement.includes("INSERT INTO")) {
            console.warn("Notice executing statement:", e.message);
          }
        }
      }
      console.log("✅ Database initialized and seeded successfully!");
    } else {
      console.log("✅ Database schema already exists.");
    }

    // 3. Fetch products to verify
    console.log("\nFetching products from database...");
    const [products] = await connection.query("SELECT id, name, price, stock, brand FROM products");
    console.log(`\nFound ${products.length} products in database:`);
    console.table(products);

  } catch (err) {
    console.error("❌ Database operation failed:", err.message);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

run();
