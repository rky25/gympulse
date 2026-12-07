import { useEffect, useState } from "react";
import { AnimatePresence, motion, useScroll, useSpring } from "framer-motion";
import { ArrowDown, ArrowUp, ArrowUpRight, Check, Lock, Menu, Moon, ShieldCheck, Sun, User, X } from "lucide-react";
import MemberPortal from "./components/MemberPortal.jsx";
import AdminPortal from "./components/AdminPortal.jsx";

const RHYTHM_SESSIONS = [
  { time: "05:30 AM", name: "Early Iron & Hypertrophy", zone: "The Iron Floor", intensity: "Open Floor" },
  { time: "07:30 AM", name: "Metabolic Turf Conditioning", zone: "The Turf Arena", intensity: "High Output" },
  { time: "06:30 PM", name: "Acoustic Zumba & Flow", zone: "Studio & Recovery", intensity: "Cardio Rhythm" },
  { time: "08:00 PM", name: "Evening Strength & PR Club", zone: "The Iron Floor", intensity: "Coach Assisted" },
];

const COACHES = [
  { name: "Vikramaditya Rao", role: "Head of Strength", exp: "9 Yrs • CSCS Certified" },
  { name: "Meera Kulkarni", role: "Conditioning & Turf Lead", exp: "7 Yrs • CrossFit L2" },
  { name: "Kabir Malhotra", role: "Mobility & Transformation", exp: "8 Yrs • Nutrition & Rehab" },
];

const SPACES = [
  {
    num: "01",
    label: "Strength Architecture",
    title: "The Iron Floor",
    desc: "Calibrated Olympic platforms, custom-milled racks, and zero-wait lifting bays bathed in architectural lighting.",
    meta: "6 Power Racks  •  50kg Calibrated Plates  •  05:30 – 22:30",
    crop: "object-center",
  },
  {
    num: "02",
    label: "Metabolic Conditioning",
    title: "The Turf Arena",
    desc: "A 25-meter sprint & sled runway engineered for high-output conditioning, kettlebell complexes, and coached WODs.",
    meta: "25m Pro Sled Track  •  Concept2 Ergs  •  Small-Group Batches",
    crop: "object-left",
  },
  {
    num: "03",
    label: "Acoustic Movement",
    title: "Studio & Recovery Loft",
    desc: "Club-grade sound meets mindful movement—Zumba, athletic mobility, and guided decompression sessions.",
    meta: "Acoustic Hardwood  •  Morning & Evening Slots  •  1-on-1 PT",
    crop: "object-right",
  },
];

const TIERS = [
  {
    id: "1m",
    duration: "1 Month",
    name: "Arena Access",
    price: "₹1,500",
    note: "Flexible monthly commitment",
    perks: ["Full Strength & Turf Access", "Luxury Locker & Rain Showers", "2-Day Advance Renewal Alerts"],
  },
  {
    id: "3m",
    duration: "3 Months",
    name: "Signature Quarterly",
    price: "₹4,000",
    note: "Most Selected • ₹1,333 / month",
    featured: true,
    perks: ["All-Access Floor + Studio Classes", "1 Private Body Composition Audit", "7-Day Travel Freeze Included", "Queued Renewal — Zero Lost Days"],
  },
  {
    id: "6m",
    duration: "6 Months",
    name: "Performance Club",
    price: "₹7,200",
    note: "Save ₹1,800 • ₹1,200 / month",
    perks: ["Unlimited Floor & Group Studio", "2 Personal Coaching Sessions", "Custom 12-Week Training Split", "15-Day Travel Freeze"],
  },
  {
    id: "12m",
    duration: "12 Months",
    name: "Black Tier Annual",
    price: "₹12,500",
    note: "Best Value • ₹1,041 / month",
    perks: ["All-Access VIP Club Privileges", "Monthly InBody & Strength Audits", "30-Day Freeze + Monthly Guest Pass", "Priority 1-on-1 Coaching Rates"],
  },
];

const slowReveal = {
  hidden: { opacity: 0, y: 28 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.85, ease: [0.16, 1, 0.3, 1] } },
};

export default function App() {
  const [portalMode, setPortalMode] = useState("public");
  const [memberData, setMemberData] = useState(null);
  const [preloaderDone, setPreloaderDone] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem("sweat_arena_theme") || "daylight");
  const isDark = theme === "midnight";

  function toggleTheme() {
    const next = isDark ? "daylight" : "midnight";
    setTheme(next);
    localStorage.setItem("sweat_arena_theme", next);
  }

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 24, restDelta: 0.001 });

  const [mobileMenu, setMobileMenu] = useState(false);
  const [trialOpen, setTrialOpen] = useState(false);
  const [trialDone, setTrialDone] = useState(false);
  const [trialErr, setTrialErr] = useState("");
  const [trialData, setTrialData] = useState({ name: "", phone: "", goal: "Strength & Architecture" });

  const [loginOpen, setLoginOpen] = useState(false);
  const [loginRole, setLoginRole] = useState("member");
  const [loginErr, setLoginErr] = useState("");
  const [loginForm, setLoginForm] = useState({ identifier: "", secret: "" });

  useEffect(() => {
    const timer = setTimeout(() => setPreloaderDone(true), 1050);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const resAdmin = await fetch("/api/auth/me");
        const adminJson = await resAdmin.json();
        if (adminJson.authenticated) {
          setPortalMode("admin");
          return;
        }
        const resMember = await fetch("/api/member/me");
        if (resMember.ok) {
          setMemberData(await resMember.json());
          setPortalMode("member");
        }
      } catch {
        // Stay on public site
      }
    })();
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setMemberData(null);
    setPortalMode("public");
  }

  async function handleTrialSubmit(e) {
    e.preventDefault();
    setTrialErr("");
    try {
      const res = await fetch("/api/public/trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(trialData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not submit");
      setTrialDone(true);
    } catch (err) {
      setTrialErr(err.message);
    }
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setLoginErr("");
    try {
      if (loginRole === "member") {
        const res = await fetch("/api/auth/member-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: loginForm.identifier, pin: loginForm.secret }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Login failed");
        const meRes = await fetch("/api/member/me");
        setMemberData(await meRes.json());
        setLoginOpen(false);
        setPortalMode("member");
      } else {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: loginForm.identifier, password: loginForm.secret }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Login failed");
        setLoginOpen(false);
        setPortalMode("admin");
      }
    } catch (err) {
      setLoginErr(err.message);
    }
  }

  if (portalMode === "member" && memberData) {
    return <MemberPortal member={memberData} onLogout={handleLogout} />;
  }

  if (portalMode === "admin") {
    return <AdminPortal onLogout={handleLogout} />;
  }

  return (
    <div
      className={`min-h-screen pb-20 transition-colors duration-300 md:pb-0 ${
        isDark
          ? "bg-[#050505] text-[#F5F3EE] selection:bg-[#C8B79F] selection:text-[#050505]"
          : "bg-[#F7F5F0] text-[#111111] selection:bg-[#9A7B4F] selection:text-white"
      }`}
    >
      {/* Top Scroll Progress Hairline */}
      <motion.div
        style={{ scaleX }}
        className="fixed left-0 right-0 top-0 z-50 h-[2px] origin-left bg-[#9A7B4F]"
      />

      {/* Cinematic Luxury Preloader Curtain */}
      <AnimatePresence>
        {!preloaderDone && (
          <motion.div
            initial={{ y: 0 }}
            exit={{ y: "-100%", transition: { duration: 0.75, ease: [0.16, 1, 0.3, 1] } }}
            className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#141414] px-6 text-center"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="font-serif-lux text-3xl tracking-[0.26em] text-[#F7F5F0] sm:text-5xl"
            >
              THE SWEAT ARENA
            </motion.div>
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.85, ease: "easeInOut" }}
              className="mt-5 h-[1px] w-40 origin-left bg-[#D4BC94]"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bright / Midnight Luxury Sticky Header */}
      <header
        className={`fixed left-0 right-0 top-0 z-40 border-b backdrop-blur-xl transition-colors duration-300 ${
          isDark ? "border-white/10 bg-[#050505]/80" : "border-black/10 bg-[#F7F5F0]/90"
        }`}
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-4 sm:px-10">
          <a href="#top" className="flex items-center gap-3.5">
            <img
              src="/assets/logo.jpg"
              alt="The Sweat Arena"
              className={`h-8 w-8 object-cover ${isDark ? "opacity-90" : "border border-black/10"}`}
            />
            <span className={`text-xs font-semibold uppercase tracking-[0.28em] ${isDark ? "text-[#F5F3EE]" : "text-[#111111]"}`}>
              The Sweat Arena
            </span>
          </a>

          <nav
            className={`hidden items-center gap-10 text-[11px] font-semibold uppercase tracking-[0.22em] md:flex ${
              isDark ? "text-white/65" : "text-[#111111]/65"
            }`}
          >
            <a href="#manifesto" className={`transition ${isDark ? "hover:text-[#C8B79F]" : "hover:text-[#9A7B4F]"}`}>Philosophy</a>
            <a href="#spaces" className={`transition ${isDark ? "hover:text-[#C8B79F]" : "hover:text-[#9A7B4F]"}`}>Spaces</a>
            <a href="#membership" className={`transition ${isDark ? "hover:text-[#C8B79F]" : "hover:text-[#9A7B4F]"}`}>Membership</a>
            <a href="#club" className={`transition ${isDark ? "hover:text-[#C8B79F]" : "hover:text-[#9A7B4F]"}`}>The Club</a>
          </nav>

          <div className="hidden items-center gap-4 md:flex">
            <button
              onClick={toggleTheme}
              title={isDark ? "Switch to Daylight Mode" : "Switch to Midnight Mode"}
              aria-label="Toggle Theme"
              className={`grid h-9 w-9 place-items-center border transition ${
                isDark
                  ? "border-white/15 text-[#C8B79F] hover:border-[#C8B79F]"
                  : "border-black/15 text-[#111111] hover:border-[#9A7B4F]"
              }`}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => {
                setLoginErr("");
                setLoginOpen(true);
              }}
              className={`text-[11px] font-semibold uppercase tracking-[0.2em] transition ${
                isDark ? "text-white/75 hover:text-white" : "text-[#111111]/80 hover:text-[#111111]"
              }`}
            >
              Portal
            </button>
            <button
              onClick={() => {
                setTrialDone(false);
                setTrialErr("");
                setTrialOpen(true);
              }}
              className={`px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] transition ${
                isDark
                  ? "border border-[#C8B79F]/60 text-[#C8B79F] hover:bg-[#C8B79F] hover:text-[#050505]"
                  : "bg-[#111111] text-[#F7F5F0] hover:bg-[#9A7B4F]"
              }`}
            >
              Book Visit
            </button>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <button
              onClick={toggleTheme}
              aria-label="Toggle Theme"
              className={`grid h-10 w-10 place-items-center border ${
                isDark ? "border-white/15 text-[#C8B79F]" : "border-black/15 text-[#111111]"
              }`}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => setMobileMenu((v) => !v)}
              className={`grid h-10 w-10 place-items-center border ${
                isDark ? "border-white/15 text-white" : "border-black/15 text-[#111111]"
              }`}
              aria-label="Menu"
            >
              {mobileMenu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenu && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-t border-black/10 bg-[#F7F5F0] px-5 py-6 md:hidden"
            >
              <div className="flex flex-col gap-4 text-xs font-semibold uppercase tracking-[0.22em] text-[#111111]/80">
                <a href="#manifesto" onClick={() => setMobileMenu(false)}>01. Philosophy</a>
                <a href="#spaces" onClick={() => setMobileMenu(false)}>02. Club Spaces</a>
                <a href="#membership" onClick={() => setMobileMenu(false)}>03. Membership</a>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <button
                    onClick={() => {
                      setMobileMenu(false);
                      setLoginOpen(true);
                    }}
                    className="min-h-[46px] border border-black/25 text-[11px] font-semibold uppercase tracking-[0.2em]"
                  >
                    Portal
                  </button>
                  <button
                    onClick={() => {
                      setMobileMenu(false);
                      setTrialDone(false);
                      setTrialOpen(true);
                    }}
                    className="min-h-[46px] bg-[#111111] text-[11px] font-semibold uppercase tracking-[0.2em] text-white"
                  >
                    Book Visit
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Luminous Daylight Studio Hero */}
      <section id="top" className="relative flex min-h-[92vh] items-end overflow-hidden bg-[#181818] pt-20">
        <div className="absolute inset-0 overflow-hidden">
          <img
            src="/assets/gym-hero.jpg"
            alt="The Sweat Arena"
            className="animate-ken-burns h-full w-full object-cover opacity-85 brightness-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/15" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-[1440px] px-5 pb-16 sm:px-10 sm:pb-24">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl"
          >
            <div className="font-mono-lux text-[11px] uppercase tracking-[0.3em] text-[#E6D3B3]">
              Performance Club  •  Open 05:30 Daily  •  4.7★ Rated
            </div>
            <h1 className="font-serif-lux mt-5 text-5xl font-medium leading-[0.98] tracking-tight text-white sm:text-7xl lg:text-[88px]">
              Where Discipline <br />
              <span className="italic text-[#E6D3B3]">Becomes Luxury.</span>
            </h1>
            <p className="mt-6 max-w-lg text-sm leading-relaxed text-white/85 sm:text-base">
              Architectural strength training, metabolic turf conditioning, and private coaching inside an uncompromising performance sanctuary.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <button
                onClick={() => {
                  setTrialDone(false);
                  setTrialErr("");
                  setTrialOpen(true);
                }}
                className="inline-flex min-h-[52px] items-center gap-3 bg-white px-8 text-[11px] font-bold uppercase tracking-[0.22em] text-[#111111] transition hover:bg-[#E6D3B3]"
              >
                Request Private Trial <ArrowUpRight className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  setLoginErr("");
                  setLoginOpen(true);
                }}
                className="inline-flex min-h-[52px] items-center border border-white/45 bg-black/25 px-7 text-[11px] font-semibold uppercase tracking-[0.22em] text-white backdrop-blur-sm transition hover:bg-white hover:text-[#111111]"
              >
                Member &amp; Admin Portal
              </button>
            </div>
          </motion.div>

          <a
            href="#manifesto"
            className="font-mono-lux mt-14 inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.28em] text-white/70 transition hover:text-[#E6D3B3]"
          >
            <ArrowDown className="h-3.5 w-3.5" /> Scroll to Explore
          </a>
        </div>
      </section>

      {/* Sunlit / Midnight Manifesto Band */}
      <section
        id="manifesto"
        className={`border-t py-24 transition-colors duration-300 sm:py-32 ${
          isDark ? "border-white/10 bg-[#050505]" : "border-black/10 bg-[#F7F5F0]"
        }`}
      >
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          variants={slowReveal}
          className="mx-auto max-w-5xl px-5 text-center sm:px-10"
        >
          <span className={`font-mono-lux text-[11px] uppercase tracking-[0.3em] ${isDark ? "text-[#C8B79F]" : "text-[#9A7B4F]"}`}>
            The Manifesto
          </span>
          <h2 className={`font-serif-lux mt-6 text-3xl font-medium leading-snug sm:text-5xl ${isDark ? "text-white" : "text-[#111111]"}`}>
            “Not a crowded commercial gym. A curated space for those who treat training as a daily ritual.”
          </h2>
          <div className={`mt-14 grid grid-cols-2 gap-px border sm:grid-cols-4 ${isDark ? "border-white/10 bg-white/10" : "border-black/15 bg-black/15"}`}>
            {[
              { k: "500+", v: "Active Members" },
              { k: "6,000", v: "Sq. Ft. Arena" },
              { k: "15+", v: "Master Coaches" },
              { k: "05:30", v: "Morning Opening" },
            ].map((s) => (
              <div key={s.v} className={`px-4 py-8 ${isDark ? "bg-[#050505]" : "bg-white"}`}>
                <div className={`font-serif-lux text-3xl font-semibold sm:text-4xl ${isDark ? "text-[#C8B79F]" : "text-[#9A7B4F]"}`}>{s.k}</div>
                <div className={`font-mono-lux mt-2 text-[10px] uppercase tracking-[0.22em] ${isDark ? "text-white/55" : "text-[#111111]/60"}`}>{s.v}</div>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* Third Space Alternating Editorial Spaces */}
      <section
        id="spaces"
        className={`border-t py-20 transition-colors duration-300 sm:py-28 ${
          isDark ? "border-white/10 bg-[#050505]" : "border-black/10 bg-white"
        }`}
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-10">
          <div className={`mb-16 flex flex-col justify-between gap-4 border-b pb-8 md:flex-row md:items-end ${isDark ? "border-white/10" : "border-black/10"}`}>
            <div>
              <span className={`font-mono-lux text-[11px] uppercase tracking-[0.3em] ${isDark ? "text-[#C8B79F]" : "text-[#9A7B4F]"}`}>
                Club Spaces
              </span>
              <h2 className={`font-serif-lux mt-3 text-4xl font-medium sm:text-6xl ${isDark ? "text-white" : "text-[#111111]"}`}>
                Three Distinct Worlds
              </h2>
            </div>
            <p className={`max-w-sm text-xs leading-relaxed ${isDark ? "text-white/60" : "text-[#111111]/60"}`}>
              Designed around natural daylight, acoustic energy, and zero equipment bottlenecks.
            </p>
          </div>

          <div className="space-y-20">
            {SPACES.map((sp, i) => (
              <motion.div
                key={sp.num}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.2 }}
                variants={slowReveal}
                className="grid items-center gap-8 lg:grid-cols-12 lg:gap-14"
              >
                <div className={`overflow-hidden border lg:col-span-7 ${isDark ? "border-white/10" : "border-black/10"} ${i % 2 === 1 ? "lg:order-2" : ""}`}>
                  <img
                    src="/assets/gym-hero.jpg"
                    alt={sp.title}
                    className={`h-72 w-full object-cover ${sp.crop} brightness-105 transition duration-700 hover:scale-105 sm:h-[420px]`}
                  />
                </div>
                <div className={`lg:col-span-5 ${i % 2 === 1 ? "lg:order-1" : ""}`}>
                  <div className={`font-mono-lux text-[11px] uppercase tracking-[0.28em] ${isDark ? "text-[#C8B79F]" : "text-[#9A7B4F]"}`}>
                    {sp.num} — {sp.label}
                  </div>
                  <h3 className={`font-serif-lux mt-3 text-3xl font-medium sm:text-5xl ${isDark ? "text-white" : "text-[#111111]"}`}>
                    {sp.title}
                  </h3>
                  <p className={`mt-4 text-sm leading-relaxed sm:text-base ${isDark ? "text-white/65" : "text-[#111111]/70"}`}>{sp.desc}</p>
                  <div className={`font-mono-lux mt-6 border-t pt-5 text-[11px] uppercase tracking-[0.18em] ${isDark ? "border-white/10 text-white/50" : "border-black/10 text-[#111111]/55"}`}>
                    {sp.meta}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Daily Club Rhythm & Coaches Band */}
      <section
        className={`border-t py-20 transition-colors duration-300 sm:py-28 ${
          isDark ? "border-white/10 bg-[#050505]" : "border-black/10 bg-[#F7F5F0]"
        }`}
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-10">
          <div className="grid gap-14 lg:grid-cols-12">
            {/* Daily Schedule */}
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              variants={slowReveal}
              className="lg:col-span-7"
            >
              <span className={`font-mono-lux text-[11px] uppercase tracking-[0.3em] ${isDark ? "text-[#C8B79F]" : "text-[#9A7B4F]"}`}>
                Daily Rhythm
              </span>
              <h2 className={`font-serif-lux mt-3 text-4xl font-medium sm:text-5xl ${isDark ? "text-white" : "text-[#111111]"}`}>
                Club Sessions
              </h2>

              <div className={`mt-8 divide-y border-y ${isDark ? "divide-white/10 border-white/10 bg-[#050505]" : "divide-black/10 border-black/10 bg-white"}`}>
                {RHYTHM_SESSIONS.map((s) => (
                  <div
                    key={s.time}
                    className={`flex flex-wrap items-center justify-between gap-4 px-4 py-5 transition ${
                      isDark ? "hover:bg-white/[0.02]" : "hover:bg-[#FAF9F6]"
                    }`}
                  >
                    <div className="flex items-baseline gap-6">
                      <span className={`font-mono-lux text-xs font-bold ${isDark ? "text-[#C8B79F]" : "text-[#9A7B4F]"}`}>{s.time}</span>
                      <div>
                        <div className={`font-serif-lux text-xl sm:text-2xl ${isDark ? "text-white" : "text-[#111111]"}`}>{s.name}</div>
                        <div className={`font-mono-lux mt-1 text-[10px] uppercase tracking-[0.2em] ${isDark ? "text-white/45" : "text-[#111111]/55"}`}>
                          {s.zone} • {s.intensity}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setTrialData({ ...trialData, goal: s.name });
                        setTrialDone(false);
                        setTrialErr("");
                        setTrialOpen(true);
                      }}
                      className={`border px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] transition ${
                        isDark
                          ? "border-white/20 text-white/80 hover:border-[#C8B79F] hover:text-[#C8B79F]"
                          : "border-black/20 text-[#111111] hover:border-[#111111] hover:bg-[#111111] hover:text-white"
                      }`}
                    >
                      Reserve
                    </button>
                  </div>
                ))}
              </div>
            </motion.div>

            {/* Leadership & Coaches */}
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              variants={slowReveal}
              className="lg:col-span-5"
            >
              <span className={`font-mono-lux text-[11px] uppercase tracking-[0.3em] ${isDark ? "text-[#C8B79F]" : "text-[#9A7B4F]"}`}>
                Leadership
              </span>
              <h2 className={`font-serif-lux mt-3 text-4xl font-medium sm:text-5xl ${isDark ? "text-white" : "text-[#111111]"}`}>
                Master Coaches
              </h2>

              <div className="mt-8 space-y-4">
                {COACHES.map((c, idx) => (
                  <div
                    key={c.name}
                    className={`flex items-center justify-between border p-5 transition ${
                      isDark
                        ? "border-white/10 bg-[#0A0A0A] hover:border-[#C8B79F]/40"
                        : "border-black/10 bg-white hover:border-[#9A7B4F]"
                    }`}
                  >
                    <div>
                      <div className={`font-mono-lux text-[10px] uppercase tracking-[0.22em] ${isDark ? "text-[#C8B79F]" : "text-[#9A7B4F]"}`}>
                        0{idx + 1} — {c.role}
                      </div>
                      <div className={`font-serif-lux mt-1 text-2xl ${isDark ? "text-white" : "text-[#111111]"}`}>{c.name}</div>
                      <div className={`mt-1 text-xs ${isDark ? "text-white/50" : "text-[#111111]/60"}`}>{c.exp}</div>
                    </div>
                    <ArrowUpRight className={`h-4 w-4 ${isDark ? "text-white/30" : "text-[#111111]/35"}`} />
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Architectural Membership Table (Rich Charcoal Contrast) */}
      <section id="membership" className="border-t border-black/10 bg-[#161616] py-24 text-[#F7F5F0] sm:py-32">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-10">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            variants={slowReveal}
            className="mb-14 max-w-2xl"
          >
            <span className="font-mono-lux text-[11px] uppercase tracking-[0.3em] text-[#C8B79F]">
              Membership Privileges
            </span>
            <h2 className="font-serif-lux mt-3 text-4xl font-medium text-white sm:text-6xl">
              Transparent Tiers
            </h2>
            <p className="mt-4 text-sm text-white/60">
              Renewing early automatically queues your new cycle after your current expiry date—preserving every single day.
            </p>
          </motion.div>

          <div className="grid gap-px border border-white/15 bg-white/15 md:grid-cols-2 lg:grid-cols-4">
            {TIERS.map((tier) => (
              <div
                key={tier.id}
                className={`flex flex-col justify-between p-8 transition ${
                  tier.featured ? "bg-[#11100E]" : "bg-[#050505] hover:bg-[#0B0B0B]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono-lux text-[10px] uppercase tracking-[0.25em] text-[#C8B79F]">
                      {tier.duration}
                    </span>
                    {tier.featured && (
                      <span className="border border-[#C8B79F]/40 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-[#C8B79F]">
                        Signature
                      </span>
                    )}
                  </div>
                  <h3 className="font-serif-lux mt-3 text-2xl font-medium text-white">{tier.name}</h3>
                  <div className="font-serif-lux mt-6 text-4xl font-semibold text-white">{tier.price}</div>
                  <div className="font-mono-lux mt-1 text-[10px] uppercase tracking-[0.18em] text-white/50">
                    {tier.note}
                  </div>

                  <ul className="mt-8 space-y-3 border-t border-white/10 pt-6 text-xs leading-relaxed text-white/75">
                    {tier.perks.map((p) => (
                      <li key={p} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8B79F]" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  onClick={() => {
                    setTrialDone(false);
                    setTrialErr("");
                    setTrialOpen(true);
                  }}
                  className={`mt-10 min-h-[48px] w-full text-[11px] font-semibold uppercase tracking-[0.22em] transition ${
                    tier.featured
                      ? "bg-[#C8B79F] text-[#050505] hover:bg-white"
                      : "border border-white/20 text-white hover:border-[#C8B79F] hover:text-[#C8B79F]"
                  }`}
                >
                  Apply for {tier.duration}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bright / Midnight Architectural Footer */}
      <footer
        id="club"
        className={`border-t py-16 transition-colors duration-300 ${
          isDark ? "border-white/10 bg-[#050505] text-[#F5F3EE]" : "border-black/10 bg-[#F7F5F0] text-[#111111]"
        }`}
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-10">
          <div className="grid gap-10 md:grid-cols-3">
            <div>
              <div className={`font-mono-lux text-[10px] uppercase tracking-[0.25em] ${isDark ? "text-[#C8B79F]" : "text-[#9A7B4F]"}`}>
                Club Hours
              </div>
              <p className={`mt-3 text-sm font-medium ${isDark ? "text-white/80" : "text-[#111111]"}`}>Mon – Sat: 05:30 AM – 10:30 PM</p>
              <p className={`mt-1 text-sm ${isDark ? "text-white/55" : "text-[#111111]/65"}`}>Sunday: 07:00 AM – 01:00 PM</p>
            </div>
            <div>
              <div className={`font-mono-lux text-[10px] uppercase tracking-[0.25em] ${isDark ? "text-[#C8B79F]" : "text-[#9A7B4F]"}`}>
                Location
              </div>
              <p className={`mt-3 text-sm font-medium ${isDark ? "text-white/80" : "text-[#111111]"}`}>The Sweat Arena Performance Club</p>
              <p className={`mt-1 text-sm ${isDark ? "text-white/55" : "text-[#111111]/65"}`}>Automated Member &amp; Renewal Concierge</p>
            </div>
            <div className="flex flex-wrap items-start gap-3 md:justify-end">
              <button
                onClick={() => {
                  setTrialDone(false);
                  setTrialOpen(true);
                }}
                className={`min-h-[46px] px-6 text-[11px] font-bold uppercase tracking-[0.2em] transition ${
                  isDark ? "bg-[#F5F3EE] text-[#050505] hover:bg-[#C8B79F]" : "bg-[#111111] text-white hover:bg-[#9A7B4F]"
                }`}
              >
                Book Trial
              </button>
              <button
                onClick={() => {
                  setLoginErr("");
                  setLoginOpen(true);
                }}
                className={`min-h-[46px] border px-6 text-[11px] font-semibold uppercase tracking-[0.2em] transition ${
                  isDark ? "border-white/25 text-white hover:border-[#C8B79F]" : "border-black/25 text-[#111111] hover:border-[#111111]"
                }`}
              >
                Member / Admin Portal
              </button>
            </div>
          </div>

          <div className={`font-serif-lux mt-16 border-t pt-8 text-center text-4xl tracking-[0.18em] sm:text-7xl ${isDark ? "border-white/10 text-white/20" : "border-black/10 text-[#111111]/20"}`}>
            THE SWEAT ARENA
          </div>
          <div className={`font-mono-lux mt-6 flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-[0.22em] ${isDark ? "text-white/40" : "text-[#111111]/55"}`}>
            <span>© {new Date().getFullYear()} The Sweat Arena</span>
            <a href="#top" className={`inline-flex items-center gap-1.5 transition ${isDark ? "text-white/60 hover:text-[#C8B79F]" : "text-[#111111]/75 hover:text-[#9A7B4F]"}`}>
              Back to Top <ArrowUp className="h-3 w-3" />
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Sticky Luxury Action Bar */}
      <div
        className={`fixed bottom-0 left-0 right-0 z-40 grid grid-cols-2 border-t backdrop-blur-xl md:hidden ${
          isDark ? "border-white/15 bg-[#050505]/95" : "border-black/15 bg-white/95"
        }`}
      >
        <button
          onClick={() => {
            setLoginErr("");
            setLoginOpen(true);
          }}
          className={`min-h-[54px] border-r text-[11px] font-semibold uppercase tracking-[0.22em] ${
            isDark ? "border-white/15 text-white" : "border-black/15 text-[#111111]"
          }`}
        >
          Portal Sign In
        </button>
        <button
          onClick={() => {
            setTrialDone(false);
            setTrialErr("");
            setTrialOpen(true);
          }}
          className={`min-h-[54px] text-[11px] font-bold uppercase tracking-[0.22em] ${
            isDark ? "bg-[#C8B79F] text-[#050505]" : "bg-[#111111] text-white"
          }`}
        >
          Book Trial
        </button>
      </div>

      {/* Book Private Trial Modal */}
      <AnimatePresence>
        {trialOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-md"
            onClick={() => setTrialOpen(false)}
          >
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md border border-white/15 bg-[#0A0A0A] p-7 text-white"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono-lux text-[10px] uppercase tracking-[0.25em] text-[#C8B79F]">
                    Private Visit
                  </span>
                  <h3 className="font-serif-lux mt-1 text-3xl font-medium">Request a Trial</h3>
                </div>
                <button onClick={() => setTrialOpen(false)} className="p-1 text-white/50 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {trialDone ? (
                <div className="mt-6 border border-[#C8B79F]/30 bg-[#11100E] p-6 text-center">
                  <Check className="mx-auto h-7 w-7 text-[#C8B79F]" />
                  <h4 className="font-serif-lux mt-3 text-2xl">Invitation Confirmed</h4>
                  <p className="mt-2 text-xs leading-relaxed text-white/65">
                    Your inquiry is saved with our concierge. We will reach out to {trialData.phone} shortly.
                  </p>
                  <button
                    onClick={() => setTrialOpen(false)}
                    className="mt-5 min-h-[46px] w-full bg-[#C8B79F] text-[11px] font-bold uppercase tracking-[0.22em] text-[#050505]"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <form onSubmit={handleTrialSubmit} className="mt-6 space-y-4">
                  {trialErr && <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">{trialErr}</div>}
                  <input
                    type="text"
                    required
                    placeholder="Full Name *"
                    value={trialData.name}
                    onChange={(e) => setTrialData({ ...trialData, name: e.target.value })}
                    className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base text-white outline-none focus:border-[#C8B79F]"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Mobile Number *"
                    value={trialData.phone}
                    onChange={(e) => setTrialData({ ...trialData, phone: e.target.value })}
                    className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base text-white outline-none focus:border-[#C8B79F]"
                  />
                  <select
                    value={trialData.goal}
                    onChange={(e) => setTrialData({ ...trialData, goal: e.target.value })}
                    className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base text-white outline-none focus:border-[#C8B79F]"
                  >
                    <option>Strength &amp; Architecture</option>
                    <option>Metabolic Conditioning</option>
                    <option>Personal Coaching</option>
                  </select>
                  <button
                    type="submit"
                    className="min-h-[50px] w-full bg-[#C8B79F] text-[11px] font-bold uppercase tracking-[0.22em] text-[#050505] transition hover:bg-white"
                  >
                    Confirm Request
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Role-Based Portal Login Modal */}
      <AnimatePresence>
        {loginOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-md"
            onClick={() => setLoginOpen(false)}
          >
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md border border-white/15 bg-[#0A0A0A] p-7 text-white"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono-lux text-[10px] uppercase tracking-[0.25em] text-[#C8B79F]">
                    The Sweat Arena
                  </span>
                  <h3 className="font-serif-lux mt-1 text-3xl font-medium">Club Portal</h3>
                </div>
                <button onClick={() => setLoginOpen(false)} className="p-1 text-white/50 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-2 border border-white/15">
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("member");
                    setLoginErr("");
                    setLoginForm({ identifier: "", secret: "" });
                  }}
                  className={`flex min-h-[42px] items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] transition ${
                    loginRole === "member" ? "bg-[#C8B79F] text-[#050505]" : "text-white/60"
                  }`}
                >
                  <User className="h-3.5 w-3.5" /> Member
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("admin");
                    setLoginErr("");
                    setLoginForm({ identifier: "", secret: "" });
                  }}
                  className={`flex min-h-[42px] items-center justify-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] transition ${
                    loginRole === "admin" ? "bg-[#C8B79F] text-[#050505]" : "text-white/60"
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Admin
                </button>
              </div>

              <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                {loginErr && <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">{loginErr}</div>}
                <input
                  type={loginRole === "member" ? "tel" : "text"}
                  required
                  placeholder={loginRole === "member" ? "Registered Mobile (e.g. 9876543210)" : "Owner Username (admin)"}
                  value={loginForm.identifier}
                  onChange={(e) => setLoginForm({ ...loginForm, identifier: e.target.value })}
                  className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base text-white outline-none focus:border-[#C8B79F]"
                />
                <input
                  type="password"
                  required
                  placeholder={loginRole === "member" ? "4-Digit PIN (last 4 digits)" : "Password (gym1234)"}
                  value={loginForm.secret}
                  onChange={(e) => setLoginForm({ ...loginForm, secret: e.target.value })}
                  className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base text-white outline-none focus:border-[#C8B79F]"
                />
                <button
                  type="submit"
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 bg-[#F5F3EE] text-[11px] font-bold uppercase tracking-[0.22em] text-[#050505] transition hover:bg-[#C8B79F]"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {loginRole === "member" ? "Enter Member Portal" : "Enter Admin CRM"}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
