"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";

const labels = {
  pending: "بانتظار الموافقة",
  active: "نشط",
  disabled: "معطّل",
};

export default function AdminPage() {
  const router = useRouter();
  const [gyms, setGyms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState(null);

  async function loadGyms() {
    setErr("");
    const { data, error } = await supabase.rpc("admin_list_gyms");
    if (error) {
      setErr("ما عندك صلاحية الإدارة أو ما تم إعداد حساب المدير بعد.");
      setLoading(false);
      return;
    }
    setGyms(data || []);
    setLoading(false);
  }

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.replace("/login");
        return;
      }
      await loadGyms();
    })();
  }, [router]);

  async function setStatus(id, status) {
    setBusyId(id);
    setErr("");
    const { error } = await supabase.rpc("admin_set_gym_status", {
      target_user_id: id,
      new_status: status,
    });
    if (error) setErr(error.message || "تعذر تغيير حالة الحساب.");
    await loadGyms();
    setBusyId(null);
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <div style={{ maxWidth: 1000, margin: "0 auto", padding: 24 }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontFamily: "Cairo, sans-serif", fontWeight: 900, margin: 0 }}>إدارة المستخدمين</h1>
          <p style={{ color: "#9A9CA3", margin: "6px 0 0" }}>من هنا تتحكم بمن يقدر يستخدم النظام.</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn-ghost" onClick={() => router.push("/dashboard")}>لوحة القاعة</button>
          <button className="btn-ghost" onClick={logout}>تسجيل خروج</button>
        </div>
      </header>

      {err && <div className="error-banner" style={{ marginBottom: 16 }}>{err}</div>}

      {loading ? (
        <div className="card">جاري تحميل المستخدمين...</div>
      ) : gyms.length === 0 ? (
        <div className="card">ماكو مستخدمين مسجلين حالياً.</div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {gyms.map((gym) => (
            <div key={gym.id} className="card" style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 16, alignItems: "center" }}>
              <div>
                <div style={{ fontFamily: "Cairo, sans-serif", fontWeight: 800, fontSize: 17 }}>{gym.gym_name || "بدون اسم"}</div>
                <div style={{ color: "#9A9CA3", fontSize: 13, marginTop: 4 }}>{gym.email || "بدون بريد"}</div>
                <div style={{ color: "#9A9CA3", fontSize: 13 }}>{gym.phone || "بدون هاتف"}</div>
                <div style={{ marginTop: 8, fontSize: 13 }}>
                  الحالة: <strong>{labels[gym.status] || gym.status}</strong>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                {gym.status !== "active" && (
                  <button className="btn-primary" disabled={busyId === gym.id} onClick={() => setStatus(gym.id, "active")}>
                    تفعيل
                  </button>
                )}
                {gym.status !== "disabled" && (
                  <button className="btn-ghost" disabled={busyId === gym.id} onClick={() => setStatus(gym.id, "disabled")}>
                    تعطيل
                  </button>
                )}
                {gym.status !== "pending" && (
                  <button className="btn-ghost" disabled={busyId === gym.id} onClick={() => setStatus(gym.id, "pending")}>
                    تعليق
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
