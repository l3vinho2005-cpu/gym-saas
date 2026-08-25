"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";

const labels = { pending: "بانتظار الموافقة", active: "مفعّل", disabled: "معطّل" };

export default function AdminPage() {
  const router = useRouter();
  const [gyms, setGyms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  async function load() {
    setErr("");
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return router.replace("/login");
    const { data, error } = await supabase.rpc("admin_list_gyms");
    if (error) {
      setErr("ما عندك صلاحية الإدارة أو ما تم إعداد حساب المدير بعد.");
      setLoading(false);
      return;
    }
    setGyms(data || []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function setStatus(id, status) {
    setErr("");
    const { error } = await supabase.rpc("admin_set_gym_status", { target_user_id: id, new_status: status });
    if (error) return setErr("تعذر تعديل حالة الحساب.");
    await load();
  }

  return (
    <div style={{ maxWidth: 900, margin: "40px auto", padding: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ fontFamily: "Cairo, sans-serif", fontWeight: 900 }}>إدارة المستخدمين</h1>
          <p style={{ color: "#9A9CA3" }}>أنت تتحكم بمن يقدر يستخدم النظام.</p>
        </div>
        <button className="btn-secondary" onClick={() => router.push("/dashboard")}>الداشبورد</button>
      </div>
      {err && <div className="error-banner" style={{ marginBottom: 16 }}>{err}</div>}
      {loading ? <p>جاري التحميل...</p> : gyms.length === 0 ? <div className="card">ماكو مستخدمين حالياً.</div> : (
        <div style={{ display: "grid", gap: 12 }}>
          {gyms.map((g) => (
            <div key={g.id} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 17 }}>{g.gym_name || "بدون اسم"}</div>
                <div style={{ color: "#9A9CA3", fontSize: 13 }}>{g.email || "بدون بريد"} {g.phone ? `• ${g.phone}` : ""}</div>
                <div style={{ marginTop: 6, fontSize: 13 }}>الحالة: <strong>{labels[g.status] || g.status}</strong></div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {g.status !== "active" && <button className="btn-primary" onClick={() => setStatus(g.id, "active")}>تفعيل</button>}
                {g.status !== "disabled" && <button className="btn-secondary" onClick={() => setStatus(g.id, "disabled")}>تعطيل</button>}
                {g.status === "disabled" && <button className="btn-secondary" onClick={() => setStatus(g.id, "pending")}>إرجاع للانتظار</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
