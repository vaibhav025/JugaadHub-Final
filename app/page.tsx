"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient"; // Supabase import for fetching the item
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import HeroSection from "@/components/HeroSection";
import CategoryNav from "@/components/CategoryNav";
import MarketplaceFeed from "@/components/MarketplaceFeed";
import HowItWorks from "@/components/HowItWorks";
import { ITEM_COLUMNS, type Category, type Item } from "@/context/AppContext";

import { useApp } from "@/context/AppContext";

// Humne page logic ko ek alag component mein daal diya taaki Suspense use kar sakein
function HomeContent() {
  const [activeCategory, setActiveCategory] = useState<Category | null>(null);

  // Login / AddItem / Checkout modals are rendered once, globally, in ClientProviders
  const { setCheckoutItem, showToast } = useApp();

  // URL parameters padhne ke liye
  const searchParams = useSearchParams();
  const rentItemId = searchParams.get('rent');
  const wantsSearch = searchParams.get('search') === '1';

  useEffect(() => {
    const autoOpenCheckoutModal = async () => {
      // Agar URL mein ?rent=ID hai aur hamara modal open karne wala function available hai
      if (rentItemId && setCheckoutItem) {
        // Step 1: URL ko turant clean kar do taaki page refresh hone par dobara modal na khule
        window.history.replaceState(null, '', '/');

        // Step 2: Supabase se specific item fetch karo
        const { data: item, error } = await supabase
          .from('items')
          .select(ITEM_COLUMNS)
          .eq('id', rentItemId)
          .single();

        // Step 3: Agar item mil gaya, toh usko Checkout state mein daal do (Modal automatically khul jayega)
        if (!error && item) {
          setCheckoutItem(item as unknown as Item);
        } else {
          console.error("Failed to auto-fetch item for checkout:", error);
          showToast({ message: "That listing isn't available any more. Here's everything else on offer.", type: "info" });
        }
      }
    };

    autoOpenCheckoutModal();
  }, [rentItemId, setCheckoutItem, showToast]);

  // The mobile dock's Search tab links here from other pages: focus the search box once it exists
  useEffect(() => {
    if (!wantsSearch) return;
    window.history.replaceState(null, '', '/');
    document.getElementById('global-search')?.focus();
  }, [wantsSearch]);

  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />

      <main id="main-content" className="flex-1 pb-12">
        <HeroSection />
        <CategoryNav active={activeCategory} onCategorySelect={setActiveCategory} />
        <MarketplaceFeed activeCategory={activeCategory} onClearCategory={() => setActiveCategory(null)} />
        <HowItWorks />
      </main>
      <Footer />

    </div>
  );
}

// Main page component jo Suspense boundary provide karta hai
export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-screen" role="status" aria-label="Loading JugaadHub" />}>
      <HomeContent />
    </Suspense>
  );
}
