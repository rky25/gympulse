import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Bell,
  ChevronLeft,
  Clock,
  CreditCard,
  Edit3,
  Home,
  LogOut,
  MessageCircle,
  Moon,
  Phone,
  Search,
  Sun,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    const msg = Array.isArray(data.detail)
      ? (data.detail[0]?.msg || "Invalid input").replace(/^Value error,\s*/i, "")
      : data.detail || "Request failed";
    throw new Error(msg);
  }
  return data;
}

export default function AdminPortal({ isDark, onToggleTheme, onLogout }) {
  const [tab, setTab] = useState("home");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [dash, setDash] = useState(null);
  const [expiring, setExpiring] = useState({ in_two_days: [], today: [], expired: [] });
  const [members, setMembers] = useState([]);
  const [searchQ, setSearchQ] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [selectedMember, setSelectedMember] = useState(null);
  const [leads, setLeads] = useState([]);
  const [logs, setLogs] = useState([]);
  const [expTab, setExpTab] = useState("in_two_days");
  const [morningOutput, setMorningOutput] = useState("");
  const [toast, setToast] = useState("");
  const [confirmUndoId, setConfirmUndoId] = useState(null);

  // Forms
  const [regForm, setRegForm] = useState({ name: "", phone: "", email: "", months_paid: 0, amount: 1500, payment_method: "UPI" });
  const [payMember, setPayMember] = useState(null);
  const [payForm, setPayForm] = useState({ months_paid: 1, amount: 1500, payment_method: "UPI" });
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ name: "", phone: "", email: "" });
  const [csvText, setCsvText] = useState("name,phone,expiry_date\nDemo Member,9988776655,2026-12-31");

  // Theme tokens matching The Sweat Arena
  const pageBg = isDark ? "bg-[#050505] text-[#F5F3EE]" : "bg-[#F7F5F0] text-[#111111]";
  const cardBg = isDark ? "bg-[#0A0A0A]" : "bg-white";
  const subBg = isDark ? "bg-[#111111]" : "bg-[#F7F5F0]";
  const border = isDark ? "border-white/15" : "border-black/15";
  const accent = isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]";
  const muted = isDark ? "text-zinc-300" : "text-[#111111]/65";
  const primaryBtn = isDark
    ? "bg-[#E5C99B] text-[#050505] hover:bg-white"
    : "bg-[#111111] text-white hover:bg-[#8C6D3F]";
  const inputCls = `min-h-[48px] w-full border ${border} ${
    isDark ? "bg-black text-white focus:border-[#E5C99B]" : "bg-white text-[#111111] focus:border-[#8C6D3F]"
  } px-3.5 text-base outline-none`;

  function notify(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  }

  async function refreshAll() {
    const [d, e, m, l] = await Promise.all([
      api("/api/dashboard"),
      api("/api/expiring"),
      api(`/api/members/search?q=${encodeURIComponent(searchQ)}`),
      api("/api/leads"),
    ]);
    setDash(d);
    setExpiring(e);
    setMembers(m);
    setLeads(l);
  }

  useEffect(() => {
    refreshAll().catch((err) => notify(err.message));
  }, []);

  useEffect(() => {
    api(`/api/members/search?q=${encodeURIComponent(searchQ)}`)
      .then(setMembers)
      .catch(() => {});
  }, [searchQ]);

  async function openMember(id) {
    const m = await api(`/api/members/${id}`);
    setSelectedMember(m);
    setConfirmUndoId(null);
  }

  async function handleRegisterMember(e) {
    e.preventDefault();
    try {
      const m = await api("/api/members", {
        method: "POST",
        body: JSON.stringify(regForm),
      });
      notify(`${m.name} registered`);
      setRegForm({ name: "", phone: "", email: "", months_paid: 0, amount: 1500, payment_method: "UPI" });
      await refreshAll();
      setTab("home");
    } catch (err) {
      notify(err.message);
    }
  }

  async function handleRecordPayment(e) {
    e.preventDefault();
    if (!payMember) return;
    try {
      const m = await api("/api/payments", {
        method: "POST",
        body: JSON.stringify({ member_id: payMember.id, ...payForm }),
      });
      notify(`Renewed ${m.name} till ${m.expiry_date}`);
      setPayMember(null);
      await refreshAll();
      setTab("home");
    } catch (err) {
      notify(err.message);
    }
  }

  async function handleEditMember(e) {
    e.preventDefault();
    if (!selectedMember) return;
    try {
      await api(`/api/members/${selectedMember.id}`, {
        method: "PUT",
        body: JSON.stringify(editForm),
      });
      setEditOpen(false);
      notify("Member updated");
      await openMember(selectedMember.id);
      await refreshAll();
    } catch (err) {
      notify(err.message);
    }
  }

  async function handleUndoPayment(paymentId) {
    if (confirmUndoId !== paymentId) {
      setConfirmUndoId(paymentId);
      setTimeout(() => setConfirmUndoId((prev) => (prev === paymentId ? null : prev)), 3000);
      return;
    }
    try {
      await api(`/api/payments/${paymentId}`, { method: "DELETE" });
      setConfirmUndoId(null);
      notify("Payment removed & expiry recalculated");
      if (selectedMember) await openMember(selectedMember.id);
      await refreshAll();
    } catch (err) {
      notify(err.message);
    }
  }

  async function handleRunMorning() {
    const res = await api("/api/automation/run-morning", { method: "POST" });
    setMorningOutput(`Sent ${res.reminders_sent} reminder(s) via ${res.report_channel.toUpperCase()}\n\n${res.report_text}`);
    const lg = await api("/api/automation/logs");
    setLogs(lg);
    notify(`Morning automation ran (${res.reminders_sent} alerts)`);
  }

  async function handleConvertLead(id) {
    const m = await api(`/api/leads/${id}/convert`, { method: "POST" });
    notify(`${m.name} converted to Member`);
    await refreshAll();
  }

  async function handleCsvImport(e) {
    e.preventDefault();
    try {
      const res = await api("/api/members/import-csv", {
        method: "POST",
        body: JSON.stringify({ csv_text: csvText }),
      });
      notify(`Imported ${res.added} member(s), skipped ${res.skipped}`);
      await refreshAll();
      setTab("details");
    } catch (err) {
      notify(err.message);
    }
  }

  const filteredMembers =
    filterStatus === "all" ? members : members.filter((m) => m.status === filterStatus);

  const navItems = [
    { id: "home", label: "Overview", icon: Home },
    { id: "register", label: "Register", icon: UserPlus },
    { id: "payment", label: "Payment", icon: CreditCard },
    { id: "details", label: "Members", icon: Search },
    { id: "leads", label: "Trial Leads", icon: Users },
    { id: "import", label: "CSV Import", icon: Upload },
    { id: "expiring", label: "Expiring", icon: Clock },
  ];

  const days7 = dash?.revenue_7d || [];
  const weekTotal = days7.reduce((s, d) => s + Number(d.amount || 0), 0);
  const maxDayAmt = Math.max(...days7.map((d) => Number(d.amount || 0)), 1);

  return (
    <div className={`flex min-h-screen transition-colors duration-300 ${pageBg}`}>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden flex-col border-r ${border} ${cardBg} transition-all md:flex ${
          sidebarCollapsed ? "w-20 px-2.5" : "w-64 px-4"
        } py-5`}
      >
        <div className={`flex items-center justify-between border-b ${border} pb-4`}>
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2.5">
              <img src="/assets/logo.jpg" alt="Logo" className={`h-9 w-9 border ${border} object-cover`} />
              <div>
                <div className="font-serif-lux text-sm font-bold uppercase tracking-wider">
                  {dash?.gym_name || "The Sweat Arena"}
                </div>
                <div className={`font-mono-lux text-xs font-semibold ${accent}`}>Admin CRM</div>
              </div>
            </div>
          )}
          <button
            onClick={() => setSidebarCollapsed((v) => !v)}
            className={`grid h-8 w-8 place-items-center border ${border} ${muted} hover:opacity-100`}
          >
            <ChevronLeft className={`h-4 w-4 transition ${sidebarCollapsed ? "rotate-180" : ""}`} />
          </button>
        </div>

        <nav className="mt-4 flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id);
                  if (item.id === "expiring") api("/api/automation/logs").then(setLogs);
                }}
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-xs font-semibold uppercase tracking-wider transition ${
                  active
                    ? isDark
                      ? "border-l-2 border-[#E5C99B] bg-white/5 text-[#E5C99B]"
                      : "border-l-2 border-[#8C6D3F] bg-black/5 text-[#8C6D3F]"
                    : `${muted} hover:bg-white/5`
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <button
          onClick={onLogout}
          className="flex w-full items-center gap-3 px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-red-400 hover:bg-red-500/10"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!sidebarCollapsed && <span>Sign Out</span>}
        </button>
      </aside>

      {/* Main Content */}
      <div className="flex-1 pb-24 md:pb-10">
        <header className={`sticky top-0 z-20 flex items-center justify-between border-b ${border} ${cardBg} px-4 py-3.5 backdrop-blur-xl md:px-8`}>
          <div>
            <h1 className="font-serif-lux text-base font-bold uppercase tracking-wider">
              {dash?.gym_name || "Admin CRM"}
            </h1>
            <p className={`font-mono-lux text-xs ${muted}`}>
              Daily Morning Report @ {dash?.daily_report_time || "07:00"} AM
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleTheme}
              aria-label="Toggle Theme"
              className={`grid h-9 w-9 place-items-center border ${border} ${accent}`}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => {
                setTab("expiring");
                handleRunMorning();
              }}
              className={`inline-flex h-9 items-center gap-1.5 px-3.5 text-xs font-bold uppercase tracking-wider transition ${primaryBtn}`}
            >
              <Bell className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Run Morning Report</span>
              <span className="sm:hidden">Report</span>
            </button>
            <button
              onClick={onLogout}
              className={`h-9 border ${border} px-3 text-xs font-semibold text-red-400 md:hidden`}
            >
              Exit
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl p-4 md:p-8">
          {tab === "home" && dash && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              {/* Executive Club Banner */}
              <div className={`relative overflow-hidden border ${border} ${cardBg} p-6 sm:p-7`}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className={`font-mono-lux inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] ${accent}`}>
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      Club Command Center • Live
                    </div>
                    <h2 className="font-serif-lux mt-2 text-2xl font-bold sm:text-3xl">
                      Welcome back, {dash.owner_name || "Owner"}
                    </h2>
                    <p className={`mt-1 text-sm ${muted}`}>
                      2-day advance member alerts &amp; {dash.daily_report_time || "07:00"} AM morning report active.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      onClick={() => setTab("register")}
                      className={`min-h-[44px] px-5 text-xs font-bold uppercase tracking-[0.18em] transition ${primaryBtn}`}
                    >
                      + Register Member
                    </button>
                    <button
                      onClick={() => setTab("payment")}
                      className={`min-h-[44px] border ${border} px-5 text-xs font-bold uppercase tracking-[0.18em] transition hover:border-[#E5C99B]`}
                    >
                      Record Payment
                    </button>
                  </div>
                </div>
              </div>

              {/* 4 KPI Strip */}
              <div className={`grid grid-cols-2 gap-px border ${border} ${isDark ? "bg-white/15" : "bg-black/15"} md:grid-cols-4`}>
                <div className={`${cardBg} p-5`}>
                  <div className={`font-mono-lux text-xs font-semibold uppercase ${accent}`}>Active Members</div>
                  <div className="font-serif-lux mt-2 text-3xl font-bold">{dash.active_count}</div>
                  <div className={`mt-1 text-xs ${muted}`}>{dash.total_members} registered</div>
                </div>
                <div onClick={() => setTab("expiring")} className={`cursor-pointer ${cardBg} p-5 transition hover:opacity-90`}>
                  <div className="font-mono-lux text-xs font-semibold uppercase text-amber-400">Expiring (≤2d)</div>
                  <div className="font-serif-lux mt-2 text-3xl font-bold">{dash.expiring_soon_count}</div>
                  <div className={`mt-1 text-xs ${muted}`}>Tap to notify</div>
                </div>
                <div className={`${cardBg} p-5`}>
                  <div className={`font-mono-lux text-xs font-semibold uppercase ${accent}`}>Month Revenue</div>
                  <div className="font-serif-lux mt-2 text-3xl font-bold">₹{Math.round(dash.month_revenue)}</div>
                  <div className={`mt-1 text-xs ${muted}`}>Today: ₹{Math.round(dash.today_revenue)}</div>
                </div>
                <div onClick={() => setTab("leads")} className={`cursor-pointer ${cardBg} p-5 transition hover:opacity-90`}>
                  <div className="font-mono-lux text-xs font-semibold uppercase text-emerald-400">Trial Leads</div>
                  <div className="font-serif-lux mt-2 text-3xl font-bold">{leads.filter((l) => l.status === "new").length}</div>
                  <div className={`mt-1 text-xs ${muted}`}>From website</div>
                </div>
              </div>

              {/* 2-Column Executive Split: Chart + Action Required */}
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-7">
                  {/* 7-Day Collection Mini Chart */}
                  <div className={`border ${border} ${cardBg} p-6`}>
                    <div className="flex items-center justify-between">
                      <span className={`font-mono-lux text-xs font-semibold uppercase tracking-wider ${muted}`}>
                        Last 7 Days Collection
                      </span>
                      <strong className={`font-mono-lux text-lg font-bold ${accent}`}>₹{Math.round(weekTotal)}</strong>
                    </div>
                    <div className="mt-5 grid h-24 grid-cols-7 items-end gap-2">
                      {days7.map((d) => {
                        const amt = Number(d.amount || 0);
                        const pct = amt > 0 ? Math.max(14, Math.round((amt / maxDayAmt) * 100)) : 8;
                        return (
                          <div key={d.date} className="flex h-full flex-col items-center justify-end gap-1.5" title={`${d.date}: ₹${amt}`}>
                            <div
                              className={`w-full max-w-[30px] transition-all ${
                                amt > 0 ? (isDark ? "bg-[#E5C99B]" : "bg-[#8C6D3F]") : isDark ? "bg-white/10" : "bg-black/10"
                              }`}
                              style={{ height: `${pct}%` }}
                            />
                            <span className={`font-mono-lux text-xs ${muted}`}>{d.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => setTab("details")} className={`border ${border} ${cardBg} p-5 text-left transition hover:border-[#E5C99B]`}>
                      <Search className={`h-5 w-5 ${accent}`} />
                      <div className="font-serif-lux mt-3 text-base font-bold">Member Directory</div>
                      <div className={`mt-1 text-xs ${muted}`}>Search by name or mobile</div>
                    </button>
                    <button onClick={() => setTab("import")} className={`border ${border} ${cardBg} p-5 text-left transition hover:border-[#E5C99B]`}>
                      <Upload className={`h-5 w-5 ${accent}`} />
                      <div className="font-serif-lux mt-3 text-base font-bold">Import CSV</div>
                      <div className={`mt-1 text-xs ${muted}`}>Bulk migrate members</div>
                    </button>
                  </div>
                </div>

                {/* Action Required Panel */}
                <div className={`border ${border} ${cardBg} p-6 lg:col-span-5`}>
                  <div className="flex items-center justify-between">
                    <h3 className={`font-mono-lux text-xs font-semibold uppercase tracking-wider ${accent}`}>
                      Upcoming Renewals
                    </h3>
                    <button onClick={() => setTab("expiring")} className={`text-xs font-semibold underline underline-offset-4 ${muted}`}>
                      View All
                    </button>
                  </div>
                  <div className="mt-4 space-y-2.5">
                    {[...(expiring.in_two_days || []), ...(expiring.today || [])].slice(0, 4).map((m) => (
                      <div
                        key={m.id}
                        onClick={() => {
                          setTab("details");
                          openMember(m.id);
                        }}
                        className={`flex cursor-pointer items-center justify-between border ${border} ${subBg} p-3.5 transition hover:border-[#E5C99B]`}
                      >
                        <div>
                          <div className="text-sm font-bold">{m.name}</div>
                          <div className={`font-mono-lux text-xs ${muted}`}>{m.phone} • {m.expiry_date}</div>
                        </div>
                        <span className="border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 font-mono-lux text-xs font-bold text-amber-400">
                          {m.days_left === 0 ? "Today" : `${m.days_left}d`}
                        </span>
                      </div>
                    ))}
                    {!(expiring.in_two_days?.length || expiring.today?.length) && (
                      <p className={`py-6 text-center text-sm ${muted}`}>No memberships expiring in the next 2 days.</p>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {tab === "register" && (
            <form onSubmit={handleRegisterMember} className={`mx-auto max-w-lg space-y-4 border ${border} ${cardBg} p-6`}>
              <h2 className="font-serif-lux text-2xl font-bold">Register New Member</h2>
              <input
                type="text"
                required
                placeholder="Full Name *"
                value={regForm.name}
                onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                className={inputCls}
              />
              <input
                type="tel"
                required
                placeholder="Mobile Number *"
                value={regForm.phone}
                onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                className={inputCls}
              />
              <div className="flex flex-wrap gap-2">
                {[0, 1, 3, 6, 12].map((m) => (
                  <button
                    type="button"
                    key={m}
                    onClick={() => setRegForm({ ...regForm, months_paid: m })}
                    className={`border ${border} px-3.5 py-2 text-xs font-bold uppercase ${
                      regForm.months_paid === m ? primaryBtn : `${subBg} ${muted}`
                    }`}
                  >
                    {m === 0 ? "No Plan Yet" : `${m}M`}
                  </button>
                ))}
              </div>
              {regForm.months_paid > 0 && (
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    value={regForm.amount}
                    onChange={(e) => setRegForm({ ...regForm, amount: Number(e.target.value) })}
                    className={inputCls}
                  />
                  <select
                    value={regForm.payment_method}
                    onChange={(e) => setRegForm({ ...regForm, payment_method: e.target.value })}
                    className={inputCls}
                  >
                    <option>UPI</option>
                    <option>Cash</option>
                    <option>Card</option>
                  </select>
                </div>
              )}
              <button type="submit" className={`min-h-[48px] w-full text-xs font-bold uppercase tracking-[0.2em] ${primaryBtn}`}>
                Save Member
              </button>
            </form>
          )}

          {tab === "payment" && (
            <div className={`mx-auto max-w-lg space-y-4 border ${border} ${cardBg} p-6`}>
              <h2 className="font-serif-lux text-2xl font-bold">Record Payment</h2>
              {!payMember ? (
                <>
                  <input
                    type="search"
                    placeholder="Search member by name or phone..."
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    className={inputCls}
                  />
                  <div className="space-y-2">
                    {members.slice(0, 6).map((m) => (
                      <div
                        key={m.id}
                        onClick={() => setPayMember(m)}
                        className={`flex cursor-pointer items-center justify-between border ${border} ${subBg} p-3.5 transition hover:border-[#E5C99B]`}
                      >
                        <div>
                          <div className="text-sm font-bold">{m.name}</div>
                          <div className={`font-mono-lux text-xs ${muted}`}>{m.phone} • Exp: {m.expiry_date || "None"}</div>
                        </div>
                        <span className={`text-xs font-bold uppercase ${accent}`}>Select</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <form onSubmit={handleRecordPayment} className="space-y-4">
                  <div className={`flex items-center justify-between border ${border} ${subBg} p-3.5`}>
                    <div>
                      <div className="text-sm font-bold">{payMember.name}</div>
                      <div className={`font-mono-lux text-xs ${muted}`}>Current Expiry: {payMember.expiry_date || "None"}</div>
                    </div>
                    <button type="button" onClick={() => setPayMember(null)} className={`text-xs font-bold uppercase ${accent}`}>
                      Change
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[1, 3, 6, 12].map((m) => (
                      <button
                        type="button"
                        key={m}
                        onClick={() => {
                          const prices = { 1: 1500, 3: 4000, 6: 7200, 12: 12500 };
                          setPayForm({ ...payForm, months_paid: m, amount: prices[m] });
                        }}
                        className={`border ${border} px-3.5 py-2 text-xs font-bold uppercase ${
                          payForm.months_paid === m ? primaryBtn : `${subBg} ${muted}`
                        }`}
                      >
                        {m} Month{m > 1 ? "s" : ""}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      value={payForm.amount}
                      onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
                      className={inputCls}
                    />
                    <select
                      value={payForm.payment_method}
                      onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}
                      className={inputCls}
                    >
                      <option>UPI</option>
                      <option>Cash</option>
                      <option>Card</option>
                    </select>
                  </div>
                  <button type="submit" className={`min-h-[48px] w-full text-xs font-bold uppercase tracking-[0.2em] ${primaryBtn}`}>
                    Confirm &amp; Extend Plan
                  </button>
                </form>
              )}
            </div>
          )}

          {tab === "details" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-3">
                <input
                  type="search"
                  placeholder="Search by Name or Mobile..."
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  className={inputCls}
                />
                <div className="flex flex-wrap gap-2">
                  {["all", "active", "expiring_soon", "expired"].map((st) => (
                    <button
                      key={st}
                      onClick={() => setFilterStatus(st)}
                      className={`border ${border} px-3 py-1.5 text-xs font-bold uppercase ${
                        filterStatus === st ? primaryBtn : `${cardBg} ${muted}`
                      }`}
                    >
                      {st === "all" ? "All" : st === "expiring_soon" ? "Expiring" : st}
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  {filteredMembers.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => openMember(m.id)}
                      className={`flex cursor-pointer items-center justify-between border p-3.5 transition ${
                        selectedMember?.id === m.id
                          ? isDark
                            ? "border-[#E5C99B] bg-[#11100E]"
                            : "border-[#8C6D3F] bg-[#FAF7F2]"
                          : `${border} ${cardBg} hover:border-[#E5C99B]/50`
                      }`}
                    >
                      <div>
                        <div className="text-sm font-bold">{m.name}</div>
                        <div className={`font-mono-lux text-xs ${muted}`}>{m.phone} • Exp: {m.expiry_date || "None"}</div>
                      </div>
                      <span className={`border ${border} ${subBg} px-2.5 py-1 font-mono-lux text-xs font-semibold`}>
                        {m.days_left !== null ? `${m.days_left}d` : "No Plan"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {selectedMember && (
                <div className={`h-fit border ${border} ${cardBg} p-6`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-serif-lux text-2xl font-bold">{selectedMember.name}</h3>
                      <p className={`font-mono-lux text-sm ${muted}`}>{selectedMember.phone}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setEditForm({ name: selectedMember.name, phone: selectedMember.phone, email: selectedMember.email || "" });
                          setEditOpen(true);
                        }}
                        className={`inline-flex items-center gap-1 border ${border} px-3 py-2 text-xs font-semibold`}
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        onClick={() => {
                          setPayMember(selectedMember);
                          setTab("payment");
                        }}
                        className={`px-3.5 py-2 text-xs font-bold uppercase ${primaryBtn}`}
                      >
                        + Renew
                      </button>
                    </div>
                  </div>
                  <div className={`mt-4 grid grid-cols-3 gap-2 border ${border} ${subBg} p-3 font-mono-lux text-xs`}>
                    <div><span className={muted}>Join:</span> <strong>{selectedMember.join_date}</strong></div>
                    <div><span className={muted}>Exp:</span> <strong>{selectedMember.expiry_date || "None"}</strong></div>
                    <div><span className={muted}>Left:</span> <strong>{selectedMember.days_left ?? "-"}d</strong></div>
                  </div>
                  <div className={`mt-3 font-mono-lux text-xs ${muted}`}>
                    Member Portal PIN: <strong className={accent}>{selectedMember.phone.replace(/\D/g, "").slice(-4)}</strong>
                  </div>
                  <h4 className={`mt-5 font-mono-lux text-xs font-semibold uppercase tracking-wider ${accent}`}>
                    Payment History
                  </h4>
                  <div className="mt-2 space-y-2">
                    {selectedMember.payments?.map((p) => (
                      <div key={p.id} className={`flex items-center justify-between border ${border} ${subBg} px-3 py-2.5 text-xs`}>
                        <span>{p.paid_at} • {p.months_paid} mo ({p.payment_method})</span>
                        <div className="flex items-center gap-3">
                          <strong className="font-mono-lux">₹{p.amount}</strong>
                          <button
                            onClick={() => handleUndoPayment(p.id)}
                            className={`px-2 py-1 text-xs font-bold ${
                              confirmUndoId === p.id ? "bg-red-600 text-white" : "text-red-400"
                            }`}
                          >
                            {confirmUndoId === p.id ? "Confirm?" : "Undo"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "leads" && (
            <div className="space-y-3">
              <h2 className="font-serif-lux text-2xl font-bold">Website Free Trial Leads</h2>
              {!leads.length ? (
                <p className={`text-sm ${muted}`}>No leads yet. Submit "Request Private Trial" on the website to test!</p>
              ) : (
                leads.map((l) => (
                  <div key={l.id} className={`flex flex-wrap items-center justify-between gap-3 border ${border} ${cardBg} p-4`}>
                    <div>
                      <div className="text-sm font-bold">{l.name}</div>
                      <div className={`font-mono-lux text-xs ${muted}`}>{l.phone} • {l.goal} • {l.created_at}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <a href={`tel:${l.phone}`} className={`border ${border} p-2 ${accent}`}><Phone className="h-4 w-4" /></a>
                      {l.status === "converted" ? (
                        <span className="border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400">Converted</span>
                      ) : (
                        <button
                          onClick={() => handleConvertLead(l.id)}
                          className={`px-3.5 py-2 text-xs font-bold uppercase ${primaryBtn}`}
                        >
                          Convert to Member
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "import" && (
            <form onSubmit={handleCsvImport} className={`mx-auto max-w-xl space-y-4 border ${border} ${cardBg} p-6`}>
              <h2 className="font-serif-lux text-2xl font-bold">Bulk Import Members (CSV)</h2>
              <p className={`text-xs ${muted}`}>Paste CSV rows with columns: <code>name,phone,expiry_date</code></p>
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className={`w-full border ${border} ${isDark ? "bg-black text-white" : "bg-white text-[#111111]"} p-3 font-mono text-xs outline-none`}
              />
              <button type="submit" className={`min-h-[48px] w-full text-xs font-bold uppercase tracking-[0.2em] ${primaryBtn}`}>
                Import Members
              </button>
            </form>
          )}

          {tab === "expiring" && (
            <div className="space-y-4">
              {morningOutput && (
                <pre className={`whitespace-pre-wrap border ${border} ${cardBg} p-4 font-mono text-xs`}>{morningOutput}</pre>
              )}
              <div className="flex flex-wrap gap-2">
                {["in_two_days", "today", "expired", "logs"].map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      setExpTab(t);
                      if (t === "logs") api("/api/automation/logs").then(setLogs);
                    }}
                    className={`border ${border} px-3.5 py-2 text-xs font-bold uppercase ${
                      expTab === t ? primaryBtn : `${cardBg} ${muted}`
                    }`}
                  >
                    {t === "in_two_days" ? "2 Days Left" : t === "today" ? "Today" : t === "expired" ? "Expired" : "Logs"}
                  </button>
                ))}
              </div>
              {expTab === "logs" ? (
                <div className="space-y-2">
                  {logs.map((l) => (
                    <div key={l.id} className={`border ${border} ${cardBg} p-3.5 text-xs`}>
                      <strong className={accent}>[{l.kind}]</strong> → {l.recipient} ({l.channel})
                      <div className={`mt-1 ${muted}`}>{l.message}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {(expiring[expTab] || []).map((m) => {
                    const digits = (m.phone || "").replace(/\D/g, "");
                    const waNum = digits.length === 10 ? `91${digits}` : digits;
                    const waText = encodeURIComponent(`Hi ${m.name}, your membership at The Sweat Arena expires on ${m.expiry_date}. Please renew today!`);
                    return (
                      <div key={m.id} className={`flex items-center justify-between border ${border} ${cardBg} p-3.5`}>
                        <div>
                          <div className="text-sm font-bold">{m.name}</div>
                          <div className={`font-mono-lux text-xs ${muted}`}>{m.phone} • Exp: {m.expiry_date} ({m.days_left}d)</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <a href={`tel:${m.phone}`} className={`border ${border} p-2 ${accent}`} title="Call"><Phone className="h-4 w-4" /></a>
                          <a href={`https://wa.me/${waNum}?text=${waText}`} target="_blank" rel="noopener noreferrer" className="border border-emerald-500/40 bg-emerald-500/10 p-2 text-emerald-400" title="WhatsApp"><MessageCircle className="h-4 w-4" /></a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Edit Member Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm" onClick={() => setEditOpen(false)}>
          <div className={`w-full max-w-md border ${border} ${cardBg} p-6`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-serif-lux text-xl font-bold">Edit Member</h3>
              <button onClick={() => setEditOpen(false)}><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleEditMember} className="mt-4 space-y-3">
              <input type="text" required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className={inputCls} />
              <input type="tel" required value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} className={inputCls} />
              <input type="email" placeholder="Email (optional)" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} className={inputCls} />
              <button type="submit" className={`min-h-[48px] w-full text-xs font-bold uppercase tracking-[0.2em] ${primaryBtn}`}>
                Save Changes
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav className={`fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t ${border} ${cardBg} py-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] md:hidden`}>
        {[
          { id: "home", label: "Home", icon: Home },
          { id: "register", label: "Register", icon: UserPlus },
          { id: "payment", label: "Pay", icon: CreditCard },
          { id: "details", label: "Members", icon: Search },
          { id: "expiring", label: "Expiring", icon: Clock },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => {
                setTab(item.id);
                if (item.id === "expiring") api("/api/automation/logs").then(setLogs);
              }}
              className={`flex min-h-[46px] flex-col items-center justify-center py-1 text-[10px] font-semibold uppercase ${
                tab === item.id ? accent : muted
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {toast && (
        <div className={`fixed bottom-20 left-1/2 z-50 -translate-x-1/2 border ${border} px-4 py-2.5 text-xs font-semibold shadow-lg ${primaryBtn}`}>
          {toast}
        </div>
      )}
    </div>
  );
}
