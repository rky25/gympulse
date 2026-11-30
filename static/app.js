const state = {
  regMonths: 0,
  payMonths: 1,
  selectedPayMember: null,
  activeProfileMember: null,
  expiringTab: "in_two_days",
  gymName: "IronPulse Fitness",
  currentView: "home",
  viewHistory: [],
  detailsFilter: "all",
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function showToast(msg) {
  const toast = $("#toast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2600);
}

function initials(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

function statusLabel(status, daysLeft) {
  if (status === "active") return `${daysLeft}d left`;
  if (status === "expiring_soon") return daysLeft === 0 ? "Expires Today" : `In ${daysLeft}d`;
  if (status === "expired") return `Expired ${Math.abs(daysLeft)}d ago`;
  return "No Plan";
}

function switchView(name, pushHistory = true) {
  if (pushHistory && state.currentView && state.currentView !== name) {
    state.viewHistory.push(state.currentView);
  }
  state.currentView = name;

  $$(".view").forEach((v) => v.classList.remove("active"));
  $(`#view-${name}`).classList.add("active");

  $$(".nav-item, .side-link").forEach((n) => {
    n.classList.toggle("active", n.dataset.nav === name);
  });

  const titles = {
    home: "Operations Overview",
    register: "Register New Member",
    payment: "Record Membership Payment",
    details: "Member Directory & Details",
    expiring: "Expiring Plans & Morning Automation",
  };
  if ($("#desktopPageTitle")) {
    $("#desktopPageTitle").textContent = titles[name] || "GymPulse";
  }

  if (name === "home") loadDashboard();
  if (name === "details") loadDetailsList($("#detailsSearchInput").value);
  if (name === "expiring") loadExpiringView();
  if (name === "payment" && !state.selectedPayMember) loadPaySearch("");
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (res.status === 401 && !url.startsWith("/api/auth/")) {
    showLoginGate();
    throw new Error("Session expired. Please sign in.");
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Something went wrong");
  return data;
}

function showLoginGate() {
  $("#authGate").hidden = false;
  $("#appRoot").hidden = true;
}

function showAppShell() {
  $("#authGate").hidden = true;
  $("#appRoot").hidden = false;
}

async function loadDashboard() {
  const [data, expData] = await Promise.all([api("/api/dashboard"), api("/api/expiring")]);
  state.gymName = data.gym_name;
  $("#gymNameTitle").textContent = data.gym_name;
  if ($("#sidebarGymName")) $("#sidebarGymName").textContent = data.gym_name;
  if ($("#heroGymName")) $("#heroGymName").textContent = data.gym_name;
  $("#reportTimeBadge").textContent = data.daily_report_time;
  if ($("#sidebarReportTime")) $("#sidebarReportTime").textContent = data.daily_report_time;
  $("#statActive").textContent = data.active_count;
  $("#statTotal").textContent = `${data.total_members} total registered`;
  $("#statExpiring").textContent = data.expiring_soon_count;
  $("#statExpired").textContent = data.expired_count;
  $("#statMonthRev").textContent = `₹${Math.round(data.month_revenue)}`;
  $("#statTodayRev").textContent = `Today: ₹${Math.round(data.today_revenue)}`;
  $("#expiringDot").hidden = data.expiring_soon_count === 0;

  const previewList = [...(expData.in_two_days || []), ...(expData.today || []), ...(expData.expired || [])].slice(0, 5);
  const previewBox = $("#homeExpiringPreview");
  if (previewBox) {
    previewBox.innerHTML = previewList.length
      ? previewList
          .map(
            (m) => `
          <div class="member-row" data-home-exp="${m.id}">
            <div class="member-left">
              <div class="avatar">${initials(m.name)}</div>
              <div>
                <h4>${m.name}</h4>
                <p>${m.phone} • Exp: ${m.expiry_date}</p>
              </div>
            </div>
            <span class="status-badge status-${m.status}">${statusLabel(m.status, m.days_left)}</span>
          </div>`
          )
          .join("")
      : `<div class="empty-state">All members are up to date</div>`;
  }

  const days = data.revenue_7d || [];
  const weekSum = days.reduce((acc, d) => acc + Number(d.amount || 0), 0);
  $("#chartWeekTotal").textContent = `₹${Math.round(weekSum)}`;
  const maxAmt = Math.max(...days.map((d) => Number(d.amount || 0)), 1);
  $("#revenueChart").innerHTML = days
    .map((d) => {
      const amt = Number(d.amount || 0);
      const pct = amt > 0 ? Math.max(12, Math.round((amt / maxAmt) * 100)) : 8;
      return `
        <div class="bar-col" title="${d.date}: ₹${Math.round(amt)}">
          <div class="bar-fill ${amt === 0 ? "is-zero" : ""}" style="height:${pct}%"></div>
          <span class="bar-label">${d.label}</span>
        </div>`;
    })
    .join("");
}

/* ---------- REGISTER MEMBER ---------- */
$("#regMonthPills").addEventListener("click", (e) => {
  const btn = e.target.closest(".pill");
  if (!btn) return;
  $$("#regMonthPills .pill").forEach((p) => p.classList.remove("active"));
  btn.classList.add("active");
  state.regMonths = Number(btn.dataset.months);
  $("#regPayFields").hidden = state.regMonths === 0;
});

$("#registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const member = await api("/api/members", {
      method: "POST",
      body: JSON.stringify({
        name: $("#regName").value,
        phone: $("#regPhone").value,
        email: $("#regEmail").value,
        months_paid: state.regMonths,
        amount: state.regMonths > 0 ? Number($("#regAmount").value || 0) : 0,
        payment_method: $("#regMethod").value,
      }),
    });
    showToast(`${member.name} registered!`);
    e.target.reset();
    state.regMonths = 0;
    $$("#regMonthPills .pill").forEach((p, idx) => p.classList.toggle("active", idx === 0));
    $("#regPayFields").hidden = true;
    switchView("home");
  } catch (err) {
    showToast(err.message);
  }
});

/* ---------- RECORD PAYMENT ---------- */
async function loadPaySearch(q) {
  const list = await api(`/api/members/search?q=${encodeURIComponent(q)}`);
  const box = $("#paySearchResults");
  if (!list.length) {
    box.innerHTML = `<div class="empty-state">No matching members</div>`;
    return;
  }
  box.innerHTML = list
    .slice(0, 6)
    .map(
      (m) => `
      <div class="member-row" data-pay-id="${m.id}">
        <div class="member-left">
          <div class="avatar">${initials(m.name)}</div>
          <div>
            <h4>${m.name}</h4>
            <p>${m.phone} • Exp: ${m.expiry_date || "None"}</p>
          </div>
        </div>
        <span class="status-badge status-${m.status}">${statusLabel(m.status, m.days_left)}</span>
      </div>`
    )
    .join("");
}

function selectMemberForPayment(member) {
  state.selectedPayMember = member;
  $("#paySearchResults").innerHTML = "";
  $("#paySearchInput").value = "";
  $("#selectedPayMemberBox").hidden = false;
  $("#paymentForm").hidden = false;
  $("#payMemberName").textContent = member.name;
  $("#payMemberMeta").textContent = `${member.phone} • Current Expiry: ${member.expiry_date || "None"}`;
  updateExpiryPreview();
}

function updateExpiryPreview() {
  if (!state.selectedPayMember) return;
  const baseStr = state.selectedPayMember.expiry_date;
  const today = new Date();
  let base = today;
  if (baseStr) {
    const exp = new Date(baseStr + "T00:00:00");
    if (exp >= today) base = exp;
  }
  const next = new Date(base);
  next.setMonth(next.getMonth() + state.payMonths);
  $("#expiryPreview").textContent = `New Expiry Date: ${next.toISOString().slice(0, 10)} (+${state.payMonths} mo)`;
}

$("#paySearchInput").addEventListener("input", (e) => loadPaySearch(e.target.value));

$("#paySearchResults").addEventListener("click", async (e) => {
  const row = e.target.closest("[data-pay-id]");
  if (!row) return;
  const member = await api(`/api/members/${row.dataset.payId}`);
  selectMemberForPayment(member);
});

$("#clearPayMember").addEventListener("click", () => {
  state.selectedPayMember = null;
  $("#selectedPayMemberBox").hidden = true;
  $("#paymentForm").hidden = true;
  loadPaySearch("");
});

$("#payMonthPills").addEventListener("click", (e) => {
  const btn = e.target.closest(".pill");
  if (!btn) return;
  $$("#payMonthPills .pill").forEach((p) => p.classList.remove("active"));
  btn.classList.add("active");
  state.payMonths = Number(btn.dataset.months);
  const defaultPrices = { 1: 1500, 3: 4000, 6: 7500, 12: 14000 };
  $("#payAmount").value = defaultPrices[state.payMonths] || 1500;
  updateExpiryPreview();
});

$("#paymentForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.selectedPayMember) return;
  try {
    const updated = await api("/api/payments", {
      method: "POST",
      body: JSON.stringify({
        member_id: state.selectedPayMember.id,
        months_paid: state.payMonths,
        amount: Number($("#payAmount").value || 0),
        payment_method: $("#payMethod").value,
      }),
    });
    showToast(`Renewed ${updated.name} until ${updated.expiry_date}`);
    state.selectedPayMember = null;
    $("#selectedPayMemberBox").hidden = true;
    $("#paymentForm").hidden = true;
    switchView("home");
  } catch (err) {
    showToast(err.message);
  }
});

/* ---------- MEMBER DETAILS (SEARCH BY NAME OR MOBILE) ---------- */
async function loadDetailsList(q = "", keepProfileOpen = false) {
  if (!keepProfileOpen) {
    $("#memberProfileCard").hidden = true;
  }
  const rawList = await api(`/api/members/search?q=${encodeURIComponent(q)}`);
  const list =
    state.detailsFilter === "all"
      ? rawList
      : rawList.filter((m) => m.status === state.detailsFilter);

  const box = $("#detailsList");
  box.hidden = false;
  if (!list.length) {
    box.innerHTML = `<div class="empty-state">No matching members</div>`;
    return;
  }
  const selectedId = state.activeProfileMember ? String(state.activeProfileMember.id) : null;
  box.innerHTML = list
    .map(
      (m) => `
      <div class="member-row ${String(m.id) === selectedId ? "is-selected" : ""}" data-detail-id="${m.id}">
        <div class="member-left">
          <div class="avatar">${initials(m.name)}</div>
          <div>
            <h4>${m.name}</h4>
            <p>${m.phone} • Exp: ${m.expiry_date || "None"}</p>
          </div>
        </div>
        <span class="status-badge status-${m.status}">${statusLabel(m.status, m.days_left)}</span>
      </div>`
    )
    .join("");
}

async function openMemberProfile(memberId) {
  const m = await api(`/api/members/${memberId}`);
  state.activeProfileMember = m;
  const isDesktop = window.innerWidth >= 900;
  if (!isDesktop) {
    $("#detailsList").hidden = true;
  } else {
    $$("#detailsList .member-row").forEach((r) => {
      r.classList.toggle("is-selected", r.dataset.detailId === String(m.id));
    });
  }
  $("#memberProfileCard").hidden = false;
  $("#profAvatar").textContent = initials(m.name);
  $("#profName").textContent = m.name;
  $("#profPhone").textContent = m.phone;
  const badge = $("#profStatus");
  badge.className = `status-badge status-${m.status}`;
  badge.textContent = statusLabel(m.status, m.days_left);

  $("#profJoin").textContent = m.join_date;
  $("#profExpiry").textContent = m.expiry_date || "None";
  $("#profDaysLeft").textContent = m.days_left !== null ? `${m.days_left} days` : "-";

  const bar = $("#profProgressBar");
  const pct = m.days_left === null ? 0 : Math.max(6, Math.min(100, Math.round((m.days_left / 30) * 100)));
  bar.style.width = m.status === "expired" ? "100%" : `${pct}%`;
  bar.style.background =
    m.status === "expired" ? "var(--red)" : m.status === "expiring_soon" ? "var(--amber)" : "var(--emerald)";

  const digits = m.phone.replace(/\D/g, "");
  const waNum = digits.length === 10 ? `91${digits}` : digits;
  const waText = encodeURIComponent(
    `Hi ${m.name}, your membership at ${state.gymName} expires on ${m.expiry_date || "soon"}. Please renew to stay active!`
  );
  $("#profWhatsAppBtn").href = `https://wa.me/${waNum}?text=${waText}`;

  $("#profRenewBtn").onclick = () => {
    switchView("payment");
    selectMemberForPayment(m);
  };

  $("#profEditBtn").onclick = () => {
    $("#editName").value = m.name;
    $("#editPhone").value = m.phone;
    $("#editEmail").value = m.email || "";
    $("#editSheetBackdrop").hidden = false;
  };

  const historyBox = $("#profPayments");
  if (!m.payments.length) {
    historyBox.innerHTML = `<div class="empty-state">No payments recorded yet</div>`;
  } else {
    historyBox.innerHTML = m.payments
      .map(
        (p) => `
        <div class="history-item">
          <span>${p.paid_at} • ${p.months_paid} mo (${p.payment_method})</span>
          <div>
            <strong>₹${p.amount}</strong>
            <button type="button" class="del-pay-btn" data-del-pay="${p.id}">Undo</button>
          </div>
        </div>`
      )
      .join("");
  }
}

$("#profPayments").addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-del-pay]");
  if (!btn || !state.activeProfileMember) return;
  if (!btn.classList.contains("is-confirming")) {
    btn.classList.add("is-confirming");
    btn.textContent = "Confirm?";
    setTimeout(() => {
      btn.classList.remove("is-confirming");
      btn.textContent = "Undo";
    }, 3000);
    return;
  }
  try {
    await api(`/api/payments/${btn.dataset.delPay}`, { method: "DELETE" });
    showToast("Payment removed & expiry recalculated");
    openMemberProfile(state.activeProfileMember.id);
    loadDetailsList($("#detailsSearchInput").value, true);
  } catch (err) {
    showToast(err.message);
  }
});

$("#detailsFilterChips").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  $$("#detailsFilterChips .chip").forEach((c) => c.classList.remove("active"));
  chip.classList.add("active");
  state.detailsFilter = chip.dataset.filter;
  loadDetailsList($("#detailsSearchInput").value, window.innerWidth >= 900 && !$("#memberProfileCard").hidden);
});

$("#closeEditSheet").addEventListener("click", () => {
  $("#editSheetBackdrop").hidden = true;
});

$("#editSheetBackdrop").addEventListener("click", (e) => {
  if (e.target.id === "editSheetBackdrop") $("#editSheetBackdrop").hidden = true;
});

$("#editMemberForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.activeProfileMember) return;
  try {
    await api(`/api/members/${state.activeProfileMember.id}`, {
      method: "PUT",
      body: JSON.stringify({
        name: $("#editName").value,
        phone: $("#editPhone").value,
        email: $("#editEmail").value,
      }),
    });
    $("#editSheetBackdrop").hidden = true;
    showToast("Member details updated");
    openMemberProfile(state.activeProfileMember.id);
  } catch (err) {
    showToast(err.message);
  }
});

$("#detailsSearchInput").addEventListener("input", (e) => loadDetailsList(e.target.value));
$("#detailsList").addEventListener("click", (e) => {
  const row = e.target.closest("[data-detail-id]");
  if (row) openMemberProfile(row.dataset.detailId);
});

/* ---------- EXPIRING & AUTOMATION ---------- */
async function loadExpiringView() {
  const listBox = $("#expiringList");
  if (state.expiringTab === "logs") {
    const logs = await api("/api/automation/logs");
    if (!logs.length) {
      listBox.innerHTML = `<div class="empty-state">No automation logs yet. Tap "Run Now" above to test!</div>`;
      return;
    }
    listBox.innerHTML = logs
      .map(
        (l) => `
        <div class="report-box">
          <strong>[${l.kind === "owner_report" ? "Owner Report" : "2-Day Alert"}] via ${l.channel.toUpperCase()}</strong>
          <div style="color:var(--muted);margin:2px 0 6px;">To: ${l.recipient} • ${l.created_at}</div>
          <div>${l.message}</div>
        </div>`
      )
      .join("");
    return;
  }

  const data = await api("/api/expiring");
  const items = data[state.expiringTab] || [];
  if (!items.length) {
    listBox.innerHTML = `<div class="empty-state">No members in this category</div>`;
    return;
  }
  listBox.innerHTML = items
    .map((m) => {
      const digits = m.phone.replace(/\D/g, "");
      const waNum = digits.length === 10 ? `91${digits}` : digits;
      const waText = encodeURIComponent(
        `Hi ${m.name}, your membership at ${state.gymName} expires on ${m.expiry_date}. Please renew today!`
      );
      return `
      <div class="member-row" data-exp-id="${m.id}">
        <div class="member-left">
          <div class="avatar">${initials(m.name)}</div>
          <div>
            <h4>${m.name}</h4>
            <p>${m.phone} • ${statusLabel(m.status, m.days_left)}</p>
          </div>
        </div>
        <div class="row-actions">
          <a class="quick-icon-btn quick-call" href="tel:${m.phone}" title="Call" onclick="event.stopPropagation()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
          </a>
          <a class="quick-icon-btn quick-wa" href="https://wa.me/${waNum}?text=${waText}" target="_blank" rel="noopener" title="WhatsApp" onclick="event.stopPropagation()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
          </a>
        </div>
      </div>`;
    })
    .join("");
}

$$(".tab").forEach((t) => {
  t.addEventListener("click", () => {
    $$(".tab").forEach((x) => x.classList.remove("active"));
    t.classList.add("active");
    state.expiringTab = t.dataset.tab;
    loadExpiringView();
  });
});

$("#expiringList").addEventListener("click", (e) => {
  const row = e.target.closest("[data-exp-id]");
  if (!row) return;
  switchView("details");
  openMemberProfile(row.dataset.expId);
});

async function runMorningNow() {
  const res = await api("/api/automation/run-morning", { method: "POST" });
  const box = $("#morningReportBox");
  box.hidden = false;
  box.textContent = `Sent ${res.reminders_sent} member reminder(s) | Owner report via ${res.report_channel.toUpperCase()}\n\n${res.report_text}`;
  showToast(`Morning automation ran (${res.reminders_sent} alerts)`);
  if (state.expiringTab === "logs") loadExpiringView();
}

$("#btnRunMorning").addEventListener("click", runMorningNow);
if ($("#btnDesktopRunMorning")) {
  $("#btnDesktopRunMorning").addEventListener("click", async () => {
    switchView("expiring");
    await runMorningNow();
  });
}
$("#btnQuickAutomation").addEventListener("click", () => switchView("expiring"));

if ($("#homeExpiringPreview")) {
  $("#homeExpiringPreview").addEventListener("click", (e) => {
    const row = e.target.closest("[data-home-exp]");
    if (!row) return;
    switchView("details");
    openMemberProfile(row.dataset.homeExp);
  });
}

$("#btnBackToSearch").addEventListener("click", () => {
  $("#memberProfileCard").hidden = true;
  $("#detailsList").hidden = false;
  loadDetailsList($("#detailsSearchInput").value);
});

/* ---------- NAVIGATION ---------- */
document.addEventListener("click", (e) => {
  const backBtn = e.target.closest(".back-btn[data-nav]");
  if (backBtn) {
    const prev = state.viewHistory.pop() || backBtn.dataset.nav || "home";
    switchView(prev, false);
    return;
  }
  const navBtn = e.target.closest("[data-nav]");
  if (navBtn) switchView(navBtn.dataset.nav, true);
});

const sidebar = $("#desktopSidebar");
const collapseBtn = $("#btnToggleSidebar");
if (sidebar && collapseBtn) {
  if (localStorage.getItem("gympulse_sidebar_collapsed") === "1") {
    sidebar.classList.add("is-collapsed");
    collapseBtn.title = "Expand sidebar";
  }
  collapseBtn.addEventListener("click", () => {
    const collapsed = sidebar.classList.toggle("is-collapsed");
    localStorage.setItem("gympulse_sidebar_collapsed", collapsed ? "1" : "0");
    collapseBtn.title = collapsed ? "Expand sidebar" : "Collapse sidebar";
  });
}

function showAuthMode(mode) {
  const isReg = mode === "register";
  $("#loginForm").hidden = isReg;
  $("#ownerRegisterForm").hidden = !isReg;
  $("#loginError").hidden = true;
  $("#ownerRegError").hidden = true;
  $("#authSubtitle").textContent = isReg
    ? "Register your gym to get started"
    : "Sign in to your gym dashboard";
}

$("#btnShowRegister").addEventListener("click", () => {
  $("#loginSuccess").hidden = true;
  showAuthMode("register");
});

$("#btnBackToLogin").addEventListener("click", () => {
  showAuthMode("login");
});

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#loginError").hidden = true;
  $("#loginSuccess").hidden = true;
  try {
    await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        username: $("#loginUsername").value,
        password: $("#loginPassword").value,
      }),
    });
    e.target.reset();
    showAppShell();
    switchView("home", false);
  } catch (err) {
    $("#loginError").textContent = err.message;
    $("#loginError").hidden = false;
  }
});

$("#ownerRegisterForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#ownerRegError").hidden = true;
  try {
    const res = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        gym_name: $("#regGymName").value,
        owner_name: $("#regOwnerName").value,
        username: $("#regOwnerUser").value,
        password: $("#regOwnerPass").value,
      }),
    });
    e.target.reset();
    showAuthMode("login");
    $("#loginUsername").value = res.username || "";
    $("#loginPassword").value = "";
    $("#loginSuccess").textContent = "Account registered! Please sign in.";
    $("#loginSuccess").hidden = false;
  } catch (err) {
    $("#ownerRegError").textContent = err.message;
    $("#ownerRegError").hidden = false;
  }
});

async function handleLogout() {
  await api("/api/auth/logout", { method: "POST" });
  showLoginGate();
}

if ($("#btnLogoutDesktop")) $("#btnLogoutDesktop").addEventListener("click", handleLogout);
if ($("#btnLogoutMobile")) $("#btnLogoutMobile").addEventListener("click", handleLogout);

async function bootstrap() {
  try {
    const me = await api("/api/auth/me");
    if (me.gym_name && $("#authGymName")) $("#authGymName").textContent = me.gym_name;
    if (me.authenticated) {
      showAppShell();
      loadDashboard();
    } else {
      showLoginGate();
    }
  } catch {
    showLoginGate();
  }
}

bootstrap();

