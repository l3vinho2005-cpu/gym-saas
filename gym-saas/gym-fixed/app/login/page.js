"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../lib/supabaseClient";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErr("عبّي البريد الإلكتروني وكلمة المرور.");
      return;
    }
    setErr("");
    setLoading(true);

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setLoading(false);
      setErr("البريد أو كلمة المرور غير صحيحة.");
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("status")
      .eq("id", data.user.id)
      .single();

    if (profileError || !profile) {
      await supabase.auth.signOut();
      setLoading(false);
      setErr("تعذر التحقق من حالة الحساب. حاول مرة ثانية.");
      return;
    }

    if (profile.status === "pending") {
      await supabase.auth.signOut();
      setLoading(false);
      setErr("حسابك بانتظار موافقة الإدارة. بعد استلام الاشتراك وتفعيل الحساب تگدر تدخل.");
      return;
    }

    if (profile.status === "disabled") {
      await supabase.auth.signOut();
      setLoading(false);
      setErr("هذا الحساب معطّل حالياً. راجع الإدارة.");
      return;
    }

    setLoading(false);
    router.push("/dashboard");
  }

  return (
    <div style={{ maxWidth: 380, margin: "60px auto", padding: 20 }}>
      <h1 style={{ fontFamily: "Cairo, sans-serif", fontWeight: 900, fontSize: 24, textAlign: "center" }}>
        قاعة حديد
      </h1>
      <p style={{ textAlign: "center", color: "#9A9CA3", marginBottom: 24 }}>
        تسجيل الدخول لإدارة اشتراكات قاعتك
      </p>
      <form onSubmit={handleLogin} className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {err && <div className="error-banner">{err}</div>}
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 12, color: "#9A9CA3" }}>البريد الإلكتروني</span>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 12, color: "#9A9CA3" }}>كلمة المرور</span>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        </label>
        <button className="btn-primary" type="submit" disabled={loading}>
          {loading ? "جاري التحقق..." : "دخول"}
        </button>
      </form>
      <p style={{ textAlign: "center", marginTop: 16, fontSize: 14, color: "#9A9CA3" }}>
        تريد طلب حساب؟ <Link href="/signup" style={{ color: "#E8491D" }}>سجّل قاعتك</Link>
      </p>
    </div>
  );
}
