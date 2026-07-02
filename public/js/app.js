// ===== TechStore SPA JavaScript =====

// const API_BASE = window.location.port === "3000" || window.location.port === "" && window.location.hostname === "localhost" ? "" : "http://localhost:3000";
const API_BASE = "";

const API = {
  async request(url, options = {}) {
    try {
      const isFormData = options.body instanceof FormData;
      const headers = isFormData ? {} : { "Content-Type": "application/json" };
      
      const res = await fetch(API_BASE + url, {
        headers,
        credentials: "include",
        ...options,
        body: isFormData ? options.body : (options.body ? JSON.stringify(options.body) : undefined),
      });
      return await res.json();
    } catch (e) {
      console.error("API Error:", e);
      return { success: false, message: "Network error" };
    }
  },
  get: (url) => API.request(url),
  post: (url, body) => API.request(url, { method: "POST", body }),
  put: (url, body) => API.request(url, { method: "PUT", body }),
  delete: (url) => API.request(url, { method: "DELETE" }),
};

// ===== STATE =====
let state = {
  user: null,
  cart: [],
  favorites: [],
  compareList: [],
  currentPage: "home",
  products: [],
  categories: [],
  currentProduct: null,
  searchDebounce: null,
};

// ===== INIT =====
async function init() {
  applyTheme();
  await checkAuth();
  await loadCategories();
  renderPage();
  setupEventListeners();
  if (state.user) {
    await loadCart();
    await loadFavorites();
  }
}

// ===== THEME =====
function applyTheme() {
  const theme = localStorage.getItem("theme") || "light";
  document.documentElement.setAttribute("data-theme", theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme");
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("theme", next);
  const btn = document.getElementById("themeBtn");
  if (btn) btn.innerHTML = next === "dark" ? getSVG("sun") : getSVG("moon");
}

// ===== AUTH =====
async function checkAuth() {
  const data = await API.get("/api/session");
  state.user = data.user || null;
  updateNavAuth();
}

function updateNavAuth() {
  const authBtns = document.getElementById("authBtns");
  const userMenu = document.getElementById("userMenu");
  if (!authBtns || !userMenu) return;
  if (state.user) {
    authBtns.style.display = "none";
    userMenu.style.display = "flex";
    const uname = document.getElementById("userName");
    if (uname) uname.textContent = state.user.name.split(" ")[0];
    
    const avatarContainer = document.getElementById("navAvatarContainer");
    if (avatarContainer) {
      if (state.user.avatar) {
        avatarContainer.innerHTML = `<img src="${state.user.avatar}" style="width:100%;height:100%;object-fit:cover;">`;
      } else {
        avatarContainer.innerHTML = `<i class="fa-solid fa-user"></i>`;
      }
    }
  } else {
    authBtns.style.display = "flex";
    userMenu.style.display = "none";
  }
}

async function login(email, password) {
  showLoading("loginBtn", "Signing in...");
  const data = await API.post("/api/auth/login", { email, password });
  hideLoading("loginBtn", "Sign In");
  if (data.success) {
    state.user = data.user;
    updateNavAuth();
    closeModal("loginModal");
    showToast("Welcome back, " + data.user.name + "!", "success");
    await loadCart();
    await loadFavorites();
    if (state.currentPage === "admin" && data.user.role !== "admin")
      navigate("home");
    else renderPage();
  } else {
    showToast(data.message, "error");
  }
}

// ===== PHONE VALIDATION (Cambodian formats) =====
// Accepted:
//   0xxxxxxxxx          (local, 9-10 digits after 0)
//   +855 xxxxxxxx       (international with +)
//   855xxxxxxxx         (international without +)
function normalizePhone(raw) {
  if (!raw) return "";
  // Strip all spaces, dashes, parentheses, dots
  let cleaned = raw.replace(/[\s\-().]/g, "");
  // Remove leading + for processing
  if (cleaned.startsWith("+")) cleaned = cleaned.slice(1);
  // 855xxxxxxxx → store as +855 xxxxxxxx
  if (cleaned.startsWith("855") && cleaned.length >= 11) {
    return "+855 " + cleaned.slice(3);
  }
  // 0xxxxxxxxx → store as +855 xxxxxxxxx
  if (cleaned.startsWith("0") && cleaned.length >= 9) {
    return "+855 " + cleaned.slice(1);
  }
  return raw.trim(); // return as-is if unknown format
}

function isValidPhone(raw) {
  if (!raw || raw.trim() === "") return true; // optional field
  const cleaned = raw.replace(/[\s\-().+]/g, "");
  // Must be digits only after stripping
  if (!/^\d+$/.test(cleaned)) return false;
  // Local: 0 + 8 or 9 digits = 9 or 10 chars total
  if (/^0\d{8,9}$/.test(cleaned)) return true;
  // International: 855 + 8 or 9 digits = 11 or 12 chars
  if (/^855\d{8,9}$/.test(cleaned)) return true;
  return false;
}

function validatePhone(input) {
  const hint = document.getElementById("phoneHint");
  const val = input.value.trim();
  if (!val) {
    // Empty is fine (optional)
    input.style.borderColor = "";
    if (hint) { hint.style.color = "var(--text-muted)"; hint.querySelector("i").className = "fa-solid fa-circle-info"; }
    return true;
  }
  if (isValidPhone(val)) {
    input.style.borderColor = "var(--success)";
    if (hint) {
      hint.style.color = "var(--success)";
      hint.querySelector("i").className = "fa-solid fa-circle-check";
    }
    return true;
  } else {
    input.style.borderColor = "var(--danger)";
    if (hint) {
      hint.style.color = "var(--danger)";
      hint.querySelector("i").className = "fa-solid fa-circle-xmark";
    }
    return false;
  }
}

async function register(name, email, password, phone) {
  // Validate phone before sending
  const phoneInput = document.getElementById("regPhone");
  if (phone && !isValidPhone(phone)) {
    showToast("Please enter a valid phone number (e.g. 0213362075 or +855 98765433)", "error");
    if (phoneInput) phoneInput.style.borderColor = "var(--danger)";
    return;
  }
  const normalizedPhone = normalizePhone(phone);
  showLoading("registerBtn", "Creating account...");
  const data = await API.post("/api/auth/register", {
    name,
    email,
    password,
    phone: normalizedPhone || null,
  });
  hideLoading("registerBtn", "Create Account");
  if (data.success) {
    state.user = data.user;
    updateNavAuth();
    closeModal("registerModal");
    showToast("Account created! Welcome, " + name + "!", "success");
    await loadCart();
    renderPage();
  } else {
    showToast(data.message, "error");
  }
}

async function logout() {
  await API.post("/api/auth/logout");
  state.user = null;
  state.cart = [];
  state.favorites = [];
  updateNavAuth();
  updateCartBadge();
  navigate("home");
  showToast("Logged out successfully", "info");
}

// ===== NAVIGATION =====
function navigate(page, params = {}) {
  state.currentPage = page;
  state.pageParams = params;
  history.pushState({ page, params }, "", "#" + page);
  renderPage();
  window.scrollTo({ top: 0, behavior: "smooth" });
  closeMobileNav();
}

function renderPage() {
  const main = document.getElementById("main");
  if (!main) return;

  // Update active nav
  document
    .querySelectorAll(".nav-links a, .admin-nav-link")
    .forEach((a) => a.classList.remove("active"));
  const activeLink = document.querySelector(
    `[data-page="${state.currentPage}"]`,
  );
  if (activeLink) activeLink.classList.add("active");

  switch (state.currentPage) {
    case "home":
      renderHome();
      break;
    case "products":
      renderProductsPage();
      break;
    case "product":
      renderProductDetail();
      break;
    case "cart":
      renderCartPage();
      break;
    case "checkout":
      renderCheckout();
      break;
    case "orders":
      renderOrdersPage();
      break;
    case "favorites":
      renderFavoritesPage();
      break;
    case "about":
      renderAbout();
      break;
    case "services":
      renderServices();
      break;
    case "contact":
      renderContact();
      break;
    case "admin":
      renderAdmin();
      break;
    case "admin-products":
      renderAdminProducts();
      break;
    case "admin-categories":
      renderAdminCategories();
      break;
    case "admin-users":
      renderAdminUsers();
      break;
    case "admin-orders":
      renderAdminOrders();
      break;
    case "profile":
      renderProfile();
      break;
    default:
      renderHome();
  }
}

// ===== HOME =====
async function renderHome() {
  const main = document.getElementById("main");
  main.innerHTML = `
    <section class="hero">
      <div class="hero-container">
        <div class="hero-content">
          <div class="chip" style="margin-bottom:1rem">New Arrivals</div>
          <h1>The Ultimate <span>Tech Store</span> for Enthusiasts</h1>
          <p>Discover the latest PC components, peripherals, and accessories. Build your dream setup with our curated selection of top-tier gear.</p>
          <div class="hero-actions">
            <button class="btn btn-primary btn-lg" onclick="navigate('products')">
              ${getSVG("grid")} Shop Now
            </button>
            <button class="btn btn-outline btn-lg" onclick="navigate('about')">
              Learn More
            </button>
          </div>
          <div class="hero-stats">
            <div class="hero-stat"><h3>500+</h3><p>Products</p></div>
            <div class="hero-stat"><h3>50K+</h3><p>Customers</p></div>
            <div class="hero-stat"><h3>4.9★</h3><p>Rating</p></div>
          </div>
        </div>
        <div class="hero-visual" id="heroVisual">
          <div class="loading-spinner"></div>
        </div>
      </div>
    </section>

    <section class="section" style="background: var(--bg-secondary)">
      <div class="section-container">
        <div class="section-header">
          <h2>Shop by <span>Category</span></h2>
          <button class="btn btn-outline btn-sm" onclick="navigate('products')">View All</button>
        </div>
        <div class="categories-grid" id="categoriesGrid">
          ${skeletonGrid(8, 140)}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="section-container">
        <div class="section-header">
          <h2>Featured <span>Products</span></h2>
          <button class="btn btn-outline btn-sm" onclick="navigate('products')">View More</button>
        </div>
        <div class="products-grid" id="featuredGrid">
          ${skeletonGrid(4, 260, 280)}
        </div>
      </div>
    </section>

    <section class="section" style="background: var(--bg-secondary)">
      <div class="section-container">
        <div class="section-header">
          <h2>Latest <span>Arrivals</span></h2>
          <button class="btn btn-outline btn-sm" onclick="navigate('products')">View All</button>
        </div>
        <div class="products-grid" id="latestGrid">
          ${skeletonGrid(8, 260, 280)}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="section-container" style="text-align:center">
        <h2 style="font-family:Syne;font-size:2rem;font-weight:800;margin-bottom:1rem">Why Choose <span style="color:var(--accent)">TechStore?</span></h2>
        <p style="color:var(--text-muted);max-width:600px;margin:0 auto 3rem;line-height:1.8">We deliver the best tech products with unmatched quality and service.</p>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:1.5rem">
          ${[
            "Free Shipping over $100|truck|Orders over $100 ship free",
            "30-Day Returns|refresh|Hassle-free return policy",
            "Secure Payments|shield|256-bit SSL encryption",
            "24/7 Support|headphones|Expert help anytime",
          ]
            .map((f) => {
              const [title, icon, desc] = f.split("|");
              return `<div class="stat-card" style="text-align:center">
              <div class="category-icon" style="margin:0 auto 1rem">${getSVG(icon)}</div>
              <h3 style="font-weight:700;margin-bottom:0.5rem">${title}</h3>
              <p style="font-size:0.85rem;color:var(--text-muted)">${desc}</p>
            </div>`;
            })
            .join("")}
        </div>
      </div>
    </section>
  `;

  loadHeroProducts();
  renderCategories();
  loadFeaturedProducts();
  loadLatestProducts();
}

async function loadHeroProducts() {
  const data = await API.get("/api/products?featured=1&limit=4");
  const el = document.getElementById("heroVisual");
  if (!el || !data.success) return;
  el.innerHTML = (data.products || [])
    .slice(0, 4)
    .map(
      (p) => `
    <div class="hero-card" onclick="navigate('product',{slug:'${p.slug}'})">
      <img src="${p.image || "https://via.placeholder.com/200"}" alt="${p.name}" loading="lazy">
      <h4>${p.name.substring(0, 30)}...</h4>
      <div class="price">$${parseFloat(p.discount_price || p.price).toFixed(2)}</div>
    </div>
  `,
    )
    .join("");
}

async function loadFeaturedProducts() {
  const data = await API.get("/api/products?featured=1&limit=4");
  const el = document.getElementById("featuredGrid");
  if (!el) return;
  el.innerHTML = data.success
    ? data.products.map(renderProductCard).join("")
    : "<p>Failed to load</p>";
}

async function loadLatestProducts() {
  const data = await API.get("/api/products?limit=8");
  const el = document.getElementById("latestGrid");
  if (!el) return;
  el.innerHTML = data.success
    ? data.products.map(renderProductCard).join("")
    : "";
}

// ===== CATEGORIES =====
function renderCategoryIcon(iconName, isSidebar = false) {
  if (!iconName) return getSVG("box");
  if (iconName.startsWith("fa-") || iconName.includes(" ")) {
    return `<i class="${iconName}" style="font-size:${isSidebar ? "1rem" : "1.5rem"}; width: 18px; display: inline-flex; justify-content: center; align-items: center;"></i>`;
  }
  return getSVG(iconName);
}

async function loadCategories() {
  const data = await API.get("/api/products/meta/categories");
  if (data.success) state.categories = data.categories;
}

function renderCategories() {
  const el = document.getElementById("categoriesGrid");
  if (!el) return;
  const icons = {
    "PC Components": "cpu",
    Keyboards: "keyboard",
    Mice: "mouse-pointer",
    "Graphics Cards": "monitor",
    Laptops: "laptop",
    Monitors: "tv",
    Headsets: "headphones",
    Storage: "hard-drive",
  };
  el.innerHTML = state.categories
    .map(
      (cat) => `
    <a class="category-card" onclick="navigate('products',{category:'${cat.slug}'})" href="javascript:void(0)">
      <div class="category-icon">${renderCategoryIcon(cat.icon || icons[cat.name])}</div>
      <h3>${cat.name}</h3>
      <p>${cat.product_count} items</p>
    </a>
  `,
    )
    .join("");
}

// ===== PRODUCTS PAGE =====
async function renderProductsPage() {
  const params = state.pageParams || {};
  const main = document.getElementById("main");
  main.innerHTML = `
    <div style="padding-top:88px"></div>
    <section class="section">
      <div class="section-container">
        <div style="display:flex;gap:2rem;align-items:start">
          <aside style="width:220px;flex-shrink:0">
            <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius-lg);padding:1.5rem;position:sticky;top:88px">
              <h3 style="font-weight:700;margin-bottom:1rem">Categories</h3>
              <div style="display:flex;flex-direction:column;gap:0.25rem">
                <button class="category-card" style="text-align:left;padding:0.6rem 0.75rem;display:flex;align-items:center;gap:0.5rem;font-size:0.85rem;${!params.category ? "border-color:var(--accent);background:var(--accent-light);color:var(--accent)" : ""}" onclick="navigate('products',{})">
                  ${getSVG("grid")} All Products
                </button>
                ${state.categories
                  .map(
                    (cat) => `
                  <button class="category-card" style="text-align:left;padding:0.6rem 0.75rem;display:flex;align-items:center;gap:0.5rem;font-size:0.85rem;${params.category === cat.slug ? "border-color:var(--accent);background:var(--accent-light);color:var(--accent)" : ""}" onclick="navigate('products',{category:'${cat.slug}'})">
                    ${renderCategoryIcon(cat.icon || "box", true)} ${cat.name} <span style="margin-left:auto;font-size:0.7rem;color:var(--text-muted)">${cat.product_count}</span>
                  </button>
                `,
                  )
                  .join("")}
              </div>
            </div>
          </aside>
          <div style="flex:1">
            <div class="products-filters">
              <div style="flex:1">
                <h2 style="font-family:Syne;font-weight:800;font-size:1.5rem">${params.category ? state.categories.find((c) => c.slug === params.category)?.name || "Products" : "All Products"}</h2>
              </div>
              <select class="filter-select" id="sortSelect" onchange="applySort(this.value)">
                <option value="">Sort by</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="rating">Top Rated</option>
                <option value="name">Name A-Z</option>
              </select>
            </div>
            <div class="products-grid" id="productsGrid">
              ${skeletonGrid(12, 260, 280)}
            </div>
            <div id="productsPagination"></div>
          </div>
        </div>
      </div>
    </section>
  `;
  await fetchProducts(1);
}

let currentFilters = { page: 1, sort: "", category: "", search: "" };

async function fetchProducts(page = 1) {
  const params = state.pageParams || {};
  const sort = document.getElementById("sortSelect")?.value || "";
  const url = `/api/products?page=${page}&limit=12${params.category ? "&category=" + params.category : ""}${sort ? "&sort=" + sort : ""}`;
  const data = await API.get(url);
  const grid = document.getElementById("productsGrid");
  if (!grid) return;
  if (!data.success || !data.products.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><p>No products found</p></div>`;
    return;
  }
  grid.innerHTML = data.products.map(renderProductCard).join("");
  renderPagination(data.page, data.pages, (page) => fetchProducts(page));
}

function applySort() {
  fetchProducts(1);
}

function renderPagination(current, total, callback) {
  const el = document.getElementById("productsPagination");
  if (!el || total <= 1) return;
  let html = '<div class="pagination">';
  for (let i = 1; i <= total; i++) {
    html += `<button class="page-btn ${i === current ? "active" : ""}" onclick="(${callback})(${i})">${i}</button>`;
  }
  html += "</div>";
  el.innerHTML = html;
}

// ===== PRODUCT CARD =====
function renderProductCard(p) {
  const price = parseFloat(p.discount_price || p.price);
  const orig = parseFloat(p.price);
  const discount = p.discount_price
    ? Math.round((1 - p.discount_price / p.price) * 100)
    : 0;
  const stars = renderStars(p.rating || 0);
  const inFav = state.favorites.some((f) => f.id === p.id);
  const inCompare = state.compareList.some((c) => c.id === p.id);

  return `
    <div class="product-card" style="animation-delay:${Math.random() * 0.3}s">
      ${discount > 0 ? `<div class="product-badge badge-sale">-${discount}%</div>` : ""}
      <div class="product-image-wrap">
        <img src="${p.image || "https://via.placeholder.com/300"}" alt="${p.name}" loading="lazy">
        <div class="product-overlay">
          <button class="overlay-btn" onclick="event.stopPropagation();toggleFavorite(${p.id})" title="Add to Favorites" style="${inFav ? "background:var(--accent);color:white" : ""}">
            ${getSVG("heart")}
          </button>
          <button class="overlay-btn" onclick="event.stopPropagation();navigate('product',{slug:'${p.slug}'})" title="Quick View">
            ${getSVG("eye")}
          </button>
          <button class="overlay-btn" onclick="event.stopPropagation();toggleCompare(${JSON.stringify(p).replace(/"/g, "&quot;")})" title="Compare" style="${inCompare ? "background:var(--warning);color:white" : ""}">
            ${getSVG("git-compare")}
          </button>
        </div>
      </div>
      <div class="product-info" onclick="navigate('product',{slug:'${p.slug}'})" style="cursor:pointer">
        <div class="product-category">${p.category_name || "General"}</div>
        <div class="product-name">${p.name}</div>
        <div class="product-rating">
          <div class="stars">${stars}</div>
          <span class="rating-count">(${p.review_count || 0})</span>
        </div>
        <div class="product-price">
          <span class="price-current">$${price.toFixed(2)}</span>
          ${p.discount_price ? `<span class="price-original">$${orig.toFixed(2)}</span>` : ""}
          ${discount > 0 ? `<span class="price-save">Save ${discount}%</span>` : ""}
        </div>
        <div class="product-footer">
          <div class="stock-indicator">
            <div class="stock-dot ${p.stock > 10 ? "in" : p.stock > 0 ? "low" : "out"}"></div>
            <span style="font-size:0.75rem;color:var(--text-muted)">${p.stock > 10 ? "In Stock" : p.stock > 0 ? `Only ${p.stock} left` : "Out of Stock"}</span>
          </div>
          <button class="btn btn-primary btn-sm" style="margin-left:auto" onclick="event.stopPropagation();addToCart(${p.id})" ${p.stock === 0 ? "disabled" : ""}>
            ${getSVG("shopping-cart")} Add
          </button>
        </div>
      </div>
    </div>
  `;
}

// ===== PRODUCT DETAIL =====
async function renderProductDetail() {
  const main = document.getElementById("main");
  const slug = state.pageParams?.slug;
  main.innerHTML = `<div style="padding-top:88px"><div class="loading-spinner"></div></div>`;
  const data = await API.get(`/api/products/${slug}`);
  if (!data.success) {
    main.innerHTML =
      '<div class="empty-state"><h3>Product not found</h3></div>';
    return;
  }
  const p = data.product;
  state.currentProduct = p;
  const price = parseFloat(p.discount_price || p.price);
  const specs = p.specs
    ? typeof p.specs === "string"
      ? JSON.parse(p.specs)
      : p.specs
    : {};

  main.innerHTML = `
    <div style="padding-top:88px"></div>
    <section class="section">
      <div class="section-container">
        <div style="margin-bottom:1rem;font-size:0.875rem;color:var(--text-muted)">
          <a href="javascript:void(0)" onclick="navigate('home')" style="color:var(--text-muted)">Home</a> / 
          <a href="javascript:void(0)" onclick="navigate('products')" style="color:var(--text-muted)">Products</a> / 
          <span style="color:var(--text-primary)">${p.name}</span>
        </div>
        <div class="product-detail">
          <div>
            <div class="product-gallery-main">
              <img src="${p.image || "https://via.placeholder.com/500"}" alt="${p.name}" id="mainImg">
            </div>
          </div>
          <div class="product-detail-info">
            <div class="chip">${p.category_name}</div>
            <h1 style="margin-top:0.75rem">${p.name}</h1>
            <div style="color:var(--text-muted);font-size:0.85rem;margin-bottom:0.5rem">By ${p.brand}</div>
            <div class="product-rating" style="margin-bottom:1rem">
              <div class="stars">${renderStars(p.rating)}</div>
              <span>(${p.review_count} reviews)</span>
            </div>
            <div class="product-price" style="font-size:1.1rem;margin-bottom:1.5rem">
              <span class="price-current" style="font-size:2rem">$${price.toFixed(2)}</span>
              ${p.discount_price ? `<span class="price-original" style="font-size:1.2rem">$${parseFloat(p.price).toFixed(2)}</span>` : ""}
            </div>
            <p style="color:var(--text-secondary);line-height:1.8;margin-bottom:1.5rem">${p.description}</p>
            
            ${
              Object.keys(specs).length > 0
                ? `
              <div class="product-specs">
                <h3 style="font-weight:700;margin-bottom:1rem">Specifications</h3>
                ${Object.entries(specs)
                  .map(
                    ([k, v]) => `
                  <div class="spec-row">
                    <span class="spec-key">${k.replace(/_/g, " ").toUpperCase()}</span>
                    <span class="spec-val">${v}</span>
                  </div>
                `,
                  )
                  .join("")}
              </div>
            `
                : ""
            }

            <div style="display:flex;align-items:center;gap:0.75rem;margin-bottom:1.5rem">
              <div class="stock-dot ${p.stock > 10 ? "in" : p.stock > 0 ? "low" : "out"}" style="width:10px;height:10px"></div>
              <span style="font-weight:600">${p.stock > 0 ? `In Stock (${p.stock} available)` : "Out of Stock"}</span>
            </div>

            <div style="display:flex;gap:1rem;flex-wrap:wrap">
              <button class="btn btn-primary btn-lg" onclick="addToCart(${p.id})" ${p.stock === 0 ? "disabled" : ""}>
                ${getSVG("shopping-cart")} Add to Cart
              </button>
              <button class="btn btn-outline btn-lg" onclick="toggleFavorite(${p.id})" id="favBtn">
                ${getSVG("heart")} Favorite
              </button>
              <button class="btn btn-outline btn-lg" onclick="toggleCompare(${JSON.stringify(p).replace(/"/g, "&quot;")})">
                ${getSVG("git-compare")} Compare
              </button>
            </div>
          </div>
        </div>

        ${
          data.related?.length > 0
            ? `
          <div style="margin-top:4rem">
            <h2 style="font-family:Syne;font-weight:800;font-size:1.5rem;margin-bottom:1.5rem">Related Products</h2>
            <div class="products-grid">
              ${data.related.map(renderProductCard).join("")}
            </div>
          </div>
        `
            : ""
        }
      </div>
    </section>
  `;

  // Update fav button
  if (state.favorites.some((f) => f.id === p.id)) {
    const btn = document.getElementById("favBtn");
    if (btn) {
      btn.style.borderColor = "var(--danger)";
      btn.style.color = "var(--danger)";
    }
  }
}

// ===== CART =====
async function loadCart() {
  if (!state.user) return;
  const data = await API.get("/api/user/cart");
  if (data.success) state.cart = data.cart;
  updateCartBadge();
}

function updateCartBadge() {
  const badge = document.getElementById("cartBadge");
  const total = state.cart.reduce((s, i) => s + i.quantity, 0);
  if (badge) {
    badge.textContent = total;
    badge.style.display = total > 0 ? "flex" : "none";
  }
}

async function addToCart(productId, qty = 1) {
  if (!state.user) {
    openModal("loginModal");
    showToast("Please login to add to cart", "info");
    return;
  }
  const data = await API.post(`/api/user/cart/${productId}`, { quantity: qty });
  if (data.success) {
    await loadCart();
    showToast("Added to cart!", "success");
    animateCartBtn();
  } else showToast(data.message || "Failed", "error");
}

function animateCartBtn() {
  const btn = document.getElementById("cartBtn");
  if (btn) {
    btn.style.transform = "scale(1.3)";
    setTimeout(() => (btn.style.transform = ""), 300);
  }
}

async function updateCartQty(productId, qty) {
  await API.put(`/api/user/cart/${productId}`, { quantity: qty });
  await loadCart();
  renderCartSidebar();
}

async function removeFromCart(productId) {
  await API.delete(`/api/user/cart/${productId}`);
  await loadCart();
  renderCartSidebar();
}

function openCartSidebar() {
  renderCartSidebar();
  document.getElementById("cartSidebar")?.classList.add("open");
  document.getElementById("sidebarOverlay")?.classList.add("open");
}

function closeCartSidebar() {
  document.getElementById("cartSidebar")?.classList.remove("open");
  document.getElementById("sidebarOverlay")?.classList.remove("open");
}

function renderCartSidebar() {
  const el = document.getElementById("cartItems");
  if (!el) return;
  if (!state.cart.length) {
    el.innerHTML = `<div class="empty-state"><p>Your cart is empty</p></div>`;
    document.getElementById("cartSubtotal").textContent = "$0.00";
    return;
  }
  el.innerHTML = state.cart
    .map((item) => {
      const price = parseFloat(item.discount_price || item.price);
      return `
      <div class="cart-item">
        <img src="${item.image || "https://via.placeholder.com/80"}" alt="${item.name}">
        <div class="cart-item-info">
          <div class="cart-item-name">${item.name}</div>
          <div class="cart-item-price">$${(price * item.quantity).toFixed(2)}</div>
          <div class="qty-control">
            <button class="qty-btn" onclick="updateCartQty(${item.product_id}, ${item.quantity - 1})">−</button>
            <span class="qty-num">${item.quantity}</span>
            <button class="qty-btn" onclick="updateCartQty(${item.product_id}, ${item.quantity + 1})" ${item.quantity >= item.stock ? "disabled" : ""}>+</button>
            <button class="qty-btn" style="margin-left:auto;background:var(--danger);color:white;border-color:var(--danger)" onclick="removeFromCart(${item.product_id})">✕</button>
          </div>
        </div>
      </div>
    `;
    })
    .join("");

  const subtotal = state.cart.reduce(
    (s, i) => s + parseFloat(i.discount_price || i.price) * i.quantity,
    0,
  );
  document.getElementById("cartSubtotal").textContent =
    "$" + subtotal.toFixed(2);
}

function renderCartPage() {
  const main = document.getElementById("main");
  main.innerHTML = `
    <div style="padding-top:88px"></div>
    <section class="section">
      <div class="section-container">
        <h2 style="font-family:Syne;font-weight:800;font-size:2rem;margin-bottom:2rem">Shopping Cart</h2>
        ${
          !state.user
            ? `<div class="empty-state"><h3>Please login to view your cart</h3><button class="btn btn-primary" onclick="openModal('loginModal')">Login</button></div>`
            : state.cart.length === 0
              ? `<div class="empty-state"><h3>Your cart is empty</h3><button class="btn btn-primary" onclick="navigate('products')">Shop Now</button></div>`
              : `
        <div style="display:grid;grid-template-columns:1fr 380px;gap:2rem;align-items:start">
          <div>
            ${state.cart
              .map((item) => {
                const price = parseFloat(item.discount_price || item.price);
                return `
                <div class="order-card" style="display:flex;gap:1.5rem;align-items:center">
                  <img src="${item.image}" alt="${item.name}" style="width:100px;height:100px;object-fit:cover;border-radius:var(--radius)">
                  <div style="flex:1">
                    <h3 style="font-weight:700;margin-bottom:0.25rem">${item.name}</h3>
                    <p style="color:var(--accent);font-weight:700;font-size:1.1rem">$${(price * item.quantity).toFixed(2)}</p>
                    <div class="qty-control" style="margin-top:0.75rem">
                      <button class="qty-btn" onclick="updateCartQty(${item.product_id},${item.quantity - 1});navigate('cart')">−</button>
                      <span class="qty-num">${item.quantity}</span>
                      <button class="qty-btn" onclick="updateCartQty(${item.product_id},${item.quantity + 1});navigate('cart')">+</button>
                    </div>
                  </div>
                  <div>
                    <p style="font-size:0.85rem;color:var(--text-muted)">$${price.toFixed(2)} each</p>
                    <button class="btn btn-outline btn-sm" style="margin-top:0.5rem;color:var(--danger);border-color:var(--danger)" onclick="removeFromCart(${item.product_id});navigate('cart')">Remove</button>
                  </div>
                </div>
              `;
              })
              .join("")}
          </div>
          <div class="checkout-summary" style="position:sticky;top:88px">
            <h3 style="font-weight:800;font-size:1.2rem;margin-bottom:1.5rem">Order Summary</h3>
            ${(() => {
              const subtotal = state.cart.reduce(
                (s, i) =>
                  s + parseFloat(i.discount_price || i.price) * i.quantity,
                0,
              );
              const ship = subtotal > 100 ? 0 : 9.99;
              const tax = subtotal * 0.1;
              return `
                <div class="cart-total-row"><span>Subtotal</span><span>$${subtotal.toFixed(2)}</span></div>
                <div class="cart-total-row"><span>Shipping</span><span>${ship === 0 ? '<span style="color:var(--success)">Free</span>' : "$" + ship.toFixed(2)}</span></div>
                <div class="cart-total-row"><span>Tax (10%)</span><span>$${tax.toFixed(2)}</span></div>
                <div class="cart-total-row grand"><span>Total</span><span class="price">$${(subtotal + ship + tax).toFixed(2)}</span></div>
              `;
            })()}
            <button class="btn btn-primary btn-block btn-lg" style="margin-top:1.5rem" onclick="navigate('checkout')">Proceed to Checkout</button>
            <button class="btn btn-outline btn-block" style="margin-top:0.75rem" onclick="navigate('products')">Continue Shopping</button>
          </div>
        </div>`
        }
      </div>
    </section>
  `;
}

// ===== CHECKOUT =====
function renderCheckout() {
  if (!state.user) {
    navigate("home");
    openModal("loginModal");
    return;
  }
  if (!state.cart.length) {
    navigate("cart");
    return;
  }

  const subtotal = state.cart.reduce(
    (s, i) => s + parseFloat(i.discount_price || i.price) * i.quantity,
    0,
  );
  const ship = subtotal > 100 ? 0 : 9.99;
  const tax = subtotal * 0.1;
  const total = subtotal + ship + tax;

  const main = document.getElementById("main");
  main.innerHTML = `
    <div style="padding-top:88px"></div>
    <section class="section">
      <div class="section-container">
        <h2 style="font-family:Syne;font-weight:800;font-size:2rem;margin-bottom:2rem">Checkout</h2>
        <div class="checkout-grid">
          <div>
            <div class="order-card">
              <h3 style="font-weight:700;margin-bottom:1.25rem">Shipping Information</h3>
              <div class="form-row">
                <div class="form-group">
                  <label class="form-label">Full Name</label>
                  <input class="form-input" id="chkName" value="${state.user.name}" placeholder="Full Name">
                </div>
                <div class="form-group">
                  <label class="form-label">Phone</label>
                  <input class="form-input" id="chkPhone" placeholder="Phone Number">
                </div>
              </div>
              <div class="form-group">
                <label class="form-label">Address</label>
                <textarea class="form-input" id="chkAddress" rows="3" placeholder="Street, City, Country"></textarea>
              </div>
              <div class="form-group">
                <label class="form-label">Notes (Optional)</label>
                <textarea class="form-input" id="chkNotes" rows="2" placeholder="Any special delivery instructions"></textarea>
              </div>
            </div>

            <div class="order-card" style="margin-top:1.5rem">
              <h3 style="font-weight:700;margin-bottom:1.25rem">Payment Method</h3>
              <div style="display:flex;gap:1rem;flex-wrap:wrap">
                <label style="flex:1;min-width:140px;cursor:pointer">
                  <input type="radio" name="payment" value="qr" checked style="display:none" onchange="showPaymentMethod('qr')">
                  <div class="stat-card" id="payQR" style="text-align:center;border-color:var(--accent);background:var(--accent-light)">
                    <div style="font-size:1.6rem;margin-bottom:0.5rem;width:48px;height:48px;border-radius:10px;background:var(--accent-light);color:var(--accent);display:flex;align-items:center;justify-content:center;margin:0 auto 0.5rem"><i class=\"fa-solid fa-qrcode\"></i></div>
                    <div style="font-weight:700">QR Code</div>
                    <div style="font-size:0.75rem;color:var(--text-muted)">Scan & Pay</div>
                  </div>
                </label>
                <label style="flex:1;min-width:140px;cursor:pointer">
                  <input type="radio" name="payment" value="card" style="display:none" onchange="showPaymentMethod('card')">
                  <div class="stat-card" id="payCard" style="text-align:center">
                    <div style="font-size:1.6rem;margin-bottom:0.5rem;width:48px;height:48px;border-radius:10px;background:var(--accent-light);color:var(--accent);display:flex;align-items:center;justify-content:center;margin:0 auto 0.5rem"><i class=\"fa-solid fa-credit-card\"></i></div>
                    <div style="font-weight:700">Card</div>
                    <div style="font-size:0.75rem;color:var(--text-muted)">Credit/Debit</div>
                  </div>
                </label>
                <label style="flex:1;min-width:140px;cursor:pointer">
                  <input type="radio" name="payment" value="cod" style="display:none" onchange="showPaymentMethod('cod')">
                  <div class="stat-card" id="payCOD" style="text-align:center">
                    <div style="font-size:1.6rem;margin-bottom:0.5rem;width:48px;height:48px;border-radius:10px;background:var(--accent-light);color:var(--accent);display:flex;align-items:center;justify-content:center;margin:0 auto 0.5rem"><i class=\"fa-solid fa-money-bill-wave\"></i></div>
                    <div style="font-weight:700">Cash on Delivery</div>
                    <div style="font-size:0.75rem;color:var(--text-muted)">Pay on arrival</div>
                  </div>
                </label>
              </div>
              
              <div id="paymentDetails" style="margin-top:1.5rem">
                <div id="qrPayment" class="qr-container">
                  <p style="color:var(--text-secondary);margin-bottom:1.5rem">Scan the QR code with your banking app to pay <strong>$${total.toFixed(2)}</strong></p>
                  <div class="qr-code">
                    <div class="qr-scanner"></div>
                    <svg width="180" height="180" viewBox="0 0 180 180" xmlns="http://www.w3.org/2000/svg">
                      ${generateQRPattern(total.toFixed(2))}
                    </svg>
                  </div>
                  <p style="font-size:0.8rem;color:var(--text-muted);margin-top:1rem">Account: TechStore@bank • Amount: $${total.toFixed(2)}</p>
                </div>
                <div id="cardPayment" style="display:none">
                  <div class="form-group"><label class="form-label">Card Number</label><input class="form-input" placeholder="1234 5678 9012 3456" maxlength="19"></div>
                  <div class="form-row">
                    <div class="form-group"><label class="form-label">Expiry</label><input class="form-input" placeholder="MM/YY"></div>
                    <div class="form-group"><label class="form-label">CVV</label><input class="form-input" placeholder="123" maxlength="3"></div>
                  </div>
                </div>
                <div id="codPayment" style="display:none;padding:1.5rem;background:var(--bg-hover);border-radius:var(--radius);text-align:center">
                  <p><i class=\"fa-solid fa-money-bill-wave\" style=\"color:var(--success)\"></i> Pay <strong>$${total.toFixed(2)}</strong> when your order arrives</p>
                </div>
              </div>
            </div>
          </div>

          <div>
            <div class="checkout-summary" style="position:sticky;top:88px">
              <h3 style="font-weight:800;font-size:1.2rem;margin-bottom:1.5rem">Order Summary</h3>
              ${state.cart
                .map((item) => {
                  const price = parseFloat(item.discount_price || item.price);
                  return `<div style="display:flex;gap:0.75rem;margin-bottom:1rem;align-items:center">
                  <img src="${item.image}" style="width:50px;height:50px;object-fit:cover;border-radius:var(--radius-sm)">
                  <div style="flex:1;font-size:0.85rem;font-weight:600">${item.name.substring(0, 35)}...</div>
                  <div style="font-weight:700;font-size:0.9rem">$${(price * item.quantity).toFixed(2)}</div>
                </div>`;
                })
                .join("")}
              <div class="divider"></div>
              <div class="cart-total-row"><span>Subtotal</span><span>$${subtotal.toFixed(2)}</span></div>
              <div class="cart-total-row"><span>Shipping</span><span>${ship === 0 ? '<span style="color:var(--success)">Free</span>' : "$" + ship.toFixed(2)}</span></div>
              <div class="cart-total-row"><span>Tax</span><span>$${tax.toFixed(2)}</span></div>
              <div class="cart-total-row grand"><span>Total</span><span class="price">$${total.toFixed(2)}</span></div>
              <button class="btn btn-primary btn-block btn-lg" style="margin-top:1.5rem" onclick="placeOrder()" id="placeOrderBtn">
                ${getSVG("check-circle")} Place Order
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  `;

  // Radio label click handlers
  document.querySelectorAll('[name="payment"]').forEach((radio) => {
    radio
      .closest("label")
      .querySelector(".stat-card")
      .addEventListener("click", () => {
        radio.checked = true;
        showPaymentMethod(radio.value);
      });
  });
}

function showPaymentMethod(method) {
  ["qr", "card", "cod"].forEach((m) => {
    document.getElementById(m + "Payment").style.display =
      m === method ? "block" : "none";
    const card = document.getElementById(
      "pay" + m.charAt(0).toUpperCase() + m.slice(1),
    );
    if (card) {
      card.style.borderColor = m === method ? "var(--accent)" : "var(--border)";
      card.style.background =
        m === method ? "var(--accent-light)" : "var(--bg-card)";
    }
  });
}

function generateQRPattern(amount) {
  let path = "";
  const seed = amount.length + 42;
  for (let i = 0; i < 15; i++) {
    for (let j = 0; j < 15; j++) {
      const x = 10 + i * 10,
        y = 10 + j * 10;
      if (
        (i * 7 + j * 11 + seed) % 3 === 0 ||
        (i < 3 && j < 3) ||
        (i > 11 && j < 3) ||
        (i < 3 && j > 11)
      ) {
        path += `<rect x="${x}" y="${y}" width="9" height="9" fill="#000"/>`;
      }
    }
  }
  return `<rect width="180" height="180" fill="white"/>${path}
    <rect x="10" y="10" width="30" height="30" fill="none" stroke="#000" stroke-width="3"/>
    <rect x="120" y="10" width="30" height="30" fill="none" stroke="#000" stroke-width="3"/>
    <rect x="10" y="120" width="30" height="30" fill="none" stroke="#000" stroke-width="3"/>
    <rect x="17" y="17" width="16" height="16" fill="#000"/>
    <rect x="127" y="17" width="16" height="16" fill="#000"/>
    <rect x="17" y="127" width="16" height="16" fill="#000"/>`;
}

async function placeOrder() {
  const address = document.getElementById("chkAddress")?.value;
  const notes = document.getElementById("chkNotes")?.value;
  const payment =
    document.querySelector('[name="payment"]:checked')?.value || "qr";
  if (!address) {
    showToast("Please enter shipping address", "error");
    return;
  }

  showLoading("placeOrderBtn", "Placing order...");
  const items = state.cart.map((i) => ({
    product_id: i.product_id,
    quantity: i.quantity,
  }));
  const data = await API.post("/api/orders", {
    items,
    shipping_address: address,
    payment_method: payment,
    notes,
  });
  hideLoading("placeOrderBtn", "Place Order");

  if (data.success) {
    state.cart = [];
    updateCartBadge();
    showOrderSuccess(data.order_number, data.total);
  } else showToast(data.message || "Order failed", "error");
}

function showOrderSuccess(orderNum, total) {
  const overlay = document.getElementById("orderSuccessOverlay");
  if (overlay) {
    overlay.style.display = "flex";
  } else {
    const d = document.createElement("div");
    d.id = "orderSuccessOverlay";
    d.style.cssText =
      "position:fixed;inset:0;background:var(--overlay);z-index:3000;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(4px)";
    d.innerHTML = `
      <div style="background:var(--bg-card);border-radius:var(--radius-lg);padding:3rem;text-align:center;max-width:450px;animation:slideUp 0.3s ease">
        <div style="font-size:4rem;margin-bottom:1rem">🎉</div>
        <h2 style="font-family:Syne;font-size:1.8rem;font-weight:800;margin-bottom:0.75rem">Order Placed!</h2>
        <p style="color:var(--text-secondary);margin-bottom:0.5rem">Order #${orderNum}</p>
        <p style="font-size:1.5rem;font-weight:800;color:var(--accent);margin-bottom:2rem">$${parseFloat(total).toFixed(2)}</p>
        <p style="color:var(--text-muted);margin-bottom:2rem">Thank you for your purchase. We'll process your order soon!</p>
        <div style="display:flex;gap:1rem;justify-content:center">
          <button class="btn btn-primary" onclick="navigate('orders');document.getElementById('orderSuccessOverlay').remove()">View Orders</button>
          <button class="btn btn-outline" onclick="navigate('home');document.getElementById('orderSuccessOverlay').remove()">Continue Shopping</button>
        </div>
      </div>
    `;
    document.body.appendChild(d);
  }
}

// ===== ORDERS PAGE =====
async function renderOrdersPage() {
  if (!state.user) {
    navigate("home");
    openModal("loginModal");
    return;
  }
  const main = document.getElementById("main");
  main.innerHTML = `<div style="padding-top:88px"></div><section class="section"><div class="section-container"><h2 style="font-family:Syne;font-weight:800;font-size:2rem;margin-bottom:2rem">My Orders</h2><div class="loading-spinner"></div></div></section>`;
  const data = await API.get("/api/orders/my");
  const container = main.querySelector(".section-container");
  if (!data.success || !data.orders?.length) {
    container.innerHTML = `<h2 style="font-family:Syne;font-weight:800;font-size:2rem;margin-bottom:2rem">My Orders</h2><div class="empty-state"><h3>No orders yet</h3><button class="btn btn-primary" onclick="navigate('products')">Shop Now</button></div>`;
    return;
  }
  container.innerHTML = `
    <h2 style="font-family:Syne;font-weight:800;font-size:2rem;margin-bottom:2rem">My Orders</h2>
    ${data.orders
      .map(
        (order) => `
      <div class="order-card">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1rem;margin-bottom:1rem">
          <div>
            <h3 style="font-weight:700">Order #${order.order_number}</h3>
            <p style="font-size:0.85rem;color:var(--text-muted)">${new Date(order.created_at).toLocaleDateString()}</p>
          </div>
          <div style="display:flex;gap:0.75rem;align-items:center">
            <span class="order-status status-${order.status}">${order.status}</span>
            <span style="font-size:1.2rem;font-weight:800;color:var(--accent)">$${parseFloat(order.total).toFixed(2)}</span>
          </div>
        </div>
        <div style="display:flex;gap:0.75rem;flex-wrap:wrap">
          ${(order.items || [])
            .map(
              (item) => `
            <div style="display:flex;align-items:center;gap:0.5rem;background:var(--bg-hover);border-radius:var(--radius-sm);padding:0.5rem 0.75rem">
              <img src="${item.image}" style="width:36px;height:36px;object-fit:cover;border-radius:10px">
              <div>
                <div style="font-size:0.8rem;font-weight:600">${item.name.substring(0, 30)}</div>
                <div style="font-size:0.75rem;color:var(--text-muted)">x${item.quantity} • $${parseFloat(item.price).toFixed(2)}</div>
              </div>
            </div>
          `,
            )
            .join("")}
        </div>
        <div style="margin-top:1rem;padding-top:1rem;border-top:1px solid var(--border);display:flex;gap:1rem;font-size:0.85rem;color:var(--text-muted)">
          <span>Payment: <strong style="color:var(--text-primary)">${order.payment_method?.toUpperCase()}</strong></span>
          <span>Payment Status: <strong style="color:${order.payment_status === "paid" ? "var(--success)" : "var(--warning)"}">${order.payment_status}</strong></span>
        </div>
      </div>
    `,
      )
      .join("")}
  `;
}

// ===== FAVORITES =====
async function loadFavorites() {
  if (!state.user) return;
  const data = await API.get("/api/user/favorites");
  if (data.success) state.favorites = data.favorites;
}

async function toggleFavorite(productId) {
  if (!state.user) {
    openModal("loginModal");
    return;
  }
  const data = await API.post(`/api/user/favorites/${productId}`);
  if (data.success) {
    await loadFavorites();
    showToast(
      data.favorited ? "Added to favorites!" : "Removed from favorites",
      data.favorited ? "success" : "info",
    );
    if (state.currentPage === "product") {
      const btn = document.getElementById("favBtn");
      if (btn) {
        btn.style.borderColor = data.favorited ? "var(--danger)" : "";
        btn.style.color = data.favorited ? "var(--danger)" : "";
      }
    }
  }
}

async function renderFavoritesPage() {
  if (!state.user) {
    navigate("home");
    openModal("loginModal");
    return;
  }
  const main = document.getElementById("main");
  main.innerHTML = `<div style="padding-top:88px"></div><section class="section"><div class="section-container"><h2 style="font-family:Syne;font-weight:800;font-size:2rem;margin-bottom:2rem">My Favorites</h2>${state.favorites.length ? `<div class="products-grid">${state.favorites.map(renderProductCard).join("")}</div>` : '<div class="empty-state"><h3>No favorites yet</h3><button class="btn btn-primary" onclick="navigate(\'products\')">Browse Products</button></div>'}</div></section>`;
}

// ===== COMPARE =====
function toggleCompare(product) {
  if (typeof product === "string") product = JSON.parse(product);
  const idx = state.compareList.findIndex((c) => c.id === product.id);
  if (idx > -1) {
    state.compareList.splice(idx, 1);
    showToast("Removed from compare", "info");
  } else if (state.compareList.length >= 3) {
    showToast("Max 3 products to compare", "error");
    return;
  } else {
    state.compareList.push(product);
    showToast("Added to compare", "success");
  }
  updateCompareBar();
}

function updateCompareBar() {
  const bar = document.getElementById("compareBar");
  if (!bar) return;
  if (!state.compareList.length) {
    bar.classList.remove("visible");
    return;
  }
  bar.classList.add("visible");
  const itemsEl = document.getElementById("compareItems");
  itemsEl.innerHTML = state.compareList
    .map(
      (p) => `
    <div class="compare-item">
      <img src="${p.image}" alt="${p.name}">
      <span>${p.name.substring(0, 20)}...</span>
      <button class="compare-remove" onclick="toggleCompare(${JSON.stringify(p).replace(/"/g, "&quot;")})">✕</button>
    </div>
  `,
    )
    .join("");
}

function openCompare() {
  if (state.compareList.length < 2) {
    showToast("Select at least 2 products", "error");
    return;
  }
  const specs = [
    ...new Set(
      state.compareList.flatMap((p) => {
        const s = p.specs
          ? typeof p.specs === "string"
            ? JSON.parse(p.specs)
            : p.specs
          : {};
        return Object.keys(s);
      }),
    ),
  ];
  document.getElementById("compareModalBody").innerHTML = `
    <div style="overflow-x:auto">
      <table class="compare-table">
        <thead>
          <tr>
            <th class="spec-name">Feature</th>
            ${state.compareList.map((p) => `<th><img src="${p.image}"><br><strong>${p.name}</strong><br><span style="color:var(--accent)">$${parseFloat(p.discount_price || p.price).toFixed(2)}</span></th>`).join("")}
          </tr>
        </thead>
        <tbody>
          <tr><td class="spec-name">Brand</td>${state.compareList.map((p) => `<td>${p.brand}</td>`).join("")}</tr>
          <tr><td class="spec-name">Price</td>${state.compareList.map((p) => `<td style="color:var(--accent);font-weight:700">$${parseFloat(p.discount_price || p.price).toFixed(2)}</td>`).join("")}</tr>
          <tr><td class="spec-name">Stock</td>${state.compareList.map((p) => `<td>${p.stock}</td>`).join("")}</tr>
          ${specs
            .map(
              (spec) =>
                `<tr><td class="spec-name">${spec.replace(/_/g, " ").toUpperCase()}</td>${state.compareList
                  .map((p) => {
                    const s = p.specs
                      ? typeof p.specs === "string"
                        ? JSON.parse(p.specs)
                        : p.specs
                      : {};
                    return `<td>${s[spec] || "—"}</td>`;
                  })
                  .join("")}</tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
  openModal("compareModal");
}

// ===== SEARCH =====
async function handleSearch(query) {
  if (!query || query.length < 2) {
    document.getElementById("searchResults")?.classList.remove("visible");
    return;
  }
  clearTimeout(state.searchDebounce);
  state.searchDebounce = setTimeout(async () => {
    const data = await API.get(
      `/api/products?search=${encodeURIComponent(query)}&limit=5`,
    );
    const el = document.getElementById("searchResults");
    if (!el) return;
    if (!data.success || !data.products?.length) {
      el.innerHTML =
        '<div style="padding:1rem;text-align:center;color:var(--text-muted)">No results found</div>';
      el.classList.add("visible");
      return;
    }
    el.innerHTML = data.products
      .map(
        (p) => `
      <div class="search-result-item" onclick="navigate('product',{slug:'${p.slug}'});document.getElementById('searchResults').classList.remove('visible')">
        <img src="${p.image}" alt="${p.name}">
        <div class="search-result-info">
          <h4>${p.name}</h4>
          <p>$${parseFloat(p.discount_price || p.price).toFixed(2)}</p>
        </div>
      </div>
    `,
      )
      .join("");
    el.classList.add("visible");
  }, 300);
}

// ===== ADMIN =====
async function renderAdmin() {
  if (!state.user || state.user.role !== "admin") {
    navigate("home");
    return;
  }
  const main = document.getElementById("main");
  main.innerHTML = `<div style="padding-top:72px"><div class="loading-spinner"></div></div>`;
  const data = await API.get("/api/admin/analytics");
  if (!data.success) {
    main.innerHTML = "<p>Failed to load</p>";
    return;
  }
  const s = data.stats;

  main.innerHTML = `
    <div style="padding-top:72px;display:grid;grid-template-columns:240px 1fr;min-height:100vh">
      ${renderAdminSidebar()}
      <div class="admin-content">
        <h1 style="font-family:Syne;font-weight:800;font-size:1.8rem;margin-bottom:2rem">Dashboard Overview</h1>
        <div class="stat-cards">
          ${[
            {
              label: "Total Revenue",
              value: "$" + parseFloat(s.revenue).toFixed(2),
              icon: "dollar-sign",
              color: "green",
            },
            {
              label: "Total Orders",
              value: s.orders,
              icon: "package",
              color: "blue",
            },
            {
              label: "Total Users",
              value: s.users,
              icon: "users",
              color: "purple",
            },
            {
              label: "Products",
              value: s.products,
              icon: "box",
              color: "orange",
            },
            {
              label: "Pending Orders",
              value: s.pendingOrders,
              icon: "clock",
              color: "orange",
            },
            {
              label: "Low Stock",
              value: s.lowStock,
              icon: "alert-triangle",
              color: "orange",
            },
          ]
            .map(
              (sc) => `
            <div class="stat-card">
              <div class="stat-icon ${sc.color}">${getSVG(sc.icon)}</div>
              <div class="stat-value">${sc.value}</div>
              <div class="stat-label">${sc.label}</div>
            </div>
          `,
            )
            .join("")}
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem;margin-bottom:2rem">
          <div class="table-wrap" style="padding:1.5rem">
            <h3 style="font-weight:700;margin-bottom:1rem">Top Products</h3>
            ${data.topProducts
              .map(
                (p) => `
              <div style="display:flex;align-items:center;gap:0.75rem;padding:0.75rem 0;border-bottom:1px solid var(--border)">
                <img src="${p.image}" style="width:40px;height:40px;object-fit:cover;border-radius:var(--radius-sm)">
                <div style="flex:1">
                  <div style="font-size:0.875rem;font-weight:600">${p.name.substring(0, 30)}...</div>
                  <div style="font-size:0.75rem;color:var(--text-muted)">${p.sold} sold</div>
                </div>
                <div style="font-weight:700;color:var(--success)">$${parseFloat(p.revenue).toFixed(0)}</div>
              </div>
            `,
              )
              .join("")}
          </div>
          <div class="table-wrap" style="padding:1.5rem">
            <h3 style="font-weight:700;margin-bottom:1rem">Order Status</h3>
            ${data.statusBreakdown
              .map(
                (s) => `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:0.75rem 0;border-bottom:1px solid var(--border)">
                <span class="order-status status-${s.status}">${s.status}</span>
                <strong>${s.count}</strong>
              </div>
            `,
              )
              .join("")}
          </div>
        </div>

        <div class="table-wrap">
          <div style="padding:1.5rem;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
            <h3 style="font-weight:700">Recent Orders</h3>
            <button class="btn btn-outline btn-sm" onclick="navigate('admin-orders')">View All</button>
          </div>
          <table class="data-table">
            <thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Total</th><th>Date</th></tr></thead>
            <tbody>
              ${data.recentOrders
                .map(
                  (o) => `
                <tr>
                  <td>#${o.order_number}</td>
                  <td>${o.user_name}</td>
                  <td><span class="order-status status-${o.status}">${o.status}</span></td>
                  <td style="color:var(--accent);font-weight:700">$${parseFloat(o.total).toFixed(2)}</td>
                  <td style="color:var(--text-muted);font-size:0.8rem">${new Date(o.created_at).toLocaleDateString()}</td>
                </tr>
              `,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderAdminSidebar() {
  return `
    <div class="admin-sidebar" style="position:sticky;top:72px;height:calc(100vh - 72px)">
      <div style="padding:1.5rem 1.5rem 1rem;font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text-muted)">Admin Panel</div>
      <a class="admin-nav-link ${state.currentPage === "admin" ? "active" : ""}" href="javascript:void(0)" onclick="navigate('admin')" data-page="admin">${getSVG("bar-chart")} Dashboard</a>
      <a class="admin-nav-link ${state.currentPage === "admin-products" ? "active" : ""}" href="javascript:void(0)" onclick="navigate('admin-products')">${getSVG("box")} Products</a>
      <a class="admin-nav-link ${state.currentPage === "admin-categories" ? "active" : ""}" href="javascript:void(0)" onclick="navigate('admin-categories')">${getSVG("grid")} Categories</a>
      <a class="admin-nav-link ${state.currentPage === "admin-users" ? "active" : ""}" href="javascript:void(0)" onclick="navigate('admin-users')">${getSVG("users")} Users</a>
      <a class="admin-nav-link ${state.currentPage === "admin-orders" ? "active" : ""}" href="javascript:void(0)" onclick="navigate('admin-orders')">${getSVG("package")} Orders</a>
      <div class="divider" style="margin:0.5rem 1rem"></div>
      <a class="admin-nav-link" href="javascript:void(0)" onclick="navigate('home')">${getSVG("home")} Back to Store</a>
    </div>
  `;
}

async function renderAdminProducts() {
  if (!state.user || state.user.role !== "admin") return;
  const main = document.getElementById("main");
  main.innerHTML = `<div style="padding-top:72px"><div class="loading-spinner"></div></div>`;
  const data = await API.get("/api/products?limit=50&status=all");

  main.innerHTML = `
    <div style="padding-top:72px;display:grid;grid-template-columns:240px 1fr;min-height:100vh">
      ${renderAdminSidebar()}
      <div class="admin-content">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2rem">
          <h1 style="font-family:Syne;font-weight:800;font-size:1.8rem">Products</h1>
          <button class="btn btn-primary" onclick="openAddProductModal()">${getSVG("plus")} Add Product</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Image</th><th>Name</th><th>Brand</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${data.products
                ?.map(
                  (p) => `
                <tr>
                  <td><img src="${p.image}"></td>
                  <td style="font-weight:600">${p.name.substring(0, 35)}...</td>
                  <td>${p.brand}</td>
                  <td style="color:var(--accent);font-weight:700">$${parseFloat(p.price).toFixed(2)}</td>
                  <td><span style="color:${p.stock < 10 ? "var(--warning)" : "var(--success)"}">${p.stock}</span></td>
                  <td><span class="chip">${p.status}</span></td>
                  <td>
                    <div style="display:flex;gap:0.5rem">
                      <button class="btn btn-outline btn-sm" onclick="openEditProductModal(${p.id},'${p.name.replace(/'/g, "\\'")}','${p.price}','${p.stock}','${p.image}','${p.brand}','${p.status}','${p.category_id}','${p.discount_price || ""}')">Edit</button>
                      <button class="btn btn-danger btn-sm" onclick="deleteProduct(${p.id})">Delete</button>
                    </div>
                  </td>
                </tr>
              `,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

async function deleteProduct(id) {
  confirmAction(
    "Delete Product",
    "Are you sure you want to delete this product? This action cannot be undone.",
    async () => {
      const data = await API.delete(`/api/products/${id}`);
      if (data.success) {
        showToast("Product deleted", "success");
        renderAdminProducts();
      } else {
        showToast("Failed to delete product", "error");
      }
    }
  );
}

function openAddProductModal() {
  document.getElementById("addProductForm").reset?.();
  
  // Dynamically populate categories dropdown in Create form
  const select = document.querySelector("#addProductForm select[name='pcat']");
  if (select) {
    select.innerHTML = state.categories
      .map((c) => `<option value="${c.id}">${c.name}</option>`)
      .join("");
  }
  
  openModal("addProductModal");
}

async function saveProduct() {
  const form = document.getElementById("addProductForm");
  const body = {
    name: form.pname.value,
    description: form.pdesc.value,
    short_desc: form.pshort.value,
    price: form.pprice.value,
    discount_price: form.pdiscount.value || null,
    stock: form.pstock.value,
    category_id: form.pcat.value,
    brand: form.pbrand.value,
    image: form.pimage.value,
    is_featured: form.pfeatured.checked ? 1 : 0,
  };
  showLoading("saveProductBtn", "Saving...");
  const data = await API.post("/api/products", body);
  hideLoading("saveProductBtn", "Save Product");
  if (data.success) {
    showToast("Product created!", "success");
    closeModal("addProductModal");
    renderAdminProducts();
  } else showToast(data.message, "error");
}

async function openEditProductModal(
  id,
  name,
  price,
  stock,
  image,
  brand,
  status,
  cat,
  discount,
) {
  const m = document.getElementById("editProductModal");
  m.querySelector("#epId").value = id;
  m.querySelector("#epName").value = name;
  m.querySelector("#epPrice").value = price;
  m.querySelector("#epDiscount").value = discount;
  m.querySelector("#epStock").value = stock;
  m.querySelector("#epImage").value = image;
  m.querySelector("#epBrand").value = brand;
  m.querySelector("#epStatus").value = status;
  
  // Reset other fields first
  m.querySelector("#epShort").value = "";
  m.querySelector("#epDesc").value = "";
  m.querySelector("#epFeatured").checked = false;
  
  // Populate category options
  const select = m.querySelector("#epCategory");
  if (select) {
    select.innerHTML = state.categories
      .map((c) => `<option value="${c.id}">${c.name}</option>`)
      .join("");
    select.value = cat || "";
  }
  
  openModal("editProductModal");
  
  // Fetch detailed product info to populate descriptions and category/featured status accurately
  try {
    const res = await API.get(`/api/products/id/${id}`);
    if (res.success && res.product) {
      m.querySelector("#epShort").value = res.product.short_desc || "";
      m.querySelector("#epDesc").value = res.product.description || "";
      m.querySelector("#epFeatured").checked = res.product.is_featured === 1;
      if (select) {
        select.value = res.product.category_id || "";
      }
    }
  } catch (err) {
    console.error("Failed to load product details", err);
  }
}

async function updateProduct() {
  const id = document.getElementById("epId").value;
  const body = {
    name: document.getElementById("epName").value,
    price: document.getElementById("epPrice").value,
    discount_price: document.getElementById("epDiscount").value || null,
    stock: document.getElementById("epStock").value,
    image: document.getElementById("epImage").value,
    brand: document.getElementById("epBrand").value,
    status: document.getElementById("epStatus").value,
    category_id: document.getElementById("epCategory").value || null,
    is_featured: document.getElementById("epFeatured").checked ? 1 : 0,
    short_desc: document.getElementById("epShort").value,
    description: document.getElementById("epDesc").value,
  };
  showLoading("updateProductBtn", "Updating...");
  const data = await API.put(`/api/products/${id}`, body);
  hideLoading("updateProductBtn", "Update Product");
  if (data.success) {
    showToast("Product updated!", "success");
    closeModal("editProductModal");
    renderAdminProducts();
  } else showToast(data.message || "Failed to update product", "error");
}

async function renderAdminUsers() {
  if (!state.user || state.user.role !== "admin") return;
  const main = document.getElementById("main");
  main.innerHTML = `<div style="padding-top:72px"><div class="loading-spinner"></div></div>`;
  const data = await API.get("/api/admin/users");
  main.innerHTML = `
    <div style="padding-top:72px;display:grid;grid-template-columns:240px 1fr;min-height:100vh">
      ${renderAdminSidebar()}
      <div class="admin-content">
        <h1 style="font-family:Syne;font-weight:800;font-size:1.8rem;margin-bottom:2rem">Users</h1>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Orders</th><th>Joined</th><th>Actions</th></tr></thead>
            <tbody>
              ${data.users
                ?.map(
                  (u) => `
                <tr>
                  <td style="font-weight:600">${u.name}</td>
                  <td>${u.email}</td>
                  <td>${u.phone || "—"}</td>
                  <td><span class="chip">${u.order_count}</span></td>
                  <td style="color:var(--text-muted);font-size:0.8rem">${new Date(u.created_at).toLocaleDateString()}</td>
                  <td>
                    <button class="btn btn-danger btn-sm" onclick="deleteUser(${u.id},'${u.name}')">Delete</button>
                  </td>
                </tr>
              `,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

async function deleteUser(id, name) {
  confirmAction(
    "Delete User",
    `Are you sure you want to delete user "${name}"? This action cannot be undone.`,
    async () => {
      const data = await API.delete(`/api/admin/users/${id}`);
      if (data.success) {
        showToast("User deleted", "success");
        renderAdminUsers();
      } else {
        showToast(data.message || "Failed to delete user", "error");
      }
    }
  );
}

async function renderAdminOrders() {
  if (!state.user || state.user.role !== "admin") return;
  const main = document.getElementById("main");
  main.innerHTML = `<div style="padding-top:72px"><div class="loading-spinner"></div></div>`;
  const data = await API.get("/api/orders/admin/all");
  main.innerHTML = `
    <div style="padding-top:72px;display:grid;grid-template-columns:240px 1fr;min-height:100vh">
      ${renderAdminSidebar()}
      <div class="admin-content">
        <h1 style="font-family:Syne;font-weight:800;font-size:1.8rem;margin-bottom:2rem">All Orders</h1>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Order #</th><th>Customer</th><th>Total</th><th>Status</th><th>Payment</th><th>Date</th><th>Actions</th></tr></thead>
            <tbody>
              ${data.orders
                ?.map(
                  (o) => `
                <tr>
                  <td style="font-weight:700">#${o.order_number}</td>
                  <td>${o.user_name}</td>
                  <td style="color:var(--accent);font-weight:700">$${parseFloat(o.total).toFixed(2)}</td>
                  <td><span class="order-status status-${o.status}">${o.status}</span></td>
                  <td>${o.payment_method}</td>
                  <td style="font-size:0.8rem;color:var(--text-muted)">${new Date(o.created_at).toLocaleDateString()}</td>
                  <td>
                    <select class="filter-select" style="font-size:0.75rem;padding:0.3rem" onchange="updateOrderStatus(${o.id}, this.value, '${o.payment_status}')">
                      ${["pending", "processing", "shipped", "delivered", "cancelled"].map((s) => `<option value="${s}" ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}
                    </select>
                  </td>
                </tr>
              `,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

async function updateOrderStatus(id, status, payStatus) {
  const data = await API.put(`/api/orders/admin/${id}/status`, {
    status,
    payment_status: payStatus,
  });
  if (data.success) showToast("Status updated", "success");
}

async function renderAdminCategories() {
  if (!state.user || state.user.role !== "admin") return;
  const main = document.getElementById("main");
  main.innerHTML = `<div style="padding-top:72px"><div class="loading-spinner"></div></div>`;
  
  // Reload categories from backend to get fresh counts
  const data = await API.get("/api/products/meta/categories");
  if (data.success) {
    state.categories = data.categories;
  }
  
  main.innerHTML = `
    <div style="padding-top:72px;display:grid;grid-template-columns:240px 1fr;min-height:100vh">
      ${renderAdminSidebar()}
      <div class="admin-content">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2rem">
          <h1 style="font-family:Syne;font-weight:800;font-size:1.8rem">Categories</h1>
          <button class="btn btn-primary" onclick="openAddCategoryModal()">${getSVG("plus")} Add Category</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Icon</th>
                <th>Name</th>
                <th>Slug</th>
                <th>Products Count</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${state.categories
                ?.map(
                  (c) => `
                <tr>
                  <td><span style="font-size:1.2rem">${renderCategoryIcon(c.icon, true)}</span></td>
                  <td style="font-weight:600">${c.name}</td>
                  <td style="color:var(--text-muted)">${c.slug}</td>
                  <td><span class="chip">${c.product_count || 0}</span></td>
                  <td>
                    <div style="display:flex;gap:0.5rem">
                      <button class="btn btn-outline btn-sm" onclick="openEditCategoryModal(${c.id}, '${c.name.replace(/'/g, "\\'")}', '${c.icon.replace(/'/g, "\\'")}')">Edit</button>
                      <button class="btn btn-danger btn-sm" onclick="deleteCategory(${c.id}, '${c.name.replace(/'/g, "\\'")}')">Delete</button>
                    </div>
                  </td>
                </tr>
              `,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function openEditCategoryModal(id, name, icon) {
  const m = document.getElementById("editCategoryModal");
  m.querySelector("#ecId").value = id;
  m.querySelector("#ecName").value = name;
  m.querySelector("#ecIcon").value = icon;
  openModal("editCategoryModal");
}

async function updateCategory() {
  const id = document.getElementById("ecId").value;
  const name = document.getElementById("ecName").value;
  const icon = document.getElementById("ecIcon").value;
  
  showLoading("updateCategoryBtn", "Updating...");
  const data = await API.put(`/api/products/meta/categories/${id}`, { name, icon });
  hideLoading("updateCategoryBtn", "Update Category");
  
  if (data.success) {
    showToast("Category updated!", "success");
    closeModal("editCategoryModal");
    await loadCategories(); // update state
    renderAdminCategories();
  } else {
    showToast(data.message || "Failed to update category", "error");
  }
}

function openAddCategoryModal() {
  document.getElementById("addCategoryForm").reset?.();
  openModal("addCategoryModal");
}

async function addCategory() {
  const name = document.getElementById("catName").value;
  const icon = document.getElementById("catIcon").value;
  
  showLoading("saveCategoryBtn", "Saving...");
  const data = await API.post("/api/products/meta/categories", { name, icon });
  hideLoading("saveCategoryBtn", "Save Category");
  
  if (data.success) {
    showToast("Category created!", "success");
    closeModal("addCategoryModal");
    await loadCategories(); // update the state
    renderAdminCategories();
  } else {
    showToast(data.message || "Failed to create category", "error");
  }
}

async function deleteCategory(id, name) {
  confirmAction(
    "Delete Category",
    `Are you sure you want to delete category "${name}"? This will set all products in this category to uncategorized.`,
    async () => {
      const data = await API.delete(`/api/products/meta/categories/${id}`);
      if (data.success) {
        showToast("Category deleted", "success");
        await loadCategories(); // update the state
        renderAdminCategories();
      } else {
        showToast(data.message || "Failed to delete category", "error");
      }
    }
  );
}

// ===== ABOUT / SERVICES / CONTACT =====
function renderAbout() {
  document.getElementById("main").innerHTML = `
    <div style="padding-top:88px"></div>
    <section class="section" style="background:var(--bg-secondary)">
      <div class="section-container" style="text-align:center;max-width:800px;margin:0 auto">
        <h1 style="font-family:Syne;font-size:3rem;font-weight:800;margin-bottom:1rem">About <span style="color:var(--accent)">TechStore</span></h1>
        <p style="font-size:1.15rem;color:var(--text-secondary);line-height:1.9;margin-bottom:3rem">We are the leading computer and accessories store, dedicated to bringing the latest technology to enthusiasts and professionals alike. Founded in 2020, we've served over 50,000 happy customers worldwide.</p>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:2rem;margin-top:2rem">
          ${["2020|Founded", "50K+|Happy Customers", "500+|Products"]
            .map((s) => {
              const [v, l] = s.split("|");
              return `<div class="stat-card"><div style="font-family:Syne;font-size:2.5rem;font-weight:800;color:var(--accent)">${v}</div><div style="color:var(--text-muted)">${l}</div></div>`;
            })
            .join("")}
        </div>
      </div>
    </section>
  `;
}

function renderServices() {
  document.getElementById("main").innerHTML = `
    <div style="padding-top:88px"></div>
    <section class="section">
      <div class="section-container">
        <h1 style="font-family:Syne;font-size:2.5rem;font-weight:800;margin-bottom:3rem;text-align:center">Our <span style="color:var(--accent)">Services</span></h1>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:2rem">
          ${[
            [
              "PC Building",
              "We custom-build PCs tailored to your budget and needs.",
              "cpu",
            ],
            [
              "Warranty Support",
              "12-month warranty on all products with hassle-free claims.",
              "shield",
            ],
            [
              "Tech Consultation",
              "Expert advice to help you choose the right components.",
              "headphones",
            ],
            [
              "Fast Delivery",
              "Same-day delivery available in select areas.",
              "truck",
            ],
            [
              "Trade-In Program",
              "Trade in your old gear for store credit.",
              "refresh",
            ],
            [
              "Installation Services",
              "Professional installation of components and software.",
              "tool",
            ],
          ]
            .map(
              ([t, d, i]) => `
            <div class="stat-card">
              <div class="category-icon" style="margin-bottom:1rem">${getSVG(i)}</div>
              <h3 style="font-weight:700;margin-bottom:0.5rem">${t}</h3>
              <p style="color:var(--text-muted);font-size:0.875rem;line-height:1.7">${d}</p>
            </div>
          `,
            )
            .join("")}
        </div>
      </div>
    </section>
  `;
}

function renderContact() {
  document.getElementById("main").innerHTML = `
    <div style="padding-top:88px"></div>
    <section class="section">
      <div class="section-container" style="max-width:700px;margin:0 auto">
        <h1 style="font-family:Syne;font-size:2.5rem;font-weight:800;margin-bottom:0.5rem">Contact <span style="color:var(--accent)">Us</span></h1>
        <p style="color:var(--text-muted);margin-bottom:2rem">Have questions? We'd love to hear from you.</p>
        <div class="order-card">
          <div class="form-row">
            <div class="form-group"><label class="form-label">Name</label><input class="form-input" placeholder="Your Name"></div>
            <div class="form-group"><label class="form-label">Email</label><input class="form-input" placeholder="you@email.com"></div>
          </div>
          <div class="form-group"><label class="form-label">Subject</label><input class="form-input" placeholder="How can we help?"></div>
          <div class="form-group"><label class="form-label">Message</label><textarea class="form-input" rows="5" placeholder="Your message..."></textarea></div>
          <button class="btn btn-primary btn-lg btn-block" onclick="showToast('Message sent! We will reply within 24h','success')">Send Message</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:1rem;margin-top:2rem">
          ${[
            ["<i class=\"fa-solid fa-envelope\"></i>", "Email", "support@techstore.com"],
            ["<i class=\"fa-solid fa-phone\"></i>", "Phone", "+1 800 TECH"],
            ["<i class=\"fa-solid fa-location-dot\"></i>", "Address", "123 Tech St, Silicon Valley"],
          ]
            .map(
              ([e, l, v]) => `
            <div class="stat-card" style="text-align:center">
              <div style="font-size:1.6rem;margin-bottom:0.75rem;width:56px;height:56px;border-radius:12px;background:var(--accent-light);color:var(--accent);display:flex;align-items:center;justify-content:center;margin-left:auto;margin-right:auto">${e}</div>
              <div style="font-weight:700">${l}</div>
              <div style="font-size:0.8rem;color:var(--text-muted)">${v}</div>
            </div>
          `,
            )
            .join("")}
        </div>
      </div>
    </section>
  `;
}

function renderProfile() {
  if (!state.user) {
    navigate("home");
    return;
  }
  document.getElementById("main").innerHTML = `
    <div style="padding-top:88px"></div>
    <section class="section">
      <div class="section-container" style="max-width:600px;margin:0 auto">
        <h1 style="font-family:Syne;font-weight:800;font-size:2rem;margin-bottom:2rem">My Profile</h1>
        <div class="order-card">
          <div style="display:flex;align-items:center;gap:1.5rem;margin-bottom:2rem">
            <div style="position: relative; width:80px;height:80px;border-radius:50%;background:var(--accent);display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:800;color:white;overflow:hidden">
              ${state.user.avatar ? `<img src="${state.user.avatar}" style="width:100%;height:100%;object-fit:cover;">` : state.user.name.charAt(0)}
              <label for="profAvatar" style="position:absolute;bottom:0;left:0;right:0;background:rgba(0,0,0,0.6);color:white;font-size:0.7rem;text-align:center;padding:2px 0;cursor:pointer;">Edit</label>
              <input type="file" id="profAvatar" accept="image/*" style="display:none" onchange="previewAvatar(this)">
            </div>
            <div><h2 style="font-weight:800">${state.user.name}</h2><p style="color:var(--text-muted)">${state.user.email}</p><span class="chip">${state.user.role}</span></div>
          </div>
          <div class="divider"></div>
          <h3 style="font-weight:700;margin:1.5rem 0 1rem">Account Settings</h3>
          <div class="form-group"><label class="form-label">Full Name</label><input class="form-input" id="profName" value="${state.user.name}"></div>
          <div class="form-group"><label class="form-label">Email</label><input class="form-input" value="${state.user.email}" disabled style="opacity:0.6"></div>
          <div class="form-group"><label class="form-label">Phone</label><input class="form-input" id="profPhone" value="${state.user.phone || ''}" placeholder="e.g. 012345678"></div>
          <div class="form-group"><label class="form-label">Address</label><textarea class="form-input" id="profAddress" rows="3" placeholder="Your delivery address">${state.user.address || ''}</textarea></div>
          
          <button id="saveProfileBtn" class="btn btn-primary btn-block" onclick="updateProfile()" style="margin-top:1rem">Save Changes</button>
        </div>
        <div style="display:flex;gap:1rem;margin-top:1.5rem;flex-wrap:wrap">
          <button class="btn btn-outline" onclick="navigate('orders')">${getSVG("package")} My Orders</button>
          <button class="btn btn-outline" onclick="navigate('favorites')">${getSVG("heart")} Favorites</button>
          ${state.user.role === "admin" ? `<button class="btn btn-primary" onclick="navigate('admin')">${getSVG("settings")} Admin Panel</button>` : ""}
        </div>
      </div>
    </section>
  `;
}

function previewAvatar(input) {
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = function(e) {
      const container = input.parentElement;
      const labelHtml = `<label for="profAvatar" style="position:absolute;bottom:0;left:0;right:0;background:rgba(0,0,0,0.6);color:white;font-size:0.7rem;text-align:center;padding:2px 0;cursor:pointer;">Edit</label>`;
      container.innerHTML = `<img src="${e.target.result}" style="width:100%;height:100%;object-fit:cover;">` + labelHtml;
      container.appendChild(input);
    }
    reader.readAsDataURL(input.files[0]);
  }
}

async function updateProfile() {
  const name = document.getElementById("profName").value;
  const phone = document.getElementById("profPhone").value;
  const address = document.getElementById("profAddress").value;
  const avatarFile = document.getElementById("profAvatar").files[0];
  
  const formData = new FormData();
  formData.append("name", name);
  formData.append("phone", phone);
  formData.append("address", address);
  if (avatarFile) formData.append("avatar", avatarFile);

  showLoading("saveProfileBtn", "Saving...");
  const data = await API.put("/api/auth/profile", formData);
  hideLoading("saveProfileBtn", "Save Changes");
  
  if (data.success) {
    state.user = data.user;
    showToast("Profile updated!", "success");
    updateNavAuth();
    renderProfile();
  } else {
    showToast("Failed to update profile", "error");
  }
}

// ===== HELPERS =====
function renderStars(rating) {
  const r = Math.round(rating);
  return Array.from(
    { length: 5 },
    (_, i) => `<span class="star ${i < r ? "" : "empty"}">★</span>`,
  ).join("");
}

function skeletonGrid(count, minW = 200, h = 200) {
  return Array.from(
    { length: count },
    () =>
      `<div style="border-radius:var(--radius-lg);overflow:hidden">
      <div class="skeleton" style="aspect-ratio:4/3"></div>
      <div style="padding:1.25rem">
        <div class="skeleton" style="height:12px;width:60%;margin-bottom:8px"></div>
        <div class="skeleton" style="height:16px;margin-bottom:8px"></div>
        <div class="skeleton" style="height:12px;width:40%"></div>
      </div>
    </div>`,
  ).join("");
}

function getSVG(name) {
  const icons = {
    "shopping-cart":
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',
    heart:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
    user: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    sun: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
    moon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    grid: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
    eye: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    "git-compare":
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/></svg>',
    search:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    "check-circle":
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22,4 12,14.01 9,11.01"/></svg>',
    cpu: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/></svg>',
    keyboard:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/></svg>',
    "mouse-pointer":
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/></svg>',
    monitor:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    laptop:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9"/><line x1="1" y1="16" x2="23" y2="16"/></svg>',
    tv: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="15" rx="2"/><polyline points="17,2 12,7 7,2"/></svg>',
    headphones:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
    "hard-drive":
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="12" x2="2" y2="12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><line x1="6" y1="16" x2="6.01" y2="16"/><line x1="10" y1="16" x2="10.01" y2="16"/></svg>',
    box: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27,6.96 12,12.01 20.73,6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    truck:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13"/><polygon points="16,8 20,8 23,11 23,16 16,16 16,8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>',
    shield:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    refresh:
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23,4 23,10 17,10"/><polyline points="1,20 1,14 7,14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>',
    "bar-chart":
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/></svg>',
    users:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    package:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="16.5" y1="9.4" x2="7.5" y2="4.21"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27,6.96 12,12.01 20.73,6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    clock:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>',
    "alert-triangle":
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    "dollar-sign":
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
    plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    home: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9,22 9,12 15,12 15,22"/></svg>',
    settings:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    tool: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
  };
  return (
    icons[name] ||
    `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/></svg>`
  );
}

// ===== MODAL HELPERS =====
function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add("open");
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove("open");
}

function confirmAction(title, text, onConfirm) {
  document.getElementById("confirmModalTitle").textContent = title;
  document.getElementById("confirmModalText").textContent = text;
  const btn = document.getElementById("confirmModalBtn");
  
  // Remove old listeners by replacing the node
  const newBtn = btn.cloneNode(true);
  btn.parentNode.replaceChild(newBtn, btn);
  
  newBtn.addEventListener("click", () => {
    closeModal("confirmModal");
    if (typeof onConfirm === "function") onConfirm();
  });
  
  openModal("confirmModal");
}

// ===== TOAST =====
function showToast(msg, type = "info") {
  const container = document.getElementById("toastContainer");
  if (!container) return;
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  const icons = { success: "✅", error: "❌", info: "ℹ️" };
  toast.innerHTML = `<span class="toast-icon">${icons[type] || "ℹ️"}</span><span class="toast-msg">${msg}</span><button class="toast-close" onclick="this.parentElement.remove()">×</button>`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

// ===== LOADING STATES =====
function showLoading(btnId, text) {
  const b = document.getElementById(btnId);
  if (b) {
    b._orig = b.textContent;
    b.textContent = text;
    b.disabled = true;
  }
}
function hideLoading(btnId, text) {
  const b = document.getElementById(btnId);
  if (b) {
    b.textContent = text;
    b.disabled = false;
  }
}

// ===== MOBILE NAV =====
function toggleMobileNav() {
  const nav = document.getElementById("mobileNav");
  nav?.classList.toggle("open");
}
function closeMobileNav() {
  document.getElementById("mobileNav")?.classList.remove("open");
}

// ===== EVENT LISTENERS =====
function setupEventListeners() {
  window.addEventListener("scroll", () => {
    document
      .querySelector(".navbar")
      ?.classList.toggle("scrolled", window.scrollY > 20);
  });

  window.addEventListener("popstate", (e) => {
    const page = e.state?.page || "home";
    state.currentPage = page;
    state.pageParams = e.state?.params || {};
    renderPage();
  });

  document.addEventListener("click", (e) => {
    const results = document.getElementById("searchResults");
    if (
      results &&
      !results.contains(e.target) &&
      !e.target.closest(".nav-search")
    ) {
      results.classList.remove("visible");
    }
  });

  // Auth form submissions
  document.getElementById("loginForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    login(e.target.email.value, e.target.password.value);
  });

  document.getElementById("registerForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    register(
      e.target.name.value,
      e.target.email.value,
      e.target.password.value,
      e.target.phone.value,
    );
  });
}

// Init on DOM ready
document.addEventListener("DOMContentLoaded", init);
