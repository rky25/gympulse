import { useEffect, useState } from "react";
import { AnimatePresence, motion, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowDown, ArrowUp, ArrowUpRight, Check, Fingerprint, HeartPulse, Lock, Menu, Moon, ShieldCheck, Sun, User, X } from "lucide-react";
import MemberPortal from "./components/MemberPortal.jsx";
import AdminPortal from "./components/AdminPortal.jsx";

const GYM_WHATSAPP_NUMBER = "919876543210"; // Replace with gym owner's WhatsApp number

const HERO_SLIDES = [
  {
    image: "/assets/hero-unisex.jpg",
    pos: "object-[50%_22%]",
    sub: "Deoghar • Open Until 9:30 PM",
    title: "Where Discipline Becomes Luxury",
  },
  {
    image: "/assets/space-iron.jpg",
    pos: "object-center",
    sub: "01 • Strength & Hypertrophy",
    title: "Built For Relentless Performance",
  },
  {
    image: "/assets/space-turf.jpg",
    pos: "object-center",
    sub: "02 • HYROX & Turf Arena",
    title: "Train Together. Push Further.",
  },
  {
    image: "/assets/space-studio.jpg",
    pos: "object-center",
    sub: "03 • Zumba, Yoga & Mobility",
    title: "Movement, Rhythm & Recovery",
  },
];

const SAFETY_CARDS = [
  {
    icon: ShieldCheck,
    title: "CCTV security",
    desc: "CCTV monitoring supports security across the gym floor and entrances.",
  },
  {
    icon: Fingerprint,
    title: "Verified attendance",
    desc: "Structured check-in helps the team keep track of member visits cleanly.",
  },
  {
    icon: HeartPulse,
    title: "Women-friendly environment",
    desc: "Train in a welcoming community where respect, courtesy and good etiquette matter.",
  },
];

const GYM_ETIQUETTE = [
  "Indoor shoes are mandatory. If you do not have indoor shoes, wear socks.",
  "Using a towel is mandatory.",
  "Re-rack the weights after use.",
  "Switch off the fans after use.",
  "Keep bags and personal belongings on the rack.",
  "Keep your shoes inside, near reception—not in front of the stairs.",
];

const RHYTHM_SESSIONS = [
  { time: "05:30 AM", name: "Early Iron & Hypertrophy", zone: "The Iron Floor", intensity: "Open Floor" },
  { time: "07:30 AM", name: "HYROX & Functional Turf", zone: "The Turf Arena", intensity: "High Output" },
  { time: "06:30 PM", name: "Zumba, Yoga & Mobility", zone: "Studio & Recovery", intensity: "Cardio & Flow" },
  { time: "08:00 PM", name: "Evening Strength & PT", zone: "The Iron Floor", intensity: "Coach Assisted" },
];

const COACHES = [
  { name: "Vikramaditya Rao", role: "Head of Strength", exp: "9 Yrs • CSCS Certified" },
  { name: "Meera Kulkarni", role: "HYROX & Turf Lead", exp: "7 Yrs • CrossFit L2" },
  { name: "Kabir Malhotra", role: "Yoga, Mobility & Nutrition", exp: "8 Yrs • Rehab Specialist" },
];

const SPACES = [
  {
    num: "01",
    label: "Strength & Cardio",
    title: "The Iron Floor",
    desc: "Calibrated Olympic platforms, custom-milled racks, and commercial cardio zones with zero-wait lifting bays.",
    meta: "6 Power Racks  •  50kg Calibrated Plates  •  05:30 – 21:30",
    image: "/assets/space-iron.jpg",
    crop: "object-center",
  },
  {
    num: "02",
    label: "HYROX & Conditioning",
    title: "The Turf Arena",
    desc: "A 25-meter sprint & sled runway engineered for HYROX prep, kettlebell complexes, and coached functional WODs.",
    meta: "25m Pro Sled Track  •  Concept2 Ergs  •  Small-Group Batches",
    image: "/assets/space-turf.jpg",
    crop: "object-center",
  },
  {
    num: "03",
    label: "Zumba, Yoga & Recovery",
    title: "Studio & Recovery Loft",
    desc: "Club-grade sound meets mindful movement—Zumba, power yoga, mobility, and 1-on-1 personal training.",
    meta: "Acoustic Hardwood  •  Women-Friendly Studio  •  1-on-1 PT",
    image: "/assets/space-studio.jpg",
    crop: "object-center",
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
  const [heroIdx, setHeroIdx] = useState(0);
  const [theme, setTheme] = useState(() => localStorage.getItem("sweat_arena_theme") || "midnight");
  const isDark = theme === "midnight";

  function toggleTheme() {
    const next = isDark ? "daylight" : "midnight";
    setTheme(next);
    localStorage.setItem("sweat_arena_theme", next);
  }

  const { scrollYProgress, scrollY } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 24, restDelta: 0.001 });
  const heroParallaxY = useTransform(scrollY, [0, 600], [0, 70]);

  useEffect(() => {
    const id = setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5000);
    return () => clearInterval(id);
  }, []);

  const [mobileMenu, setMobileMenu] = useState(false);
  const [trialOpen, setTrialOpen] = useState(false);
  const [trialDone, setTrialDone] = useState(false);
  const [trialErr, setTrialErr] = useState("");
  const [trialData, setTrialData] = useState({ name: "", phone: "", goal: "Strength & Architecture" });

  const [loginOpen, setLoginOpen] = useState(false);
  const [loginRole, setLoginRole] = useState("member");
  const [loginErr, setLoginErr] = useState("");
  const [loginForm, setLoginForm] = useState({ identifier: "", secret: "" });
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtpHint, setDemoOtpHint] = useState("");
  const [bmiHeight, setBmiHeight] = useState(172);
  const [bmiWeight, setBmiWeight] = useState(72);

  const bmiValue = bmiHeight > 0 ? +(bmiWeight / ((bmiHeight / 100) ** 2)).toFixed(1) : 0;
  const bmiCategory =
    bmiValue < 18.5
      ? { label: "Underweight", rec: "Strength & Hypertrophy + Nutrition" }
      : bmiValue < 25
      ? { label: "Optimal Fit", rec: "HYROX & Functional Conditioning" }
      : bmiValue < 30
      ? { label: "Fat Loss Focus", rec: "Zumba, Cardio & Turf Conditioning" }
      : { label: "Guided Transformation", rec: "1-on-1 Personal Coaching" };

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
      if (!res.ok) {
        const msg = Array.isArray(data.detail)
          ? (data.detail[0]?.msg || "Invalid input").replace(/^Value error,\s*/i, "")
          : data.detail || "Could not submit";
        throw new Error(msg);
      }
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
        if (!otpSent) {
          const res = await fetch("/api/auth/member-otp/request", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phone: loginForm.identifier }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.detail || "Could not send code");
          setOtpSent(true);
          setDemoOtpHint(data.demo_otp ? `Demo Verification Code: ${data.demo_otp}` : data.message);
          return;
        }
        const res = await fetch("/api/auth/member-otp/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: loginForm.identifier, otp: loginForm.secret }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Invalid code");
        const meRes = await fetch("/api/member/me");
        setMemberData(await meRes.json());
        setLoginOpen(false);
        setOtpSent(false);
        setDemoOtpHint("");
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
    return <MemberPortal member={memberData} isDark={isDark} onToggleTheme={toggleTheme} onLogout={handleLogout} />;
  }

  if (portalMode === "admin") {
    return <AdminPortal isDark={isDark} onToggleTheme={toggleTheme} onLogout={handleLogout} />;
  }

  return (
    <div
      className={`min-h-screen overflow-x-hidden pb-20 transition-colors duration-300 md:pb-0 ${
        isDark
          ? "bg-[#050505] text-[#F5F3EE] selection:bg-[#E5C99B] selection:text-[#050505]"
          : "bg-[#F7F5F0] text-[#111111] selection:bg-[#8C6D3F] selection:text-white"
      }`}
    >
      {/* Top Scroll Progress Hairline */}
      <motion.div
        style={{ scaleX }}
        className="fixed left-0 right-0 top-0 z-50 h-[2px] origin-left bg-[#8C6D3F]"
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

      {/* Cult-Style Ultra-Clean Single-Row Header */}
      <header
        className={`fixed left-0 right-0 top-0 z-40 border-b backdrop-blur-xl transition-colors duration-300 ${
          isDark ? "border-white/10 bg-[#121318]/90" : "border-black/10 bg-[#F7F5F0]/90"
        }`}
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-3.5 sm:px-10">
          <a href="#top" className="flex items-center gap-3">
            <img
              src="/assets/logo.jpg"
              alt="The Sweat Arena"
              className={`h-8 w-8 rounded-lg object-cover ${isDark ? "opacity-95" : "border border-black/10"}`}
            />
            <span className={`text-xs font-bold uppercase tracking-[0.22em] ${isDark ? "text-white" : "text-[#111111]"}`}>
              The Sweat Arena
            </span>
          </a>

          <nav
            className={`hidden items-center gap-9 text-xs font-semibold uppercase tracking-[0.16em] md:flex ${
              isDark ? "text-white/80" : "text-[#111111]/75"
            }`}
          >
            <a href="#top" className={`transition ${isDark ? "hover:text-white" : "hover:text-[#111111]"}`}>Home</a>
            <a href="#membership" className={`transition ${isDark ? "hover:text-white" : "hover:text-[#111111]"}`}>Memberships</a>
            <a href="#spaces" className={`transition ${isDark ? "hover:text-white" : "hover:text-[#111111]"}`}>Club Spaces</a>
            <a href="#club" className={`transition ${isDark ? "hover:text-white" : "hover:text-[#111111]"}`}>Visit Us</a>
          </nav>

          <div className="hidden items-center gap-4 md:flex">
            <a
              href="https://share.google/FjlOYXryLZPgb58ua"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] transition ${
                isDark ? "text-white/85 hover:text-[#E5C99B]" : "text-[#111111]/85 hover:text-[#8C6D3F]"
              }`}
            >
              Deoghar
            </a>
            <button
              onClick={toggleTheme}
              title={isDark ? "Switch to Daylight Mode" : "Switch to Midnight Mode"}
              aria-label="Toggle Theme"
              className={`grid h-9 w-9 place-items-center rounded-full border transition ${
                isDark
                  ? "border-white/20 text-[#E5C99B] hover:border-white"
                  : "border-black/20 text-[#111111] hover:border-[#8C6D3F]"
              }`}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => {
                setLoginErr("");
                setLoginOpen(true);
              }}
              title="Member & Admin Portal"
              aria-label="Member & Admin Portal"
              className={`grid h-9 w-9 place-items-center rounded-full border transition ${
                isDark
                  ? "border-white/25 bg-white/5 text-white hover:border-[#E5C99B] hover:text-[#E5C99B]"
                  : "border-black/20 bg-white text-[#111111] hover:border-[#8C6D3F]"
              }`}
            >
              <User className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <button
              onClick={toggleTheme}
              aria-label="Toggle Theme"
              className={`grid h-10 w-10 place-items-center border ${
                isDark ? "border-white/15 text-[#E5C99B]" : "border-black/15 text-[#111111]"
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
                    className="min-h-[46px] border border-black/25 text-xs font-semibold font-semibold uppercase tracking-[0.2em]"
                  >
                    Portal
                  </button>
                  <button
                    onClick={() => {
                      setMobileMenu(false);
                      setTrialDone(false);
                      setTrialOpen(true);
                    }}
                    className="min-h-[46px] bg-[#111111] text-xs font-semibold font-semibold uppercase tracking-[0.2em] text-white"
                  >
                    Book Visit
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Cult-Style Cinematic Moving Hero Reel */}
      <section id="top" className="relative flex min-h-[460px] items-end justify-center overflow-hidden bg-black pt-16 sm:min-h-[600px] md:min-h-[88vh]">
        <motion.div style={{ y: heroParallaxY }} className="absolute inset-0">
          <AnimatePresence mode="sync">
            <motion.img
              key={HERO_SLIDES[heroIdx].image}
              src={HERO_SLIDES[heroIdx].image}
              alt={HERO_SLIDES[heroIdx].title}
              initial={{ opacity: 0, scale: 1.07 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
              className={`absolute inset-0 h-full w-full object-cover ${HERO_SLIDES[heroIdx].pos} brightness-105`}
            />
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        </motion.div>

        <div className="relative z-10 w-full max-w-4xl px-5 pb-10 text-center sm:pb-14 md:pb-20">
          <AnimatePresence mode="wait">
            <motion.div
              key={heroIdx}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            >
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E5C99B] sm:text-sm">
                {HERO_SLIDES[heroIdx].sub}
              </p>
              <h1 className="font-serif-lux mt-2 text-3xl font-bold tracking-tight text-white drop-shadow-md sm:text-5xl md:text-6xl">
                {HERO_SLIDES[heroIdx].title}
              </h1>
            </motion.div>
          </AnimatePresence>

          {/* Animated Story-Style Progress Bars */}
          <div className="mx-auto mt-6 flex max-w-xs items-center gap-2">
            {HERO_SLIDES.map((slide, idx) => (
              <button
                key={slide.sub}
                onClick={() => setHeroIdx(idx)}
                aria-label={`Slide ${idx + 1}`}
                className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-white/25"
              >
                {idx === heroIdx && (
                  <motion.span
                    key={`prog-${heroIdx}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 5, ease: "linear" }}
                    className="absolute inset-0 origin-left bg-[#E5C99B]"
                  />
                )}
                {idx < heroIdx && <span className="absolute inset-0 bg-white/70" />}
              </button>
            ))}
          </div>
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
          <span className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.3em] ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
            The Manifesto
          </span>
          <h2 className={`font-serif-lux mt-6 text-3xl font-bold leading-snug sm:text-5xl ${isDark ? "text-white" : "text-[#111111]"}`}>
            “Not a crowded commercial gym. A curated space for those who treat training as a daily ritual.”
          </h2>
          <div className={`mt-12 grid grid-cols-2 gap-px border sm:grid-cols-4 ${isDark ? "border-white/10 bg-white/10" : "border-black/15 bg-black/15"}`}>
            {[
              { k: "500+", v: "Active Members" },
              { k: "6,000", v: "Sq. Ft. Arena" },
              { k: "15+", v: "Master Coaches" },
              { k: "05:30", v: "Morning Opening" },
            ].map((s) => (
              <div key={s.v} className={`px-4 py-7 ${isDark ? "bg-[#050505]" : "bg-white"}`}>
                <div className={`font-serif-lux text-3xl font-semibold sm:text-4xl ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>{s.k}</div>
                <div className={`font-mono-lux mt-2 text-xs font-semibold uppercase tracking-[0.22em] ${isDark ? "text-zinc-300" : "text-[#111111]/60"}`}>{s.v}</div>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* Train With Confidence — Safety & Gym Etiquette Section */}
      <section
        className={`border-t py-16 transition-colors duration-300 sm:py-20 ${
          isDark ? "border-white/10 bg-[#0A0A0A]" : "border-black/10 bg-white"
        }`}
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-10">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <span className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.26em] ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
                Train With Confidence
              </span>
              <h2 className={`font-serif-lux mt-3 text-3xl font-bold leading-tight sm:text-5xl ${isDark ? "text-white" : "text-[#111111]"}`}>
                A welcoming space. <br />A respectful community.
              </h2>
            </div>
            <p className={`text-sm font-medium leading-relaxed lg:col-span-5 ${isDark ? "text-zinc-300" : "text-[#111111]/70"}`}>
              A women-friendly gym with CCTV security, verified attendance, and a shared commitment to a considerate training environment.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {SAFETY_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className={`border p-6 transition ${
                    isDark
                      ? "border-white/10 bg-[#111111] hover:border-[#E5C99B]/40"
                      : "border-black/10 bg-[#F7F5F0] hover:border-[#8C6D3F]"
                  }`}
                >
                  <Icon className={`h-6 w-6 ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`} />
                  <h3 className={`font-serif-lux mt-5 text-lg font-bold ${isDark ? "text-white" : "text-[#111111]"}`}>
                    {card.title}
                  </h3>
                  <p className={`mt-2 text-sm font-medium leading-relaxed ${isDark ? "text-zinc-300" : "text-[#111111]/70"}`}>
                    {card.desc}
                  </p>
                </div>
              );
            })}
          </div>

          <div
            className={`mt-6 border p-6 sm:p-8 ${
              isDark
                ? "border-[#E5C99B]/25 bg-gradient-to-br from-[#17140E] to-[#0D0D0D]"
                : "border-[#8C6D3F]/25 bg-[#FAF7F2]"
            }`}
          >
            <div className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.22em] ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
              Notice • For All Members
            </div>
            <h3 className={`font-serif-lux mt-2 text-xl font-bold sm:text-2xl ${isDark ? "text-white" : "text-[#111111]"}`}>
              Small habits. A better gym for everyone.
            </h3>
            <div className="mt-5 grid gap-x-8 gap-y-3 md:grid-cols-2">
              {GYM_ETIQUETTE.map((rule, idx) => (
                <div key={rule} className="flex items-baseline gap-2.5 text-sm font-medium">
                  <span className={`font-bold ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>{idx + 1}.</span>
                  <span className={isDark ? "text-zinc-200" : "text-[#111111]/85"}>{rule}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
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
              <span className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.3em] ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
                Club Spaces
              </span>
              <h2 className={`font-serif-lux mt-3 text-4xl font-bold sm:text-6xl ${isDark ? "text-white" : "text-[#111111]"}`}>
                Three Distinct Worlds
              </h2>
            </div>
            <p className={`max-w-sm text-sm font-medium leading-relaxed ${isDark ? "text-zinc-300" : "text-[#111111]/60"}`}>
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
                    src={sp.image}
                    alt={sp.title}
                    className={`h-72 w-full object-cover ${sp.crop} brightness-105 transition duration-700 hover:scale-105 sm:h-[420px]`}
                  />
                </div>
                <div className={`lg:col-span-5 ${i % 2 === 1 ? "lg:order-1" : ""}`}>
                  <div className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.28em] ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
                    {sp.num} — {sp.label}
                  </div>
                  <h3 className={`font-serif-lux mt-3 text-3xl font-bold sm:text-5xl ${isDark ? "text-white" : "text-[#111111]"}`}>
                    {sp.title}
                  </h3>
                  <p className={`mt-4 text-sm leading-relaxed sm:text-base ${isDark ? "text-zinc-200" : "text-[#111111]/70"}`}>{sp.desc}</p>
                  <div className={`font-mono-lux mt-6 border-t pt-5 text-xs font-semibold uppercase tracking-[0.18em] ${isDark ? "border-white/10 text-zinc-400" : "border-black/10 text-[#111111]/55"}`}>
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
              <span className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.3em] ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
                Daily Rhythm
              </span>
              <h2 className={`font-serif-lux mt-3 text-4xl font-bold sm:text-5xl ${isDark ? "text-white" : "text-[#111111]"}`}>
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
                      <span className={`font-mono-lux text-xs font-bold ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>{s.time}</span>
                      <div>
                        <div className={`font-serif-lux text-xl sm:text-2xl ${isDark ? "text-white" : "text-[#111111]"}`}>{s.name}</div>
                        <div className={`font-mono-lux mt-1 text-xs font-semibold uppercase tracking-[0.2em] ${isDark ? "text-zinc-400" : "text-[#111111]/55"}`}>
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
                      className={`border px-4 py-2 text-xs font-semibold font-semibold uppercase tracking-[0.2em] transition ${
                        isDark
                          ? "border-white/20 text-white/80 hover:border-[#E5C99B] hover:text-[#E5C99B]"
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
              <span className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.3em] ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
                Leadership
              </span>
              <h2 className={`font-serif-lux mt-3 text-4xl font-bold sm:text-5xl ${isDark ? "text-white" : "text-[#111111]"}`}>
                Master Coaches
              </h2>

              <div className="mt-8 space-y-4">
                {COACHES.map((c, idx) => (
                  <div
                    key={c.name}
                    className={`flex items-center justify-between border p-5 transition ${
                      isDark
                        ? "border-white/10 bg-[#0A0A0A] hover:border-[#E5C99B]/40"
                        : "border-black/10 bg-white hover:border-[#8C6D3F]"
                    }`}
                  >
                    <div>
                      <div className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.22em] ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
                        0{idx + 1} — {c.role}
                      </div>
                      <div className={`font-serif-lux mt-1 text-2xl ${isDark ? "text-white" : "text-[#111111]"}`}>{c.name}</div>
                      <div className={`mt-1 text-xs ${isDark ? "text-zinc-400" : "text-[#111111]/60"}`}>{c.exp}</div>
                    </div>
                    <ArrowUpRight className={`h-4 w-4 ${isDark ? "text-white/30" : "text-[#111111]/35"}`} />
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Interactive BMI & Program Finder (Compact) */}
      <section
        className={`border-t py-14 transition-colors duration-300 ${
          isDark ? "border-white/10 bg-[#080808]" : "border-black/10 bg-white"
        }`}
      >
        <div className="mx-auto grid max-w-[1440px] gap-8 px-5 sm:px-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <span className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.28em] ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
              Quick Assessment
            </span>
            <h2 className={`font-serif-lux mt-2 text-3xl font-bold sm:text-4xl ${isDark ? "text-white" : "text-[#111111]"}`}>
              BMI &amp; Program Finder
            </h2>
            <p className={`mt-2 text-sm font-medium ${isDark ? "text-zinc-300" : "text-[#111111]/65"}`}>
              Check your BMI and get an instant training zone recommendation.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-4">
              <div>
                <label className="font-mono-lux mb-1.5 block text-xs font-semibold uppercase">Height (cm)</label>
                <input
                  type="number"
                  min="100"
                  max="240"
                  value={bmiHeight}
                  onChange={(e) => setBmiHeight(Number(e.target.value || 0))}
                  className={`min-h-[46px] w-full border px-3.5 text-base outline-none ${
                    isDark ? "border-white/15 bg-black text-white focus:border-[#E5C99B]" : "border-black/20 bg-[#F7F5F0] text-[#111111]"
                  }`}
                />
              </div>
              <div>
                <label className="font-mono-lux mb-1.5 block text-xs font-semibold uppercase">Weight (kg)</label>
                <input
                  type="number"
                  min="30"
                  max="220"
                  value={bmiWeight}
                  onChange={(e) => setBmiWeight(Number(e.target.value || 0))}
                  className={`min-h-[46px] w-full border px-3.5 text-base outline-none ${
                    isDark ? "border-white/15 bg-black text-white focus:border-[#E5C99B]" : "border-black/20 bg-[#F7F5F0] text-[#111111]"
                  }`}
                />
              </div>
            </div>
          </div>

          <div className={`flex flex-wrap items-center justify-between gap-6 border p-6 sm:p-8 lg:col-span-6 ${isDark ? "border-white/15 bg-[#050505]" : "border-black/15 bg-[#F7F5F0]"}`}>
            <div>
              <div className={`font-mono-lux text-xs font-semibold uppercase ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
                Your BMI • {bmiCategory.label}
              </div>
              <div className="font-serif-lux mt-1 text-4xl font-bold">{bmiValue}</div>
              <div className={`mt-2 text-sm font-medium ${isDark ? "text-zinc-200" : "text-[#111111]/80"}`}>
                Recommended: <strong>{bmiCategory.rec}</strong>
              </div>
            </div>
            <button
              onClick={() => {
                setTrialData({ ...trialData, goal: bmiCategory.rec });
                setTrialDone(false);
                setTrialErr("");
                setTrialOpen(true);
              }}
              className={`min-h-[48px] px-6 text-xs font-bold uppercase tracking-[0.2em] transition ${
                isDark ? "bg-[#E5C99B] text-[#050505] hover:bg-white" : "bg-[#111111] text-white hover:bg-[#8C6D3F]"
              }`}
            >
              Book Free Trial
            </button>
          </div>
        </div>
      </section>

      {/* Architectural Membership Table (Rich Charcoal Contrast) */}
      <section id="membership" className="border-t border-black/10 bg-[#161616] py-16 text-[#F7F5F0] sm:py-20">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-10">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            variants={slowReveal}
            className="mb-14 max-w-2xl"
          >
            <span className="font-mono-lux text-xs font-semibold uppercase tracking-[0.3em] text-[#E5C99B]">
              Membership Privileges
            </span>
            <h2 className="font-serif-lux mt-3 text-4xl font-bold text-white sm:text-6xl">
              Transparent Tiers
            </h2>
            <p className="mt-4 text-sm text-zinc-300">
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
                    <span className="font-mono-lux text-xs font-semibold uppercase tracking-[0.25em] text-[#E5C99B]">
                      {tier.duration}
                    </span>
                    {tier.featured && (
                      <span className="border border-[#E5C99B]/40 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-[#E5C99B]">
                        Signature
                      </span>
                    )}
                  </div>
                  <h3 className="font-serif-lux mt-3 text-2xl font-bold text-white">{tier.name}</h3>
                  <div className="font-serif-lux mt-6 text-4xl font-semibold text-white">{tier.price}</div>
                  <div className="font-mono-lux mt-1 text-xs font-semibold uppercase tracking-[0.18em] text-zinc-400">
                    {tier.note}
                  </div>

                  <ul className="mt-8 space-y-3 border-t border-white/10 pt-6 text-sm font-medium leading-relaxed text-white/75">
                    {tier.perks.map((p) => (
                      <li key={p} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5C99B]" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href={`https://wa.me/${GYM_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                    `Hi The Sweat Arena, I want to join the ${tier.name} (${tier.duration} - ${tier.price}) plan. Please share your UPI ID / QR code to pay.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`mt-10 flex min-h-[48px] w-full items-center justify-center text-xs font-semibold uppercase tracking-[0.22em] transition ${
                    tier.featured
                      ? "bg-[#E5C99B] text-[#050505] hover:bg-white"
                      : "border border-white/20 text-white hover:border-[#E5C99B] hover:text-[#E5C99B]"
                  }`}
                >
                  Apply via WhatsApp ({tier.duration})
                </a>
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
              <div className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.25em] ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
                Club Hours
              </div>
              <p className={`mt-3 text-sm font-bold ${isDark ? "text-white/80" : "text-[#111111]"}`}>Open Daily • Closes 9:30 PM</p>
              <p className={`mt-1 text-sm ${isDark ? "text-zinc-300" : "text-[#111111]/65"}`}>Morning &amp; Evening Sessions</p>
            </div>
            <div>
              <div className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.25em] ${isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]"}`}>
                Location
              </div>
              <p className={`mt-3 text-sm font-bold ${isDark ? "text-white/80" : "text-[#111111]"}`}>
                Police Station, Deoghar - Sarwan Rd, near New Kunda, Karnibad, Deoghar, Jharkhand 814143
              </p>
              <a
                href="https://share.google/FjlOYXryLZPgb58ua"
                target="_blank"
                rel="noopener noreferrer"
                className={`mt-2 inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-4 transition ${
                  isDark ? "text-[#E5C99B] hover:text-white" : "text-[#8C6D3F] hover:text-[#111111]"
                }`}
              >
                Open in Google Maps <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
            <div className="flex flex-wrap items-start gap-3 md:justify-end">
              <button
                onClick={() => {
                  setTrialDone(false);
                  setTrialOpen(true);
                }}
                className={`min-h-[46px] px-6 text-xs font-semibold font-bold uppercase tracking-[0.2em] transition ${
                  isDark ? "bg-[#F5F3EE] text-[#050505] hover:bg-[#E5C99B]" : "bg-[#111111] text-white hover:bg-[#8C6D3F]"
                }`}
              >
                Book Trial
              </button>
              <button
                onClick={() => {
                  setLoginErr("");
                  setLoginOpen(true);
                }}
                className={`min-h-[46px] border px-6 text-xs font-semibold font-semibold uppercase tracking-[0.2em] transition ${
                  isDark ? "border-white/25 text-white hover:border-[#E5C99B]" : "border-black/25 text-[#111111] hover:border-[#111111]"
                }`}
              >
                Member / Admin Portal
              </button>
            </div>
          </div>

          <div className={`font-serif-lux mt-16 border-t pt-8 text-center text-2xl tracking-[0.16em] sm:text-6xl lg:text-7xl ${isDark ? "border-white/10 text-white/20" : "border-black/10 text-[#111111]/20"}`}>
            THE SWEAT ARENA
          </div>
          <div className={`font-mono-lux mt-6 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.22em] ${isDark ? "text-white/40" : "text-[#111111]/55"}`}>
            <span>© {new Date().getFullYear()} The Sweat Arena</span>
            <a href="#top" className={`inline-flex items-center gap-1.5 transition ${isDark ? "text-zinc-300 hover:text-[#E5C99B]" : "text-[#111111]/75 hover:text-[#8C6D3F]"}`}>
              Back to Top <ArrowUp className="h-3 w-3" />
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Sticky Luxury Action Bar */}
      <div
        className={`fixed bottom-0 left-0 right-0 z-40 grid grid-cols-2 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden ${
          isDark ? "border-white/15 bg-[#050505]/95" : "border-black/15 bg-white/95"
        }`}
      >
        <button
          onClick={() => {
            setLoginErr("");
            setLoginOpen(true);
          }}
          className={`min-h-[54px] border-r text-xs font-semibold font-semibold uppercase tracking-[0.22em] ${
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
          className={`min-h-[54px] text-xs font-semibold font-bold uppercase tracking-[0.22em] ${
            isDark ? "bg-[#E5C99B] text-[#050505]" : "bg-[#111111] text-white"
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
                  <span className="font-mono-lux text-xs font-semibold uppercase tracking-[0.25em] text-[#E5C99B]">
                    Private Visit
                  </span>
                  <h3 className="font-serif-lux mt-1 text-3xl font-bold">Request a Trial</h3>
                </div>
                <button onClick={() => setTrialOpen(false)} className="p-1 text-zinc-400 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {trialDone ? (
                <div className="mt-6 border border-[#E5C99B]/30 bg-[#11100E] p-6 text-center">
                  <Check className="mx-auto h-7 w-7 text-[#E5C99B]" />
                  <h4 className="font-serif-lux mt-3 text-2xl">Invitation Confirmed</h4>
                  <p className="mt-2 text-sm font-medium leading-relaxed text-zinc-200">
                    Your inquiry is saved with our concierge. We will reach out to {trialData.phone} shortly.
                  </p>
                  <button
                    onClick={() => setTrialOpen(false)}
                    className="mt-5 min-h-[46px] w-full bg-[#E5C99B] text-xs font-semibold font-bold uppercase tracking-[0.22em] text-[#050505]"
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
                    className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base text-white outline-none focus:border-[#E5C99B]"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Mobile Number *"
                    value={trialData.phone}
                    onChange={(e) => setTrialData({ ...trialData, phone: e.target.value })}
                    className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base text-white outline-none focus:border-[#E5C99B]"
                  />
                  <select
                    value={trialData.goal}
                    onChange={(e) => setTrialData({ ...trialData, goal: e.target.value })}
                    className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base text-white outline-none focus:border-[#E5C99B]"
                  >
                    <option>Strength &amp; Architecture</option>
                    <option>Metabolic Conditioning</option>
                    <option>Personal Coaching</option>
                  </select>
                  <button
                    type="submit"
                    className="min-h-[50px] w-full bg-[#E5C99B] text-xs font-semibold font-bold uppercase tracking-[0.22em] text-[#050505] transition hover:bg-white"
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
                  <span className="font-mono-lux text-xs font-semibold uppercase tracking-[0.25em] text-[#E5C99B]">
                    The Sweat Arena
                  </span>
                  <h3 className="font-serif-lux mt-1 text-3xl font-bold">Club Portal</h3>
                </div>
                <button onClick={() => setLoginOpen(false)} className="p-1 text-zinc-400 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-2 border border-white/15">
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("member");
                    setLoginErr("");
                    setOtpSent(false);
                    setDemoOtpHint("");
                    setLoginForm({ identifier: "", secret: "" });
                  }}
                  className={`flex min-h-[42px] items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] transition ${
                    loginRole === "member" ? "bg-[#E5C99B] text-[#050505]" : "text-zinc-300"
                  }`}
                >
                  <User className="h-3.5 w-3.5" /> Member
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginRole("admin");
                    setLoginErr("");
                    setOtpSent(false);
                    setDemoOtpHint("");
                    setLoginForm({ identifier: "", secret: "" });
                  }}
                  className={`flex min-h-[42px] items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] transition ${
                    loginRole === "admin" ? "bg-[#E5C99B] text-[#050505]" : "text-zinc-300"
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Admin
                </button>
              </div>

              <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
                {loginErr && <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">{loginErr}</div>}
                {loginRole === "member" ? (
                  <>
                    <input
                      type="tel"
                      required
                      disabled={otpSent}
                      placeholder="Registered Mobile (e.g. 9876543210)"
                      value={loginForm.identifier}
                      onChange={(e) => setLoginForm({ ...loginForm, identifier: e.target.value })}
                      className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base text-white outline-none focus:border-[#E5C99B] disabled:opacity-60"
                    />
                    {otpSent && (
                      <>
                        {demoOtpHint && (
                          <div className="border border-[#E5C99B]/40 bg-[#11100E] p-3 font-mono-lux text-xs font-semibold text-[#E5C99B]">
                            {demoOtpHint}
                          </div>
                        )}
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          placeholder="Enter 6-Digit Code"
                          value={loginForm.secret}
                          onChange={(e) => setLoginForm({ ...loginForm, secret: e.target.value })}
                          className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base tracking-[0.25em] text-white outline-none focus:border-[#E5C99B]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setDemoOtpHint("");
                            setLoginForm({ ...loginForm, secret: "" });
                          }}
                          className="text-xs font-semibold text-[#E5C99B] underline underline-offset-4"
                        >
                          Change Mobile Number
                        </button>
                      </>
                    )}
                    <button
                      type="submit"
                      className="flex min-h-[50px] w-full items-center justify-center gap-2 bg-[#F5F3EE] text-xs font-bold uppercase tracking-[0.22em] text-[#050505] transition hover:bg-[#E5C99B]"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      {otpSent ? "Verify Code & Sign In" : "Send Verification Code"}
                    </button>
                  </>
                ) : (
                  <>
                    <input
                      type="text"
                      required
                      placeholder="Owner Username (admin)"
                      value={loginForm.identifier}
                      onChange={(e) => setLoginForm({ ...loginForm, identifier: e.target.value })}
                      className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base text-white outline-none focus:border-[#E5C99B]"
                    />
                    <input
                      type="password"
                      required
                      placeholder="Password (gym1234)"
                      value={loginForm.secret}
                      onChange={(e) => setLoginForm({ ...loginForm, secret: e.target.value })}
                      className="min-h-[48px] w-full border border-white/15 bg-black px-3.5 text-base text-white outline-none focus:border-[#E5C99B]"
                    />
                    <button
                      type="submit"
                      className="flex min-h-[50px] w-full items-center justify-center gap-2 bg-[#F5F3EE] text-xs font-bold uppercase tracking-[0.22em] text-[#050505] transition hover:bg-[#E5C99B]"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Enter Admin CRM
                    </button>
                  </>
                )}
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
