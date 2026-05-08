// public/js/student-dashboard.js

// STUDENT DASHBOARD — Complete Client-Side Logic
// Part 1: Core, Navigation, Vendors, Menu, Cart

console.log("[STUDENT]");
console.log("[STUDENT] Student Dashboard initializing...");
console.log("[STUDENT]");

// 1. GLOBAL STATE

const state = {
  user: null,
  vendors: [],
  currentVendor: null,
  menuItems: [],
  categories: [],
  carts: {}, // { vendorId: { vendorName, items: [...] } }
  activeCartVendor: null,
  orders: [],
  budget: null,
  notifications: [],
  currentSection: "browse-menu",
  categoryChartInstance: null,
  weeklyChartInstance: null,
};

console.log("[STUDENT] Global state initialized");

// 2. TOAST NOTIFICATION SYSTEM

function showToast(type, title, message, duration = 4000) {
  const container = document.getElementById("toastContainer");
  const icons = {
    success: "fas fa-check-circle",
    error: "fas fa-exclamation-circle",
    warning: "fas fa-exclamation-triangle",
    info: "fas fa-info-circle",
  };
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `
        <i class="${icons[type] || icons.info} toast-icon"></i>
        <div class="toast-content">
            <div class="toast-title">${title}</div>
            <div class="toast-message">${message}</div>
        </div>
        <button class="toast-close" aria-label="Close"><i class="fas fa-times"></i></button>
        <div class="toast-progress"></div>
    `;
  container.appendChild(toast);
  console.log(`[TOAST] ${type}: ${title} — ${message}`);

  toast.querySelector(".toast-close").addEventListener("click", () => {
    toast.style.animation = "fadeIn 0.3s ease reverse";
    setTimeout(() => toast.remove(), 300);
  });

  setTimeout(() => {
    if (toast.parentNode) {
      toast.style.animation = "fadeIn 0.3s ease reverse";
      setTimeout(() => toast.remove(), 300);
    }
  }, duration);
}

// 3. API HELPER

async function apiRequest(url, options = {}) {
  console.log(`[API] ${options.method || "GET"} ${url}`);
  try {
    const response = await fetch(url, {
      headers: { "Content-Type": "application/json", ...options.headers },
      ...options,
    });
    const data = await response.json();
    console.log(`[API] Response ${response.status}:`, data);
    if (!response.ok) {
      if (response.status === 401) {
        console.log("[API] Unauthorized — redirecting to login");
        window.location.href = "/login?session=expired";
        return null;
      }
      throw new Error(data.error || "Request failed");
    }
    return data;
  } catch (err) {
    console.error(`[API] Error: ${err.message}`);
    throw err;
  }
}

// 4. AUTHENTICATION CHECK

async function checkAuth() {
  console.log("[AUTH] Checking authentication...");
  try {
    const data = await apiRequest("/api/auth/check");
    if (!data || !data.authenticated) {
      console.log("[AUTH] Not authenticated");
      window.location.href = "/login";
      return false;
    }
    if (data.user.role !== "student") {
      console.log(`[AUTH] Wrong role: ${data.user.role}`);
      window.location.href = `/dashboard/${data.user.role}`;
      return false;
    }
    state.user = data.user;
    console.log(`[AUTH] ✓ Authenticated: ${state.user.email}`);
    updateUserUI();
    return true;
  } catch (err) {
    console.error("[AUTH] Check failed:", err);
    window.location.href = "/login";
    return false;
  }
}

function updateUserUI() {
  const user = state.user;
  const name =
    `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email;
  const initials = getInitials(name);

  // Sidebar
  document.getElementById("sidebarName").textContent = name;
  const sidebarAvatar = document.getElementById("sidebarAvatar");
  const sidebarAvatarText = document.getElementById("sidebarAvatarText");
  if (user.profileImage) {
    sidebarAvatar.innerHTML = `<img src="${user.profileImage}" alt="Avatar">`;
  } else {
    sidebarAvatarText.textContent = initials;
  }

  // Settings
  document.getElementById("settingsFirstName").value = user.firstName || "";
  document.getElementById("settingsLastName").value = user.lastName || "";
  document.getElementById("settingsPhone").value = user.phone || "";
  document.getElementById("settingsEmail").value = user.email || "";
  document.getElementById("settingsStudentId").value = user.uniqueId || "";
  document.getElementById("settingsDisplayName").textContent = name;

  const settingsAvatar = document.getElementById("settingsAvatar");
  const settingsAvatarText = document.getElementById("settingsAvatarText");
  if (user.profileImage) {
    settingsAvatar.innerHTML = `<img src="${user.profileImage}" alt="Avatar">`;
    document.getElementById("removePhotoSettingsBtn").style.display = "";
  } else {
    settingsAvatarText.textContent = initials;
    document.getElementById("removePhotoSettingsBtn").style.display = "none";
  }

  console.log("[UI] User UI updated");
}

function getInitials(name) {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

// 5. THEME TOGGLE

function initTheme() {
  const themeToggle = document.getElementById("themeToggle");
  const html = document.documentElement;
  const saved = localStorage.getItem("unifood-theme") || "light";
  html.setAttribute("data-theme", saved);
  themeToggle.querySelector("i").className =
    saved === "dark" ? "fas fa-sun" : "fas fa-moon";

  themeToggle.addEventListener("click", () => {
    const current = html.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    html.setAttribute("data-theme", next);
    localStorage.setItem("unifood-theme", next);
    themeToggle.querySelector("i").className =
      next === "dark" ? "fas fa-sun" : "fas fa-moon";
    console.log(`[THEME] Switched to: ${next}`);
  });

  console.log(`[THEME] ✓ Initialized: ${saved}`);
}

// 6. SIDEBAR & NAVIGATION

function initSidebar() {
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebarOverlay");
  const toggle = document.getElementById("sidebarToggle");
  const mainContent = document.getElementById("mainContent");
  const isMobile = () => window.innerWidth <= 768;

  // Default state
  if (isMobile()) {
    sidebar.classList.add("closed");
  }

  toggle.addEventListener("click", () => {
    if (isMobile()) {
      sidebar.classList.toggle("open");
      sidebar.classList.remove("closed");
      overlay.classList.toggle("show", sidebar.classList.contains("open"));
    } else {
      sidebar.classList.toggle("closed");
      mainContent.classList.toggle(
        "sidebar-closed",
        sidebar.classList.contains("closed"),
      );
    }
    console.log("[SIDEBAR] Toggled");
  });

  overlay.addEventListener("click", () => {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
    console.log("[SIDEBAR] Closed via overlay");
  });

  // Nav items
  document.querySelectorAll(".sidebar-nav .nav-item").forEach((item) => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      const section = item.dataset.section;
      switchSection(section);
      if (isMobile()) {
        sidebar.classList.remove("open");
        overlay.classList.remove("show");
      }
    });
  });

  // Handle resize
  window.addEventListener("resize", () => {
    if (!isMobile()) {
      sidebar.classList.remove("open");
      overlay.classList.remove("show");
    }
  });

  console.log("[SIDEBAR] ✓ Initialized");
}

function switchSection(sectionName) {
  console.log(`[NAV] Switching to section: ${sectionName}`);
  state.currentSection = sectionName;

  // Update nav items
  document.querySelectorAll(".sidebar-nav .nav-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.section === sectionName);
  });

  // Update sections
  document.querySelectorAll(".dashboard-section").forEach((section) => {
    section.classList.remove("active");
  });

  const sectionMap = {
    "browse-menu": "sectionBrowseMenu",
    "my-orders": "sectionMyOrders",
    budget: "sectionBudget",
    settings: "sectionSettings",
  };

  const sectionId = sectionMap[sectionName];
  if (sectionId) {
    document.getElementById(sectionId).classList.add("active");
  }

  // Update page title
  const titleMap = {
    "browse-menu": "Browse Menu",
    "my-orders": "My Orders",
    budget: "Budget & Spending",
    settings: "Settings",
  };
  document.getElementById("pageTitle").textContent =
    titleMap[sectionName] || "Dashboard";

  // Load data for section
  if (sectionName === "my-orders") loadOrders();
  if (sectionName === "budget") loadBudget();
}

// 7. NOTIFICATIONS

function initNotifications() {
  const bell = document.getElementById("notifBell");
  const dropdown = document.getElementById("notifDropdown");
  const markAllBtn = document.getElementById("markAllReadBtn");

  bell.addEventListener("click", (e) => {
    e.stopPropagation();
    dropdown.classList.toggle("show");
    if (dropdown.classList.contains("show")) {
      loadNotifications();
    }
    console.log("[NOTIF] Dropdown toggled");
  });

  document.addEventListener("click", (e) => {
    if (!dropdown.contains(e.target) && !bell.contains(e.target)) {
      dropdown.classList.remove("show");
    }
  });

  markAllBtn.addEventListener("click", async () => {
    try {
      await apiRequest("/api/notifications/mark-all-read", { method: "PUT" });
      loadNotifications();
      showToast("success", "Done", "All notifications marked as read.");
    } catch (err) {
      showToast("error", "Error", "Could not mark notifications.");
    }
  });

  document
    .getElementById("viewAllNotifsLink")
    .addEventListener("click", (e) => {
      e.preventDefault();
      dropdown.classList.remove("show");
      // Could navigate to a full notifications page
      showToast(
        "info",
        "Notifications",
        "Full notifications page coming soon.",
      );
    });

  // Initial load
  loadNotificationCount();
  setInterval(loadNotificationCount, 30000); // Poll every 30s

  console.log("[NOTIF] ✓ Initialized");
}

async function loadNotificationCount() {
  try {
    const data = await apiRequest("/api/notifications/unread-count");
    if (data) {
      const badge = document.getElementById("notifBadge");
      if (data.count > 0) {
        badge.textContent = data.count > 99 ? "99+" : data.count;
        badge.style.display = "flex";
      } else {
        badge.style.display = "none";
      }
    }
  } catch (err) {
    console.log("[NOTIF] Count fetch failed:", err.message);
  }
}

async function loadNotifications() {
  try {
    const data = await apiRequest("/api/notifications");
    if (!data || !data.notifications) return;

    state.notifications = data.notifications;
    const list = document.getElementById("notifList");

    if (data.notifications.length === 0) {
      list.innerHTML = `
                <div class="empty-state" style="padding: 2rem 1rem;">
                    <i class="fas fa-bell-slash" style="font-size: 2rem;"></i>
                    <p style="margin-top: 0.5rem; font-size: 0.85rem;">No notifications yet</p>
                </div>
            `;
      return;
    }

    list.innerHTML = data.notifications
      .map(
        (n) => `
            <div class="notification-item ${n.is_read ? "" : "unread"}" data-id="${n.id}">
                <div class="notif-icon ${n.type}">
                    <i class="fas ${getNotifIcon(n.type)}"></i>
                </div>
                <div class="notif-content">
                    <div class="notif-title">${escapeHtml(n.title)}</div>
                    <div class="notif-message">${escapeHtml(n.message)}</div>
                    <div class="notif-time">${timeAgo(n.created_at)}</div>
                </div>
            </div>
        `,
      )
      .join("");

    // Click to mark as read
    list.querySelectorAll(".notification-item.unread").forEach((item) => {
      item.addEventListener("click", async () => {
        const id = item.dataset.id;
        try {
          await apiRequest(`/api/notifications/${id}/read`, { method: "POST" });
          item.classList.remove("unread");
          loadNotificationCount();
        } catch (err) {
          /* ignore */
        }
      });
    });

    console.log(`[NOTIF] Loaded ${data.notifications.length} notifications`);
  } catch (err) {
    console.error("[NOTIF] Load failed:", err);
  }
}

function getNotifIcon(type) {
  const icons = {
    order: "fa-shopping-bag",
    alert: "fa-exclamation-triangle",
    achievement: "fa-trophy",
    system: "fa-cog",
    vendor: "fa-store",
    info: "fa-info-circle",
  };
  return icons[type] || icons.info;
}

// 8. VENDOR LOADING & DISPLAY

async function loadVendors() {
  console.log("[VENDORS] Loading vendors...");
  try {
    const data = await apiRequest("/api/student/vendors");
    if (!data) return;

    state.vendors = data.vendors || [];
    renderVendorCards(state.vendors);
    console.log(`[VENDORS] ✓ Loaded ${state.vendors.length} vendors`);
  } catch (err) {
    console.error("[VENDORS] Load failed:", err);
    showToast("error", "Error", "Could not load vendors.");
  }
}

function renderVendorCards(vendors) {
  const grid = document.getElementById("vendorCardsGrid");
  const emptyState = document.getElementById("vendorEmptyState");

  if (vendors.length === 0) {
    grid.innerHTML = "";
    emptyState.style.display = "block";
    grid.appendChild(emptyState);
    return;
  }

  emptyState.style.display = "none";
  grid.innerHTML = vendors
    .map(
      (v) => `
        <div class="vendor-card" data-vendor-id="${v.id}">
            <div class="vendor-banner">
                ${
                  v.logo
                    ? `<img src="${v.logo}" alt="${escapeHtml(v.business_name)}">`
                    : `<i class="fas fa-store" style="font-size: 2.5rem; color: rgba(255,255,255,0.5);"></i>`
                }
                <span class="vendor-status ${v.is_open ? "open" : "closed"}">
                    ${v.is_open ? "Open" : "Closed"}
                </span>
            </div>
            <div class="vendor-logo-wrapper">
                ${
                  v.logo
                    ? `<img src="${v.logo}" alt="${escapeHtml(v.business_name)}">`
                    : `<i class="fas fa-store"></i>`
                }
            </div>
            <div class="vendor-info">
                <div class="vendor-name">
                    ${escapeHtml(v.business_name)}
                    ${v.is_verified ? '<i class="fas fa-check-circle verified-badge" title="Verified Vendor"></i>' : ""}
                </div>
                <div class="vendor-location">
                    <i class="fas fa-map-marker-alt"></i> ${escapeHtml(v.location)}
                </div>
                <div class="vendor-meta">
                    <span class="vendor-rating">
                        <i class="fas fa-star"></i> ${(v.rating_avg || 0).toFixed(1)}
                    </span>
                    <span><i class="fas fa-shopping-bag"></i> ${v.total_orders || 0} orders</span>
                </div>
            </div>
        </div>
    `,
    )
    .join("");

  // Click handlers
  grid.querySelectorAll(".vendor-card").forEach((card) => {
    card.addEventListener("click", () => {
      const vendorId = parseInt(card.dataset.vendorId);
      openVendorStore(vendorId);
    });
  });

  console.log(`[VENDORS] Rendered ${vendors.length} vendor cards`);
}

// Vendor search
function initVendorSearch() {
  const input = document.getElementById("vendorSearchInput");
  const clearBtn = document.getElementById("vendorSearchClear");

  input.addEventListener("input", () => {
    const query = input.value.trim().toLowerCase();
    clearBtn.classList.toggle("visible", query.length > 0);

    if (!query) {
      renderVendorCards(state.vendors);
      return;
    }

    const filtered = state.vendors.filter(
      (v) =>
        v.business_name.toLowerCase().includes(query) ||
        v.location.toLowerCase().includes(query),
    );
    renderVendorCards(filtered);
    console.log(
      `[SEARCH] Vendor search: "${query}" → ${filtered.length} results`,
    );
  });

  clearBtn.addEventListener("click", () => {
    input.value = "";
    clearBtn.classList.remove("visible");
    renderVendorCards(state.vendors);
  });
}

// 9. VENDOR STORE VIEW (Menu Items)

async function openVendorStore(vendorId) {
  console.log(`[STORE] Opening vendor store: ID=${vendorId}`);
  const vendor = state.vendors.find((v) => v.id === vendorId);
  if (!vendor) {
    showToast("error", "Error", "Vendor not found.");
    return;
  }

  state.currentVendor = vendor;

  // Update store header
  const storeLogo = document.getElementById("storeLogo");
  if (vendor.logo) {
    storeLogo.innerHTML = `<img src="${vendor.logo}" alt="${escapeHtml(vendor.business_name)}">`;
  } else {
    storeLogo.innerHTML = `<i class="fas fa-store"></i>`;
  }
  document.getElementById("storeName").textContent = vendor.business_name;
  document.getElementById("storeRating").innerHTML =
    `<i class="fas fa-star"></i> ${(vendor.rating_avg || 0).toFixed(1)}`;
  document.getElementById("storeLocation").innerHTML =
    `<i class="fas fa-map-marker-alt"></i> ${escapeHtml(vendor.location)}`;
  const statusEl = document.getElementById("storeStatus");
  statusEl.textContent = vendor.is_open ? "Open" : "Closed";
  statusEl.className = `badge ${vendor.is_open ? "badge-success" : "badge-danger"}`;
  // Add/update report vendor button
  let reportVendorBtn = document.getElementById("reportVendorBtn");
  if (!reportVendorBtn) {
    reportVendorBtn = document.createElement("button");
    reportVendorBtn.id = "reportVendorBtn";
    reportVendorBtn.className = "btn btn-ghost btn-sm";
    reportVendorBtn.style.color = "var(--danger)";
    reportVendorBtn.title = "Report this vendor";
    reportVendorBtn.innerHTML = `<i class="fas fa-flag"></i> Report Vendor`;
    document.querySelector(".vendor-store-header").appendChild(reportVendorBtn);
  }
  reportVendorBtn.onclick = () =>
    openReportModal("vendor", vendor.id, vendor.business_name);

  // Switch views
  document.getElementById("vendorListView").style.display = "none";
  document.getElementById("vendorStoreView").style.display = "block";

  // Load menu items
  await loadMenuItems(vendorId);
}

function closeVendorStore() {
  console.log("[STORE] Closing vendor store");
  state.currentVendor = null;
  state.menuItems = [];
  document.getElementById("vendorListView").style.display = "block";
  document.getElementById("vendorStoreView").style.display = "none";
  document.getElementById("menuSearchInput").value = "";
}

async function loadMenuItems(vendorId) {
  console.log(`[MENU] Loading items for vendor: ${vendorId}`);
  try {
    const data = await apiRequest(`/api/student/vendors/${vendorId}/menu`);
    if (!data) return;

    state.menuItems = data.items || [];
    state.categories = data.categories || [];

    renderCategoryTabs(state.categories);
    renderMenuItems(state.menuItems);
    console.log(
      `[MENU] ✓ Loaded ${state.menuItems.length} items, ${state.categories.length} categories`,
    );
  } catch (err) {
    console.error("[MENU] Load failed:", err);
    showToast("error", "Error", "Could not load menu items.");
  }
}

function renderCategoryTabs(categories) {
  const container = document.getElementById("categoryTabs");
  container.innerHTML = `
        <button class="category-tab active" data-category="all">
            <i class="fas fa-th"></i> All
        </button>
        ${categories
          .map(
            (c) => `
            <button class="category-tab" data-category="${c.id}">
                <i class="${c.icon || "fas fa-utensils"}"></i> ${escapeHtml(c.name)}
            </button>
        `,
          )
          .join("")}
    `;

  container.querySelectorAll(".category-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      container
        .querySelectorAll(".category-tab")
        .forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      filterAndSortMenu();
    });
  });
}

function renderMenuItems(items) {
  const grid = document.getElementById("menuItemsGrid");
  const emptyState = document.getElementById("menuEmptyState");

  if (items.length === 0) {
    grid.innerHTML = "";
    emptyState.style.display = "block";
    grid.appendChild(emptyState);
    return;
  }

  emptyState.style.display = "none";
  grid.innerHTML = items
    .map((item) => {
      const minPrice = item.sizes
        ? Math.min(...item.sizes.map((s) => s.price))
        : 0;
      const maxPrice = item.sizes
        ? Math.max(...item.sizes.map((s) => s.price))
        : 0;
      const priceDisplay =
        minPrice === maxPrice
          ? `GH₵${minPrice.toFixed(2)}`
          : `GH₵${minPrice.toFixed(2)} – ${maxPrice.toFixed(2)}`;
      const isSoldOut = item.stock_count === 0;
      const isLowStock = item.stock_count > 0 && item.stock_count <= 3;
      const shortDesc =
        item.description && item.description.length > 80
          ? item.description.slice(0, 80) + "..."
          : item.description || "";

      return `
            <div class="menu-item-card" data-item-id="${item.id}">
                <div class="item-image">
                    ${
                      item.image
                        ? `<img src="${item.image}" alt="${escapeHtml(item.name)}">`
                        : `<span class="no-image"><i class="fas fa-utensils"></i></span>`
                    }
                    ${isSoldOut ? '<div class="sold-out-overlay">Sold Out</div>' : ""}
                    <span class="item-category-badge">${escapeHtml(item.category_name || "Food")}</span>
                    ${
                      item.rating_avg
                        ? `
                        <span class="item-rating-badge">
                            <i class="fas fa-star"></i> ${item.rating_avg.toFixed(1)}
                        </span>
                    `
                        : ""
                    }
                </div>
                <div class="item-details">
                    <div class="item-name">${escapeHtml(item.name)}</div>
                    <div class="item-description" id="desc-${item.id}">${escapeHtml(shortDesc)}</div>
                    ${
                      item.description && item.description.length > 80
                        ? `
                        <button class="read-more-btn" data-item-id="${item.id}">Read more</button>
                    `
                        : ""
                    }
                    ${
                      isLowStock
                        ? `
                        <div class="item-stock-low">
                            <i class="fas fa-exclamation-circle"></i> Only ${item.stock_count} left
                        </div>
                    `
                        : ""
                    }
                    <div class="item-meta">
                        <div>
                            <span class="item-price">${priceDisplay}</span>
                        </div>
                        <span class="item-prep-time">
                            <i class="fas fa-clock"></i> ${item.preparation_time || 15} min
                        </span>
                    </div>
                    <button class="add-to-cart-btn" data-item-id="${item.id}" ${isSoldOut || !state.currentVendor.is_open ? "disabled" : ""}>
                        <i class="fas fa-cart-plus"></i>
                        ${isSoldOut ? "Sold Out" : !state.currentVendor.is_open ? "Store Closed" : "Add to Cart"}
                    </button>
                </div>
            </div>
        `;
    })
    .join("");

  // Add to cart buttons
  grid.querySelectorAll(".add-to-cart-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const itemId = parseInt(btn.dataset.itemId);
      openAddCartModal(itemId);
    });
  });

  // Read more buttons
  grid.querySelectorAll(".read-more-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const itemId = parseInt(btn.dataset.itemId);
      openItemDetailModal(itemId);
    });
  });

  console.log(`[MENU] Rendered ${items.length} menu items`);
}

function filterAndSortMenu() {
  const activeTab = document.querySelector(".category-tab.active");
  const category = activeTab ? activeTab.dataset.category : "all";
  const searchQuery = document
    .getElementById("menuSearchInput")
    .value.trim()
    .toLowerCase();
  const sortBy = document.getElementById("menuSort").value;

  let filtered = [...state.menuItems];

  // Filter by category
  if (category !== "all") {
    filtered = filtered.filter(
      (item) => item.category_id === parseInt(category),
    );
  }

  // Filter by search
  if (searchQuery) {
    filtered = filtered.filter(
      (item) =>
        item.name.toLowerCase().includes(searchQuery) ||
        (item.description &&
          item.description.toLowerCase().includes(searchQuery)),
    );
  }

  // Sort
  switch (sortBy) {
    case "price-low":
      filtered.sort((a, b) => {
        const aMin = a.sizes ? Math.min(...a.sizes.map((s) => s.price)) : 0;
        const bMin = b.sizes ? Math.min(...b.sizes.map((s) => s.price)) : 0;
        return aMin - bMin;
      });
      break;
    case "price-high":
      filtered.sort((a, b) => {
        const aMax = a.sizes ? Math.max(...a.sizes.map((s) => s.price)) : 0;
        const bMax = b.sizes ? Math.max(...b.sizes.map((s) => s.price)) : 0;
        return bMax - aMax;
      });
      break;
    case "rating":
      filtered.sort((a, b) => (b.rating_avg || 0) - (a.rating_avg || 0));
      break;
    case "prep-time":
      filtered.sort(
        (a, b) => (a.preparation_time || 15) - (b.preparation_time || 15),
      );
      break;
    default: // recommended
      filtered.sort((a, b) => (b.total_orders || 0) - (a.total_orders || 0));
  }

  renderMenuItems(filtered);
  console.log(
    `[MENU] Filtered: cat=${category}, search="${searchQuery}", sort=${sortBy} → ${filtered.length} items`,
  );
}

function initMenuSearch() {
  const input = document.getElementById("menuSearchInput");
  const clearBtn = document.getElementById("menuSearchClear");
  const sortSelect = document.getElementById("menuSort");

  input.addEventListener("input", () => {
    clearBtn.classList.toggle("visible", input.value.trim().length > 0);
    filterAndSortMenu();
  });

  clearBtn.addEventListener("click", () => {
    input.value = "";
    clearBtn.classList.remove("visible");
    filterAndSortMenu();
  });

  sortSelect.addEventListener("change", () => filterAndSortMenu());
}

// 10. ADD TO CART MODAL

let addCartState = { item: null, selectedSize: null, quantity: 1 };

function openAddCartModal(itemId) {
  const item = state.menuItems.find((i) => i.id === itemId);
  if (!item) return;

  console.log(`[CART-MODAL] Opening for: ${item.name}`);
  addCartState = { item, selectedSize: null, quantity: 1 };

  // Populate modal
  document.getElementById("addCartItemName").textContent = item.name;
  document.getElementById("addCartItemDesc").textContent =
    item.description || "No description available.";

  const imgContainer = document.getElementById("addCartItemImage");
  if (item.image) {
    imgContainer.innerHTML = `<img src="${item.image}" alt="${escapeHtml(item.name)}">`;
  } else {
    imgContainer.innerHTML = `<span class="no-image"><i class="fas fa-utensils"></i></span>`;
  }

  // Size options
  const sizeContainer = document.getElementById("sizeOptionsContainer");
  if (item.sizes && item.sizes.length > 0) {
    sizeContainer.innerHTML = item.sizes
      .map(
        (s) => `
            <div class="size-option ${!s.is_available ? "unavailable" : ""}" data-size-id="${s.id}" data-price="${s.price}">
                <span class="size-name">${s.size_name}</span>
                <span class="size-price">GH₵${s.price.toFixed(2)}</span>
                ${!s.is_available ? '<span style="font-size:0.7rem;color:var(--danger);">Unavailable</span>' : ""}
            </div>
        `,
      )
      .join("");

    // Auto-select first available
    const firstAvailable = item.sizes.find((s) => s.is_available);
    if (firstAvailable) {
      selectSize(firstAvailable.id, firstAvailable.price);
    }
  } else {
    sizeContainer.innerHTML =
      '<p style="color: var(--text-secondary); font-size: 0.85rem;">No sizes available.</p>';
  }

  // Size click handlers
  sizeContainer
    .querySelectorAll(".size-option:not(.unavailable)")
    .forEach((option) => {
      option.addEventListener("click", () => {
        selectSize(
          parseInt(option.dataset.sizeId),
          parseFloat(option.dataset.price),
        );
      });
    });

  // Reset quantity
  document.getElementById("modalQtyValue").textContent = "1";
  addCartState.quantity = 1;

  // Clear instructions
  document.getElementById("modalSpecialInstructions").value = "";

  // Update total
  updateModalTotal();

  // Show modal
  document.getElementById("addCartModal").classList.add("show");
}

function selectSize(sizeId, price) {
  addCartState.selectedSize = { id: sizeId, price };
  document.querySelectorAll(".size-option").forEach((opt) => {
    opt.classList.toggle("selected", parseInt(opt.dataset.sizeId) === sizeId);
  });
  updateModalTotal();
  console.log(`[CART-MODAL] Size selected: id=${sizeId}, price=${price}`);
}

function updateModalTotal() {
  const total = addCartState.selectedSize
    ? addCartState.selectedSize.price * addCartState.quantity
    : 0;
  document.getElementById("modalItemTotal").textContent =
    `GH₵${total.toFixed(2)}`;
}

function initAddCartModal() {
  // Quantity buttons
  document.getElementById("modalQtyMinus").addEventListener("click", () => {
    if (addCartState.quantity > 1) {
      addCartState.quantity--;
      document.getElementById("modalQtyValue").textContent =
        addCartState.quantity;
      updateModalTotal();
    }
  });

  document.getElementById("modalQtyPlus").addEventListener("click", () => {
    if (addCartState.quantity < 20) {
      addCartState.quantity++;
      document.getElementById("modalQtyValue").textContent =
        addCartState.quantity;
      updateModalTotal();
    }
  });

  // Close / Cancel
  document.getElementById("closeAddCartModal").addEventListener("click", () => {
    document.getElementById("addCartModal").classList.remove("show");
  });
  document.getElementById("cancelAddCart").addEventListener("click", () => {
    document.getElementById("addCartModal").classList.remove("show");
  });

  // Confirm add to cart
  document.getElementById("confirmAddCart").addEventListener("click", () => {
    if (!addCartState.selectedSize) {
      showToast("warning", "Select Size", "Please select a size option.");
      return;
    }
    addToCart();
    document.getElementById("addCartModal").classList.remove("show");
  });

  console.log("[CART-MODAL] ✓ Initialized");
}

// 11. CART MANAGEMENT (Vendor Separated)

function addToCart() {
  const { item, selectedSize, quantity } = addCartState;
  if (!item || !selectedSize || !state.currentVendor) return;

  const vendorId = state.currentVendor.id;
  const vendorName = state.currentVendor.business_name;
  const instructions = document
    .getElementById("modalSpecialInstructions")
    .value.trim();

  // Get size details
  const sizeInfo = item.sizes.find((s) => s.id === selectedSize.id);
  if (!sizeInfo) return;

  // Initialize vendor cart if needed
  if (!state.carts[vendorId]) {
    state.carts[vendorId] = { vendorName, items: [] };
  }

  // Check if same item + size exists
  const existing = state.carts[vendorId].items.find(
    (ci) => ci.itemId === item.id && ci.sizeId === selectedSize.id,
  );

  if (existing) {
    existing.quantity += quantity;
    existing.specialInstructions = instructions || existing.specialInstructions;
    console.log(
      `[CART] Updated quantity: ${item.name} (${sizeInfo.size_name}) x${existing.quantity}`,
    );
  } else {
    state.carts[vendorId].items.push({
      itemId: item.id,
      sizeId: selectedSize.id,
      name: item.name,
      sizeName: sizeInfo.size_name,
      price: sizeInfo.price,
      quantity,
      image: item.image,
      specialInstructions: instructions,
    });
    console.log(
      `[CART] Added: ${item.name} (${sizeInfo.size_name}) x${quantity}`,
    );
  }

  // Save to localStorage
  saveCart();
  updateCartBadge();
  showToast(
    "success",
    "Added to Cart",
    `${item.name} (${sizeInfo.size_name}) x${quantity} added.`,
  );
}

function removeFromCart(vendorId, itemId, sizeId) {
  if (!state.carts[vendorId]) return;

  state.carts[vendorId].items = state.carts[vendorId].items.filter(
    (ci) => !(ci.itemId === itemId && ci.sizeId === sizeId),
  );

  // Remove vendor cart if empty
  if (state.carts[vendorId].items.length === 0) {
    delete state.carts[vendorId];
    if (state.activeCartVendor === vendorId) {
      state.activeCartVendor =
        Object.keys(state.carts).length > 0
          ? parseInt(Object.keys(state.carts)[0])
          : null;
    }
  }

  saveCart();
  updateCartBadge();
  renderCartSidebar();
  console.log(`[CART] Removed item from vendor ${vendorId}`);
}

function updateCartItemQuantity(vendorId, itemId, sizeId, delta) {
  if (!state.carts[vendorId]) return;

  const item = state.carts[vendorId].items.find(
    (ci) => ci.itemId === itemId && ci.sizeId === sizeId,
  );

  if (!item) return;

  item.quantity += delta;
  if (item.quantity <= 0) {
    removeFromCart(vendorId, itemId, sizeId);
    return;
  }

  saveCart();
  updateCartBadge();
  renderCartSidebar();
  console.log(`[CART] Updated qty: ${item.name} → ${item.quantity}`);
}

function getCartTotalItems() {
  let total = 0;
  Object.values(state.carts).forEach((cart) => {
    cart.items.forEach((item) => (total += item.quantity));
  });
  return total;
}

function getCartVendorTotal(vendorId) {
  if (!state.carts[vendorId]) return 0;
  return state.carts[vendorId].items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
}

function updateCartBadge() {
  const total = getCartTotalItems();
  const badge = document.getElementById("cartBadge");
  if (total > 0) {
    badge.textContent = total > 99 ? "99+" : total;
    badge.style.display = "flex";
  } else {
    badge.style.display = "none";
  }
}

function saveCart() {
  localStorage.setItem("unifood-cart", JSON.stringify(state.carts));
  console.log("[CART] Saved to localStorage");
}

function loadCart() {
  try {
    const saved = localStorage.getItem("unifood-cart");
    if (saved) {
      state.carts = JSON.parse(saved);
      console.log(
        `[CART] Loaded from localStorage: ${Object.keys(state.carts).length} vendor carts`,
      );
    }
  } catch (err) {
    console.error("[CART] Load error:", err);
    state.carts = {};
  }
  updateCartBadge();
}

// 12. CART SIDEBAR

function initCartSidebar() {
  const cartBtn = document.getElementById("cartBtn");
  const overlay = document.getElementById("cartOverlay");
  const closeBtn = document.getElementById("cartClose");
  const sidebar = document.getElementById("cartSidebar");

  cartBtn.addEventListener("click", () => {
    openCartSidebar();
  });

  overlay.addEventListener("click", () => {
    closeCartSidebar();
  });

  closeBtn.addEventListener("click", () => {
    closeCartSidebar();
  });

  // Checkout button
  document.getElementById("cartCheckoutBtn").addEventListener("click", () => {
    if (!state.activeCartVendor || !state.carts[state.activeCartVendor]) {
      showToast("warning", "Empty Cart", "Add items before checking out.");
      return;
    }
    // Save active vendor cart for checkout
    sessionStorage.setItem("unifood-checkout-vendor", state.activeCartVendor);
    window.location.href = "/checkout";
  });

  console.log("[CART-SIDEBAR] ✓ Initialized");
}

function openCartSidebar() {
  const vendorIds = Object.keys(state.carts);
  if (vendorIds.length > 0 && !state.activeCartVendor) {
    state.activeCartVendor = parseInt(vendorIds[0]);
  }
  renderCartSidebar();
  document.getElementById("cartOverlay").classList.add("show");
  document.getElementById("cartSidebar").classList.add("show");
  console.log("[CART-SIDEBAR] Opened");
}

function closeCartSidebar() {
  document.getElementById("cartOverlay").classList.remove("show");
  document.getElementById("cartSidebar").classList.remove("show");
  console.log("[CART-SIDEBAR] Closed");
}

function renderCartSidebar() {
  const vendorIds = Object.keys(state.carts);
  const tabsContainer = document.getElementById("cartVendorTabs");
  const itemsContainer = document.getElementById("cartItemsContainer");
  const cartFooter = document.getElementById("cartFooter");
  const cartEmpty = document.getElementById("cartEmpty");

  // No items at all
  if (vendorIds.length === 0) {
    tabsContainer.innerHTML = "";
    itemsContainer.innerHTML = "";
    itemsContainer.appendChild(cartEmpty);
    cartEmpty.style.display = "block";
    cartFooter.style.display = "none";
    return;
  }

  // Render vendor tabs
  tabsContainer.innerHTML = vendorIds
    .map((vid) => {
      const cart = state.carts[vid];
      const count = cart.items.reduce((s, i) => s + i.quantity, 0);
      const isActive = parseInt(vid) === state.activeCartVendor;
      return `
            <button class="cart-vendor-tab ${isActive ? "active" : ""}" data-vendor-id="${vid}">
                ${escapeHtml(cart.vendorName)}
                <span class="tab-count">${count}</span>
            </button>
        `;
    })
    .join("");

  // Tab click handlers
  tabsContainer.querySelectorAll(".cart-vendor-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.activeCartVendor = parseInt(tab.dataset.vendorId);
      renderCartSidebar();
    });
  });

  // Render items for active vendor
  const activeCart = state.carts[state.activeCartVendor];
  if (!activeCart || activeCart.items.length === 0) {
    itemsContainer.innerHTML = "";
    itemsContainer.appendChild(cartEmpty);
    cartEmpty.style.display = "block";
    cartFooter.style.display = "none";
    return;
  }

  cartEmpty.style.display = "none";
  itemsContainer.innerHTML = activeCart.items
    .map(
      (item) => `
        <div class="cart-item">
            <div class="cart-item-image">
                ${
                  item.image
                    ? `<img src="${item.image}" alt="${escapeHtml(item.name)}">`
                    : `<span class="no-img"><i class="fas fa-utensils"></i></span>`
                }
            </div>
            <div class="cart-item-info">
                <div class="cart-item-name">${escapeHtml(item.name)}</div>
                <div class="cart-item-size">${escapeHtml(item.sizeName)}</div>
                ${
                  item.specialInstructions
                    ? `
                    <div class="cart-item-instructions">"${escapeHtml(item.specialInstructions)}"</div>
                `
                    : ""
                }
                <div class="cart-item-price">GH₵${(item.price * item.quantity).toFixed(2)}</div>
                <div class="cart-item-controls">
                    <button class="qty-btn" data-action="minus" data-item="${item.itemId}" data-size="${item.sizeId}">
                        <i class="fas fa-minus"></i>
                    </button>
                    <span class="qty-value">${item.quantity}</span>
                    <button class="qty-btn" data-action="plus" data-item="${item.itemId}" data-size="${item.sizeId}">
                        <i class="fas fa-plus"></i>
                    </button>
                </div>
            </div>
            <button class="cart-item-remove" data-item="${item.itemId}" data-size="${item.sizeId}" title="Remove item">
                <i class="fas fa-trash-alt"></i>
            </button>
        </div>
    `,
    )
    .join("");

  // Quantity handlers
  itemsContainer.querySelectorAll(".qty-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const itemId = parseInt(btn.dataset.item);
      const sizeId = parseInt(btn.dataset.size);
      const delta = btn.dataset.action === "plus" ? 1 : -1;
      updateCartItemQuantity(state.activeCartVendor, itemId, sizeId, delta);
    });
  });

  // Remove handlers
  itemsContainer.querySelectorAll(".cart-item-remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      const itemId = parseInt(btn.dataset.item);
      const sizeId = parseInt(btn.dataset.size);
      removeFromCart(state.activeCartVendor, itemId, sizeId);
    });
  });

  // Footer / total
  const vendorTotal = getCartVendorTotal(state.activeCartVendor);
  document.getElementById("cartTotalAmount").textContent =
    `GH₵${vendorTotal.toFixed(2)}`;
  cartFooter.style.display = "block";
}

// 13. ITEM DETAIL MODAL

function openItemDetailModal(itemId) {
  const item = state.menuItems.find((i) => i.id === itemId);
  if (!item) return;

  console.log(`[DETAIL] Opening item detail: ${item.name}`);

  document.getElementById("detailItemName").textContent = item.name;
  document.getElementById("detailItemDescription").textContent =
    item.description || "No description available.";
  document.getElementById("detailItemCategory").textContent =
    item.category_name || "Food";
  document.getElementById("detailItemRating").innerHTML =
    `<i class="fas fa-star"></i> ${(item.rating_avg || 0).toFixed(1)}`;
  document.getElementById("detailItemPrepTime").innerHTML =
    `<i class="fas fa-clock"></i> ${item.preparation_time || 15} min`;
  document.getElementById("detailItemOrders").innerHTML =
    `<i class="fas fa-shopping-bag"></i> ${item.total_orders || 0} orders`;

  const imgContainer = document.getElementById("detailItemImage");
  if (item.image) {
    imgContainer.innerHTML = `<img src="${item.image}" alt="${escapeHtml(item.name)}">`;
  } else {
    imgContainer.innerHTML = `<span class="no-image"><i class="fas fa-utensils"></i></span>`;
  }

  // Sizes
  const sizesContainer = document.getElementById("detailSizesContainer");
  if (item.sizes && item.sizes.length > 0) {
    sizesContainer.innerHTML = item.sizes
      .map(
        (s) => `
            <div style="display: flex; justify-content: space-between; padding: 0.4rem 0; border-bottom: 1px solid var(--border-light);">
                <span>${s.size_name} ${!s.is_available ? '<span class="badge badge-danger">Unavailable</span>' : ""}</span>
                <span style="font-weight: 700; color: var(--primary);">GH₵${s.price.toFixed(2)}</span>
            </div>
        `,
      )
      .join("");
  } else {
    sizesContainer.innerHTML =
      '<p style="color: var(--text-secondary);">No size options.</p>';
  }

  // Reviews (placeholder — would load from API)
  document.getElementById("detailReviewsList").innerHTML =
    '<p style="font-size: 0.85rem; color: var(--text-secondary);">No reviews yet for this item.</p>';

  // Add to cart from detail
  document.getElementById("addToCartFromDetail").onclick = () => {
    document.getElementById("itemDetailModal").classList.remove("show");
    openAddCartModal(itemId);
  };

  document.getElementById("itemDetailModal").classList.add("show");
}

function initItemDetailModal() {
  document
    .getElementById("closeItemDetailModal")
    .addEventListener("click", () => {
      document.getElementById("itemDetailModal").classList.remove("show");
    });
  document
    .getElementById("closeItemDetailBtn")
    .addEventListener("click", () => {
      document.getElementById("itemDetailModal").classList.remove("show");
    });
  console.log("[DETAIL-MODAL] ✓ Initialized");
}

// UTILITY FUNCTIONS

function escapeHtml(text) {
  if (!text) return "";
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };
  return text.replace(/[&<>"']/g, (m) => map[m]);
}

function timeAgo(dateStr) {
  if (!dateStr) return "";
  const date = new Date(dateStr + "Z"); // Assume UTC
  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date.toLocaleDateString();
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const date = new Date(dateStr + "Z");
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCurrency(amount) {
  return `GH₵${parseFloat(amount || 0).toFixed(2)}`;
}

// STUDENT DASHBOARD
// Orders, Budget, Settings, Ratings, Logout, Initialization

// 14. ORDERS — Load & Display

async function loadOrders() {
  console.log("[ORDERS] Loading orders...");
  try {
    const data = await apiRequest("/api/student/orders");
    if (!data) return;

    state.orders = data.orders || [];
    updateOrderCounts();
    renderOrders("all");
    console.log(`[ORDERS] ✓ Loaded ${state.orders.length} orders`);
  } catch (err) {
    console.error("[ORDERS] Load failed:", err);
    showToast("error", "Error", "Could not load orders.");
  }
}

function updateOrderCounts() {
  const counts = {
    all: state.orders.length,
    pending: 0,
    preparing: 0,
    ready: 0,
    completed: 0,
    cancelled: 0,
  };
  state.orders.forEach((o) => {
    if (counts[o.status] !== undefined) counts[o.status]++;
  });

  document.getElementById("countAll").textContent = counts.all;
  document.getElementById("countPending").textContent = counts.pending;
  document.getElementById("countPreparing").textContent = counts.preparing;
  document.getElementById("countReady").textContent = counts.ready;
  document.getElementById("countCompleted").textContent = counts.completed;
  document.getElementById("countCancelled").textContent = counts.cancelled;

  console.log("[ORDERS] Counts updated:", counts);
}

function renderOrders(filterStatus) {
  const container = document.getElementById("ordersListContainer");

  let filtered = state.orders;
  if (filterStatus !== "all") {
    filtered = state.orders.filter((o) => o.status === filterStatus);
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-receipt"></i>
        <h3>No Orders Found</h3>
        <p>${
          filterStatus === "all"
            ? "You haven't placed any orders yet. Browse the menu and place your first order!"
            : `No ${filterStatus} orders found.`
        }</p>
        ${
          filterStatus === "all"
            ? `<button class="btn btn-primary" id="goToMenuFromOrders">
                <i class="fas fa-utensils"></i> Browse Menu
               </button>`
            : ""
        }
      </div>`;

    // Re-attach the browse menu button if rendered
    const goBtn = document.getElementById("goToMenuFromOrders");
    if (goBtn) {
      goBtn.addEventListener("click", () => switchSection("browse-menu"));
    }
    return;
  }

  container.innerHTML = filtered
    .map((order) => {
      const statusClass = order.status;
      const statusLabel =
        order.status.charAt(0).toUpperCase() + order.status.slice(1);
      const isUrgent = order.status === "ready";

      return `
        <div class="order-card ${isUrgent ? "urgent" : ""}" data-order-id="${order.id}">
          <div class="order-header">
            <div>
              <span class="order-code">${escapeHtml(order.order_code)}</span>
              <span class="order-time" style="margin-left: 0.75rem;">${formatDate(order.created_at)}</span>
            </div>
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <span class="status-badge ${statusClass}">
                <i class="fas ${getStatusIcon(order.status)}"></i>
                ${statusLabel}
              </span>
              <span class="badge ${order.payment_status === "paid" ? "badge-success" : "badge-warning"}">
                ${order.payment_status === "paid" ? "Paid" : "Pay at Pickup"}
              </span>
            </div>
          </div>
          <div class="order-body">
            <div style="font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 0.5rem;">
              <i class="fas fa-store" style="color: var(--primary);"></i>
              <strong>${escapeHtml(order.vendor_name || "Vendor")}</strong>
              ${
                order.order_type === "preorder"
                  ? `<span style="margin-left: 0.5rem;">
                      <i class="fas fa-calendar-alt"></i> Pickup: ${order.pickup_time || "ASAP"}
                     </span>`
                  : ""
              }
            </div>
            <div class="order-items-list">
              ${(order.items || [])
                .map(
                  (item) => `
                <div class="order-item-row">
                  <div>
                    <span class="item-qty">${item.quantity}x</span>
                    ${escapeHtml(item.item_name)}
                    <span class="item-size">(${escapeHtml(item.size_name)})</span>
                  </div>
                  <span class="item-line-price">${formatCurrency(item.unit_price * item.quantity)}</span>
                </div>`,
                )
                .join("")}
            </div>
            ${
              order.special_instructions
                ? `<div style="font-size: 0.8rem; color: var(--info); font-style: italic; margin-top: 0.35rem;">
                    <i class="fas fa-comment-dots"></i> "${escapeHtml(order.special_instructions)}"
                   </div>`
                : ""
            }
            <div class="order-total-row">
              <span>Total</span>
              <span class="total-amount">${formatCurrency(order.total_amount)}</span>
            </div>
          </div>
          <div class="order-footer">
            <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
              <button class="btn btn-ghost btn-sm view-receipt-btn" data-order-id="${order.id}">
                <i class="fas fa-receipt"></i> Receipt
              </button>
              ${
                order.status === "pending"
                  ? `<button class="btn btn-danger btn-sm cancel-order-btn" data-order-id="${order.id}">
                      <i class="fas fa-times"></i> Cancel
                     </button>`
                  : ""
              }
              ${
                order.status === "completed" && !order.rated
                  ? `<button class="btn btn-warning btn-sm rate-order-btn" data-order-id="${order.id}" data-order-code="${order.order_code}">
                      <i class="fas fa-star"></i> Rate Order
                     </button>`
                  : ""
              }
              ${
                order.status === "completed"
                  ? `<button class="btn btn-outline btn-sm reorder-btn" data-order-id="${order.id}">
                      <i class="fas fa-redo"></i> Reorder
                     </button>`
                  : ""
              }
              ${
                ["completed", "cancelled", "preparing", "ready"].includes(
                  order.status,
                )
                  ? `<button class="btn btn-ghost btn-sm report-order-btn"
                        data-order-id="${order.id}"
                        data-order-code="${order.order_code}"
                        style="color:var(--danger);"
                        title="Report an issue">
                        <i class="fas fa-flag"></i> Report
                     </button>`
                  : ""
              }
            </div>
          </div>
        </div>`;
    })
    .join("");

  // Attach event handlers
  container.querySelectorAll(".view-receipt-btn").forEach((btn) => {
    btn.addEventListener("click", () =>
      openReceiptModal(parseInt(btn.dataset.orderId)),
    );
  });

  container.querySelectorAll(".cancel-order-btn").forEach((btn) => {
    btn.addEventListener("click", () =>
      cancelOrder(parseInt(btn.dataset.orderId)),
    );
  });

  container.querySelectorAll(".rate-order-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      openRatingModal(parseInt(btn.dataset.orderId), btn.dataset.orderCode);
    });
  });

  container.querySelectorAll(".reorder-btn").forEach((btn) => {
    btn.addEventListener("click", () => reorder(parseInt(btn.dataset.orderId)));
  });

  container.querySelectorAll(".report-order-btn").forEach((btn) => {
    btn.addEventListener("click", () =>
      openReportModal(
        "order",
        parseInt(btn.dataset.orderId),
        btn.dataset.orderCode,
      ),
    );
  });

  console.log(
    `[ORDERS] Rendered ${filtered.length} orders (filter: ${filterStatus})`,
  );
}

function getStatusIcon(status) {
  const icons = {
    pending: "fa-clock",
    preparing: "fa-fire",
    ready: "fa-check-circle",
    completed: "fa-flag-checkered",
    cancelled: "fa-ban",
  };
  return icons[status] || "fa-circle";
}

function initOrderFilters() {
  const tabs = document.querySelectorAll("#orderFilterTabs .filter-tab");
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      renderOrders(tab.dataset.status);
    });
  });

  // "Go to menu" from empty state
  document
    .getElementById("goToMenuFromOrders")
    .addEventListener("click", () => {
      switchSection("browse-menu");
    });

  console.log("[ORDERS] ✓ Filters initialized");
}

// Cancel order
async function cancelOrder(orderId) {
  if (!confirm("Are you sure you want to cancel this order?")) return;
  console.log(`[ORDERS] Cancelling order: ${orderId}`);

  try {
    const data = await apiRequest(`/api/student/orders/${orderId}/cancel`, {
      method: "POST",
    });
    if (data && data.success) {
      showToast("success", "Order Cancelled", "Your order has been cancelled.");
      loadOrders();
    }
  } catch (err) {
    showToast("error", "Error", err.message || "Could not cancel order.");
  }
}

// Reorder
async function reorder(orderId) {
  console.log(`[ORDERS] Reordering: ${orderId}`);
  const order = state.orders.find((o) => o.id === orderId);
  if (!order || !order.items) {
    showToast("error", "Error", "Order data not found.");
    return;
  }

  // Find the vendor
  const vendor = state.vendors.find((v) => v.id === order.vendor_id);
  if (!vendor) {
    showToast(
      "warning",
      "Vendor Unavailable",
      "This vendor may no longer be available.",
    );
    return;
  }

  if (!vendor.is_open) {
    showToast(
      "warning",
      "Store Closed",
      `${vendor.business_name} is currently closed.`,
    );
    return;
  }

  // Add items to cart
  if (!state.carts[vendor.id]) {
    state.carts[vendor.id] = { vendorName: vendor.business_name, items: [] };
  }

  let addedCount = 0;
  order.items.forEach((item) => {
    const existing = state.carts[vendor.id].items.find(
      (ci) => ci.itemId === item.item_id && ci.sizeName === item.size_name,
    );
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      state.carts[vendor.id].items.push({
        itemId: item.item_id,
        sizeId: item.size_id || 0,
        name: item.item_name,
        sizeName: item.size_name,
        price: item.unit_price,
        quantity: item.quantity,
        image: null,
        specialInstructions: "",
      });
    }
    addedCount += item.quantity;
  });

  saveCart();
  updateCartBadge();
  showToast(
    "success",
    "Items Added",
    `${addedCount} item(s) added to cart from previous order.`,
  );
  openCartSidebar();
}

// 15. RECEIPT MODAL

function openReceiptModal(orderId) {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return;

  console.log(`[RECEIPT] Opening receipt for order: ${order.order_code}`);

  const content = document.getElementById("receiptContent");
  content.innerHTML = `
        <div class="receipt">
            <div class="receipt-header">
                <h3>🍔 UniFood</h3>
                <p style="font-size: 0.8rem; color: var(--text-secondary);">Order Receipt</p>
                <p style="font-size: 0.85rem; margin-top: 0.5rem;">
                    <strong>Order Code:</strong> ${escapeHtml(order.order_code)}
                </p>
            </div>

            <div class="receipt-row">
                <span>Date:</span>
                <span>${formatDate(order.created_at)}</span>
            </div>
            <div class="receipt-row">
                <span>Vendor:</span>
                <span>${escapeHtml(order.vendor_name || "Vendor")}</span>
            </div>
            <div class="receipt-row">
                <span>Status:</span>
                <span>${order.status.charAt(0).toUpperCase() + order.status.slice(1)}</span>
            </div>
            <div class="receipt-row">
                <span>Payment:</span>
                <span>${order.payment_status === "paid" ? "Paid" : "Pay at Pickup"}</span>
            </div>
            ${
              order.order_type === "preorder"
                ? `
                <div class="receipt-row">
                    <span>Pickup Time:</span>
                    <span>${order.pickup_time || "ASAP"}</span>
                </div>
            `
                : ""
            }

            <div class="receipt-divider"></div>

            ${(order.items || [])
              .map(
                (item) => `
                <div class="receipt-row">
                    <span>${item.quantity}x ${escapeHtml(item.item_name)} (${escapeHtml(item.size_name)})</span>
                    <span>${formatCurrency(item.unit_price * item.quantity)}</span>
                </div>
            `,
              )
              .join("")}

            ${
              order.special_instructions
                ? `
                <div class="receipt-divider"></div>
                <div style="font-size: 0.8rem; color: var(--text-secondary); font-style: italic;">
                    Note: "${escapeHtml(order.special_instructions)}"
                </div>
            `
                : ""
            }

            <div class="receipt-total">
                <span>TOTAL</span>
                <span>${formatCurrency(order.total_amount)}</span>
            </div>

            <div class="receipt-footer">
                <p>Thank you for ordering with UniFood!</p>
                <p>Order ID: ${order.id} | ${escapeHtml(order.order_code)}</p>
            </div>
        </div>
    `;

  document.getElementById("receiptModal").classList.add("show");
}

function initReceiptModal() {
  document.getElementById("closeReceiptModal").addEventListener("click", () => {
    document.getElementById("receiptModal").classList.remove("show");
  });
  document.getElementById("closeReceiptBtn").addEventListener("click", () => {
    document.getElementById("receiptModal").classList.remove("show");
  });
  console.log("[RECEIPT] ✓ Modal initialized");
}

// 16. RATING MODAL

let ratingState = { orderId: null, rating: 0 };

function openRatingModal(orderId, orderCode) {
  console.log(`[RATING] Opening for order: ${orderCode}`);
  ratingState = { orderId, rating: 0 };

  document.getElementById("ratingOrderCode").textContent = orderCode;
  document.getElementById("ratingComment").value = "";
  document.getElementById("ratingLabel").textContent = "Select a rating";
  document.getElementById("submitRating").disabled = true;

  // Reset stars
  document.querySelectorAll("#ratingStars .star").forEach((star) => {
    star.classList.remove("active");
  });

  document.getElementById("ratingModal").classList.add("show");
}

function initRatingModal() {
  // Star click handlers
  document.querySelectorAll("#ratingStars .star").forEach((star) => {
    star.addEventListener("click", () => {
      const rating = parseInt(star.dataset.rating);
      ratingState.rating = rating;

      document.querySelectorAll("#ratingStars .star").forEach((s, i) => {
        s.classList.toggle("active", i < rating);
      });

      const labels = ["", "Poor", "Fair", "Good", "Very Good", "Excellent"];
      document.getElementById("ratingLabel").textContent = labels[rating] || "";
      document.getElementById("submitRating").disabled = false;

      console.log(`[RATING] Selected: ${rating} stars`);
    });

    // Hover effect
    star.addEventListener("mouseenter", () => {
      const rating = parseInt(star.dataset.rating);
      document.querySelectorAll("#ratingStars .star").forEach((s, i) => {
        s.classList.toggle("active", i < rating);
      });
    });
  });

  // Reset on mouse leave
  document.getElementById("ratingStars").addEventListener("mouseleave", () => {
    document.querySelectorAll("#ratingStars .star").forEach((s, i) => {
      s.classList.toggle("active", i < ratingState.rating);
    });
  });

  // Submit
  document
    .getElementById("submitRating")
    .addEventListener("click", async () => {
      if (!ratingState.rating || !ratingState.orderId) return;

      const comment = document.getElementById("ratingComment").value.trim();
      console.log(
        `[RATING] Submitting: ${ratingState.rating} stars for order ${ratingState.orderId}`,
      );

      try {
        const data = await apiRequest("/api/student/orders/rate", {
          method: "POST",
          body: JSON.stringify({
            order_id: ratingState.orderId,
            rating: ratingState.rating,
            comment,
          }),
        });

        if (data && data.success) {
          showToast(
            "success",
            "Thank You! ⭐",
            "Your rating has been submitted.",
          );
          document.getElementById("ratingModal").classList.remove("show");
          loadOrders(); // Refresh to update rated status
        }
      } catch (err) {
        showToast("error", "Error", err.message || "Could not submit rating.");
      }
    });

  // Close / Cancel
  document.getElementById("closeRatingModal").addEventListener("click", () => {
    document.getElementById("ratingModal").classList.remove("show");
  });
  document.getElementById("cancelRating").addEventListener("click", () => {
    document.getElementById("ratingModal").classList.remove("show");
  });

  console.log("[RATING] ✓ Modal initialized");
}

// 17. BUDGET SECTION

async function loadBudget() {
  console.log("[BUDGET] Loading budget data...");
  try {
    const data = await apiRequest("/api/student/budget");
    if (!data) return;

    if (data.budget) {
      state.budget = data.budget;
      document.getElementById("noBudgetView").style.display = "none";
      document.getElementById("budgetDashboardView").style.display = "block";
      renderBudgetDashboard(data);
    } else {
      state.budget = null;
      document.getElementById("noBudgetView").style.display = "block";
      document.getElementById("budgetDashboardView").style.display = "none";
    }

    console.log("[BUDGET] ✓ Budget loaded");
  } catch (err) {
    console.error("[BUDGET] Load failed:", err);
  }
}

function renderBudgetDashboard(data) {
  const budget = data.budget;
  const stats = data.stats || {};
  const spent = stats.totalSpent || 0;
  const remaining = Math.max(0, budget.amount - spent);
  const percentage =
    budget.amount > 0 ? Math.min(100, (spent / budget.amount) * 100) : 0;

  // Stats cards
  document.getElementById("budgetTotalOrders").textContent =
    stats.totalOrders || 0;
  document.getElementById("budgetTotalSpent").textContent =
    formatCurrency(spent);
  document.getElementById("budgetAvgOrder").textContent = formatCurrency(
    stats.avgOrder || 0,
  );
  document.getElementById("budgetFavVendor").textContent =
    stats.favoriteVendor || "—";

  // Progress circle
  const circle = document.getElementById("budgetProgressCircle");
  const circumference = 2 * Math.PI * 52; // radius = 52
  const offset = circumference - (percentage / 100) * circumference;
  circle.style.strokeDasharray = circumference;
  circle.style.strokeDashoffset = offset;

  // Color based on percentage
  if (percentage >= 90) {
    circle.style.stroke = "var(--danger)";
  } else if (percentage >= budget.alert_threshold) {
    circle.style.stroke = "var(--warning)";
  } else {
    circle.style.stroke = "var(--primary)";
  }

  document.getElementById("budgetPercentText").textContent =
    `${Math.round(percentage)}%`;

  // Progress bar
  const progressBar = document.getElementById("budgetProgressBar");
  progressBar.style.width = `${percentage}%`;
  progressBar.className = "progress-bar-fill";
  if (percentage >= 90) progressBar.classList.add("danger");
  else if (percentage >= budget.alert_threshold)
    progressBar.classList.add("warning");
  else progressBar.classList.add("success");

  // Labels
  document.getElementById("budgetSpentLabel").textContent =
    formatCurrency(spent);
  document.getElementById("budgetTotalLabel").textContent = formatCurrency(
    budget.amount,
  );

  // Details
  document.getElementById("budgetAmountDetail").textContent = formatCurrency(
    budget.amount,
  );
  document.getElementById("budgetPeriodDetail").textContent =
    budget.period === "weekly" ? "Weekly" : "Monthly";
  document.getElementById("budgetSpentDetail").textContent =
    formatCurrency(spent);
  document.getElementById("budgetRemainingDetail").textContent =
    formatCurrency(remaining);
  document.getElementById("budgetRemainingDetail").style.color =
    remaining > 0 ? "var(--success)" : "var(--danger)";
  document.getElementById("budgetRolloverDetail").textContent = budget.rollover
    ? "Yes"
    : "No";
  document.getElementById("budgetThresholdDetail").textContent =
    `${budget.alert_threshold}%`;

  // Charts
  renderCategoryChart(data.categorySpending || []);
  renderWeeklyChart(data.weeklySpending || []);

  // Recent orders
  renderBudgetRecentOrders(data.recentOrders || []);

  console.log(`[BUDGET] Dashboard rendered: ${percentage.toFixed(1)}% used`);
}

function renderCategoryChart(categoryData) {
  const ctx = document.getElementById("categoryChart");
  if (!ctx) return;

  // Destroy existing chart
  if (state.categoryChartInstance) {
    state.categoryChartInstance.destroy();
  }

  const labels = categoryData.map((c) => c.category || "Other");
  const values = categoryData.map((c) => c.total || 0);
  const colors = [
    "#e74c3c",
    "#3498db",
    "#f39c12",
    "#27ae60",
    "#9b59b6",
    "#1abc9c",
    "#e67e22",
    "#2c3e50",
  ];

  if (values.length === 0) {
    labels.push("No Data");
    values.push(1);
  }

  state.categoryChartInstance = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: colors.slice(0, labels.length),
          borderWidth: 2,
          borderColor:
            getComputedStyle(document.documentElement)
              .getPropertyValue("--bg-card")
              .trim() || "#fff",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            padding: 15,
            usePointStyle: true,
            pointStyleWidth: 10,
            font: { size: 11 },
            color: getComputedStyle(document.documentElement)
              .getPropertyValue("--text-secondary")
              .trim(),
          },
        },
      },
    },
  });

  console.log("[BUDGET] Category chart rendered");
}

function renderWeeklyChart(weeklyData) {
  const ctx = document.getElementById("weeklyChart");
  if (!ctx) return;

  if (state.weeklyChartInstance) {
    state.weeklyChartInstance.destroy();
  }

  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const values = days.map((_, i) => {
    const dayData = weeklyData.find((w) => w.day === i + 1);
    return dayData ? dayData.total : 0;
  });

  state.weeklyChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: days,
      datasets: [
        {
          label: "Spending (GH₵)",
          data: values,
          borderColor: "#e74c3c",
          backgroundColor: "rgba(231, 76, 60, 0.1)",
          fill: true,
          tension: 0.4,
          pointBackgroundColor: "#e74c3c",
          pointBorderColor: "#fff",
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: (val) => `₵${val}`,
            color: getComputedStyle(document.documentElement)
              .getPropertyValue("--text-secondary")
              .trim(),
          },
          grid: {
            color: getComputedStyle(document.documentElement)
              .getPropertyValue("--border-light")
              .trim(),
          },
        },
        x: {
          ticks: {
            color: getComputedStyle(document.documentElement)
              .getPropertyValue("--text-secondary")
              .trim(),
          },
          grid: { display: false },
        },
      },
      plugins: {
        legend: { display: false },
      },
    },
  });

  console.log("[BUDGET] Weekly chart rendered");
}

function renderBudgetRecentOrders(orders) {
  const container = document.getElementById("budgetRecentOrders");
  if (!orders || orders.length === 0) {
    container.innerHTML =
      '<p style="font-size: 0.85rem; color: var(--text-secondary); padding: 1rem; text-align: center;">No recent orders.</p>';
    return;
  }

  container.innerHTML = orders
    .slice(0, 5)
    .map(
      (order) => `
        <div class="recent-order-item">
            <div class="recent-order-info">
                <div class="stat-icon primary" style="width: 36px; height: 36px; font-size: 0.8rem; border-radius: 50%;">
                    <i class="fas fa-shopping-bag"></i>
                </div>
                <div>
                    <div class="recent-order-vendor">${escapeHtml(order.vendor_name || "Vendor")}</div>
                    <div class="recent-order-date">${timeAgo(order.created_at)}</div>
                </div>
            </div>
            <div>
                <span class="recent-order-amount">${formatCurrency(order.total_amount)}</span>
            </div>
        </div>
    `,
    )
    .join("");
}

function initBudgetModal() {
  const modal = document.getElementById("budgetModal");
  const thresholdSlider = document.getElementById("budgetThreshold");
  const thresholdLabel = document.getElementById("thresholdValue");

  // Threshold slider
  thresholdSlider.addEventListener("input", () => {
    thresholdLabel.textContent = thresholdSlider.value;
  });

  // Open modal — "Set Budget" / "Set Up Budget" buttons
  document
    .getElementById("setBudgetBtn")
    .addEventListener("click", () => openBudgetModal());
  document
    .getElementById("setupBudgetBtn")
    .addEventListener("click", () => openBudgetModal());

  // Close
  document
    .getElementById("closeBudgetModal")
    .addEventListener("click", () => modal.classList.remove("show"));
  document
    .getElementById("cancelBudget")
    .addEventListener("click", () => modal.classList.remove("show"));

  // Save
  document.getElementById("saveBudget").addEventListener("click", async () => {
    const period = document.getElementById("budgetPeriod").value;
    const amount = parseFloat(document.getElementById("budgetAmount").value);
    const rollover = document.querySelector('input[name="rollover"]:checked');
    const threshold = parseInt(thresholdSlider.value);

    if (!amount || amount <= 0) {
      showToast(
        "warning",
        "Invalid Amount",
        "Please enter a valid budget amount.",
      );
      return;
    }

    console.log(
      `[BUDGET] Saving: ${period}, ${amount}, rollover=${rollover?.value}, threshold=${threshold}`,
    );

    try {
      const data = await apiRequest("/api/student/budget", {
        method: "POST",
        body: JSON.stringify({
          period,
          amount,
          rollover: rollover ? parseInt(rollover.value) : 0,
          alert_threshold: threshold,
        }),
      });

      if (data && data.success) {
        showToast(
          "success",
          "Budget Saved",
          "Your budget has been set successfully.",
        );
        modal.classList.remove("show");
        loadBudget();
      }
    } catch (err) {
      showToast("error", "Error", err.message || "Could not save budget.");
    }
  });

  // "View All Orders" in budget section
  document
    .getElementById("viewAllOrdersBudget")
    .addEventListener("click", () => {
      switchSection("my-orders");
    });

  console.log("[BUDGET] ✓ Modal initialized");
}

function openBudgetModal() {
  const modal = document.getElementById("budgetModal");

  // Pre-fill if budget exists
  if (state.budget) {
    document.getElementById("budgetModalTitle").textContent = "Edit Budget";
    document.getElementById("budgetPeriod").value =
      state.budget.period || "weekly";
    document.getElementById("budgetAmount").value = state.budget.amount || "";
    document.getElementById("budgetThreshold").value =
      state.budget.alert_threshold || 80;
    document.getElementById("thresholdValue").textContent =
      state.budget.alert_threshold || 80;

    const rolloverRadio = document.querySelector(
      `input[name="rollover"][value="${state.budget.rollover ? 1 : 0}"]`,
    );
    if (rolloverRadio) rolloverRadio.checked = true;
  } else {
    document.getElementById("budgetModalTitle").textContent = "Set Budget";
    document.getElementById("budgetPeriod").value = "weekly";
    document.getElementById("budgetAmount").value = "";
    document.getElementById("budgetThreshold").value = 80;
    document.getElementById("thresholdValue").textContent = "80";
  }

  modal.classList.add("show");
}

// 18. SETTINGS SECTION

function initSettings() {
  // Profile form
  document
    .getElementById("profileForm")
    .addEventListener("submit", async (e) => {
      e.preventDefault();
      console.log("[SETTINGS] Saving profile...");

      const firstName = document
        .getElementById("settingsFirstName")
        .value.trim();
      const lastName = document.getElementById("settingsLastName").value.trim();
      const phone = document.getElementById("settingsPhone").value.trim();

      // Validate name — no numbers
      const nameRegex = /^[a-zA-ZÀ-ÿ\s'\-]{2,50}$/;
      if (firstName && !nameRegex.test(firstName)) {
        showToast(
          "error",
          "Invalid Name",
          "First name cannot contain numbers or special characters.",
        );
        return;
      }
      if (lastName && !nameRegex.test(lastName)) {
        showToast(
          "error",
          "Invalid Name",
          "Last name cannot contain numbers or special characters.",
        );
        return;
      }

      try {
        const data = await apiRequest("/api/student/profile", {
          method: "PUT",
          body: JSON.stringify({
            first_name: firstName,
            last_name: lastName,
            phone,
          }),
        });

        if (data && data.success) {
          showToast(
            "success",
            "Profile Updated",
            "Your profile has been saved.",
          );
          // Update local state
          state.user.firstName = firstName;
          state.user.lastName = lastName;
          state.user.phone = phone;
          updateUserUI();
        }
      } catch (err) {
        showToast("error", "Error", err.message || "Could not update profile.");
      }
    });

  // Change photo
  document.getElementById("changePhotoBtn").addEventListener("click", () => {
    document.getElementById("settingsPhotoInput").click();
  });

  document
    .getElementById("settingsPhotoInput")
    .addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const allowed = ["image/jpeg", "image/png", "image/webp"];
      if (!allowed.includes(file.type)) {
        showToast("error", "Invalid File", "Please upload JPEG, PNG, or WebP.");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        showToast("error", "Too Large", "Image must be less than 5MB.");
        return;
      }

      const formData = new FormData();
      formData.append("profile_image", file);

      try {
        const response = await fetch("/api/student/profile/photo", {
          method: "POST",
          body: formData,
        });
        const data = await response.json();
        if (data.success) {
          state.user.profileImage = data.imageUrl;
          updateUserUI();
          showToast(
            "success",
            "Photo Updated",
            "Your profile photo has been changed.",
          );
        } else {
          showToast("error", "Error", data.error || "Could not upload photo.");
        }
      } catch (err) {
        showToast("error", "Error", "Could not upload photo.");
      }
    });

  // Remove photo
  document
    .getElementById("removePhotoSettingsBtn")
    .addEventListener("click", async () => {
      try {
        const data = await apiRequest("/api/student/profile/photo", {
          method: "DELETE",
        });
        if (data && data.success) {
          state.user.profileImage = null;
          updateUserUI();
          showToast(
            "success",
            "Photo Removed",
            "Profile photo has been removed.",
          );
        }
      } catch (err) {
        showToast("error", "Error", "Could not remove photo.");
      }
    });

  // Password change
  initPasswordChange();

  // Delete account
  initDeleteAccount();

  // Settings logout
  document
    .getElementById("settingsLogoutBtn")
    .addEventListener("click", logout);

  console.log("[SETTINGS] ✓ Initialized");
}

function initPasswordChange() {
  const form = document.getElementById("passwordForm");
  const newPwInput = document.getElementById("newPassword");
  const strengthContainer = document.getElementById("settingsPwStrength");
  const segments = [
    document.getElementById("sSeg1"),
    document.getElementById("sSeg2"),
    document.getElementById("sSeg3"),
    document.getElementById("sSeg4"),
    document.getElementById("sSeg5"),
  ];
  const strengthText = document.getElementById("sStrengthText");
  const strengthLabels = [
    "",
    "Very Weak",
    "Weak",
    "Fair",
    "Strong",
    "Very Strong",
  ];

  // Password strength on input
  newPwInput.addEventListener("input", () => {
    const val = newPwInput.value;
    if (!val) {
      strengthContainer.style.display = "none";
      return;
    }

    strengthContainer.style.display = "block";
    const checks = {
      minLength: val.length >= 8,
      hasUpper: /[A-Z]/.test(val),
      hasLower: /[a-z]/.test(val),
      hasNumber: /[0-9]/.test(val),
      hasSpecial: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(val),
    };
    const strength = Object.values(checks).filter(Boolean).length;

    segments.forEach((seg, i) => {
      seg.className = "strength-bar-segment";
      if (i < strength) seg.classList.add("active", `strength-${strength}`);
    });
    strengthText.textContent = strengthLabels[strength];
    strengthText.className = `strength-text strength-${strength}`;

    // Requirements
    const updateReq = (id, met) => {
      const el = document.getElementById(id);
      el.classList.toggle("met", met);
      el.querySelector("i").className = met
        ? "fas fa-check-circle"
        : "fas fa-circle";
    };
    updateReq("sReqLen", checks.minLength);
    updateReq("sReqUp", checks.hasUpper);
    updateReq("sReqLow", checks.hasLower);
    updateReq("sReqNum", checks.hasNumber);
    updateReq("sReqSpec", checks.hasSpecial);
  });

  // Toggle visibility
  document.getElementById("toggleCurrentPw").addEventListener("click", () => {
    const input = document.getElementById("currentPassword");
    const isPassword = input.type === "password";
    input.type = isPassword ? "text" : "password";
    document.getElementById("toggleCurrentPw").querySelector("i").className =
      isPassword ? "fas fa-eye-slash" : "fas fa-eye";
  });

  document.getElementById("toggleNewPw").addEventListener("click", () => {
    const isPassword = newPwInput.type === "password";
    newPwInput.type = isPassword ? "text" : "password";
    document.getElementById("toggleNewPw").querySelector("i").className =
      isPassword ? "fas fa-eye-slash" : "fas fa-eye";
  });

  // Submit
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const currentPw = document.getElementById("currentPassword").value;
    const newPw = newPwInput.value;
    const confirmPw = document.getElementById("confirmNewPassword").value;

    if (!currentPw) {
      showToast("warning", "Required", "Please enter your current password.");
      return;
    }
    if (!newPw) {
      showToast("warning", "Required", "Please enter a new password.");
      return;
    }

    // Check strength
    const checks = {
      minLength: newPw.length >= 8,
      hasUpper: /[A-Z]/.test(newPw),
      hasLower: /[a-z]/.test(newPw),
      hasNumber: /[0-9]/.test(newPw),
      hasSpecial: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(newPw),
    };
    const strength = Object.values(checks).filter(Boolean).length;

    if (strength < 5) {
      showToast(
        "warning",
        "Weak Password",
        "New password must meet all requirements.",
      );
      return;
    }

    if (newPw !== confirmPw) {
      showToast("warning", "Mismatch", "New passwords do not match.");
      return;
    }

    console.log("[SETTINGS] Changing password...");
    try {
      const data = await apiRequest("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPw,
          new_password: newPw,
        }),
      });

      if (data && data.success) {
        showToast(
          "success",
          "Password Changed",
          "Your password has been updated.",
        );
        form.reset();
        strengthContainer.style.display = "none";
      }
    } catch (err) {
      showToast("error", "Error", err.message || "Could not change password.");
    }
  });
}

function initDeleteAccount() {
  const modal = document.getElementById("deleteAccountModal");
  const input = document.getElementById("deleteConfirmInput");
  const confirmBtn = document.getElementById("confirmDeleteAccount");

  document.getElementById("deleteAccountBtn").addEventListener("click", () => {
    input.value = "";
    confirmBtn.disabled = true;
    modal.classList.add("show");
  });

  document
    .getElementById("closeDeleteModal")
    .addEventListener("click", () => modal.classList.remove("show"));
  document
    .getElementById("cancelDeleteAccount")
    .addEventListener("click", () => modal.classList.remove("show"));

  // Enable button only when "DELETE" is typed
  input.addEventListener("input", () => {
    confirmBtn.disabled = input.value.trim() !== "DELETE";
  });

  confirmBtn.addEventListener("click", async () => {
    if (input.value.trim() !== "DELETE") return;
    console.log("[SETTINGS] Deleting account...");

    try {
      const data = await apiRequest("/api/student/account", {
        method: "DELETE",
      });
      if (data && data.success) {
        showToast(
          "success",
          "Account Deleted",
          "Your account has been permanently deleted.",
        );
        setTimeout(() => {
          window.location.href = "/login";
        }, 1500);
      }
    } catch (err) {
      showToast("error", "Error", err.message || "Could not delete account.");
      modal.classList.remove("show");
    }
  });
}

// 19. LOGOUT

async function logout() {
  console.log("[AUTH] Logging out...");
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });
  } catch (err) {
    console.log(
      "[AUTH] Logout request failed (continuing anyway):",
      err.message,
    );
  }

  // Clear local data
  sessionStorage.removeItem("unifood-user");
  sessionStorage.removeItem("unifood-vendor");
  localStorage.removeItem("unifood-cart");

  showToast("info", "Logged Out", "You have been logged out.");
  setTimeout(() => {
    window.location.href = "/login?logout=success";
  }, 500);
}

function initLogoutButtons() {
  document.getElementById("headerLogout").addEventListener("click", logout);
  document.getElementById("sidebarLogout").addEventListener("click", (e) => {
    e.preventDefault();
    logout();
  });
  console.log("[LOGOUT] ✓ Buttons initialized");
}

// 20. MODAL BACKDROP CLOSE

function initModalBackdrops() {
  document.querySelectorAll(".modal-overlay").forEach((overlay) => {
    overlay.addEventListener("click", (e) => {
      // Only close if clicking the overlay itself, not the modal content
      if (e.target === overlay) {
        overlay.classList.remove("show");
        console.log("[MODAL] Closed via backdrop click");
      }
    });
  });
  console.log("[MODAL] ✓ Backdrop handlers initialized");
}

// 21. BACK TO VENDORS BUTTON

function initBackToVendors() {
  document.getElementById("backToVendorsBtn").addEventListener("click", () => {
    closeVendorStore();
  });
  console.log("[NAV] ✓ Back to vendors button initialized");
}

// 22. POLLING FOR ORDER UPDATES

function startOrderPolling() {
  // Poll for active orders every 20 seconds
  setInterval(async () => {
    if (state.currentSection !== "my-orders") return;

    const hasActiveOrders = state.orders.some((o) =>
      ["pending", "preparing", "ready"].includes(o.status),
    );

    if (hasActiveOrders) {
      console.log("[POLL] Checking for order updates...");
      try {
        const data = await apiRequest("/api/student/orders");
        if (data && data.orders) {
          // Check for status changes
          data.orders.forEach((newOrder) => {
            const oldOrder = state.orders.find((o) => o.id === newOrder.id);
            if (oldOrder && oldOrder.status !== newOrder.status) {
              console.log(
                `[POLL] Order ${newOrder.order_code} status: ${oldOrder.status} → ${newOrder.status}`,
              );

              if (newOrder.status === "preparing") {
                showToast(
                  "info",
                  "Order Update",
                  `${newOrder.order_code} is now being prepared! 🔥`,
                );
              } else if (newOrder.status === "ready") {
                showToast(
                  "success",
                  "Order Ready! 🎉",
                  `${newOrder.order_code} is ready for pickup!`,
                  8000,
                );
              }
            }
          });

          state.orders = data.orders;
          updateOrderCounts();
          const activeFilter = document.querySelector(
            "#orderFilterTabs .filter-tab.active",
          );
          renderOrders(activeFilter ? activeFilter.dataset.status : "all");
        }
      } catch (err) {
        console.log("[POLL] Update check failed:", err.message);
      }
    }
  }, 20000);

  console.log("[POLL]  Order polling started (20s interval)");
}

// 23. BOOTSTRAP — Initialize Everything

async function init() {
  console.log("[INIT]");
  console.log("[INIT] Starting dashboard initialization...");
  console.log("[INIT] ");

  // 1. Check authentication first
  const isAuth = await checkAuth();
  if (!isAuth) return;
  // Check if we should auto-navigate to a section
  const gotoSection = sessionStorage.getItem("unifood-goto-section");
  if (gotoSection) {
    sessionStorage.removeItem("unifood-goto-section");
    console.log(`[INIT] Auto-navigating to section: ${gotoSection}`);
    // Will switch after UI init
    setTimeout(() => switchSection(gotoSection), 100);
  }
  // 2. Initialize UI components
  initTheme();
  initSidebar();
  initNotifications();
  initVendorSearch();
  initMenuSearch();
  initAddCartModal();
  initCartSidebar();
  initItemDetailModal();
  initOrderFilters();
  initReceiptModal();
  initRatingModal();
  initBudgetModal();
  initSettings();
  initLogoutButtons();
  initModalBackdrops();
  initBackToVendors();
  initReportModal();
  initSupportTicketModal();

  // 3. Load initial data
  loadCart();
  await loadVendors();

  // 4. Start polling
  startOrderPolling();

  console.log("[INIT]");
  console.log("[INIT] ✅ Dashboard fully initialized!");
  console.log("[INIT]");
}
// ============================================================
// REPORTING & SUPPORT SYSTEM
// ============================================================

const reportTypeOptions = {
  order: [
    { value: "wrong_order", label: "Wrong order received" },
    { value: "missing_items", label: "Missing items" },
    { value: "quality", label: "Food quality issue" },
    { value: "hygiene", label: "Hygiene concern" },
    { value: "no_show", label: "Vendor no-show" },
    { value: "other", label: "Other issue" },
  ],
  vendor: [
    { value: "hygiene", label: "Hygiene / food safety concern" },
    { value: "inappropriate", label: "Inappropriate behavior" },
    { value: "no_show", label: "Vendor no-show" },
    { value: "wrong_order", label: "Consistently wrong orders" },
    { value: "other", label: "Other" },
  ],
};

function openReportModal(targetType, targetId, targetName) {
  console.log(`[REPORT] Opening for ${targetType}: ${targetName}`);

  document.getElementById("reportTargetType").value = targetType;
  document.getElementById("reportTargetId").value = targetId;
  document.getElementById("reportModalTitle").textContent =
    targetType === "order"
      ? `Report Issue — ${targetName}`
      : `Report Vendor — ${targetName}`;

  // Populate type options
  const select = document.getElementById("reportType");
  select.innerHTML = `<option value="">Select type...</option>`;
  reportTypeOptions[targetType].forEach((opt) => {
    select.innerHTML += `<option value="${opt.value}">${opt.label}</option>`;
  });

  // Clear previous input
  document.getElementById("reportDescription").value = "";

  document.getElementById("reportModal").classList.add("show");
}

function initReportModal() {
  document.getElementById("closeReportModal").addEventListener("click", () => {
    document.getElementById("reportModal").classList.remove("show");
  });

  document.getElementById("cancelReport").addEventListener("click", () => {
    document.getElementById("reportModal").classList.remove("show");
  });

  document
    .getElementById("submitReport")
    .addEventListener("click", async () => {
      const targetType = document.getElementById("reportTargetType").value;
      const targetId = parseInt(
        document.getElementById("reportTargetId").value,
      );
      const type = document.getElementById("reportType").value;
      const description = document
        .getElementById("reportDescription")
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

      const btn = document.getElementById("submitReport");
      btn.disabled = true;
      btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Submitting...`;

      try {
        let endpoint, body;

        if (targetType === "order") {
          // Use disputes endpoint for order issues
          endpoint = "/api/student/disputes";
          body = { order_id: targetId, type, description };
        } else {
          // Use reports endpoint for vendor issues
          endpoint = "/api/student/reports";
          body = { vendor_id: targetId, type, description };
        }

        const data = await apiRequest(endpoint, {
          method: "POST",
          body: JSON.stringify(body),
        });

        if (data && data.success) {
          document.getElementById("reportModal").classList.remove("show");
          showToast("success", "Report Submitted ✅", data.message, 5000);
        }
      } catch (err) {
        showToast("error", "Error", err.message || "Could not submit report.");
      } finally {
        btn.disabled = false;
        btn.innerHTML = `<i class="fas fa-paper-plane"></i> Submit Report`;
      }
    });

  console.log("[REPORT] ✓ Modal initialized");
}

function initSupportTicketModal() {
  // Open from settings button
  const openBtn = document.getElementById("openSupportTicketBtn");
  if (openBtn) {
    openBtn.addEventListener("click", () => {
      document.getElementById("ticketSubject").value = "";
      document.getElementById("ticketDescription").value = "";
      document.getElementById("ticketPriority").value = "normal";
      document.getElementById("supportTicketModal").classList.add("show");
    });
  }

  document.getElementById("closeSupportModal").addEventListener("click", () => {
    document.getElementById("supportTicketModal").classList.remove("show");
  });

  document
    .getElementById("cancelSupportTicket")
    .addEventListener("click", () => {
      document.getElementById("supportTicketModal").classList.remove("show");
    });

  document
    .getElementById("submitSupportTicket")
    .addEventListener("click", async () => {
      const subject = document.getElementById("ticketSubject").value.trim();
      const description = document
        .getElementById("ticketDescription")
        .value.trim();
      const priority = document.getElementById("ticketPriority").value;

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

      const btn = document.getElementById("submitSupportTicket");
      btn.disabled = true;
      btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Submitting...`;

      try {
        const data = await apiRequest("/api/student/support", {
          method: "POST",
          body: JSON.stringify({ subject, description, priority }),
        });

        if (data && data.success) {
          document
            .getElementById("supportTicketModal")
            .classList.remove("show");
          showToast("success", "Ticket Submitted 🎫", data.message, 5000);
        }
      } catch (err) {
        showToast("error", "Error", err.message || "Could not submit ticket.");
      } finally {
        btn.disabled = false;
        btn.innerHTML = `<i class="fas fa-paper-plane"></i> Submit Ticket`;
      }
    });

  console.log("[SUPPORT] ✓ Modal initialized");
}
// Start the app
init();
