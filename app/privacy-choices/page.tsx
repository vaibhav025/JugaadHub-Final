import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PrivacyChoices from "@/components/legal/PrivacyChoices";

export const metadata: Metadata = {
  title: "Your Data & Rights · JugaadHub",
  description: "Download your JugaadHub data, request correction or deletion, and manage preferences on this device.",
};

export default function PrivacyChoicesPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <PrivacyChoices />
      <Footer />
    </div>
  );
}
