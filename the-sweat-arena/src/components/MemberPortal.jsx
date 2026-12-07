import { LogOut, MessageCircle, ShieldCheck } from "lucide-react";

export default function MemberPortal({ member, onLogout }) {
  const digits = (member.phone || "").replace(/\D/g, "");
  const waNum = digits.length === 10 ? `91${digits}` : digits;
  const waText = encodeURIComponent(
    `Hi ${member.gym_name}, I am ${member.name} (${member.phone}). I would like to renew my gym membership.`
  );

  const statusColor =
    member.status === "expired"
      ? "bg-red-50 text-red-700 border-red-200"
      : member.status === "expiring_soon"
      ? "bg-amber-50 text-amber-700 border-amber-200"
      : "bg-emerald-50 text-emerald-700 border-emerald-200";

  const statusText =
    member.status === "expired"
      ? `Expired ${Math.abs(member.days_left)}d ago`
      : member.status === "expiring_soon"
      ? member.days_left === 0
        ? "Expires Today"
        : `Expires in ${member.days_left} days`
      : member.days_left !== null
      ? `Active • ${member.days_left} days left`
      : "No Active Plan";

  const pct =
    member.days_left === null
      ? 0
      : Math.max(6, Math.min(100, Math.round((member.days_left / 30) * 100)));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-3">
            <img src="/assets/logo.jpg" alt="Logo" className="h-9 w-9 rounded-lg border border-slate-200 object-cover" />
            <div>
              <div className="text-sm font-bold text-slate-900">{member.gym_name}</div>
              <div className="text-xs text-slate-500">Member Self-Service Portal</div>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
        {/* Digital Membership Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600">
                <ShieldCheck className="h-3.5 w-3.5" /> Digital Membership Pass
              </span>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">{member.name}</h1>
              <p className="text-sm text-slate-500">{member.phone}</p>
            </div>
            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusColor}`}>
              {statusText}
            </span>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <span className="block text-[11px] font-medium text-slate-500">Join Date</span>
              <strong className="mt-0.5 block text-sm font-bold">{member.join_date}</strong>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-slate-500">Expiry Date</span>
              <strong className="mt-0.5 block text-sm font-bold">{member.expiry_date || "None"}</strong>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-slate-500">Days Left</span>
              <strong className="mt-0.5 block text-sm font-bold">
                {member.days_left !== null ? `${member.days_left}d` : "-"}
              </strong>
            </div>
          </div>

          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full ${
                member.status === "expired"
                  ? "bg-red-500"
                  : member.status === "expiring_soon"
                  ? "bg-amber-500"
                  : "bg-emerald-500"
              }`}
              style={{ width: member.status === "expired" ? "100%" : `${pct}%` }}
            />
          </div>

          <a
            href={`https://wa.me/${waNum}?text=${waText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" /> Renew Membership via WhatsApp
          </a>
        </div>

        {/* Payment History */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Your Payment History
          </h2>
          {!member.payments?.length ? (
            <p className="mt-4 text-sm text-slate-500">No payments recorded yet.</p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {member.payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {p.months_paid} Month{p.months_paid > 1 ? "s" : ""} Plan ({p.payment_method})
                    </div>
                    <div className="text-xs text-slate-500">
                      Paid: {p.paid_at} • Valid till {p.new_expiry_date}
                    </div>
                  </div>
                  <strong className="font-bold text-slate-900">₹{p.amount}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
