export const TIME_SLOTS = ["صباحي", "مسائي", "مفتوح"];

export function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

export function addMonths(dateStr, months) {
  const d = new Date(dateStr + "T00:00:00");
  const day = d.getDate();
  d.setMonth(d.getMonth() + Number(months));
  if (d.getDate() < day) d.setDate(0);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromISO, toISO) {
  const a = new Date(fromISO + "T00:00:00");
  const b = new Date(toISO + "T00:00:00");
  return Math.round((b - a) / 86400000);
}

export function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("ar-IQ", { year: "numeric", month: "short", day: "numeric" });
}

export function fmtMoney(n) {
  return Math.round(n || 0).toLocaleString("ar-IQ") + " د.ع";
}

export const STATUS_COLORS = {
  active: { ring: "#4C8C5C", bg: "#1C2A20", text: "#7FCB92", label: "نشط" },
  expiring: { ring: "#C98A2E", bg: "#2B2117", text: "#E8A63D", label: "قارب على الانتهاء" },
  expired: { ring: "#B03A3A", bg: "#2A1A1A", text: "#E8706F", label: "منتهي" },
  none: { ring: "#5A5D66", bg: "#1C1D22", text: "#8B8E97", label: "بدون اشتراك" },
};

export function getStatus(sub) {
  if (!sub) return "none";
  const diff = daysBetween(todayISO(), sub.end_date);
  if (diff < 0) return "expired";
  if (diff <= 5) return "expiring";
  return "active";
}

export function whatsappLink(trainee, sub) {
  const phone = (trainee.phone || "").replace(/[^0-9]/g, "");
  const status = getStatus(sub);
  const msg =
    status === "expired"
      ? `مرحبا ${trainee.name}، اشتراكك بالقاعة منتهي من ${fmtDate(sub?.end_date)}. تفضل جدد اشتراكك.`
      : `مرحبا ${trainee.name}، اشتراكك بالقاعة راح ينتهي بتاريخ ${fmtDate(sub?.end_date)}. لا تنسى تجدد.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}
