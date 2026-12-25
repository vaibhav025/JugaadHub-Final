"use client";

import { useState, useRef } from "react";
import { PackagePlus, Image as ImageIcon, ChevronDown } from "lucide-react";
import { useApp, type Category } from "@/context/AppContext";
import { api, errorMessage } from "@/lib/api";
import { compressImage } from "@/lib/compressImage";
import { CATEGORIES, minDepositFor } from "@/lib/config";
import Modal from "@/components/ui/Modal";

export default function AddItemModal() {
  const { setShowAddItemModal, showToast, refreshItems } = useApp();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Category>("Electronics");
  const [description, setDescription] = useState("");
  const [dailyRent, setDailyRent] = useState("");
  const [deposit, setDeposit] = useState("");
  const [itemValue, setItemValue] = useState("");
  const [maxDays, setMaxDays] = useState(10); 
  const [loading, setLoading] = useState(false);
  
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const close = () => setShowAddItemModal(false);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        showToast({ message: "Please choose a JPEG, PNG or WebP image.", type: "error" });
        e.target.value = "";
        return;
      }
      if (file.size > 20 * 1024 * 1024) { // shrunk in the browser before upload
        showToast({ message: "That photo is too large. Choose one under 20 MB.", type: "error" });
        return;
      }
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const minDeposit = minDepositFor(Number(itemValue) || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageFile || !title.trim() || !dailyRent || !itemValue) {
      showToast({ message: "Add a photo, name, rent and item value.", type: "error" });
      return;
    }
    if (Number(deposit) < minDeposit) {
      showToast({ message: `This item needs a deposit of at least ₹${minDeposit}.`, type: "error" });
      return;
    }

    setLoading(true);
    try {
      const form = new FormData();
      form.append("title", title.trim());
      form.append("category", category);
      form.append("description", description.trim());
      form.append("dailyRent", dailyRent);
      form.append("deposit", deposit || "0");
      form.append("itemValue", itemValue);
      form.append("maxDays", String(maxDays));
      form.append("file", await compressImage(imageFile), "photo.jpg");
      await api("/api/items", { form });

      showToast({ message: "Item Listed Successfully!", type: "success" });
      void refreshItems();
      close();
    } catch (err: unknown) {
      showToast({ message: errorMessage(err), type: "error" });
    } finally {
      setLoading(false);
    }
  };

  // Reusable input class for the custom theme
  const inputClassName = "input-field py-3";

  return (
    <Modal
      title={
        <>
          List an Item
          <span className="ml-2 text-xs font-sans font-semibold text-muted-foreground">Earn from your gear</span>
        </>
      }
      icon={<PackagePlus className="w-4 h-4" />}
      onClose={close}
    >
      {/* Form Body */}
      <form onSubmit={handleSubmit} className="space-y-4">
        
        {/* Image Upload Area */}
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload item photo"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), fileInputRef.current?.click())}
          className={`relative h-40 sm:h-44 border-2 border-dashed rounded-xl cursor-pointer overflow-hidden flex flex-col items-center justify-center gap-2 transition-all ${imagePreview ? 'border-primary shadow-sm' : 'border-border bg-muted hover:border-primary/50'}`}
        >
          {imagePreview ? (
            <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
          ) : (
            <>
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-card border border-border shadow-xs">
                <ImageIcon className="w-6 h-6 text-primary" />
              </span>
              <p className="text-xs font-bold text-foreground">Upload Item Photo</p>
              <p className="text-[11px] text-muted-foreground">JPEG, PNG or WebP</p>
            </>
          )}
          <input type="file" ref={fileInputRef} onChange={handleImageChange} className="hidden" accept="image/jpeg,image/png,image/webp" />
        </div>

        <input type="text" maxLength={120} required placeholder="Item Name" aria-label="Item Name" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClassName} />

        <div className="relative">
          <select value={category} aria-label="Category" onChange={(e) => setCategory(e.target.value as Category)} className={`${inputClassName} appearance-none pr-10 cursor-pointer`}>
            {CATEGORIES.map(c => <option key={c} value={c} className="bg-popover text-popover-foreground">{c}</option>)}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        </div>

        <div>
          <textarea
            rows={3}
            maxLength={2000}
            placeholder="Condition, what's included (charger, case, lens cap…), pickup spot"
            aria-label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={`${inputClassName} resize-y leading-relaxed`}
          />
          <p className="ml-1 mt-1 text-[11px] text-muted-foreground">Optional, but renters book faster when they know the condition.</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <input type="number" required min={1} step={1} placeholder="Rent/Day (₹)" aria-label="Rent per day" value={dailyRent} onChange={(e) => setDailyRent(e.target.value)} className={inputClassName} />
          <input type="number" min={minDeposit} step={1} placeholder="Security Deposit (₹)" aria-label="Security deposit" value={deposit} onChange={(e) => setDeposit(e.target.value)} className={inputClassName} />
        </div>

        <div>
          <label htmlFor="add-item-value" className="label ml-1">What would it cost to replace? (₹)</label>
          <input id="add-item-value" type="number" required min={1} max={1000000} step={1} value={itemValue} onChange={(e) => setItemValue(e.target.value)} className={inputClassName} />
          <p className="ml-1 mt-1 text-[11px] text-muted-foreground">
            {minDeposit > 0
              ? `Needs a deposit of at least ₹${minDeposit.toLocaleString()}. The deposit is all we can hold if the item is lost or damaged.`
              : "The deposit is all we can hold if the item is lost or damaged, so set one that protects you."}
          </p>
        </div>

        <div>
          <label htmlFor="add-item-max-days" className="label ml-1">Maximum Rental Days Allowed</label>
          <input 
            id="add-item-max-days"
            type="number" 
            min="1" 
            max="60" 
            placeholder="Max Days (e.g. 10)" 
            value={maxDays} 
            onChange={(e) => setMaxDays(Number(e.target.value))} 
            className={inputClassName} 
          />
        </div>

        {/* Submit Button */}
        <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 mt-2 text-base rounded-xl">
          {loading ? "Uploading…" : "List Item Now"}
        </button>
      </form>
    </Modal>
  );
}
