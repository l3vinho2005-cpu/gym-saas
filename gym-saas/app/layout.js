import "./globals.css";

export const metadata = {
  title: "قاعة حديد - إدارة الاشتراكات",
  description: "برنامج إدارة اشتراكات المتدربين لقاعات كمال الأجسام",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
