// public/js/vendor-dashboard.js

// UNIFOOD — Vendor Dashboard Client-Side Logic (Complete)

console.log("[VENDOR-JS] Loading vendor dashboard...");

// GLOBAL STATE

const VendorState = {
  vendor: null,
  user: null,
  orders: [],
  menuItems: [],
  categories: [],
  currentSection: "orders",
  currentOrderFilter: "all",
  currentOrderPeriod: "7days",
  currentMenuCategory: "all",
  analyticsPeriod: "30days",
  charts: {},
  notifDropdownOpen: false,
  selectedItemImage: null,
  refreshInterval: null,
};

// INITIALIZATION

document.addEventListener("DOMContentLoaded", () => {
  console.log("[VENDOR-JS] DOM loaded, initializing...");
  initTheme();
  initSidebar();
  initNavigation();
  initLogout();
  initNotifications();
  initStoreToggle();
  initMenuModal();
  initSettingsForms();
  initDeleteAccount();
  loadProfile();
  initVendorReportModal();
  initVendorSupportModal();

  // Auto-refresh orders every 30 seconds
  VendorState.refreshInterval = setInterval(() => {
    if (VendorState.currentSection === "orders") {
      loadOrders(true);
    }
  }, 30000);
});

// THEME MANAGEMENT

function initTheme() {
  const saved = localStorage.getItem("unifood-theme") || "light";
  document.documentElement.setAttribute("data-theme", saved);
  updateThemeIcon(saved);

  document.getElementById("themeToggle").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("unifood-theme", next);
    updateThemeIcon(next);
    console.log(`[THEME] Switched to ${next}`);
    if (VendorState.currentSection === "analytics") {
      loadAnalytics();
    }
  });
}

function updateThemeIcon(theme) {
  const icon = document.getElementById("themeIcon");
  icon.className = theme === "dark" ? "fas fa-sun" : "fas fa-moon";
}

// SIDEBAR

function initSidebar() {
  const sidebar = document.getElementById("sidebar");
  const toggle = document.getElementById("sidebarToggle");
  const overlay = document.getElementById("sidebarOverlay");
  const main = document.getElementById("mainContent");

  toggle.addEventListener("click", () => {
    const isMobile = window.innerWidth <= 768;
    if (isMobile) {
      sidebar.classList.toggle("open");
      overlay.classList.toggle("show");
    } else {
      sidebar.classList.toggle("closed");
      main.classList.toggle("sidebar-closed");
    }
  });

  overlay.addEventListener("click", () => {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
  });

  document.querySelectorAll(".sidebar-nav .nav-item").forEach((item) => {
    item.addEventListener("click", () => {
      if (window.innerWidth <= 768) {
        sidebar.classList.remove("open");
        overlay.classList.remove("show");
      }
    });
  });
}

// NAVIGATION

function initNavigation() {
  const navItems = document.querySelectorAll(".sidebar-nav .nav-item");
  const sections = document.querySelectorAll(".dashboard-section");
  const titles = {
    orders: "My Orders",
    menu: "Menu Management",
    analytics: "Analytics",
    settings: "Settings",
  };

  navItems.forEach((item) => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      const section = item.getAttribute("data-section");
      if (!section) return;

      navItems.forEach((n) => n.classList.remove("active"));
      item.classList.add("active");

      sections.forEach((s) => s.classList.remove("active"));
      const target = document.getElementById(
        `section${section.charAt(0).toUpperCase() + section.slice(1)}`,
      );
      if (target) target.classList.add("active");

      document.getElementById("pageTitle").textContent =
        titles[section] || section;
      VendorState.currentSection = section;
      console.log(`[NAV] Switched to: ${section}`);

      switch (section) {
        case "orders":
          loadOrders();
          break;
        case "menu":
          loadMenu();
          break;
        case "analytics":
          loadAnalytics();
          break;
        case "settings":
          loadSettingsData();
          break;
      }
    });
  });
}

// LOGOUT

function initLogout() {
  const doLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/login";
    } catch (err) {
      console.error("[AUTH] Logout error:", err);
      window.location.href = "/login";
    }
  };

  document.getElementById("headerLogout").addEventListener("click", doLogout);
  document.getElementById("sidebarLogout").addEventListener("click", doLogout);
  const sl = document.getElementById("settingsLogout");
  if (sl) sl.addEventListener("click", doLogout);
}

// STORE TOGGLE

function initStoreToggle() {
  document
    .getElementById("storeToggleBtn")
    .addEventListener("click", async () => {
      try {
        const res = await fetch("/api/vendor/toggle-open", { method: "PUT" });
        const data = await res.json();
        if (res.ok) {
          updateStoreUI(data.is_open);
          showToast("success", "Store Status", data.message);
        } else {
          showToast("error", "Error", data.error);
        }
      } catch (err) {
        console.error("[STORE] Toggle error:", err);
        showToast("error", "Error", "Failed to toggle store status.");
      }
    });
}

function updateStoreUI(isOpen) {
  const btn = document.getElementById("storeToggleBtn");
  const text = document.getElementById("storeToggleText");
  if (isOpen) {
    btn.className = "btn btn-sm btn-success";
    text.textContent = "Open";
  } else {
    btn.className = "btn btn-sm btn-danger";
    text.textContent = "Closed";
  }
}

// LOAD PROFILE

async function loadProfile() {
  console.log("[VENDOR-JS] Loading profile...");
  try {
    const res = await fetch("/api/vendor/profile");
    const data = await res.json();

    if (!res.ok) {
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (res.status === 403 && data.status === "pending") {
        showPendingApproval();
        return;
      }
      if (res.status === 403 && data.status === "rejected") {
        showRejected(data.reason);
        return;
      }
      throw new Error(data.error);
    }

    VendorState.vendor = data.vendor;
    VendorState.user = data.user;

    // Sidebar
    const name = data.vendor.business_name || "Vendor";
    document.getElementById("sidebarName").textContent = name;
    document.getElementById("sidebarAvatarLetter").textContent = name
      .charAt(0)
      .toUpperCase();

    if (data.vendor.logo || data.user.profile_image) {
      const src = data.vendor.logo || data.user.profile_image;
      document.getElementById("sidebarAvatar").innerHTML =
        `<img src="${src}" alt="Logo" />`;
    }

    updateStoreUI(data.vendor.is_open);

    // Stats
    document.getElementById("statNewOrders").textContent = data.active.pending;
    document.getElementById("statPreparing").textContent =
      data.active.preparing;
    document.getElementById("statTodayOrders").textContent = data.today.orders;
    document.getElementById("statTodayRevenue").textContent =
      `GH₵${data.today.revenue.toFixed(2)}`;

    // Tutorial
    if (
      data.vendor.total_orders === 0 &&
      !localStorage.getItem("vendor-tutorial-seen")
    ) {
      document.getElementById("vendorTutorial").classList.remove("hidden");
      document
        .getElementById("tutorialDismiss")
        .addEventListener("click", () => {
          document.getElementById("vendorTutorial").classList.add("hidden");
          localStorage.setItem("vendor-tutorial-seen", "true");
        });
    }

    loadOrders();
    console.log(`[VENDOR-JS] Profile loaded: ${name}`);
  } catch (err) {
    console.error("[VENDOR-JS] Profile error:", err);
    showToast("error", "Error", "Failed to load profile.");
  }
}

function showPendingApproval() {
  document.querySelector(".content-wrapper").innerHTML = `
    <div class="empty-state" style="min-height:60vh;display:flex;flex-direction:column;align-items:center;justify-content:center;">
      <i class="fas fa-hourglass-half" style="font-size:4rem;color:var(--warning);margin-bottom:1rem;"></i>
      <h3>Pending Approval</h3>
      <p>Your vendor account is awaiting admin approval. You'll be notified once approved.</p>
      <button class="btn btn-outline" onclick="window.location.reload()" style="margin-top:1rem;">
        <i class="fas fa-sync"></i> Check Again
      </button>
    </div>`;
}

function showRejected(reason) {
  document.querySelector(".content-wrapper").innerHTML = `
    <div class="empty-state" style="min-height:60vh;display:flex;flex-direction:column;align-items:center;justify-content:center;">
      <i class="fas fa-times-circle" style="font-size:4rem;color:var(--danger);margin-bottom:1rem;"></i>
      <h3>Application Rejected</h3>
      <p>${reason || "Your vendor application was rejected. Please contact support."}</p>
    </div>`;
}

// ORDERS

async function loadOrders(silent = false) {
  console.log(`[ORDERS] Loading... (silent: ${silent})`);
  try {
    const params = new URLSearchParams({
      status: VendorState.currentOrderFilter,
      period: VendorState.currentOrderPeriod,
    });

    const res = await fetch(`/api/vendor/orders?${params}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    VendorState.orders = data.orders;

    // Counts
    document.getElementById("countAll").textContent = data.counts.all || 0;
    document.getElementById("countPending").textContent =
      data.counts.pending || 0;
    document.getElementById("countPreparing").textContent =
      data.counts.preparing || 0;
    document.getElementById("countReady").textContent = data.counts.ready || 0;
    document.getElementById("countCompleted").textContent =
      data.counts.completed || 0;
    document.getElementById("countCancelled").textContent =
      data.counts.cancelled || 0;
    document.getElementById("statNewOrders").textContent =
      data.counts.pending || 0;
    document.getElementById("statPreparing").textContent =
      data.counts.preparing || 0;

    renderOrders(data.orders);
    if (!silent) {
      initOrderFilters();
      initOrderPeriod();
    }
  } catch (err) {
    console.error("[ORDERS] Error:", err);
    if (!silent) showToast("error", "Error", "Failed to load orders.");
  }
}

function initOrderFilters() {
  document.querySelectorAll("#orderFilterTabs .filter-tab").forEach((tab) => {
    const clone = tab.cloneNode(true);
    tab.parentNode.replaceChild(clone, tab);
    clone.addEventListener("click", () => {
      document
        .querySelectorAll("#orderFilterTabs .filter-tab")
        .forEach((t) => t.classList.remove("active"));
      clone.classList.add("active");
      VendorState.currentOrderFilter = clone.getAttribute("data-status");
      loadOrders();
    });
  });
}

function initOrderPeriod() {
  const el = document.getElementById("orderPeriod");
  const clone = el.cloneNode(true);
  el.parentNode.replaceChild(clone, el);
  clone.value = VendorState.currentOrderPeriod;
  clone.addEventListener("change", (e) => {
    VendorState.currentOrderPeriod = e.target.value;
    loadOrders();
  });
}

function renderOrders(orders) {
  const container = document.getElementById("ordersContainer");
  if (!orders || orders.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-receipt"></i>
        <h3>No orders found</h3>
        <p>Orders matching your filter will appear here.</p>
      </div>`;
    return;
  }

  container.innerHTML = orders
    .map((order) => {
      const urgencyClass =
        order.urgency === "urgent"
          ? "urgent"
          : order.urgency === "overdue"
            ? "overdue"
            : "";

      const itemsHtml = order.items
        .map(
          (item) => `
      <div class="order-item-row">
        <span><span class="item-qty">${item.quantity}x</span> ${item.item_name} <span class="item-size">(${item.size_name})</span></span>
        <span class="item-line-price">GH₵${(item.unit_price * item.quantity).toFixed(2)}</span>
      </div>`,
        )
        .join("");

      let actions = "";
      if (order.status === "pending") {
        actions = `
    <button class="btn btn-info btn-sm" onclick="updateOrderStatus(${order.id},'preparing')">
      <i class="fas fa-fire-burner"></i> Accept & Prepare
    </button>
    <button class="btn btn-danger btn-sm" onclick="updateOrderStatus(${order.id},'cancelled')">
      <i class="fas fa-times"></i> Reject
    </button>`;
      } else if (order.status === "preparing") {
        actions = `
    <button class="btn btn-success btn-sm" onclick="updateOrderStatus(${order.id},'ready')">
      <i class="fas fa-check"></i> Ready for Pickup
    </button>`;
      } else if (order.status === "ready") {
        actions = `
    <button class="btn btn-secondary btn-sm" onclick="updateOrderStatus(${order.id},'completed')">
      <i class="fas fa-handshake"></i> Complete
    </button>`;
      } else if (order.status === "completed" || order.status === "cancelled") {
        actions = `
    <button class="btn btn-ghost btn-sm" 
      style="color:var(--danger);"
      onclick="openVendorReportModal(${order.id}, '${order.order_code}')"
      title="Report an issue with this order">
      <i class="fas fa-flag"></i> Report Issue
    </button>`;
      }

      const time = new Date(order.created_at).toLocaleString("en-GH", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        day: "numeric",
        month: "short",
      });
      const pickup = order.pickup_time
        ? `<span style="color:var(--info);font-weight:600;">Pickup: ${new Date(order.pickup_time).toLocaleTimeString("en-GH", { hour: "2-digit", minute: "2-digit", hour12: true })}</span>`
        : `<span style="color:var(--text-secondary);">Immediate</span>`;
      const typeTag =
        order.order_type === "preorder"
          ? `<span class="badge badge-info">Pre-order</span>`
          : `<span class="badge badge-secondary">Immediate</span>`;
      const initial = (order.student_first_name || "S").charAt(0).toUpperCase();

      return `
      <div class="order-card ${urgencyClass}">
        <div class="order-header">
          <div style="display:flex;align-items:center;gap:0.75rem;">
            <span class="order-code">${order.order_code}</span>
            <span class="status-badge ${order.status}"><i class="fas fa-circle" style="font-size:0.5rem;"></i> ${order.status}</span>
            ${typeTag}
          </div>
          <div style="display:flex;align-items:center;gap:1rem;">
            <span class="order-time"><i class="fas fa-clock"></i> ${time}</span>
            ${pickup}
          </div>
        </div>
        <div class="order-body" style="cursor:pointer;" onclick="showOrderDetail(${order.id})">
          <div class="order-items-list">${itemsHtml}</div>
          ${order.special_instructions ? `<p style="font-size:0.82rem;color:var(--info);font-style:italic;margin-top:0.5rem;"><i class="fas fa-comment-alt"></i> ${order.special_instructions}</p>` : ""}
          <div class="order-total-row">
            <span>Total</span>
            <span class="total-amount">GH₵${order.total_amount.toFixed(2)}</span>
          </div>
        </div>
        <div class="order-footer">
          <div class="order-customer">
            <div class="customer-avatar">${initial}</div>
            <div>
              <div style="font-weight:600;">${order.student_first_name} ${order.student_last_name || ""}</div>
              ${order.student_phone ? `<div style="font-size:0.75rem;color:var(--text-secondary);">${order.student_phone}</div>` : ""}
            </div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">${actions}</div>
        </div>
      </div>`;
    })
    .join("");
}

// UPDATE ORDER STATUS

async function updateOrderStatus(orderId, newStatus) {
  console.log(`[ORDERS] ${orderId} → ${newStatus}`);
  try {
    const res = await fetch(`/api/vendor/orders/${orderId}/status`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast("success", "Order Updated", data.message);
    loadOrders();
    loadDashboardStats();
  } catch (err) {
    console.error("[ORDERS] Update error:", err);
    showToast("error", "Error", err.message || "Failed to update order.");
  }
}

// ORDER DETAIL MODAL

async function showOrderDetail(orderId) {
  try {
    const res = await fetch(`/api/vendor/orders/${orderId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    const o = data.order;
    document.getElementById("detailOrderCode").textContent = o.order_code;
    const oTime = new Date(o.created_at).toLocaleString("en-GH");
    const pTime = o.pickup_time
      ? new Date(o.pickup_time).toLocaleString("en-GH")
      : "Immediate";

    const items = o.items
      .map(
        (i) => `
      <div class="order-item-row" style="padding:0.5rem 0;">
        <div style="display:flex;align-items:center;gap:0.75rem;">
          <div style="width:40px;height:40px;border-radius:var(--radius-md);overflow:hidden;background:var(--bg-tertiary);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            ${i.item_image ? `<img src="${i.item_image}" style="width:100%;height:100%;object-fit:cover;" />` : `<i class="fas fa-utensils" style="color:var(--text-tertiary);"></i>`}
          </div>
          <div>
            <div style="font-weight:600;">${i.item_name}</div>
            <div style="font-size:0.78rem;color:var(--text-secondary);">${i.size_name} × ${i.quantity}</div>
            ${i.special_instructions ? `<div style="font-size:0.75rem;color:var(--info);font-style:italic;">${i.special_instructions}</div>` : ""}
          </div>
        </div>
        <span style="font-weight:700;">GH₵${(i.unit_price * i.quantity).toFixed(2)}</span>
      </div>`,
      )
      .join("");

    const review = o.review
      ? `
      <div style="margin-top:1rem;padding:1rem;background:var(--bg-tertiary);border-radius:var(--radius-md);">
        <span style="color:var(--warning);font-weight:700;">${"★".repeat(o.review.rating)}${"☆".repeat(5 - o.review.rating)}</span>
        ${o.review.comment ? `<p style="font-size:0.88rem;margin-top:0.5rem;">"${o.review.comment}"</p>` : ""}
      </div>`
      : "";

    document.getElementById("orderDetailBody").innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1.5rem;">
        <div><p class="text-sm text-muted">Order Code</p><p style="font-weight:700;font-family:var(--font-mono);">${o.order_code}</p></div>
        <div><p class="text-sm text-muted">Status</p><span class="status-badge ${o.status}">${o.status}</span></div>
        <div><p class="text-sm text-muted">Order Time</p><p>${oTime}</p></div>
        <div><p class="text-sm text-muted">Pickup Time</p><p>${pTime}</p></div>
        <div><p class="text-sm text-muted">Customer</p><p style="font-weight:600;">${o.student_first_name} ${o.student_last_name || ""}</p></div>
        <div><p class="text-sm text-muted">Phone</p><p>${o.student_phone || "N/A"}</p></div>
        <div><p class="text-sm text-muted">Payment</p><span class="badge ${o.payment_status === "paid" ? "badge-success" : "badge-warning"}">${o.payment_status}</span></div>
        <div><p class="text-sm text-muted">Type</p><span class="badge badge-info">${o.order_type}</span></div>
      </div>
      ${o.special_instructions ? `<div style="padding:0.75rem;background:var(--info-light);border-radius:var(--radius-md);margin-bottom:1rem;"><i class="fas fa-comment-alt" style="color:var(--info);"></i> <strong>Instructions:</strong> ${o.special_instructions}</div>` : ""}
      <h4 style="margin-bottom:0.75rem;">Order Items</h4>
      <div style="border:1px solid var(--border-light);border-radius:var(--radius-md);padding:0.5rem 1rem;">
        ${items}
        <div class="order-total-row">
          <span style="font-size:1.05rem;">Total</span>
          <span style="font-size:1.15rem;color:var(--primary);font-weight:800;">GH₵${o.total_amount.toFixed(2)}</span>
        </div>
      </div>
      ${review}`;

    openModal("orderDetailModal");
  } catch (err) {
    console.error("[ORDERS] Detail error:", err);
    showToast("error", "Error", "Failed to load order details.");
  }
}

document
  .getElementById("orderDetailClose")
  .addEventListener("click", () => closeModal("orderDetailModal"));
document
  .getElementById("orderDetailCloseBtn")
  .addEventListener("click", () => closeModal("orderDetailModal"));

// DASHBOARD STATS

async function loadDashboardStats() {
  try {
    const res = await fetch("/api/vendor/dashboard-stats");
    const data = await res.json();
    if (!res.ok) return;
    document.getElementById("statNewOrders").textContent = data.newOrders;
    document.getElementById("statTodayOrders").textContent = data.today.orders;
    document.getElementById("statTodayRevenue").textContent =
      `GH₵${data.today.revenue.toFixed(2)}`;
    updateStoreUI(data.is_open);
  } catch (err) {
    console.error("[STATS] Error:", err);
  }
}

// MENU MANAGEMENT

async function loadMenu() {
  console.log("[MENU] Loading...");
  try {
    const res = await fetch("/api/vendor/menu?include_deleted=true");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    VendorState.menuItems = data.items;
    VendorState.categories = data.categories;

    renderMenuCategoryTabs(data.categories);
    renderMenuItems(data.items);
    populateCategoryDropdown(data.categories);
  } catch (err) {
    console.error("[MENU] Error:", err);
    showToast("error", "Error", "Failed to load menu.");
  }
}

function renderMenuCategoryTabs(categories) {
  const container = document.getElementById("menuCategoryTabs");
  container.innerHTML = `<button class="category-tab active" data-category="all"><i class="fas fa-th"></i> All</button>`;
  categories.forEach((cat) => {
    container.innerHTML += `<button class="category-tab" data-category="${cat.id}"><i class="${cat.icon}"></i> ${cat.name}</button>`;
  });

  container.querySelectorAll(".category-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      container
        .querySelectorAll(".category-tab")
        .forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      VendorState.currentMenuCategory = tab.getAttribute("data-category");
      filterMenuItems();
    });
  });
}

function filterMenuItems() {
  const cat = VendorState.currentMenuCategory;
  const items = VendorState.menuItems.filter((i) => !i.is_deleted);
  const filtered =
    cat === "all"
      ? items
      : items.filter((i) => String(i.category_id) === String(cat));
  renderActiveMenuGrid(filtered);
}

function renderMenuItems(items) {
  const active = items.filter((i) => !i.is_deleted);
  const deleted = items.filter((i) => i.is_deleted);

  renderActiveMenuGrid(active);

  // Unavailable section
  const unavailSection = document.getElementById("unavailableSection");
  const unavailGrid = document.getElementById("unavailableGrid");

  if (deleted.length > 0) {
    unavailSection.classList.remove("hidden");
    unavailGrid.innerHTML = deleted
      .map(
        (item) => `
      <div class="menu-item-card" style="opacity:0.7;">
        <div class="item-image">
          ${item.image ? `<img src="${item.image}" alt="${item.name}" />` : `<div class="no-image"><i class="fas fa-utensils"></i></div>`}
          <div class="sold-out-overlay">Unavailable</div>
        </div>
        <div class="item-details">
          <div class="item-name">${item.name}</div>
          <div class="item-meta" style="flex-direction:column;align-items:flex-start;">
            <span class="text-sm text-muted">${item.category_name}</span>
            <button class="btn btn-success btn-sm" onclick="restoreMenuItem(${item.id})" style="margin-top:0.5rem;">
              <i class="fas fa-undo"></i> Restore
            </button>
          </div>
        </div>
      </div>`,
      )
      .join("");
  } else {
    unavailSection.classList.add("hidden");
  }
}

function renderActiveMenuGrid(items) {
  const grid = document.getElementById("vendorMenuGrid");
  if (!items || items.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-utensils"></i>
        <h3>No menu items</h3>
        <p>Add your first item to start selling.</p>
      </div>`;
    return;
  }

  grid.innerHTML = items
    .map((item) => {
      const priceRange =
        item.sizes && item.sizes.length > 0
          ? item.sizes.map((s) => s.price)
          : [0];
      const minPrice = Math.min(...priceRange);
      const maxPrice = Math.max(...priceRange);
      const priceText =
        minPrice === maxPrice
          ? `GH₵${minPrice.toFixed(2)}`
          : `GH₵${minPrice.toFixed(2)} - ${maxPrice.toFixed(2)}`;

      const stockBadge =
        item.stock_count === 0
          ? `<span class="badge badge-danger">Sold Out</span>`
          : item.stock_count <= 3
            ? `<span class="badge badge-warning">Low: ${item.stock_count}</span>`
            : `<span class="badge badge-success">Stock: ${item.stock_count}</span>`;

      return `
      <div class="menu-item-card">
        <div class="item-image">
          ${item.image ? `<img src="${item.image}" alt="${item.name}" />` : `<div class="no-image"><i class="fas fa-utensils"></i></div>`}
          ${item.stock_count === 0 ? `<div class="sold-out-overlay">Sold Out</div>` : ""}
          <span class="item-category-badge"><i class="${item.category_icon}"></i> ${item.category_name}</span>
        </div>
        <div class="item-details">
          <div class="item-name">${item.name}</div>
          <div class="item-description">${item.description || "No description"}</div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin:0.5rem 0;">
            ${(item.sizes || []).map((s) => `<span class="badge badge-secondary">${s.size_name}: GH₵${s.price.toFixed(2)}</span>`).join("")}
          </div>
          <div class="item-meta">
            <span class="item-price">${priceText}</span>
            ${stockBadge}
          </div>
          <div style="display:flex;gap:0.5rem;margin-top:0.75rem;">
            <button class="btn btn-outline btn-sm" onclick='openEditItem(${item.id})'>
              <i class="fas fa-edit"></i> Edit
            </button>
            <button class="btn btn-danger btn-sm" onclick="deleteMenuItem(${item.id})">
              <i class="fas fa-trash"></i>
            </button>
          </div>
        </div>
      </div>`;
    })
    .join("");
}

function populateCategoryDropdown(categories) {
  const select = document.getElementById("itemCategory");
  select.innerHTML = `<option value="">Select category</option>`;
  categories.forEach((cat) => {
    select.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
  });
}

// MENU ITEM MODAL

function initMenuModal() {
  // Add item button
  document.getElementById("addItemBtn").addEventListener("click", () => {
    resetItemForm();
    document.getElementById("itemModalTitle").textContent = "Add Menu Item";
    openModal("itemModal");
  });

  // Close
  document
    .getElementById("itemModalClose")
    .addEventListener("click", () => closeModal("itemModal"));
  document
    .getElementById("itemModalCancel")
    .addEventListener("click", () => closeModal("itemModal"));

  // Size checkboxes enable/disable price inputs
  ["Small", "Medium", "Large"].forEach((size) => {
    const check = document.getElementById(`size${size}Check`);
    const price = document.getElementById(`size${size}Price`);
    check.addEventListener("change", () => {
      price.disabled = !check.checked;
      if (!check.checked) price.value = "";
    });
  });

  // Image upload
  const imageUpload = document.getElementById("itemImageUpload");
  const imageInput = document.getElementById("itemImageInput");

  imageUpload.addEventListener("click", () => imageInput.click());
  imageUpload.addEventListener("dragover", (e) => {
    e.preventDefault();
    imageUpload.classList.add("dragover");
  });
  imageUpload.addEventListener("dragleave", () =>
    imageUpload.classList.remove("dragover"),
  );
  imageUpload.addEventListener("drop", (e) => {
    e.preventDefault();
    imageUpload.classList.remove("dragover");
    if (e.dataTransfer.files.length) handleItemImage(e.dataTransfer.files[0]);
  });

  imageInput.addEventListener("change", (e) => {
    if (e.target.files.length) handleItemImage(e.target.files[0]);
  });

  document.getElementById("itemImageRemove").addEventListener("click", () => {
    VendorState.selectedItemImage = null;
    document.getElementById("itemImagePreview").classList.add("hidden");
    document.getElementById("itemImageUpload").classList.remove("hidden");
    document.getElementById("itemImageInput").value = "";
  });

  // Save
  document
    .getElementById("itemModalSave")
    .addEventListener("click", saveMenuItem);
}

function handleItemImage(file) {
  const maxSize = 5 * 1024 * 1024;
  if (file.size > maxSize) {
    showToast("error", "Error", "Image must be under 5MB.");
    return;
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    showToast("error", "Error", "Only JPEG, PNG, or WebP allowed.");
    return;
  }

  VendorState.selectedItemImage = file;
  const reader = new FileReader();
  reader.onload = (e) => {
    document.getElementById("itemImagePreviewImg").src = e.target.result;
    document.getElementById("itemImageName").textContent = file.name;
    document.getElementById("itemImageSize").textContent =
      (file.size / 1024).toFixed(1) + " KB";
    document.getElementById("itemImagePreview").classList.remove("hidden");
    document.getElementById("itemImageUpload").classList.add("hidden");
  };
  reader.readAsDataURL(file);
}

function resetItemForm() {
  document.getElementById("itemFormId").value = "";
  document.getElementById("itemName").value = "";
  document.getElementById("itemDescription").value = "";
  document.getElementById("itemCategory").value = "";
  document.getElementById("itemPrepTime").value = "15";
  document.getElementById("itemStock").value = "0";

  ["Small", "Medium", "Large"].forEach((s) => {
    document.getElementById(`size${s}Check`).checked = false;
    document.getElementById(`size${s}Price`).value = "";
    document.getElementById(`size${s}Price`).disabled = true;
  });

  VendorState.selectedItemImage = null;
  document.getElementById("itemImagePreview").classList.add("hidden");
  document.getElementById("itemImageUpload").classList.remove("hidden");
  document.getElementById("itemImageInput").value = "";
}

function openEditItem(itemId) {
  const item = VendorState.menuItems.find((i) => i.id === itemId);
  if (!item) return;

  resetItemForm();
  document.getElementById("itemModalTitle").textContent = "Edit Menu Item";
  document.getElementById("itemFormId").value = item.id;
  document.getElementById("itemName").value = item.name;
  document.getElementById("itemDescription").value = item.description || "";
  document.getElementById("itemCategory").value = item.category_id;
  document.getElementById("itemPrepTime").value = item.preparation_time || 15;
  document.getElementById("itemStock").value = item.stock_count || 0;

  // Sizes
  if (item.sizes) {
    item.sizes.forEach((size) => {
      const check = document.getElementById(`size${size.size_name}Check`);
      const price = document.getElementById(`size${size.size_name}Price`);
      if (check && price) {
        check.checked = true;
        price.disabled = false;
        price.value = size.price;
      }
    });
  }

  // Image
  if (item.image) {
    document.getElementById("itemImagePreviewImg").src = item.image;
    document.getElementById("itemImageName").textContent = "Current image";
    document.getElementById("itemImageSize").textContent = "";
    document.getElementById("itemImagePreview").classList.remove("hidden");
    document.getElementById("itemImageUpload").classList.add("hidden");
  }

  openModal("itemModal");
}

async function saveMenuItem() {
  const id = document.getElementById("itemFormId").value;
  const name = document.getElementById("itemName").value.trim();
  const description = document.getElementById("itemDescription").value.trim();
  const category_id = document.getElementById("itemCategory").value;
  const preparation_time = document.getElementById("itemPrepTime").value;
  const stock_count = document.getElementById("itemStock").value;

  if (!name) {
    showToast("error", "Error", "Item name is required.");
    return;
  }
  if (!category_id) {
    showToast("error", "Error", "Category is required.");
    return;
  }

  // Collect sizes
  const sizes = [];
  ["Small", "Medium", "Large"].forEach((s) => {
    const check = document.getElementById(`size${s}Check`);
    const price = document.getElementById(`size${s}Price`);
    if (check.checked && price.value) {
      sizes.push({ name: s, price: parseFloat(price.value) });
    }
  });

  if (sizes.length === 0) {
    showToast("error", "Error", "At least one size with price is required.");
    return;
  }

  const payload = {
    name,
    description,
    category_id: parseInt(category_id),
    sizes,
    stock_count: parseInt(stock_count),
    preparation_time: parseInt(preparation_time),
  };

  try {
    let res;
    if (id) {
      res = await fetch(`/api/vendor/menu/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } else {
      res = await fetch("/api/vendor/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    }

    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    // Upload image if selected
    const itemId = id || data.item_id;
    if (VendorState.selectedItemImage && itemId) {
      const formData = new FormData();
      formData.append("item_image", VendorState.selectedItemImage);
      await fetch(`/api/vendor/menu/${itemId}/image`, {
        method: "POST",
        body: formData,
      });
    }

    showToast(
      "success",
      "Success",
      data.message || (id ? "Item updated!" : "Item added!"),
    );
    closeModal("itemModal");
    loadMenu();
  } catch (err) {
    console.error("[MENU] Save error:", err);
    showToast("error", "Error", err.message || "Failed to save item.");
  }
}

async function deleteMenuItem(itemId) {
  if (!confirm("Delete this menu item?")) return;
  try {
    const res = await fetch(`/api/vendor/menu/${itemId}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast("success", "Deleted", data.message);
    loadMenu();
  } catch (err) {
    console.error("[MENU] Delete error:", err);
    showToast("error", "Error", err.message || "Failed to delete item.");
  }
}

async function restoreMenuItem(itemId) {
  try {
    const res = await fetch(`/api/vendor/menu/${itemId}/restore`, {
      method: "PUT",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast("success", "Restored", data.message);
    loadMenu();
  } catch (err) {
    console.error("[MENU] Restore error:", err);
    showToast("error", "Error", err.message || "Failed to restore item.");
  }
}

// ANALYTICS

async function loadAnalytics() {
  console.log("[ANALYTICS] Loading...");
  try {
    const period = VendorState.analyticsPeriod;
    const res = await fetch(`/api/vendor/analytics?period=${period}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    // Stats
    document.getElementById("anTotalOrders").textContent =
      data.overview.total_orders;
    document.getElementById("anTotalRevenue").textContent =
      `GH₵${data.overview.total_revenue.toFixed(2)}`;
    document.getElementById("anAvgOrder").textContent =
      `GH₵${data.overview.avg_order_value.toFixed(2)}`;
    document.getElementById("anRating").textContent =
      data.rating.avg.toFixed(1);

    // Charts
    renderRevenueChart(data.dailyRevenue);
    renderCategoryChart(data.revenueByCategory);
    renderPeakHoursChart(data.ordersByHour);
    renderTopItems(data.topItems);
    loadReviews();

    // Init period selector
    initAnalyticsPeriod();
  } catch (err) {
    console.error("[ANALYTICS] Error:", err);
    showToast("error", "Error", "Failed to load analytics.");
  }
}

function initAnalyticsPeriod() {
  const el = document.getElementById("analyticsPeriod");
  const clone = el.cloneNode(true);
  el.parentNode.replaceChild(clone, el);
  clone.value = VendorState.analyticsPeriod;
  clone.addEventListener("change", (e) => {
    VendorState.analyticsPeriod = e.target.value;
    loadAnalytics();
  });
}

function getChartColors() {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  return {
    text: isDark ? "#ecf0f1" : "#2c3e50",
    grid: isDark ? "#2d3748" : "#e1e8ed",
    bg: isDark ? "#16213e" : "#ffffff",
  };
}

function renderRevenueChart(data) {
  const ctx = document.getElementById("revenueChart");
  if (VendorState.charts.revenue) VendorState.charts.revenue.destroy();

  const colors = getChartColors();
  VendorState.charts.revenue = new Chart(ctx, {
    type: "line",
    data: {
      labels: data.map((d) => {
        const dt = new Date(d.date);
        return dt.toLocaleDateString("en-GH", {
          month: "short",
          day: "numeric",
        });
      }),
      datasets: [
        {
          label: "Revenue (GH₵)",
          data: data.map((d) => d.revenue),
          borderColor: "#e74c3c",
          backgroundColor: "rgba(231,76,60,0.1)",
          fill: true,
          tension: 0.4,
          pointRadius: 4,
          pointBackgroundColor: "#e74c3c",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: colors.text } } },
      scales: {
        x: { ticks: { color: colors.text }, grid: { color: colors.grid } },
        y: {
          ticks: { color: colors.text, callback: (v) => "GH₵" + v },
          grid: { color: colors.grid },
        },
      },
    },
  });
}

function renderCategoryChart(data) {
  const ctx = document.getElementById("categoryChart");
  if (VendorState.charts.category) VendorState.charts.category.destroy();

  const chartColors = [
    "#e74c3c",
    "#3498db",
    "#2ecc71",
    "#f39c12",
    "#9b59b6",
    "#1abc9c",
    "#e67e22",
    "#34495e",
  ];
  const colors = getChartColors();

  VendorState.charts.category = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: data.map((d) => d.category),
      datasets: [
        {
          data: data.map((d) => d.revenue),
          backgroundColor: chartColors.slice(0, data.length),
          borderWidth: 2,
          borderColor: colors.bg,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: colors.text, padding: 15 },
        },
      },
    },
  });
}

function renderPeakHoursChart(data) {
  const ctx = document.getElementById("peakHoursChart");
  if (VendorState.charts.peak) VendorState.charts.peak.destroy();

  const colors = getChartColors();
  const allHours = Array.from({ length: 24 }, (_, i) => i);
  const hourData = allHours.map((h) => {
    const found = data.find((d) => d.hour === h);
    return found ? found.orders : 0;
  });

  VendorState.charts.peak = new Chart(ctx, {
    type: "bar",
    data: {
      labels: allHours.map((h) => `${h.toString().padStart(2, "0")}:00`),
      datasets: [
        {
          label: "Orders",
          data: hourData,
          backgroundColor: "rgba(52,152,219,0.6)",
          borderColor: "#3498db",
          borderWidth: 1,
          borderRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          ticks: { color: colors.text, maxRotation: 45 },
          grid: { display: false },
        },
        y: {
          ticks: { color: colors.text, stepSize: 1 },
          grid: { color: colors.grid },
        },
      },
    },
  });
}

function renderTopItems(items) {
  const container = document.getElementById("topItemsList");
  if (!items || items.length === 0) {
    container.innerHTML = `<div class="empty-state" style="padding:1rem;"><p>No sales data yet</p></div>`;
    return;
  }

  container.innerHTML = items
    .map(
      (item, i) => `
    <div style="display:flex;align-items:center;justify-content:space-between;padding:0.6rem 0;border-bottom:1px solid var(--border-light);">
      <div style="display:flex;align-items:center;gap:0.75rem;">
        <span style="width:24px;height:24px;border-radius:50%;background:var(--primary-light);color:var(--primary);display:flex;align-items:center;justify-content:center;font-size:0.75rem;font-weight:700;">${i + 1}</span>
        <span style="font-weight:600;">${item.item_name}</span>
      </div>
      <div style="text-align:right;">
        <div style="font-weight:700;color:var(--primary);">GH₵${item.total_revenue.toFixed(2)}</div>
        <div style="font-size:0.75rem;color:var(--text-secondary);">${item.total_sold} sold</div>
      </div>
    </div>`,
    )
    .join("");
}

async function loadReviews() {
  try {
    const res = await fetch("/api/vendor/reviews");
    const data = await res.json();
    if (!res.ok) return;

    const container = document.getElementById("reviewsList");
    if (!data.reviews || data.reviews.length === 0) {
      container.innerHTML = `<div class="empty-state" style="padding:1rem;"><i class="fas fa-star"></i><p>No reviews yet</p></div>`;
      return;
    }

    container.innerHTML = data.reviews
      .slice(0, 10)
      .map(
        (r) => `
      <div style="padding:0.75rem 0;border-bottom:1px solid var(--border-light);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.3rem;">
          <div style="display:flex;align-items:center;gap:0.5rem;">
            <span style="font-weight:600;">${r.first_name} ${r.last_name || ""}</span>
            <span style="color:var(--warning);">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</span>
          </div>
          <span style="font-size:0.75rem;color:var(--text-secondary);">${new Date(r.created_at).toLocaleDateString("en-GH")}</span>
        </div>
        ${r.comment ? `<p style="font-size:0.88rem;color:var(--text-secondary);">"${r.comment}"</p>` : ""}
        <span style="font-size:0.75rem;color:var(--text-tertiary);">Order: ${r.order_code}</span>
      </div>`,
      )
      .join("");
  } catch (err) {
    console.error("[REVIEWS] Error:", err);
  }
}

// SETTINGS

function initSettingsForms() {
  // Profile form
  document
    .getElementById("profileForm")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await fetch("/api/vendor/settings/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            business_name: document
              .getElementById("settBusinessName")
              .value.trim(),
            contact_number: document
              .getElementById("settContactNumber")
              .value.trim(),
            location: document.getElementById("settLocation").value.trim(),
            description: document
              .getElementById("settDescription")
              .value.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        showToast("success", "Saved", "Profile updated successfully.");
        loadProfile();
      } catch (err) {
        showToast("error", "Error", err.message);
      }
    });

  // Logo upload
  document.getElementById("uploadLogoBtn").addEventListener("click", () => {
    document.getElementById("logoInput").click();
  });

  document.getElementById("logoInput").addEventListener("change", async (e) => {
    if (!e.target.files.length) return;
    const formData = new FormData();
    formData.append("logo", e.target.files[0]);
    try {
      const res = await fetch("/api/vendor/settings/logo", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast("success", "Saved", "Logo updated.");
      loadProfile();
      loadSettingsData();
    } catch (err) {
      showToast("error", "Error", err.message);
    }
  });

  // Remove logo
  document
    .getElementById("removeLogoBtn")
    .addEventListener("click", async () => {
      if (!confirm("Remove your logo?")) return;
      try {
        const res = await fetch("/api/vendor/settings/logo", {
          method: "DELETE",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        showToast("success", "Removed", "Logo removed.");
        loadProfile();
        loadSettingsData();
      } catch (err) {
        showToast("error", "Error", err.message);
      }
    });

  // Hours
  document
    .getElementById("saveHoursBtn")
    .addEventListener("click", async () => {
      try {
        const res = await fetch("/api/vendor/operating-hours", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            start: document.getElementById("settHoursStart").value,
            end: document.getElementById("settHoursEnd").value,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        showToast("success", "Saved", "Operating hours updated.");
      } catch (err) {
        showToast("error", "Error", err.message);
      }
    });

  // Password form
  document
    .getElementById("passwordForm")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      const newPass = document.getElementById("settNewPass").value;
      const confirmPass = document.getElementById("settConfirmPass").value;

      if (newPass !== confirmPass) {
        showToast("error", "Error", "Passwords do not match.");
        return;
      }

      try {
        const res = await fetch("/api/vendor/settings/password", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            current_password: document.getElementById("settCurrentPass").value,
            new_password: newPass,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        showToast("success", "Success", "Password changed successfully.");
        document.getElementById("passwordForm").reset();
        clearPasswordStrength();
      } catch (err) {
        showToast("error", "Error", err.message);
      }
    });

  // Password strength bar
  document.getElementById("settNewPass").addEventListener("input", (e) => {
    updatePasswordStrength(e.target.value);
  });

  // Toggle password visibility
  document.getElementById("toggleNewPass").addEventListener("click", () => {
    const input = document.getElementById("settNewPass");
    const icon = document.getElementById("toggleNewPass").querySelector("i");
    if (input.type === "password") {
      input.type = "text";
      icon.className = "fas fa-eye-slash";
    } else {
      input.type = "password";
      icon.className = "fas fa-eye";
    }
  });
}

function updatePasswordStrength(password) {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password),
  };

  const strength = Object.values(checks).filter(Boolean).length;
  const labels = ["", "Very Weak", "Weak", "Fair", "Strong", "Very Strong"];

  // Segments
  for (let i = 1; i <= 5; i++) {
    const seg = document.getElementById(`seg${i}`);
    seg.className = "strength-bar-segment";
    if (i <= strength) {
      seg.classList.add("active", `strength-${strength}`);
    }
  }

  // Label
  const label = document.getElementById("strengthLabel");
  label.textContent = password ? labels[strength] : "";
  label.className = `strength-text strength-${strength}`;

  // Requirements
  document.getElementById("reqLen").className = checks.minLength ? "met" : "";
  document.getElementById("reqUpper").className = checks.hasUpper ? "met" : "";
  document.getElementById("reqLower").className = checks.hasLower ? "met" : "";
  document.getElementById("reqNum").className = checks.hasNumber ? "met" : "";
  document.getElementById("reqSpec").className = checks.hasSpecial ? "met" : "";
}

function clearPasswordStrength() {
  for (let i = 1; i <= 5; i++) {
    document.getElementById(`seg${i}`).className = "strength-bar-segment";
  }
  document.getElementById("strengthLabel").textContent = "";
  ["reqLen", "reqUpper", "reqLower", "reqNum", "reqSpec"].forEach((id) => {
    document.getElementById(id).className = "";
  });
}

async function loadSettingsData() {
  try {
    const res = await fetch("/api/vendor/profile");
    const data = await res.json();
    if (!res.ok) return;

    document.getElementById("settBusinessName").value =
      data.vendor.business_name || "";
    document.getElementById("settContactNumber").value =
      data.vendor.contact_number || "";
    document.getElementById("settLocation").value = data.vendor.location || "";
    document.getElementById("settDescription").value =
      data.vendor.description || "";
    document.getElementById("settHoursStart").value =
      data.vendor.operating_hours_start || "07:00";
    document.getElementById("settHoursEnd").value =
      data.vendor.operating_hours_end || "22:00";

    // Logo preview
    const preview = document.getElementById("settLogoPreview");
    if (data.vendor.logo) {
      preview.innerHTML = `<img src="${data.vendor.logo}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" />`;
    } else {
      const letter = (data.vendor.business_name || "V").charAt(0).toUpperCase();
      preview.innerHTML = `<span>${letter}</span>`;
    }
  } catch (err) {
    console.error("[SETTINGS] Load error:", err);
  }
}

// DELETE ACCOUNT

function initDeleteAccount() {
  document.getElementById("deleteAccountBtn").addEventListener("click", () => {
    openModal("deleteAccountModal");
  });

  document
    .getElementById("deleteModalClose")
    .addEventListener("click", () => closeModal("deleteAccountModal"));
  document
    .getElementById("deleteModalCancel")
    .addEventListener("click", () => closeModal("deleteAccountModal"));

  document
    .getElementById("deleteModalConfirm")
    .addEventListener("click", async () => {
      const password = document.getElementById("deleteConfirmPass").value;
      if (!password) {
        showToast("error", "Error", "Password is required.");
        return;
      }

      try {
        const res = await fetch("/api/vendor/settings/account", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        showToast("success", "Account Deleted", data.message);
        setTimeout(() => {
          window.location.href = "/login";
        }, 2000);
      } catch (err) {
        showToast("error", "Error", err.message);
      }
    });
}

// NOTIFICATIONS

function initNotifications() {
  const bell = document.getElementById("notifBell");
  const dropdown = document.getElementById("notifDropdown");

  bell.addEventListener("click", (e) => {
    e.stopPropagation();
    VendorState.notifDropdownOpen = !VendorState.notifDropdownOpen;
    dropdown.classList.toggle("show", VendorState.notifDropdownOpen);
    if (VendorState.notifDropdownOpen) loadNotifications();
  });

  document.addEventListener("click", (e) => {
    if (!dropdown.contains(e.target) && !bell.contains(e.target)) {
      dropdown.classList.remove("show");
      VendorState.notifDropdownOpen = false;
    }
  });

  document.getElementById("markAllRead").addEventListener("click", async () => {
    try {
      await fetch("/api/notifications/mark-all-read", { method: "PUT" });
      loadNotifications();
    } catch (err) {
      console.error("[NOTIF] Mark all read error:", err);
    }
  });

  // Load on init
  loadNotifications();
  setInterval(loadNotifications, 60000);
}

async function loadNotifications() {
  try {
    const res = await fetch("/api/notifications");
    const data = await res.json();
    if (!res.ok) return;

    const badge = document.getElementById("notifBadge");
    if (data.unread > 0) {
      badge.textContent = data.unread > 99 ? "99+" : data.unread;
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }

    const list = document.getElementById("notifList");
    if (!data.notifications || data.notifications.length === 0) {
      list.innerHTML = `<div class="empty-state" style="padding:2rem;"><i class="fas fa-bell-slash"></i><p>No notifications</p></div>`;
      return;
    }

    list.innerHTML = data.notifications
      .slice(0, 5)
      .map((n) => {
        const timeAgo = getTimeAgo(new Date(n.created_at));
        return `
        <div class="notification-item ${n.is_read ? "" : "unread"}" onclick="markNotifRead(${n.id})">
          <div class="notif-icon ${n.type}"><i class="fas fa-${getNotifIcon(n.type)}"></i></div>
          <div class="notif-content">
            <div class="notif-title">${n.title}</div>
            <div class="notif-message">${n.message}</div>
            <div class="notif-time">${timeAgo}</div>
          </div>
        </div>`;
      })
      .join("");
  } catch (err) {
    console.error("[NOTIF] Load error:", err);
  }
}

async function markNotifRead(id) {
  try {
    await fetch(`/api/notifications/${id}/read`, { method: "PUT" });
    loadNotifications();
  } catch (err) {
    console.error("[NOTIF] Mark read error:", err);
  }
}

function getNotifIcon(type) {
  const icons = {
    order: "shopping-bag",
    alert: "exclamation-triangle",
    achievement: "trophy",
    system: "cog",
    vendor: "store",
    info: "info-circle",
  };
  return icons[type] || "bell";
}

function getTimeAgo(date) {
  const seconds = Math.floor((new Date() - date) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// MODAL HELPERS

function openModal(id) {
  document.getElementById(id).classList.add("show");
  document.body.style.overflow = "hidden";
}

function closeModal(id) {
  document.getElementById(id).classList.remove("show");
  document.body.style.overflow = "";
}

// TOAST NOTIFICATIONS

function showToast(type, title, message, duration = 4000) {
  const container = document.getElementById("toastContainer");
  const icons = {
    success: "fa-check-circle",
    error: "fa-times-circle",
    warning: "fa-exclamation-triangle",
    info: "fa-info-circle",
  };

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <i class="fas ${icons[type] || icons.info} toast-icon"></i>
    <div class="toast-content">
      <div class="toast-title">${title}</div>
      <div class="toast-message">${message}</div>
    </div>
    <button class="toast-close" onclick="this.parentElement.remove()"><i class="fas fa-times"></i></button>
    <div class="toast-progress"></div>`;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(100px)";
    setTimeout(() => toast.remove(), 300);
  }, duration);

  console.log(`[TOAST] ${type}: ${title} — ${message}`);
}
// ============================================================
// VENDOR REPORTING & SUPPORT SYSTEM
// ============================================================

function openVendorReportModal(orderId, orderCode) {
  console.log(`[REPORT] Opening vendor report for order: ${orderCode}`);
  document.getElementById("vendorReportOrderId").value = orderId;
  document.getElementById("vendorReportModalTitle").textContent =
    `Report Issue — ${orderCode}`;
  document.getElementById("vendorReportType").value = "";
  document.getElementById("vendorReportDescription").value = "";
  openModal("vendorReportModal");
}

function initVendorReportModal() {
  document
    .getElementById("closeVendorReportModal")
    .addEventListener("click", () => closeModal("vendorReportModal"));

  document
    .getElementById("cancelVendorReport")
    .addEventListener("click", () => closeModal("vendorReportModal"));

  document
    .getElementById("submitVendorReport")
    .addEventListener("click", async () => {
      const orderId = document.getElementById("vendorReportOrderId").value;
      const type = document.getElementById("vendorReportType").value;
      const description = document
        .getElementById("vendorReportDescription")
        .value.trim();

      if (!type) {
        showToast("warning", "Required", "Please select an issue type.");
        return;
      }
      if (!description || description.length < 10) {
        showToast(
          "warning",
          "Required",
          "Please provide a description (min 10 characters).",
        );
        return;
      }

      const btn = document.getElementById("submitVendorReport");
      btn.disabled = true;
      btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Submitting...`;

      try {
        const res = await fetch("/api/vendor/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order_id: orderId ? parseInt(orderId) : null,
            type,
            description,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);

        closeModal("vendorReportModal");
        showToast("success", "Report Submitted ✅", data.message, 5000);
      } catch (err) {
        showToast("error", "Error", err.message || "Could not submit report.");
      } finally {
        btn.disabled = false;
        btn.innerHTML = `<i class="fas fa-paper-plane"></i> Submit Report`;
      }
    });

  console.log("[REPORT] ✓ Vendor report modal initialized");
}

function initVendorSupportModal() {
  // Open from settings button
  const openBtn = document.getElementById("openVendorSupportBtn");
  if (openBtn) {
    openBtn.addEventListener("click", () => {
      document.getElementById("vendorTicketSubject").value = "";
      document.getElementById("vendorTicketDescription").value = "";
      document.getElementById("vendorTicketPriority").value = "normal";
      openModal("vendorSupportModal");
    });
  }

  document
    .getElementById("closeVendorSupportModal")
    .addEventListener("click", () => closeModal("vendorSupportModal"));

  document
    .getElementById("cancelVendorSupport")
    .addEventListener("click", () => closeModal("vendorSupportModal"));

  document
    .getElementById("submitVendorSupport")
    .addEventListener("click", async () => {
      const subject = document
        .getElementById("vendorTicketSubject")
        .value.trim();
      const description = document
        .getElementById("vendorTicketDescription")
        .value.trim();
      const priority = document.getElementById("vendorTicketPriority").value;

      if (!subject) {
        showToast("warning", "Required", "Please enter a subject.");
        return;
      }
      if (!description || description.length < 10) {
        showToast(
          "warning",
          "Required",
          "Please provide more detail (min 10 characters).",
        );
        return;
      }

      const btn = document.getElementById("submitVendorSupport");
      btn.disabled = true;
      btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Submitting...`;

      try {
        const res = await fetch("/api/vendor/support", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subject, description, priority }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);

        closeModal("vendorSupportModal");
        showToast("success", "Ticket Submitted 🎫", data.message, 5000);
      } catch (err) {
        showToast("error", "Error", err.message || "Could not submit ticket.");
      } finally {
        btn.disabled = false;
        btn.innerHTML = `<i class="fas fa-paper-plane"></i> Submit Ticket`;
      }
    });

  console.log("[SUPPORT] ✓ Vendor support modal initialized");
}
console.log("[VENDOR-JS] ✓ Vendor dashboard loaded");
