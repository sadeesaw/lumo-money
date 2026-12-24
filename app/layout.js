import { Geist, Montserrat } from "next/font/google";
import "./globals.css";
import "./lumo-theme.css";
import AppShell from "../components/app-shell";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata = {
  title: "Lumo Money — Simplified Finances",
  description: "A clear view of your money, powered by your bank messages.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geist.variable} ${montserrat.variable}`}>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
