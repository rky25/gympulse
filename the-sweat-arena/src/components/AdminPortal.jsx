import { useEffect, useState } from "react";
import {
  Bell,
  ChevronLeft,
  Clock,
  CreditCard,
  Home,
  LogOut,
  Phone,
  Search,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Request failed");
  return data;
}

export default function AdminPortal({ onLogout }) {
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

  // Forms
  const [regForm, setRegForm] = useState({ name: "", phone: "", email: "", months_paid: 0, amount: 1500, payment_method: "UPI" });
  const [payMember, setPayMember] = useState(null);
  const [payForm, setPayForm] = useState({ months_paid: 1, amount: 1500, payment_method: "UPI" });
  const [csvText, setCsvText] = useState("name,phone,expiry_date\nDemo Member,9988776655,2026-12-31");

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
  }

  async function handleRegisterMember(e) {
    e.preventDefault();
    try {
      const m = await api("/api/members", {
        method: "POST",
        body: JSON.stringify(regForm),
      });
      notify(`${m.name} registered!`);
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

  async function handleRunMorning() {
    const res = await api("/api/automation/run-morning", { method: "POST" });
    setMorningOutput(`Sent ${res.reminders_sent} reminder(s) via ${res.report_channel.toUpperCase()}\n\n${res.report_text}`);
    const lg = await api("/api/automation/logs");
    setLogs(lg);
    notify(`Morning automation ran (${res.reminders_sent} alerts)`);
  }

  async function handleConvertLead(id) {
    const m = await api(`/api/leads/${id}/convert`, { method: "POST" });
    notify(`${m.name} converted to Member!`);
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

  return (
    <div className="flex min-h-screen bg-slate-100 text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden flex-col border-r border-slate-200 bg-white transition-all md:flex ${
          sidebarCollapsed ? "w-20 px-2.5" : "w-64 px-4"
        } py-5`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2.5">
              <img src="/assets/logo.jpg" alt="Logo" className="h-9 w-9 rounded-lg border border-slate-200 object-cover" />
              <div>
                <div className="text-sm font-bold">{dash?.gym_name || "The Sweat Arena"}</div>
                <div className="text-[11px] text-slate-500">Admin CRM</div>
              </div>
            </div>
          )}
          <button
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            <ChevronLeft className={`h-4 w-4 transition ${sidebarCollapsed ? "rotate-180" : ""}`} />
          </button>
        </div>

        <nav className="mt-4 flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id);
                  if (item.id === "expiring") api("/api/automation/logs").then(setLogs);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  tab === item.id ? "bg-blue-50 text-blue-600" : "text-slate-600 hover:bg-slate-50"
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
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!sidebarCollapsed && <span>Sign Out</span>}
        </button>
      </aside>

      {/* Main Content */}
      <div className="flex-1 pb-24 md:pb-10">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3.5 backdrop-blur md:px-8">
          <div>
            <h1 className="text-base font-bold text-slate-900">{dash?.gym_name || "Admin Dashboard"}</h1>
            <p className="text-xs text-slate-500">Daily Morning Report @ {dash?.daily_report_time || "07:00"} AM</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setTab("expiring");
                handleRunMorning();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Bell className="h-3.5 w-3.5" /> Run Morning Report
            </button>
            <button
              onClick={onLogout}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-red-600 md:hidden"
            >
              Exit
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl p-4 md:p-8">
          {tab === "home" && dash && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 border-l-4 border-l-blue-600 bg-white p-4">
                  <div className="text-xs font-medium text-slate-500">Active Members</div>
                  <div className="mt-1 text-2xl font-bold">{dash.active_count}</div>
                  <div className="text-[11px] text-slate-400">{dash.total_members} registered</div>
                </div>
                <div
                  onClick={() => setTab("expiring")}
                  className="cursor-pointer rounded-2xl border border-slate-200 border-l-4 border-l-amber-500 bg-white p-4"
                >
                  <div className="text-xs font-medium text-slate-500">Expiring (≤2 Days)</div>
                  <div className="mt-1 text-2xl font-bold">{dash.expiring_soon_count}</div>
                  <div className="text-[11px] text-slate-400">Tap to view</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-medium text-slate-500">Month Revenue</div>
                  <div className="mt-1 text-2xl font-bold">₹{Math.round(dash.month_revenue)}</div>
                  <div className="text-[11px] text-slate-400">Today: ₹{Math.round(dash.today_revenue)}</div>
                </div>
                <div
                  onClick={() => setTab("leads")}
                  className="cursor-pointer rounded-2xl border border-slate-200 border-l-4 border-l-emerald-600 bg-white p-4"
                >
                  <div className="text-xs font-medium text-slate-500">Website Trial Leads</div>
                  <div className="mt-1 text-2xl font-bold">{leads.filter((l) => l.status === "new").length}</div>
                  <div className="text-[11px] text-slate-400">New inquiries</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <button onClick={() => setTab("register")} className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-blue-400">
                  <UserPlus className="h-5 w-5 text-blue-600" />
                  <div className="mt-2 text-sm font-bold">Register Member</div>
                  <div className="text-xs text-slate-500">One-time entry</div>
                </button>
                <button onClick={() => setTab("payment")} className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-400">
                  <CreditCard className="h-5 w-5 text-emerald-600" />
                  <div className="mt-2 text-sm font-bold">Record Payment</div>
                  <div className="text-xs text-slate-500">Extend by months</div>
                </button>
                <button onClick={() => setTab("details")} className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-slate-400">
                  <Search className="h-5 w-5 text-slate-800" />
                  <div className="mt-2 text-sm font-bold">Member Details</div>
                  <div className="text-xs text-slate-500">Name or mobile</div>
                </button>
                <button onClick={() => setTab("import")} className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-amber-400">
                  <Upload className="h-5 w-5 text-amber-600" />
                  <div className="mt-2 text-sm font-bold">Import CSV</div>
                  <div className="text-xs text-slate-500">Migrate members</div>
                </button>
              </div>
            </div>
          )}

          {tab === "register" && (
            <form onSubmit={handleRegisterMember} className="mx-auto max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold">Register New Member</h2>
              <input
                type="text"
                required
                placeholder="Full Name *"
                value={regForm.name}
                onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base"
              />
              <input
                type="tel"
                required
                placeholder="Mobile Number *"
                value={regForm.phone}
                onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base"
              />
              <div className="flex flex-wrap gap-2">
                {[0, 1, 3, 6, 12].map((m) => (
                  <button
                    type="button"
                    key={m}
                    onClick={() => setRegForm({ ...regForm, months_paid: m })}
                    className={`rounded-lg px-3.5 py-2 text-xs font-bold ${
                      regForm.months_paid === m ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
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
                    className="min-h-[48px] rounded-xl border border-slate-300 px-3.5 text-base"
                  />
                  <select
                    value={regForm.payment_method}
                    onChange={(e) => setRegForm({ ...regForm, payment_method: e.target.value })}
                    className="min-h-[48px] rounded-xl border border-slate-300 px-3.5 text-base"
                  >
                    <option>UPI</option>
                    <option>Cash</option>
                    <option>Card</option>
                  </select>
                </div>
              )}
              <button type="submit" className="min-h-[48px] w-full rounded-xl bg-blue-600 font-bold text-white">
                Save Member
              </button>
            </form>
          )}

          {tab === "payment" && (
            <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold">Record Payment</h2>
              {!payMember ? (
                <>
                  <input
                    type="search"
                    placeholder="Search member by name or phone..."
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base"
                  />
                  <div className="space-y-2">
                    {members.slice(0, 6).map((m) => (
                      <div
                        key={m.id}
                        onClick={() => setPayMember(m)}
                        className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 hover:bg-slate-50"
                      >
                        <div>
                          <div className="text-sm font-bold">{m.name}</div>
                          <div className="text-xs text-slate-500">{m.phone} • Exp: {m.expiry_date || "None"}</div>
                        </div>
                        <span className="text-xs font-semibold text-blue-600">Select</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <form onSubmit={handleRecordPayment} className="space-y-4">
                  <div className="flex items-center justify-between rounded-xl bg-blue-50 p-3">
                    <div>
                      <div className="text-sm font-bold">{payMember.name}</div>
                      <div className="text-xs text-slate-600">Current Expiry: {payMember.expiry_date || "None"}</div>
                    </div>
                    <button type="button" onClick={() => setPayMember(null)} className="text-xs font-bold text-blue-600">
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
                        className={`rounded-lg px-3.5 py-2 text-xs font-bold ${
                          payForm.months_paid === m ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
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
                      className="min-h-[48px] rounded-xl border border-slate-300 px-3.5 text-base"
                    />
                    <select
                      value={payForm.payment_method}
                      onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}
                      className="min-h-[48px] rounded-xl border border-slate-300 px-3.5 text-base"
                    >
                      <option>UPI</option>
                      <option>Cash</option>
                      <option>Card</option>
                    </select>
                  </div>
                  <button type="submit" className="min-h-[48px] w-full rounded-xl bg-blue-600 font-bold text-white">
                    Confirm & Extend Plan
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
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base"
                />
                <div className="flex flex-wrap gap-2">
                  {["all", "active", "expiring_soon", "expired"].map((st) => (
                    <button
                      key={st}
                      onClick={() => setFilterStatus(st)}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                        filterStatus === st ? "bg-slate-900 text-white" : "bg-white text-slate-600 border border-slate-200"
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
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 hover:border-blue-400"
                    >
                      <div>
                        <div className="text-sm font-bold">{m.name}</div>
                        <div className="text-xs text-slate-500">{m.phone} • Exp: {m.expiry_date || "None"}</div>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold">
                        {m.days_left !== null ? `${m.days_left}d` : "No Plan"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {selectedMember && (
                <div className="h-fit rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-lg font-bold">{selectedMember.name}</h3>
                      <p className="text-sm text-slate-500">{selectedMember.phone}</p>
                    </div>
                    <button
                      onClick={() => {
                        setPayMember(selectedMember);
                        setTab("payment");
                      }}
                      className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white"
                    >
                      + Renew
                    </button>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                    <div><span className="text-slate-500">Join:</span> <strong>{selectedMember.join_date}</strong></div>
                    <div><span className="text-slate-500">Expiry:</span> <strong>{selectedMember.expiry_date || "None"}</strong></div>
                    <div><span className="text-slate-500">Left:</span> <strong>{selectedMember.days_left ?? "-"}d</strong></div>
                  </div>
                  <div className="mt-3 text-xs text-slate-500">
                    Member Portal PIN: <strong>{selectedMember.phone.replace(/\D/g, "").slice(-4)}</strong>
                  </div>
                  <h4 className="mt-5 text-xs font-bold uppercase tracking-wider text-slate-500">Payment History</h4>
                  <div className="mt-2 space-y-2">
                    {selectedMember.payments?.map((p) => (
                      <div key={p.id} className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                        <span>{p.paid_at} • {p.months_paid} mo ({p.payment_method})</span>
                        <strong>₹{p.amount}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "leads" && (
            <div className="space-y-3">
              <h2 className="text-lg font-bold">Website Free Trial Leads</h2>
              {!leads.length ? (
                <p className="text-sm text-slate-500">No leads yet. Submit the "Book Free Trial" form on the public website to test!</p>
              ) : (
                leads.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
                    <div>
                      <div className="text-sm font-bold">{l.name}</div>
                      <div className="text-xs text-slate-500">{l.phone} • Goal: {l.goal} • {l.created_at}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <a href={`tel:${l.phone}`} className="rounded-lg border border-slate-200 p-2 text-blue-600"><Phone className="h-4 w-4" /></a>
                      {l.status === "converted" ? (
                        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">Converted</span>
                      ) : (
                        <button
                          onClick={() => handleConvertLead(l.id)}
                          className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white"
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
            <form onSubmit={handleCsvImport} className="mx-auto max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold">Bulk Import Members (CSV)</h2>
              <p className="text-xs text-slate-500">Paste CSV rows with columns: <code>name,phone,expiry_date</code></p>
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
              />
              <button type="submit" className="min-h-[48px] w-full rounded-xl bg-blue-600 font-bold text-white">
                Import Members
              </button>
            </form>
          )}

          {tab === "expiring" && (
            <div className="space-y-4">
              {morningOutput && (
                <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-xs">{morningOutput}</pre>
              )}
              <div className="flex gap-2">
                {["in_two_days", "today", "expired", "logs"].map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      setExpTab(t);
                      if (t === "logs") api("/api/automation/logs").then(setLogs);
                    }}
                    className={`rounded-lg px-3 py-2 text-xs font-bold ${
                      expTab === t ? "bg-slate-900 text-white" : "bg-white text-slate-600 border border-slate-200"
                    }`}
                  >
                    {t === "in_two_days" ? "2 Days Left" : t === "today" ? "Today" : t === "expired" ? "Expired" : "Logs"}
                  </button>
                ))}
              </div>
              {expTab === "logs" ? (
                <div className="space-y-2">
                  {logs.map((l) => (
                    <div key={l.id} className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
                      <strong>[{l.kind}]</strong> → {l.recipient} ({l.channel})
                      <div className="mt-1 text-slate-600">{l.message}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {(expiring[expTab] || []).map((m) => (
                    <div key={m.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5">
                      <div>
                        <div className="text-sm font-bold">{m.name}</div>
                        <div className="text-xs text-slate-500">{m.phone} • Exp: {m.expiry_date}</div>
                      </div>
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                        {m.days_left}d
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white py-1.5 md:hidden">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center py-1 text-[10px] font-semibold ${
                tab === item.id ? "text-blue-600" : "text-slate-500"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
