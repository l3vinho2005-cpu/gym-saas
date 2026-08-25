"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabaseClient";

export default function SignupPage() {
  const router = useRouter();
  const [gymName, setGymName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSignup(e) {
    e.preventDefault();
    if (!gymName.trim() || !email.trim() || password.length < 6) {
      setErr("عبّي اسم القاعة والبريد، وخلي كلمة المرور 6 أحرف أو أكثر.");
      return;
    }
    setErr("");
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) {
      setLoading(false);
      setErr(error.message.includes("already") ? "هذا البريد مسجل مسبقاً." : "صار خطأ بالتسجيل، حاول مرة ثانية.");
      return;
    }
    if (data.user) {
      await supabase.from("profiles").update({ gym_name: gymName.trim(), phone: phone.trim() }).eq("id", data.user.id);
    }
    setLoading(false);
    setDone(true);
  }

  if (done) {
    return (
      <div style={{ maxWidth: 380, margin: "60px auto", padding: 20, textAlign: "center" }}>
        <h2 style={{ fontFamily: "Cairo, sans-serif" }}>تم إرسال طلب الحساب</h2>
        <p style={{ color: "#9A9CA3" }}>
          تم إنشاء الحساب، لكنه حالياً بانتظار موافقة الإدارة. بعد تفعيل الحساب من الإدارة تگدر تسجّل الدخول وتستخدم النظام.
          تحقق من بريدك الإلكتروني لتأكيد الحساب إذا كان تأكيد البريد مفعّلاً في Supabase.
        </p>
        <Link href="/login" className="btn-primary" style={{ display: "inline-block", marginTop: 12, textDecoration: "none" }}>
          الذهاب لتسجيل الدخول
        </Link>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 380, margin: "60px auto", padding: 20 }}>
      <h1 style={{ fontFamily: "Cairo, sans-serif", fontWeight: 900, fontSize: 24, textAlign: "center" }}>
        سجّل قاعتك
      </h1>
      <p style={{ textAlign: "center", color: "#9A9CA3", marginBottom: 24 }}>
        حساب جديد ومستقل بالكامل عن باقي القاعات
      </p>
      <form onSubmit={handleSignup} className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {err && <div className="error-banner">{err}</div>}
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 12, color: "#9A9CA3" }}>اسم القاعة</span>
          <input className="input" value={gymName} onChange={(e) => setGymName(e.target.value)} placeholder="مثال: قاعة حديد" />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 12, color: "#9A9CA3" }}>رقم هاتف القاعة</span>
          <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07xxxxxxxxx" />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 12, color: "#9A9CA3" }}>البريد الإلكتروني</span>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 12, color: "#9A9CA3" }}>كلمة المرور</span>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="6 أحرف على الأقل" />
        </label>
        <button className="btn-primary" type="submit" disabled={loading}>
          {loading ? "جاري الإنشاء..." : "إنشاء الحساب"}
        </button>
      </form>
      <p style={{ textAlign: "center", marginTop: 16, fontSize: 14, color: "#9A9CA3" }}>
        عندك حساب؟ <Link href="/login" style={{ color: "#E8491D" }}>سجّل الدخول</Link>
      </p>
    </div>
  );
}
