// public/js/admin-dashboard.js

// UNIFOOD — Admin Dashboard Client-Side Logic (Complete)

console.log("[ADMIN-JS] Loading admin dashboard...");

// STATE

const AdminState = {
  currentSection: "dashboard",
  charts: {},
  vendorFilter: "pending",
  userPage: 1,
  orderPage: 1,
  auditPage: 1,
  supportTab: "disputes",
  analyticsPeriod: "30days",
};

// INIT

document.addEventListener("DOMContentLoaded", () => {
  console.log("[ADMIN-JS] DOM loaded");
  initTheme();
  initSidebar();
  initNavigation();
  initLogout();
  initNotifications();
  loadDashboard();
});

// THEME

function initTheme() {
  const saved = localStorage.getItem("unifood-theme") || "light";
  document.documentElement.setAttribute("data-theme", saved);
  updateThemeIcon(saved);
  document.getElementById("themeToggle").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("unifood-theme", next);
    updateThemeIcon(next);
    if (AdminState.currentSection === "dashboard") loadDashboard();
    if (AdminState.currentSection === "analytics") loadAnalytics();
  });
}
function updateThemeIcon(t) {
  document.getElementById("themeIcon").className =
    t === "dark" ? "fas fa-sun" : "fas fa-moon";
}
function getColors() {
  const d = document.documentElement.getAttribute("data-theme") === "dark";
  return {
    text: d ? "#ecf0f1" : "#2c3e50",
    grid: d ? "#2d3748" : "#e1e8ed",
    bg: d ? "#16213e" : "#fff",
  };
}

// SIDEBAR

function initSidebar() {
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebarOverlay");
  document.getElementById("sidebarToggle").addEventListener("click", () => {
    if (window.innerWidth <= 768) {
      sidebar.classList.toggle("open");
      overlay.classList.toggle("show");
    } else {
      sidebar.classList.toggle("closed");
      document.getElementById("mainContent").classList.toggle("sidebar-closed");
    }
  });
  overlay.addEventListener("click", () => {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
  });
  document.querySelectorAll(".sidebar-nav .nav-item").forEach((i) => {
    i.addEventListener("click", () => {
      if (window.innerWidth <= 768) {
        sidebar.classList.remove("open");
        overlay.classList.remove("show");
      }
    });
  });
}

// NAVIGATION

function initNavigation() {
  const titles = {
    dashboard: "Dashboard",
    users: "User Management",
    vendors: "Vendor Approvals",
    orders: "Order Management",
    analytics: "Platform Analytics",
    menu: "Menu & Categories",
    support: "Support & Feedback",
    settings: "Platform Settings",
    audit: "Audit Log",
  };
  document.querySelectorAll(".sidebar-nav .nav-item").forEach((item) => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      const sec = item.getAttribute("data-section");
      if (!sec) return;
      document
        .querySelectorAll(".sidebar-nav .nav-item")
        .forEach((n) => n.classList.remove("active"));
      item.classList.add("active");
      document
        .querySelectorAll(".dashboard-section")
        .forEach((s) => s.classList.remove("active"));
      const target = document.getElementById(
        `section${sec.charAt(0).toUpperCase() + sec.slice(1)}`,
      );
      if (target) target.classList.add("active");
      document.getElementById("pageTitle").textContent = titles[sec] || sec;
      AdminState.currentSection = sec;
      console.log(`[NAV] → ${sec}`);
      switch (sec) {
        case "dashboard":
          loadDashboard();
          break;
        case "users":
          loadUsers();
          break;
        case "vendors":
          loadVendors();
          break;
        case "orders":
          loadOrders();
          break;
        case "analytics":
          loadAnalytics();
          break;
        case "menu":
          loadMenuSection();
          break;
        case "support":
          loadSupport();
          break;
        case "settings":
          loadSettings();
          break;
        case "audit":
          loadAuditLog();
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
    } catch (e) {}
    window.location.href = "/login";
  };
  document.getElementById("headerLogout").addEventListener("click", doLogout);
  document.getElementById("sidebarLogout").addEventListener("click", doLogout);
}

// NOTIFICATIONS

function initNotifications() {
  const bell = document.getElementById("notifBell");
  const dd = document.getElementById("notifDropdown");
  bell.addEventListener("click", (e) => {
    e.stopPropagation();
    dd.classList.toggle("show");
    if (dd.classList.contains("show")) loadNotifs();
  });
  document.addEventListener("click", (e) => {
    if (!dd.contains(e.target) && !bell.contains(e.target))
      dd.classList.remove("show");
  });
  document.getElementById("markAllRead").addEventListener("click", async () => {
    try {
      await fetch("/api/notifications/mark-all-read", { method: "PUT" });
      loadNotifs();
    } catch (e) {}
  });
  loadNotifs();
  setInterval(loadNotifs, 60000);
}

async function loadNotifs() {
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
      list.innerHTML = `<div class="empty-state" style="padding:2rem;"><p>No notifications</p></div>`;
      return;
    }
    list.innerHTML = data.notifications
      .slice(0, 5)
      .map(
        (n) => `
      <div class="notification-item ${n.is_read ? "" : "unread"}" onclick="markRead(${n.id})">
        <div class="notif-icon ${n.type}"><i class="fas fa-${notifIcon(n.type)}"></i></div>
        <div class="notif-content">
          <div class="notif-title">${n.title}</div>
          <div class="notif-message">${n.message}</div>
          <div class="notif-time">${timeAgo(new Date(n.created_at))}</div>
        </div>
      </div>`,
      )
      .join("");
  } catch (e) {
    console.error("[NOTIF]", e);
  }
}
async function markRead(id) {
  try {
    await fetch(`/api/notifications/${id}/read`, { method: "PUT" });
    loadNotifs();
  } catch (e) {}
}
function notifIcon(t) {
  return (
    {
      order: "shopping-bag",
      alert: "exclamation-triangle",
      achievement: "trophy",
      system: "cog",
      vendor: "store",
      info: "info-circle",
    }[t] || "bell"
  );
}
function timeAgo(d) {
  const s = Math.floor((Date.now() - d) / 1000);
  if (s < 60) return "Just now";
  const m = Math.floor(s / 60);
  if (m < 60) return m + "m ago";
  const h = Math.floor(m / 60);
  if (h < 24) return h + "h ago";
  return Math.floor(h / 24) + "d ago";
}

// DASHBOARD

async function loadDashboard() {
  console.log("[ADMIN] Loading dashboard...");
  try {
    const res = await fetch("/api/admin/dashboard");
    const d = await res.json();
    if (!res.ok) throw new Error(d.error);

    document.getElementById("sidebarName").textContent = "Admin";
    document.getElementById("dTotalUsers").textContent = d.users.total;
    document.getElementById("dActiveVendors").textContent = d.vendors.approved;
    document.getElementById("dPendingVendors").textContent = d.vendors.pending;
    document.getElementById("dTodayOrders").textContent = d.orders.today.count;
    document.getElementById("dTotalRevenue").textContent =
      `GH₵${d.orders.totalRevenue.toFixed(2)}`;
    document.getElementById("dOpenTickets").textContent =
      d.support.disputes + d.support.reports + d.support.tickets;

    // Recent orders
    const ro = document.getElementById("dashRecentOrders");
    if (d.recentOrders.length > 0) {
      ro.innerHTML = d.recentOrders
        .map(
          (o) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0;border-bottom:1px solid var(--border-light);">
          <div>
            <span style="font-weight:700;font-family:var(--font-mono);">${o.order_code}</span>
            <span class="text-muted text-sm" style="margin-left:0.5rem;">${o.student_name} → ${o.vendor_name}</span>
          </div>
          <div style="display:flex;align-items:center;gap:0.75rem;">
            <span class="status-badge ${o.status}">${o.status}</span>
            <span style="font-weight:700;">GH₵${o.total_amount.toFixed(2)}</span>
          </div>
        </div>`,
        )
        .join("");
    } else {
      ro.innerHTML = `<p class="text-muted text-center">No orders yet</p>`;
    }

    // Popular items
    const pi = document.getElementById("dashPopularItems");
    if (d.popularItems.length > 0) {
      pi.innerHTML = d.popularItems
        .map(
          (item, i) => `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:0.5rem 0;border-bottom:1px solid var(--border-light);">
          <div style="display:flex;align-items:center;gap:0.5rem;">
            <span style="width:22px;height:22px;border-radius:50%;background:var(--primary-light);color:var(--primary);display:flex;align-items:center;justify-content:center;font-size:0.7rem;font-weight:700;">${i + 1}</span>
            <span style="font-weight:600;">${item.item_name}</span>
          </div>
          <span style="font-size:0.85rem;color:var(--text-secondary);">${item.total_sold} sold</span>
        </div>`,
        )
        .join("");
    } else {
      pi.innerHTML = `<p class="text-muted text-center">No data</p>`;
    }

    // Charts
    renderDashRevenueChart(d.orders);
    renderDashStatusChart(d.orders.byStatus);
  } catch (err) {
    console.error("[ADMIN] Dashboard error:", err);
    showToast("error", "Error", "Failed to load dashboard.");
  }
}

function renderDashRevenueChart(orders) {
  const ctx = document.getElementById("dashRevenueChart");
  if (AdminState.charts.dashRevenue) AdminState.charts.dashRevenue.destroy();
  const c = getColors();
  // Simple placeholder with today/week/all
  AdminState.charts.dashRevenue = new Chart(ctx, {
    type: "bar",
    data: {
      labels: ["Today", "This Week", "All Time"],
      datasets: [
        {
          label: "Revenue (GH₵)",
          data: [
            orders.today.revenue,
            orders.week.revenue,
            orders.allTime.revenue,
          ],
          backgroundColor: [
            "rgba(231,76,60,0.7)",
            "rgba(52,152,219,0.7)",
            "rgba(39,174,96,0.7)",
          ],
          borderRadius: 8,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: c.text }, grid: { display: false } },
        y: {
          ticks: { color: c.text, callback: (v) => "GH₵" + v },
          grid: { color: c.grid },
        },
      },
    },
  });
}

function renderDashStatusChart(byStatus) {
  const ctx = document.getElementById("dashStatusChart");
  if (AdminState.charts.dashStatus) AdminState.charts.dashStatus.destroy();
  const c = getColors();
  const statusColors = {
    pending: "#f39c12",
    preparing: "#3498db",
    ready: "#2ecc71",
    completed: "#95a5a6",
    cancelled: "#e74c3c",
  };
  const labels = byStatus.map((s) => s.status);
  const data = byStatus.map((s) => s.count);
  const colors = byStatus.map((s) => statusColors[s.status] || "#999");

  AdminState.charts.dashStatus = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels,
      datasets: [
        { data, backgroundColor: colors, borderWidth: 2, borderColor: c.bg },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { color: c.text, padding: 10 } },
      },
    },
  });
}

// USERS

async function loadUsers(page = 1) {
  AdminState.userPage = page;
  try {
    const role = document.getElementById("userRoleFilter").value;
    const status = document.getElementById("userStatusFilter").value;
    const search = document.getElementById("userSearch").value;
    const params = new URLSearchParams({
      role,
      status,
      search,
      page,
      limit: 30,
    });
    const res = await fetch(`/api/admin/users?${params}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    const body = document.getElementById("usersTableBody");
    if (data.users.length === 0) {
      body.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding:2rem;">No users found</td></tr>`;
    } else {
      body.innerHTML = data.users
        .map(
          (u) => `
        <tr>
          <td>
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <div style="width:32px;height:32px;border-radius:50%;background:var(--primary-light);color:var(--primary);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:0.8rem;">${(u.first_name || u.business_name || "U").charAt(0).toUpperCase()}</div>
              <div>
                <div style="font-weight:600;">${u.first_name || ""} ${u.last_name || ""} ${u.business_name ? `(${u.business_name})` : ""}</div>
                <div style="font-size:0.75rem;color:var(--text-tertiary);">${u.unique_id}</div>
              </div>
            </div>
          </td>
          <td>${u.email}</td>
          <td><span class="badge ${u.role === "admin" ? "badge-danger" : u.role === "vendor" ? "badge-info" : "badge-success"}">${u.role}</span></td>
          <td><span class="badge ${u.is_active ? "badge-success" : "badge-danger"}">${u.is_active ? "Active" : "Inactive"}</span></td>
          <td style="font-size:0.82rem;">${new Date(u.created_at).toLocaleDateString("en-GH")}</td>
          <td>
            <div style="display:flex;gap:0.3rem;">
              <button class="btn btn-ghost btn-sm" onclick="viewUser(${u.id})" title="View"><i class="fas fa-eye"></i></button>
              ${u.role !== "admin" ? `<button class="btn btn-ghost btn-sm" onclick="toggleUser(${u.id})" title="${u.is_active ? "Disable" : "Enable"}"><i class="fas fa-${u.is_active ? "ban" : "check-circle"}"></i></button>` : ""}
              <button class="btn btn-ghost btn-sm" onclick="resetUserPassword(${u.id})" title="Reset Password"><i class="fas fa-key"></i></button>
            </div>
          </td>
        </tr>`,
        )
        .join("");
    }

    // Pagination
    renderPagination("usersPagination", data.pagination, loadUsers);
  } catch (err) {
    console.error("[USERS]", err);
    showToast("error", "Error", "Failed to load users.");
  }
}

// User filters
document
  .getElementById("userRoleFilter")
  .addEventListener("change", () => loadUsers(1));
document
  .getElementById("userStatusFilter")
  .addEventListener("change", () => loadUsers(1));
let userSearchTimeout;
document.getElementById("userSearch").addEventListener("input", () => {
  clearTimeout(userSearchTimeout);
  userSearchTimeout = setTimeout(() => loadUsers(1), 400);
});

async function viewUser(userId) {
  try {
    const res = await fetch(`/api/admin/users/${userId}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    const u = data.user;
    document.getElementById("userDetailBody").innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1.5rem;">
        <div><p class="text-sm text-muted">Name</p><p style="font-weight:600;">${u.first_name || ""} ${u.last_name || ""}</p></div>
        <div><p class="text-sm text-muted">Email</p><p>${u.email}</p></div>
        <div><p class="text-sm text-muted">Role</p><span class="badge badge-info">${u.role}</span></div>
        <div><p class="text-sm text-muted">Status</p><span class="badge ${u.is_active ? "badge-success" : "badge-danger"}">${u.is_active ? "Active" : "Inactive"}</span></div>
        <div><p class="text-sm text-muted">Phone</p><p>${u.phone || "N/A"}</p></div>
        <div><p class="text-sm text-muted">ID</p><p style="font-family:var(--font-mono);">${u.unique_id}</p></div>
        <div><p class="text-sm text-muted">Joined</p><p>${new Date(u.created_at).toLocaleString("en-GH")}</p></div>
        <div><p class="text-sm text-muted">Last Login</p><p>${u.last_login ? new Date(u.last_login).toLocaleString("en-GH") : "Never"}</p></div>
        ${u.business_name ? `<div><p class="text-sm text-muted">Business</p><p>${u.business_name}</p></div>` : ""}
        ${u.location ? `<div><p class="text-sm text-muted">Location</p><p>${u.location}</p></div>` : ""}
        ${u.approval_status ? `<div><p class="text-sm text-muted">Approval</p><span class="badge ${u.approval_status === "approved" ? "badge-success" : u.approval_status === "rejected" ? "badge-danger" : "badge-warning"}">${u.approval_status}</span></div>` : ""}
        ${u.rating_avg !== undefined && u.rating_avg > 0 ? `<div><p class="text-sm text-muted">Rating</p><p style="color:var(--warning);">★ ${u.rating_avg.toFixed(1)} (${u.total_ratings})</p></div>` : ""}
      </div>
      ${
        data.orders.length > 0
          ? `
        <h4 style="margin-bottom:0.75rem;">Recent Orders</h4>
        <div style="max-height:250px;overflow-y:auto;">
          ${data.orders
            .map(
              (o) => `
            <div style="display:flex;justify-content:space-between;padding:0.4rem 0;border-bottom:1px solid var(--border-light);font-size:0.88rem;">
              <span style="font-family:var(--font-mono);">${o.order_code}</span>
              <span class="status-badge ${o.status}">${o.status}</span>
              <span style="font-weight:600;">GH₵${o.total_amount.toFixed(2)}</span>
              <span class="text-muted">${new Date(o.created_at).toLocaleDateString("en-GH")}</span>
            </div>`,
            )
            .join("")}
        </div>`
          : ""
      }`;
    openModal("userDetailModal");
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}

async function toggleUser(userId) {
  if (!confirm("Toggle this user's active status?")) return;
  try {
    const res = await fetch(`/api/admin/users/${userId}/toggle`, {
      method: "PUT",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast("success", "Updated", data.message);
    loadUsers(AdminState.userPage);
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}

async function resetUserPassword(userId) {
  if (!confirm("Reset this user's password?")) return;
  try {
    const res = await fetch(`/api/admin/users/${userId}/reset-password`, {
      method: "PUT",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    document.getElementById("resetPassBody").innerHTML = `
      <p style="margin-bottom:1rem;">Password has been reset. Give the user this temporary password:</p>
      <div style="background:var(--bg-tertiary);padding:1rem;border-radius:var(--radius-md);text-align:center;">
        <code style="font-size:1.3rem;font-weight:700;color:var(--primary);">${data.temp_password}</code>
      </div>
      <p class="text-sm text-muted mt-2">The user should change this immediately after logging in.</p>`;
    openModal("resetPassModal");
    loadUsers(AdminState.userPage);
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}

// VENDORS

async function loadVendors() {
  try {
    // Load all vendors from users endpoint filtered by role
    const res = await fetch(`/api/admin/users?role=vendor&limit=100`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    // Also load pending specifically
    const pendingRes = await fetch("/api/admin/vendors/pending");
    const pendingData = await pendingRes.json();

    initVendorFilters();
    renderVendors(data.users, pendingData.vendors || []);
  } catch (err) {
    console.error("[VENDORS]", err);
    showToast("error", "Error", "Failed to load vendors.");
  }
}

function initVendorFilters() {
  document.querySelectorAll("#vendorFilterTabs .filter-tab").forEach((tab) => {
    const clone = tab.cloneNode(true);
    tab.parentNode.replaceChild(clone, tab);
    clone.addEventListener("click", () => {
      document
        .querySelectorAll("#vendorFilterTabs .filter-tab")
        .forEach((t) => t.classList.remove("active"));
      clone.classList.add("active");
      AdminState.vendorFilter = clone.getAttribute("data-status");
      loadVendors();
    });
  });
}

function renderVendors(allVendors, pendingVendors) {
  const container = document.getElementById("vendorsContainer");
  const filter = AdminState.vendorFilter;

  let vendors;
  if (filter === "pending") {
    vendors = pendingVendors;
  } else {
    vendors = allVendors.filter((v) => v.approval_status === filter);
  }

  if (!vendors || vendors.length === 0) {
    container.innerHTML = `<div class="empty-state"><i class="fas fa-store"></i><h3>No ${filter} vendors</h3></div>`;
    return;
  }

  container.innerHTML = vendors
    .map((v) => {
      const name =
        v.business_name || `${v.first_name || ""} ${v.last_name || ""}`;
      const initial = name.charAt(0).toUpperCase();
      const date = new Date(v.created_at || v.user_created).toLocaleDateString(
        "en-GH",
      );

      let actions = "";
      if (filter === "pending" || v.approval_status === "pending") {
        actions = `
        <button class="btn btn-success btn-sm" onclick="approveVendor(${v.id})"><i class="fas fa-check"></i> Approve</button>
        <button class="btn btn-danger btn-sm" onclick="rejectVendor(${v.id})"><i class="fas fa-times"></i> Reject</button>`;
      }

      return `
      <div class="card" style="margin-bottom:1rem;">
        <div class="card-body">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:1rem;">
            <div style="display:flex;gap:1rem;align-items:center;">
              <div style="width:50px;height:50px;border-radius:50%;background:var(--primary-light);color:var(--primary);display:flex;align-items:center;justify-content:center;font-size:1.3rem;font-weight:700;">${initial}</div>
              <div>
                <h3 style="font-size:1.1rem;margin-bottom:0.2rem;">${name}</h3>
                <p class="text-sm text-muted">${v.email}</p>
                <p class="text-sm text-muted"><i class="fas fa-map-marker-alt"></i> ${v.location || "N/A"}</p>
                ${v.contact_number ? `<p class="text-sm text-muted"><i class="fas fa-phone"></i> ${v.contact_number}</p>` : ""}
                ${v.business_reg_number ? `<p class="text-sm text-muted"><i class="fas fa-id-card"></i> Reg: ${v.business_reg_number}</p>` : ""}
                <p class="text-sm text-muted">Applied: ${date}</p>
              </div>
            </div>
            <div style="display:flex;gap:0.5rem;align-items:center;">
              <span class="status-badge ${v.approval_status || "pending"}">${v.approval_status || "pending"}</span>
              ${actions}
            </div>
          </div>
        </div>
      </div>`;
    })
    .join("");
}

async function approveVendor(vendorId) {
  if (!confirm("Approve this vendor?")) return;
  try {
    const res = await fetch(`/api/admin/vendors/${vendorId}/approve`, {
      method: "PUT",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast("success", "Approved", data.message);
    loadVendors();
    loadDashboard();
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}

async function rejectVendor(vendorId) {
  const reason = prompt("Enter rejection reason (optional):");
  if (reason === null) return; // cancelled
  try {
    const res = await fetch(`/api/admin/vendors/${vendorId}/reject`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast("success", "Rejected", data.message);
    loadVendors();
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}

// ORDERS

async function loadOrders(page = 1) {
  AdminState.orderPage = page;
  try {
    const status = document.getElementById("adminOrderStatus").value;
    const period = document.getElementById("adminOrderPeriod").value;
    const search = document.getElementById("adminOrderSearch").value;
    const params = new URLSearchParams({ page, limit: 30 });
    if (status !== "all") params.set("status", status);
    if (period) params.set("period", period);
    if (search) params.set("search", search);

    const res = await fetch(`/api/admin/orders?${params}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    const body = document.getElementById("adminOrdersBody");
    if (data.orders.length === 0) {
      body.innerHTML = `<tr><td colspan="7" class="text-center text-muted" style="padding:2rem;">No orders found</td></tr>`;
    } else {
      body.innerHTML = data.orders
        .map(
          (o) => `
        <tr>
          <td style="font-family:var(--font-mono);font-weight:700;">${o.order_code}</td>
          <td>${o.student_name} ${o.student_last || ""}</td>
          <td>${o.vendor_name}</td>
          <td style="font-weight:700;">GH₵${o.total_amount.toFixed(2)}</td>
          <td><span class="status-badge ${o.status}">${o.status}</span></td>
          <td><span class="badge ${o.payment_status === "paid" ? "badge-success" : "badge-warning"}">${o.payment_status}</span></td>
          <td style="font-size:0.82rem;">${new Date(o.created_at).toLocaleString("en-GH", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
        </tr>`,
        )
        .join("");
    }
    renderPagination("adminOrdersPagination", data.pagination, loadOrders);
  } catch (err) {
    console.error("[ORDERS]", err);
    showToast("error", "Error", "Failed to load orders.");
  }
}

document
  .getElementById("adminOrderStatus")
  .addEventListener("change", () => loadOrders(1));
document
  .getElementById("adminOrderPeriod")
  .addEventListener("change", () => loadOrders(1));
let orderSearchTimeout;
document.getElementById("adminOrderSearch").addEventListener("input", () => {
  clearTimeout(orderSearchTimeout);
  orderSearchTimeout = setTimeout(() => loadOrders(1), 400);
});

// ANALYTICS

async function loadAnalytics() {
  console.log("[ANALYTICS] Loading...");
  try {
    const period = document.getElementById("adminAnalyticsPeriod").value;
    AdminState.analyticsPeriod = period;
    const res = await fetch(`/api/admin/analytics?period=${period}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    const c = getColors();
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

    // Revenue chart
    const rc = document.getElementById("anRevenueChart");
    if (AdminState.charts.anRevenue) AdminState.charts.anRevenue.destroy();
    AdminState.charts.anRevenue = new Chart(rc, {
      type: "line",
      data: {
        labels: data.dailyRevenue.map((d) =>
          new Date(d.date).toLocaleDateString("en-GH", {
            month: "short",
            day: "numeric",
          }),
        ),
        datasets: [
          {
            label: "Revenue",
            data: data.dailyRevenue.map((d) => d.revenue),
            borderColor: "#e74c3c",
            backgroundColor: "rgba(231,76,60,0.1)",
            fill: true,
            tension: 0.4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: c.text } } },
        scales: {
          x: { ticks: { color: c.text }, grid: { color: c.grid } },
          y: {
            ticks: { color: c.text, callback: (v) => "GH₵" + v },
            grid: { color: c.grid },
          },
        },
      },
    });

    // Category chart
    const cc = document.getElementById("anCategoryChart");
    if (AdminState.charts.anCategory) AdminState.charts.anCategory.destroy();
    AdminState.charts.anCategory = new Chart(cc, {
      type: "doughnut",
      data: {
        labels: data.categoryRevenue.map((d) => d.category),
        datasets: [
          {
            data: data.categoryRevenue.map((d) => d.revenue),
            backgroundColor: chartColors.slice(0, data.categoryRevenue.length),
            borderWidth: 2,
            borderColor: c.bg,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { color: c.text } } },
      },
    });

    // Peak hours
    const pc = document.getElementById("anPeakChart");
    if (AdminState.charts.anPeak) AdminState.charts.anPeak.destroy();
    const hours = Array.from({ length: 24 }, (_, i) => i);
    const hourData = hours.map((h) => {
      const f = data.peakHours.find((p) => p.hour === h);
      return f ? f.orders : 0;
    });
    AdminState.charts.anPeak = new Chart(pc, {
      type: "bar",
      data: {
        labels: hours.map((h) => `${h.toString().padStart(2, "0")}:00`),
        datasets: [
          {
            label: "Orders",
            data: hourData,
            backgroundColor: "rgba(52,152,219,0.6)",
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
            ticks: { color: c.text, maxRotation: 45 },
            grid: { display: false },
          },
          y: { ticks: { color: c.text, stepSize: 1 }, grid: { color: c.grid } },
        },
      },
    });

    // Top vendors
    const tv = document.getElementById("anTopVendors");
    tv.innerHTML =
      data.vendorRevenue.length > 0
        ? data.vendorRevenue
            .map(
              (v, i) => `
      <div style="display:flex;justify-content:space-between;padding:0.5rem 0;border-bottom:1px solid var(--border-light);">
        <div style="display:flex;align-items:center;gap:0.5rem;">
          <span style="width:22px;height:22px;border-radius:50%;background:var(--primary-light);color:var(--primary);display:flex;align-items:center;justify-content:center;font-size:0.7rem;font-weight:700;">${i + 1}</span>
          <span style="font-weight:600;">${v.business_name}</span>
        </div>
        <div style="text-align:right;"><div style="font-weight:700;color:var(--primary);">GH₵${v.revenue.toFixed(2)}</div><div style="font-size:0.75rem;color:var(--text-secondary);">${v.orders} orders</div></div>
      </div>`,
            )
            .join("")
        : `<p class="text-muted text-center">No data</p>`;

    // Top items
    const ti = document.getElementById("anTopItems");
    ti.innerHTML =
      data.topItems.length > 0
        ? data.topItems
            .map(
              (item, i) => `
      <div style="display:flex;justify-content:space-between;padding:0.5rem 0;border-bottom:1px solid var(--border-light);">
        <span>${i + 1}. ${item.item_name}</span>
        <span class="text-muted">${item.sold} sold — GH₵${item.revenue.toFixed(2)}</span>
      </div>`,
            )
            .join("")
        : `<p class="text-muted text-center">No data</p>`;

    // Active students
    const as = document.getElementById("anActiveStudents");
    as.innerHTML =
      data.activeStudents.length > 0
        ? data.activeStudents
            .map(
              (s, i) => `
      <div style="display:flex;justify-content:space-between;padding:0.5rem 0;border-bottom:1px solid var(--border-light);">
        <span>${i + 1}. ${s.first_name} ${s.last_name || ""}</span>
        <span class="text-muted">${s.orders} orders — GH₵${s.spent.toFixed(2)}</span>
      </div>`,
            )
            .join("")
        : `<p class="text-muted text-center">No data</p>`;

    // Period filter
    const sel = document.getElementById("adminAnalyticsPeriod");
    const cl = sel.cloneNode(true);
    sel.parentNode.replaceChild(cl, sel);
    cl.value = AdminState.analyticsPeriod;
    cl.addEventListener("change", () => {
      AdminState.analyticsPeriod = cl.value;
      loadAnalytics();
    });
  } catch (err) {
    console.error("[ANALYTICS]", err);
    showToast("error", "Error", "Failed to load analytics.");
  }
}

async function exportData(type) {
  try {
    const res = await fetch(`/api/admin/export/${type}`);
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${type}_export_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("success", "Exported", `${type} data downloaded.`);
  } catch (err) {
    showToast("error", "Error", "Export failed.");
  }
}

// MENU & CATEGORIES

async function loadMenuSection() {
  try {
    // Categories
    const catRes = await fetch("/api/admin/categories");
    const catData = await catRes.json();
    const catList = document.getElementById("categoriesList");
    catList.innerHTML = catData.categories
      .map(
        (cat) => `
  <div style="display:flex;align-items:center;gap:0.5rem;padding:0.5rem 1rem;background:var(--bg-tertiary);border-radius:var(--radius-xl);border:1px solid var(--border-light);">
    <i class="${cat.icon}" style="color:var(--primary);"></i>
    <span style="font-weight:600;">${cat.name}</span>
    <span class="badge ${cat.is_active ? "badge-success" : "badge-danger"}" style="font-size:0.65rem;">${cat.is_active ? "Active" : "Inactive"}</span>
    <button 
      class="btn btn-ghost btn-sm" 
      style="color:var(--danger);margin-left:0.25rem;padding:0.2rem 0.4rem;" 
      onclick="deleteCategory(${cat.id}, '${cat.name.replace(/'/g, "\\'")}')" 
      title="Delete category">
      <i class="fas fa-trash-alt"></i>
    </button>
  </div>`,
      )
      .join("");

    // Add category
    document.getElementById("addCategoryBtn").onclick = () =>
      document.getElementById("addCategoryForm").classList.remove("hidden");
    document.getElementById("cancelCategoryBtn").onclick = () =>
      document.getElementById("addCategoryForm").classList.add("hidden");
    document.getElementById("saveCategoryBtn").onclick = async () => {
      const name = document.getElementById("newCatName").value.trim();
      const icon = document.getElementById("newCatIcon").value.trim();
      if (!name) {
        showToast("error", "Error", "Category name required.");
        return;
      }
      try {
        const res = await fetch("/api/admin/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, icon }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        showToast("success", "Added", data.message);
        document.getElementById("addCategoryForm").classList.add("hidden");
        document.getElementById("newCatName").value = "";
        loadMenuSection();
      } catch (err) {
        showToast("error", "Error", err.message);
      }
    };

    // Menu items
    const menuRes = await fetch("/api/admin/menu");
    const menuData = await menuRes.json();
    const menuBody = document.getElementById("adminMenuBody");
    if (menuData.items.length === 0) {
      menuBody.innerHTML = `<tr><td colspan="5" class="text-center text-muted" style="padding:2rem;">No items</td></tr>`;
    } else {
      menuBody.innerHTML = menuData.items
        .map(
          (item) => `
        <tr>
          <td style="font-weight:600;">${item.name}</td>
          <td>${item.vendor_name}</td>
          <td><span class="badge badge-secondary">${item.category_name}</span></td>
          <td><span class="badge ${item.is_available ? "badge-success" : "badge-danger"}">${item.is_available ? "Yes" : "No"}</span></td>
          <td>
  <div style="display:flex;gap:0.3rem;">
    <button class="btn btn-ghost btn-sm" onclick="flagMenuItem(${item.id},${item.is_available ? 0 : 1})" title="${item.is_available ? "Flag Unavailable" : "Restore"}">
      <i class="fas fa-${item.is_available ? "flag" : "undo"}"></i>
    </button>
    <button class="btn btn-ghost btn-sm text-danger" onclick="deleteMenuItem(${item.id},'${item.name.replace(/'/g, "\\'")}')" title="Delete">
      <i class="fas fa-trash-alt"></i>
    </button>
  </div>
</td>
        </tr>`,
        )
        .join("");
    }

    // Menu search
    const ms = document.getElementById("menuSearchInput");
    const msc = ms.cloneNode(true);
    ms.parentNode.replaceChild(msc, ms);
    let menuSearchTimer;
    msc.addEventListener("input", () => {
      clearTimeout(menuSearchTimer);
      menuSearchTimer = setTimeout(async () => {
        const s = msc.value.trim();
        const r = await fetch(
          `/api/admin/menu?search=${encodeURIComponent(s)}`,
        );
        const d = await r.json();
        const mb = document.getElementById("adminMenuBody");
        if (d.items.length === 0) {
          mb.innerHTML = `<tr><td colspan="5" class="text-center text-muted">No items match</td></tr>`;
        } else {
          mb.innerHTML = d.items
            .map(
              (item) => `
            <tr>
              <td style="font-weight:600;">${item.name}</td>
              <td>${item.vendor_name}</td>
              <td><span class="badge badge-secondary">${item.category_name}</span></td>
              <td><span class="badge ${item.is_available ? "badge-success" : "badge-danger"}">${item.is_available ? "Yes" : "No"}</span></td>
              <td>
  <div style="display:flex;gap:0.3rem;">
    <button class="btn btn-ghost btn-sm" onclick="flagMenuItem(${item.id},${item.is_available ? 0 : 1})" title="${item.is_available ? "Flag Unavailable" : "Restore"}">
      <i class="fas fa-${item.is_available ? "flag" : "undo"}"></i>
    </button>
    <button class="btn btn-ghost btn-sm text-danger" onclick="deleteMenuItem(${item.id},'${item.name.replace(/'/g, "\\'")}')" title="Delete">
      <i class="fas fa-trash-alt"></i>
    </button>
  </div>
</td>`,
            )
            .join("");
        }
      }, 400);
    });
  } catch (err) {
    console.error("[MENU]", err);
    showToast("error", "Error", "Failed to load menu data.");
  }
}
async function deleteCategory(categoryId, categoryName) {
  if (
    !confirm(
      `Delete category "${categoryName}"?\n\nThis cannot be done if any menu items are using this category.`,
    )
  )
    return;

  try {
    const res = await fetch(`/api/admin/categories/${categoryId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast("success", "Deleted", data.message);
    loadMenuSection();
  } catch (err) {
    showToast("error", "Error", err.message || "Could not delete category.");
  }
}
async function flagMenuItem(itemId, newAvailable) {
  try {
    const res = await fetch(`/api/admin/menu/${itemId}/flag`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_available: newAvailable }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast("success", "Updated", data.message);
    loadMenuSection();
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}
async function deleteMenuItem(itemId, itemName) {
  if (
    !confirm(
      `Delete "${itemName}"? This cannot be undone.\n\nNote: Items with existing orders will be hidden from the menu instead of permanently deleted.`,
    )
  )
    return;
  try {
    const res = await fetch(`/api/admin/menu/${itemId}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast("success", "Deleted", data.message);
    loadMenuSection();
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}

// SUPPORT

async function loadSupport() {
  initSupportTabs();
  loadDisputes();
}

function initSupportTabs() {
  document.querySelectorAll("#supportTabs .tab").forEach((tab) => {
    const clone = tab.cloneNode(true);
    tab.parentNode.replaceChild(clone, tab);
    clone.addEventListener("click", () => {
      document
        .querySelectorAll("#supportTabs .tab")
        .forEach((t) => t.classList.remove("active"));
      clone.classList.add("active");
      const tabName = clone.getAttribute("data-tab");
      document
        .querySelectorAll(".support-tab-content")
        .forEach((c) => c.classList.add("hidden"));
      document
        .getElementById(
          `tab${tabName.charAt(0).toUpperCase() + tabName.slice(1)}`,
        )
        .classList.remove("hidden");
      AdminState.supportTab = tabName;
      if (tabName === "disputes") loadDisputes();
      else if (tabName === "reports") loadReports();
      else if (tabName === "tickets") loadTickets();
    });
  });
}

async function loadDisputes() {
  try {
    const res = await fetch("/api/admin/disputes");
    const data = await res.json();
    const body = document.getElementById("disputesBody");
    if (!data.disputes || data.disputes.length === 0) {
      body.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding:2rem;">No disputes</td></tr>`;
      return;
    }
    body.innerHTML = data.disputes
      .map(
        (d) => `
      <tr>
        <td style="font-family:var(--font-mono);">${d.order_code}</td>
        <td><span class="badge badge-warning">${d.type}</span></td>
        <td>${d.reporter_name} (${d.reporter_email})</td>
        <td><span class="status-badge ${d.status}">${d.status}</span></td>
        <td style="font-size:0.82rem;">${new Date(d.created_at).toLocaleDateString("en-GH")}</td>
        <td>
          ${d.status === "open" ? `<button class="btn btn-info btn-sm" onclick="resolveDispute(${d.id})">Resolve</button>` : ""}
        </td>
      </tr>`,
      )
      .join("");
  } catch (err) {
    console.error("[DISPUTES]", err);
  }
}

async function resolveDispute(id) {
  const resolution = prompt("Enter resolution:");
  if (resolution === null) return;
  try {
    const res = await fetch(`/api/admin/disputes/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "resolved", resolution }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast("success", "Resolved", "Dispute resolved.");
    loadDisputes();
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}

async function loadReports() {
  try {
    const res = await fetch("/api/admin/reports");
    const data = await res.json();
    const body = document.getElementById("reportsBody");
    if (!data.reports || data.reports.length === 0) {
      body.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding:2rem;">No reports</td></tr>`;
      return;
    }
    body.innerHTML = data.reports
      .map(
        (r) => `
      <tr>
        <td>${r.vendor_name || "N/A"}</td>
        <td><span class="badge badge-warning">${r.type}</span></td>
        <td>${r.reporter_name}</td>
        <td><span class="status-badge ${r.status}">${r.status}</span></td>
        <td style="font-size:0.82rem;">${new Date(r.created_at).toLocaleDateString("en-GH")}</td>
        <td>${r.status === "pending" ? `<button class="btn btn-info btn-sm" onclick="resolveReport(${r.id})">Review</button>` : ""}</td>
      </tr>`,
      )
      .join("");
  } catch (err) {
    console.error("[REPORTS]", err);
  }
}

async function resolveReport(id) {
  const notes = prompt("Admin notes:");
  if (notes === null) return;
  try {
    await fetch(`/api/admin/reports/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "resolved", admin_notes: notes }),
    });
    showToast("success", "Updated", "Report resolved.");
    loadReports();
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}

async function loadTickets() {
  try {
    const res = await fetch("/api/admin/support-tickets");
    const data = await res.json();
    const body = document.getElementById("ticketsBody");
    if (!data.tickets || data.tickets.length === 0) {
      body.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding:2rem;">No tickets</td></tr>`;
      return;
    }
    const priorityColors = {
      urgent: "badge-danger",
      high: "badge-warning",
      normal: "badge-info",
      low: "badge-secondary",
    };
    body.innerHTML = data.tickets
      .map(
        (t) => `
      <tr>
        <td style="font-weight:600;">${t.subject}</td>
        <td>${t.first_name} ${t.last_name || ""} <span class="text-muted">(${t.role})</span></td>
        <td><span class="badge ${priorityColors[t.priority] || "badge-secondary"}">${t.priority}</span></td>
        <td><span class="status-badge ${t.status === "open" ? "pending" : t.status === "in_progress" ? "preparing" : "completed"}">${t.status}</span></td>
        <td style="font-size:0.82rem;">${new Date(t.created_at).toLocaleDateString("en-GH")}</td>
        <td>${t.status !== "closed" && t.status !== "resolved" ? `<button class="btn btn-info btn-sm" onclick="respondTicket(${t.id},'${t.subject.replace(/'/g, "\\'")}')">Respond</button>` : ""}</td>
      </tr>`,
      )
      .join("");
  } catch (err) {
    console.error("[TICKETS]", err);
  }
}

async function respondTicket(id, subject) {
  const response = prompt(`Respond to "${subject}":`);
  if (response === null) return;
  try {
    await fetch(`/api/admin/support-tickets/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "resolved", admin_response: response }),
    });
    showToast("success", "Responded", "Ticket updated.");
    loadTickets();
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}

// SETTINGS

async function loadSettings() {
  try {
    const res = await fetch("/api/admin/settings");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    const s = data.settings;

    // Platform info
    document.getElementById("setPlatformName").value = s.platform_name || "";
    document.getElementById("setTagline").value = s.tagline || "";
    document.getElementById("setContactEmail").value = s.contact_email || "";
    document.getElementById("setContactPhone").value = s.contact_phone || "";
    document.getElementById("setAddress").value = s.physical_address || "";
    document.getElementById("setPrimaryColor").value =
      s.primary_color || "#e74c3c";
    document.getElementById("setSecondaryColor").value =
      s.secondary_color || "#2c3e50";
    document.getElementById("setFooterText").value = s.footer_text || "";

    // Maintenance
    document.getElementById("maintenanceToggle").checked =
      s.maintenance_mode === "true";
    document.getElementById("maintenanceMessage").value =
      s.maintenance_message || "";

    // Operating hours
    renderOperatingHours(data.operatingHours);

    // Holidays
    renderHolidays(data.holidays);

    // Init forms
    initSettingsForms();
  } catch (err) {
    console.error("[SETTINGS]", err);
    showToast("error", "Error", "Failed to load settings.");
  }
}

function renderOperatingHours(hours) {
  const days = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  const container = document.getElementById("operatingHoursContainer");
  container.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:0.5rem;" id="hoursForm">
      ${hours
        .map(
          (h) => `
        <div style="display:flex;align-items:center;gap:0.75rem;padding:0.5rem 0;border-bottom:1px solid var(--border-light);" data-day="${h.day_of_week}">
          <label class="form-check" style="min-width:120px;">
            <input type="checkbox" class="hours-open" ${h.is_open ? "checked" : ""} />
            <span class="form-check-label" style="font-weight:600;">${days[h.day_of_week]}</span>
          </label>
          <input type="time" class="form-input hours-start" value="${h.open_time}" style="width:130px;" />
          <span>to</span>
          <input type="time" class="form-input hours-end" value="${h.close_time}" style="width:130px;" />
        </div>`,
        )
        .join("")}
    </div>
    <button class="btn btn-primary mt-2" id="saveHoursBtn"><i class="fas fa-save"></i> Save Hours</button>`;

  document
    .getElementById("saveHoursBtn")
    .addEventListener("click", async () => {
      const rows = document.querySelectorAll("#hoursForm [data-day]");
      const hoursData = Array.from(rows).map((row) => ({
        day_of_week: parseInt(row.getAttribute("data-day")),
        is_open: row.querySelector(".hours-open").checked,
        open_time: row.querySelector(".hours-start").value,
        close_time: row.querySelector(".hours-end").value,
      }));
      try {
        const res = await fetch("/api/admin/settings/operating-hours", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ hours: hoursData }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        showToast("success", "Saved", "Operating hours updated.");
      } catch (err) {
        showToast("error", "Error", err.message);
      }
    });
}

function renderHolidays(holidays) {
  const list = document.getElementById("holidaysList");
  if (!holidays || holidays.length === 0) {
    list.innerHTML = `<p class="text-muted">No holidays set</p>`;
    return;
  }
  list.innerHTML = holidays
    .map(
      (h) => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0.5rem 0;border-bottom:1px solid var(--border-light);">
      <div>
        <span style="font-weight:600;">${h.name}</span>
        <span class="text-muted text-sm" style="margin-left:0.5rem;">${h.date}</span>
        ${h.is_closed ? `<span class="badge badge-danger" style="margin-left:0.5rem;">Closed</span>` : ""}
      </div>
      <button class="btn btn-ghost btn-sm text-danger" onclick="deleteHoliday(${h.id})"><i class="fas fa-trash"></i></button>
    </div>`,
    )
    .join("");
}

function initSettingsForms() {
  // Platform settings form
  const form = document.getElementById("platformSettingsForm");
  const clone = form.cloneNode(true);
  form.parentNode.replaceChild(clone, form);
  clone.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const settings = {
        platform_name: document.getElementById("setPlatformName").value,
        tagline: document.getElementById("setTagline").value,
        contact_email: document.getElementById("setContactEmail").value,
        contact_phone: document.getElementById("setContactPhone").value,
        physical_address: document.getElementById("setAddress").value,
        primary_color: document.getElementById("setPrimaryColor").value,
        secondary_color: document.getElementById("setSecondaryColor").value,
        footer_text: document.getElementById("setFooterText").value,
      };
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast("success", "Saved", "Platform settings updated.");
    } catch (err) {
      showToast("error", "Error", err.message);
    }
  });

  // Maintenance
  const mb = document.getElementById("saveMaintenanceBtn");
  const mbc = mb.cloneNode(true);
  mb.parentNode.replaceChild(mbc, mb);
  mbc.addEventListener("click", async () => {
    try {
      const res = await fetch("/api/admin/settings/maintenance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: document.getElementById("maintenanceToggle").checked,
          message: document.getElementById("maintenanceMessage").value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast("success", "Saved", data.message);
    } catch (err) {
      showToast("error", "Error", err.message);
    }
  });

  // Add holiday
  const hb = document.getElementById("addHolidayBtn");
  const hbc = hb.cloneNode(true);
  hb.parentNode.replaceChild(hbc, hb);
  hbc.addEventListener("click", async () => {
    const date = document.getElementById("holidayDate").value;
    const name = document.getElementById("holidayName").value.trim();
    if (!date || !name) {
      showToast("error", "Error", "Date and name required.");
      return;
    }
    try {
      const res = await fetch("/api/admin/settings/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast("success", "Added", data.message);
      document.getElementById("holidayDate").value = "";
      document.getElementById("holidayName").value = "";
      loadSettings();
    } catch (err) {
      showToast("error", "Error", err.message);
    }
  });

  // Admin password
  const pf = document.getElementById("adminPasswordForm");
  const pfc = pf.cloneNode(true);
  pf.parentNode.replaceChild(pfc, pf);
  pfc.addEventListener("submit", async (e) => {
    e.preventDefault();
    const np = document.getElementById("adminNewPass").value;
    const cp = document.getElementById("adminConfirmPass").value;
    if (np !== cp) {
      showToast("error", "Error", "Passwords don't match.");
      return;
    }
    try {
      const res = await fetch("/api/admin/settings/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: document.getElementById("adminCurrentPass").value,
          new_password: np,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast("success", "Success", "Password changed.");
      pfc.reset();
    } catch (err) {
      showToast("error", "Error", err.message);
    }
  });
}

async function deleteHoliday(id) {
  if (!confirm("Delete this holiday?")) return;
  try {
    const res = await fetch(`/api/admin/settings/holidays/${id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    showToast("success", "Deleted", data.message);
    loadSettings();
  } catch (err) {
    showToast("error", "Error", err.message);
  }
}

// AUDIT LOG

async function loadAuditLog(page = 1) {
  AdminState.auditPage = page;
  try {
    const res = await fetch(`/api/admin/audit-logs?page=${page}&limit=30`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    const body = document.getElementById("auditLogBody");
    if (!data.logs || data.logs.length === 0) {
      body.innerHTML = `<tr><td colspan="5" class="text-center text-muted" style="padding:2rem;">No audit logs</td></tr>`;
      return;
    }

    body.innerHTML = data.logs
      .map(
        (log) => `
      <tr>
        <td style="font-weight:600;">${log.action}</td>
        <td>${log.user_email || "System"} <span class="text-muted text-sm">(${log.role || "N/A"})</span></td>
        <td class="text-sm">
          ${log.entity_type ? `<span class="badge badge-secondary">${log.entity_type}</span>` : ""}
          ${log.old_value ? `<span class="text-danger">${log.old_value}</span> →` : ""}
          ${log.new_value ? `<span class="text-success">${log.new_value}</span>` : ""}
        </td>
        <td class="text-sm text-muted">${log.ip_address || "N/A"}</td>
        <td class="text-sm">${new Date(log.created_at).toLocaleString("en-GH")}</td>
      </tr>`,
      )
      .join("");

    renderPagination("auditPagination", data.pagination, loadAuditLog);
  } catch (err) {
    console.error("[AUDIT]", err);
    showToast("error", "Error", "Failed to load audit log.");
  }
}

// UTILITIES

function openModal(id) {
  document.getElementById(id).classList.add("show");
  document.body.style.overflow = "hidden";
}
function closeModal(id) {
  document.getElementById(id).classList.remove("show");
  document.body.style.overflow = "";
}

function renderPagination(containerId, pagination, loadFn) {
  const container = document.getElementById(containerId);
  if (!pagination || pagination.pages <= 1) {
    container.innerHTML = "";
    return;
  }
  let html = "";
  const { page, pages } = pagination;
  if (page > 1)
    html += `<button class="btn btn-ghost btn-sm" onclick="${loadFn.name}(${page - 1})"><i class="fas fa-chevron-left"></i></button>`;
  const start = Math.max(1, page - 2);
  const end = Math.min(pages, page + 2);
  for (let i = start; i <= end; i++) {
    html += `<button class="btn ${i === page ? "btn-primary" : "btn-ghost"} btn-sm" onclick="${loadFn.name}(${i})">${i}</button>`;
  }
  if (page < pages)
    html += `<button class="btn btn-ghost btn-sm" onclick="${loadFn.name}(${page + 1})"><i class="fas fa-chevron-right"></i></button>`;
  html += `<span class="text-sm text-muted" style="margin-left:0.5rem;">Page ${page} of ${pages}</span>`;
  container.innerHTML = html;
}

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
    <div class="toast-content"><div class="toast-title">${title}</div><div class="toast-message">${message}</div></div>
    <button class="toast-close" onclick="this.parentElement.remove()"><i class="fas fa-times"></i></button>
    <div class="toast-progress"></div>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(100px)";
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

console.log("[ADMIN-JS] ✓ Admin dashboard loaded");
