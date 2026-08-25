"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import {
  TIME_SLOTS,
  todayISO,
  addMonths,
  daysBetween,
  fmtDate,
  fmtMoney,
  STATUS_COLORS,
  getStatus,
  whatsappLink,
} from "../../lib/gymHelpers";

function PlateGauge({ status, daysLeft, totalDays }) {
  const colors = STATUS_COLORS[status];
  const pct =
    status === "expired" || status === "none"
      ? 0
      : Math.max(0, Math.min(1, daysLeft / Math.max(totalDays, 1)));
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct);
  return (
    <svg viewBox="0 0 84 84" width="60" height="60">
      <circle cx="42" cy="42" r="40" fill={colors.bg} stroke="#33353D" strokeWidth="1" />
      <circle cx="42" cy="42" r={r} fill="none" stroke="#33353D" strokeWidth="6" />
      <circle
        cx="42"
        cy="42"
        r={r}
        fill="none"
        stroke={colors.ring}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform="rotate(-90 42 42)"
      />
      <text x="42" y="39" textAnchor="middle" fontSize="17" fontWeight="800" fill={colors.text} fontFamily="Cairo, sans-serif">
        {status === "none" ? "—" : status === "expired" ? "0" : daysLeft}
      </text>
      <text x="42" y="52" textAnchor="middle" fontSize="8" fill="#8B8E97" fontFamily="Tajawal, sans-serif">
        {status === "none" ? "" : "يوم"}
      </text>
    </svg>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const [userId, setUserId] = useState(null);
  const [gymName, setGymName] = useState("");
  const [trainees, setTrainees] = useState([]);
  const [plans, setPlans] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("trainees");
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [renewingId, setRenewingId] = useState(null);

  const [form, setForm] = useState({ name: "", phone: "", planId: "", timeSlot: TIME_SLOTS[0], startDate: todayISO() });
  const [renewForm, setRenewForm] = useState({ planId: "", timeSlot: TIME_SLOTS[0], startDate: todayISO() });
  const [newPlan, setNewPlan] = useState({ name: "", months: 1, price: "" });
  const [editingPlan, setEditingPlan] = useState(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.replace("/login");
        return;
      }
      const uid = data.session.user.id;
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("gym_name, status")
        .eq("id", uid)
        .single();

      if (profileError || !profile) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      if (profile.status !== "active") {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      setUserId(uid);
      await loadAll(uid);
      setLoading(false);
    })();
  }, [router]);

  async function loadAll(uid) {
    const [{ data: profile }, { data: p }, { data: t }, { data: s }] = await Promise.all([
      supabase.from("profiles").select("gym_name").eq("id", uid).single(),
      supabase.from("plans").select("*").order("months", { ascending: true }),
      supabase.from("trainees").select("*").order("created_at", { ascending: false }),
      supabase.from("subscriptions").select("*"),
    ]);
    if (profile) setGymName(profile.gym_name || "قاعتي");
    setPlans(p || []);
    setTrainees(t || []);
    setSubscriptions(s || []);
    setForm((f) => ({ ...f, planId: p?.[0]?.id || "" }));
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  const latestSubByTrainee = useMemo(() => {
    const map = {};
    for (const s of subscriptions) {
      if (!map[s.trainee_id] || s.start_date > map[s.trainee_id].start_date) {
        map[s.trainee_id] = s;
      }
    }
    return map;
  }, [subscriptions]);

  const enriched = useMemo(() => {
    return trainees.map((t) => {
      const sub = latestSubByTrainee[t.id];
      const status = getStatus(sub);
      const daysLeft = sub ? daysBetween(todayISO(), sub.end_date) : null;
      const totalDays = sub ? daysBetween(sub.start_date, sub.end_date) : null;
      return { trainee: t, sub, status, daysLeft, totalDays };
    });
  }, [trainees, latestSubByTrainee]);

  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return enriched;
    return enriched.filter((e) => e.trainee.name.includes(q) || (e.trainee.phone || "").includes(q));
  }, [enriched, search]);

  const sorted = useMemo(() => {
    const order = { expired: 0, expiring: 1, active: 2, none: 3 };
    return [...filtered].sort((a, b) => order[a.status] - order[b.status]);
  }, [filtered]);

  const stats = useMemo(() => {
    const active = enriched.filter((e) => e.status === "active").length;
    const expiring = enriched.filter((e) => e.status === "expiring").length;
    const expired = enriched.filter((e) => e.status === "expired").length;
    const thisMonth = todayISO().slice(0, 7);
    const revenue = subscriptions
      .filter((s) => s.start_date?.slice(0, 7) === thisMonth)
      .reduce((sum, s) => sum + Number(s.price || 0), 0);
    return { active, expiring, expired, revenue };
  }, [enriched, subscriptions]);

  async function handleAddTrainee(e) {
    e.preventDefault();
    if (!form.name.trim()) return setErr("لازم تكتب اسم المتدرب.");
    if (!form.planId) return setErr("اختر خطة اشتراك.");
    setErr("");
    const plan = plans.find((p) => p.id === form.planId);
    const { data: traineeRow, error: tErr } = await supabase
      .from("trainees")
      .insert({ gym_id: userId, name: form.name.trim(), phone: form.phone.trim() })
      .select()
      .single();
    if (tErr) return setErr("تعذر إضافة المتدرب.");
    const { error: sErr } = await supabase.from("subscriptions").insert({
      gym_id: userId,
      trainee_id: traineeRow.id,
      plan_id: plan.id,
      plan_name: plan.name,
      months: plan.months,
      price: plan.price,
      time_slot: form.timeSlot,
      start_date: form.startDate,
      end_date: addMonths(form.startDate, plan.months),
    });
    if (sErr) return setErr("تعذر إنشاء الاشتراك.");
    await loadAll(userId);
    setForm({ name: "", phone: "", planId: plans[0]?.id || "", timeSlot: TIME_SLOTS[0], startDate: todayISO() });
    setShowAdd(false);
  }

  async function handleRenew(e, traineeId) {
    e.preventDefault();
    const plan = plans.find((p) => p.id === renewForm.planId);
    if (!plan) return setErr("اختر خطة اشتراك.");
    setErr("");
    const { error } = await supabase.from("subscriptions").insert({
      gym_id: userId,
      trainee_id: traineeId,
      plan_id: plan.id,
      plan_name: plan.name,
      months: plan.months,
      price: plan.price,
      time_slot: renewForm.timeSlot,
      start_date: renewForm.startDate,
      end_date: addMonths(renewForm.startDate, plan.months),
    });
    if (error) return setErr("تعذر تجديد الاشتراك.");
    await loadAll(userId);
    setRenewingId(null);
  }

  async function handleDeleteTrainee(id) {
    await supabase.from("trainees").delete().eq("id", id);
    await loadAll(userId);
    setConfirmDelete(null);
  }

  async function handleAddPlan(e) {
    e.preventDefault();
    if (!newPlan.name.trim() || !newPlan.price || Number(newPlan.months) <= 0) {
      return setErr("عبّي كل حقول الخطة (الاسم، المدة، السعر).");
    }
    setErr("");
    await supabase.from("plans").insert({
      gym_id: userId,
      name: newPlan.name.trim(),
      months: Number(newPlan.months),
      price: Number(newPlan.price),
    });
    await loadAll(userId);
    setNewPlan({ name: "", months: 1, price: "" });
  }

  async function handleUpdatePlan(id, patch) {
    await supabase.from("plans").update(patch).eq("id", id);
    await loadAll(userId);
  }

  async function handleDeletePlan(id) {
    await supabase.from("plans").delete().eq("id", id);
    await loadAll(userId);
  }

  if (loading) {
    return <div style={{ padding: 40, textAlign: "center", color: "#9A9CA3" }}>جاري تحميل بيانات القاعة...</div>;
  }

  const alertList = enriched.filter((e) => e.status === "expiring" || e.status === "expired");

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: "0 auto" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontFamily: "Cairo, sans-serif", fontWeight: 900, fontSize: 24, margin: 0 }}>{gymName}</h1>
          <p style={{ margin: 0, fontSize: 13, color: "#9A9CA3" }}>إدارة اشتراكات المتدربين</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn-primary" onClick={() => setShowAdd((s) => !s)}>
            {showAdd ? "إغلاق" : "+ إضافة متدرب"}
          </button>
          <button className="btn-ghost" onClick={handleSignOut}>تسجيل خروج</button>
        </div>
      </header>

      {err && <div className="error-banner" style={{ marginBottom: 16 }}>{err}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginBottom: 20 }}>
        <div className="card">
          <div style={{ fontFamily: "Cairo, sans-serif", fontWeight: 800, fontSize: 22, color: STATUS_COLORS.active.text }}>{stats.active}</div>
          <div style={{ fontSize: 12, color: "#9A9CA3", marginTop: 4 }}>اشتراكات نشطة</div>
        </div>
        <div className="card">
          <div style={{ fontFamily: "Cairo, sans-serif", fontWeight: 800, fontSize: 22, color: STATUS_COLORS.expiring.text }}>{stats.expiring}</div>
          <div style={{ fontSize: 12, color: "#9A9CA3", marginTop: 4 }}>تنتهي قريباً</div>
        </div>
        <div className="card">
          <div style={{ fontFamily: "Cairo, sans-serif", fontWeight: 800, fontSize: 22, color: STATUS_COLORS.expired.text }}>{stats.expired}</div>
          <div style={{ fontSize: 12, color: "#9A9CA3", marginTop: 4 }}>منتهية</div>
        </div>
        <div className="card">
          <div style={{ fontFamily: "Cairo, sans-serif", fontWeight: 800, fontSize: 22, color: "#E8491D" }}>{fmtMoney(stats.revenue)}</div>
          <div style={{ fontSize: 12, color: "#9A9CA3", marginTop: 4 }}>إيرادات هذا الشهر</div>
        </div>
      </div>

      {alertList.length > 0 && (
        <div style={{ background: "#2B2117", border: "1px solid #E8A63D55", color: "#E8A63D", padding: "10px 14px", borderRadius: 8, marginBottom: 16, fontSize: 13 }}>
          <strong>تنبيه:</strong> {alertList.length} متدرب يحتاج متابعة (اشتراكه منتهي أو راح ينتهي خلال 5 أيام).
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleAddTrainee} className="card" style={{ marginBottom: 20 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 14 }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 12, color: "#9A9CA3" }}>اسم المتدرب</span>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: أحمد كريم" />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 12, color: "#9A9CA3" }}>رقم الهاتف</span>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="07xxxxxxxxx" />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 12, color: "#9A9CA3" }}>خطة الاشتراك</span>
              <select className="input" value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })}>
                <option value="">اختر خطة</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} — {fmtMoney(p.price)}</option>
                ))}
              </select>
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 12, color: "#9A9CA3" }}>الوقت</span>
              <select className="input" value={form.timeSlot} onChange={(e) => setForm({ ...form, timeSlot: e.target.value })}>
                {TIME_SLOTS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 12, color: "#9A9CA3" }}>تاريخ البداية</span>
              <input type="date" className="input" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </label>
          </div>
          <button type="submit" className="btn-primary">حفظ المتدرب</button>
        </form>
      )}

      <div style={{ display: "flex", gap: 20, marginBottom: 18, borderBottom: "1px solid #2A2C33" }}>
        <button
          onClick={() => setTab("trainees")}
          style={{ background: "transparent", border: "none", borderBottom: tab === "trainees" ? "2px solid #E8491D" : "none", color: tab === "trainees" ? "#F2F1ED" : "#9A9CA3", padding: "10px 4px", cursor: "pointer", fontFamily: "Cairo, sans-serif", fontWeight: 800, fontSize: 14 }}
        >
          المتدربون
        </button>
        <button
          onClick={() => setTab("plans")}
          style={{ background: "transparent", border: "none", borderBottom: tab === "plans" ? "2px solid #E8491D" : "none", color: tab === "plans" ? "#F2F1ED" : "#9A9CA3", padding: "10px 4px", cursor: "pointer", fontFamily: "Cairo, sans-serif", fontWeight: 800, fontSize: 14 }}
        >
          خطط الاشتراك
        </button>
      </div>

      {tab === "trainees" && (
        <div>
          <input className="input" style={{ marginBottom: 16, maxWidth: 320 }} placeholder="بحث بالاسم أو رقم الهاتف..." value={search} onChange={(e) => setSearch(e.target.value)} />
          {sorted.length === 0 && <div style={{ color: "#9A9CA3", padding: "30px 0", textAlign: "center" }}>ما عندك متدربين بعد. اضغط "إضافة متدرب" فوق للبدء.</div>}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {sorted.map(({ trainee, sub, status, daysLeft, totalDays }) => {
              const colors = STATUS_COLORS[status];
              return (
                <div key={trainee.id} style={{ background: "#1A1B21", border: "1px solid " + colors.ring + "55", borderRadius: 12, padding: 14, display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
                  <PlateGauge status={status} daysLeft={daysLeft} totalDays={totalDays} />
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6, flexWrap: "wrap" }}>
                      <span style={{ fontFamily: "Cairo, sans-serif", fontWeight: 800, fontSize: 16 }}>{trainee.name}</span>
                      <span style={{ fontSize: 11, padding: "3px 9px", borderRadius: 20, border: "1px solid " + colors.ring + "55", background: colors.bg, color: colors.text }}>{colors.label}</span>
                    </div>
                    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12.5, color: "#9A9CA3" }}>
                      {trainee.phone && <span>{trainee.phone}</span>}
                      {sub && <span>الخطة: {sub.plan_name}</span>}
                      {sub && <span>الوقت: {sub.time_slot}</span>}
                      {sub && <span>ينتهي: {fmtDate(sub.end_date)}</span>}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button className="btn-ghost" onClick={() => { setRenewingId(trainee.id); setRenewForm({ planId: plans[0]?.id || "", timeSlot: TIME_SLOTS[0], startDate: todayISO() }); }}>تجديد</button>
                    {trainee.phone && (
                      <a href={whatsappLink(trainee, sub)} target="_blank" rel="noopener noreferrer" style={{ background: "#1C2A20", border: "1px solid #4C8C5C55", color: "#7FCB92", borderRadius: 8, padding: "9px 16px", fontSize: 14, textDecoration: "none" }}>واتساب</a>
                    )}
                    {confirmDelete === trainee.id ? (
                      <button style={{ background: "#B03A3A", border: "none", color: "#FFF", borderRadius: 8, padding: "9px 16px", fontSize: 14, cursor: "pointer" }} onClick={() => handleDeleteTrainee(trainee.id)}>تأكيد الحذف؟</button>
                    ) : (
                      <button className="btn-ghost" onClick={() => setConfirmDelete(trainee.id)}>حذف</button>
                    )}
                  </div>

                  {renewingId === trainee.id && (
                    <form onSubmit={(e) => handleRenew(e, trainee.id)} style={{ width: "100%", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", borderTop: "1px solid #2A2C33", paddingTop: 12, marginTop: 8 }}>
                      <select className="input" style={{ maxWidth: 220 }} value={renewForm.planId} onChange={(e) => setRenewForm({ ...renewForm, planId: e.target.value })}>
                        <option value="">اختر خطة</option>
                        {plans.map((p) => (
                          <option key={p.id} value={p.id}>{p.name} — {fmtMoney(p.price)}</option>
                        ))}
                      </select>
                      <select className="input" style={{ maxWidth: 140 }} value={renewForm.timeSlot} onChange={(e) => setRenewForm({ ...renewForm, timeSlot: e.target.value })}>
                        {TIME_SLOTS.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                      <input type="date" className="input" style={{ maxWidth: 160 }} value={renewForm.startDate} onChange={(e) => setRenewForm({ ...renewForm, startDate: e.target.value })} />
                      <div style={{ display: "flex", gap: 8 }}>
                        <button type="submit" className="btn-primary">تأكيد التجديد</button>
                        <button type="button" className="btn-ghost" onClick={() => setRenewingId(null)}>إلغاء</button>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "plans" && (
        <div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {plans.map((p) => (
              <div key={p.id} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                {editingPlan === p.id ? (
                  <PlanEditForm plan={p} onSave={(patch) => { handleUpdatePlan(p.id, patch); setEditingPlan(null); }} onCancel={() => setEditingPlan(null)} />
                ) : (
                  <>
                    <div>
                      <div style={{ fontFamily: "Cairo, sans-serif", fontWeight: 800, fontSize: 15 }}>{p.name}</div>
                      <div style={{ fontSize: 12.5, color: "#9A9CA3", marginTop: 3 }}>{p.months} شهر — {fmtMoney(p.price)}</div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button className="btn-ghost" onClick={() => setEditingPlan(p.id)}>تعديل</button>
                      <button className="btn-ghost" onClick={() => handleDeletePlan(p.id)}>حذف</button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleAddPlan} className="card" style={{ marginTop: 20 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginBottom: 14 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, color: "#9A9CA3" }}>اسم الخطة</span>
                <input className="input" value={newPlan.name} onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })} placeholder="مثال: شهرين" />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, color: "#9A9CA3" }}>المدة (بالأشهر)</span>
                <input type="number" min="1" className="input" value={newPlan.months} onChange={(e) => setNewPlan({ ...newPlan, months: e.target.value })} />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, color: "#9A9CA3" }}>السعر (د.ع)</span>
                <input type="number" min="0" className="input" value={newPlan.price} onChange={(e) => setNewPlan({ ...newPlan, price: e.target.value })} placeholder="50000" />
              </label>
            </div>
            <button type="submit" className="btn-primary">إضافة خطة</button>
          </form>
        </div>
      )}
    </div>
  );
}

function PlanEditForm({ plan, onSave, onCancel }) {
  const [name, setName] = useState(plan.name);
  const [months, setMonths] = useState(plan.months);
  const [price, setPrice] = useState(plan.price);
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", width: "100%" }}>
      <input className="input" style={{ maxWidth: 140 }} value={name} onChange={(e) => setName(e.target.value)} />
      <input type="number" min="1" className="input" style={{ maxWidth: 90 }} value={months} onChange={(e) => setMonths(e.target.value)} />
      <input type="number" min="0" className="input" style={{ maxWidth: 120 }} value={price} onChange={(e) => setPrice(e.target.value)} />
      <button className="btn-ghost" onClick={() => onSave({ name, months: Number(months), price: Number(price) })}>حفظ</button>
      <button className="btn-ghost" onClick={onCancel}>إلغاء</button>
    </div>
  );
}
