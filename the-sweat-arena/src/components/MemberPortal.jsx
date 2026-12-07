import { LogOut, MessageCircle, Moon, ShieldCheck, Sun } from "lucide-react";

export default function MemberPortal({ member, isDark, onToggleTheme, onLogout }) {
  const digits = (member.phone || "").replace(/\D/g, "");
  const waNum = digits.length === 10 ? `91${digits}` : digits;
  const waText = encodeURIComponent(
    `Hi ${member.gym_name}, I am ${member.name} (${member.phone}). I would like to renew my gym membership.`
  );

  const accent = isDark ? "text-[#E5C99B]" : "text-[#8C6D3F]";
  const border = isDark ? "border-white/15" : "border-black/15";
  const cardBg = isDark ? "bg-[#0A0A0A]" : "bg-white";
  const subBg = isDark ? "bg-[#111111]" : "bg-[#F7F5F0]";
  const muted = isDark ? "text-zinc-300" : "text-[#111111]/65";

  const statusStyle =
    member.status === "expired"
      ? "border-red-500/40 bg-red-500/10 text-red-400"
      : member.status === "expiring_soon"
      ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
      : isDark
      ? "border-[#E5C99B]/40 bg-[#E5C99B]/10 text-[#E5C99B]"
      : "border-[#8C6D3F]/40 bg-[#8C6D3F]/10 text-[#8C6D3F]";

  const statusText =
    member.status === "expired"
      ? `Expired ${Math.abs(member.days_left)}d ago`
      : member.status === "expiring_soon"
      ? member.days_left === 0
        ? "Expires Today"
        : `Expires in ${member.days_left} days`
      : member.days_left !== null
      ? `Active • ${member.days_left}d left`
      : "No Active Plan";

  const pct =
    member.days_left === null
      ? 0
      : Math.max(6, Math.min(100, Math.round((member.days_left / 30) * 100)));

  return (
    <div
      className={`min-h-screen transition-colors duration-300 ${
        isDark ? "bg-[#050505] text-[#F5F3EE]" : "bg-[#F7F5F0] text-[#111111]"
      }`}
    >
      <header className={`border-b ${border} ${isDark ? "bg-[#050505]/90" : "bg-[#F7F5F0]/90"} backdrop-blur-xl`}>
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <img src="/assets/logo.jpg" alt="Logo" className={`h-9 w-9 border ${border} object-cover`} />
            <div>
              <div className="font-serif-lux text-sm font-bold uppercase tracking-[0.2em]">
                {member.gym_name}
              </div>
              <div className={`font-mono-lux text-xs font-semibold ${accent}`}>Member Portal</div>
            </div>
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
              onClick={onLogout}
              className={`inline-flex h-9 items-center gap-1.5 border ${border} px-3 text-xs font-semibold uppercase tracking-wider text-red-400 hover:bg-red-500/10`}
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8">
        {/* Digital Membership Card */}
        <div className={`border ${border} ${cardBg} p-6 sm:p-8`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className={`font-mono-lux inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] ${accent}`}>
                <ShieldCheck className="h-3.5 w-3.5" /> Digital Club Pass
              </span>
              <h1 className="font-serif-lux mt-2 text-3xl font-bold">{member.name}</h1>
              <p className={`font-mono-lux mt-1 text-xs ${muted}`}>{member.phone}</p>
            </div>
            <span className={`border px-3 py-1 text-xs font-semibold uppercase tracking-wider ${statusStyle}`}>
              {statusText}
            </span>
          </div>

          <div className={`mt-6 grid grid-cols-3 gap-px border ${border} ${isDark ? "bg-white/15" : "bg-black/15"}`}>
            <div className={`${subBg} p-4`}>
              <span className={`font-mono-lux block text-xs font-semibold uppercase ${muted}`}>Join Date</span>
              <strong className="font-mono-lux mt-1 block text-sm font-bold">{member.join_date}</strong>
            </div>
            <div className={`${subBg} p-4`}>
              <span className={`font-mono-lux block text-xs font-semibold uppercase ${muted}`}>Expiry Date</span>
              <strong className="font-mono-lux mt-1 block text-sm font-bold">{member.expiry_date || "None"}</strong>
            </div>
            <div className={`${subBg} p-4`}>
              <span className={`font-mono-lux block text-xs font-semibold uppercase ${muted}`}>Days Left</span>
              <strong className="font-mono-lux mt-1 block text-sm font-bold">
                {member.days_left !== null ? `${member.days_left}d` : "-"}
              </strong>
            </div>
          </div>

          <div className={`mt-5 h-1.5 w-full overflow-hidden ${isDark ? "bg-white/10" : "bg-black/10"}`}>
            <div
              className={`h-full ${
                member.status === "expired"
                  ? "bg-red-500"
                  : member.status === "expiring_soon"
                  ? "bg-amber-500"
                  : isDark
                  ? "bg-[#E5C99B]"
                  : "bg-[#8C6D3F]"
              }`}
              style={{ width: member.status === "expired" ? "100%" : `${pct}%` }}
            />
          </div>

          <a
            href={`https://wa.me/${waNum}?text=${waText}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`mt-6 flex min-h-[50px] w-full items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.2em] transition ${
              isDark
                ? "bg-[#E5C99B] text-[#050505] hover:bg-white"
                : "bg-[#111111] text-white hover:bg-[#8C6D3F]"
            }`}
          >
            <MessageCircle className="h-4 w-4" /> Renew via WhatsApp
          </a>
        </div>

        {/* Payment History */}
        <div className={`border ${border} ${cardBg} p-6 sm:p-8`}>
          <h2 className={`font-mono-lux text-xs font-semibold uppercase tracking-[0.22em] ${accent}`}>
            Payment History
          </h2>
          {!member.payments?.length ? (
            <p className={`mt-4 text-sm font-medium ${muted}`}>No payments recorded yet.</p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {member.payments.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between border ${border} ${subBg} px-4 py-3.5 text-sm`}
                >
                  <div>
                    <div className="font-bold">
                      {p.months_paid} Month{p.months_paid > 1 ? "s" : ""} ({p.payment_method})
                    </div>
                    <div className={`font-mono-lux mt-0.5 text-xs ${muted}`}>
                      Paid: {p.paid_at} • Valid till {p.new_expiry_date}
                    </div>
                  </div>
                  <strong className="font-mono-lux text-base font-bold">₹{p.amount}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
