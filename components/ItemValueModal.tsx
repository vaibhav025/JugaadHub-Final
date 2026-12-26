"use client";

import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import Modal from "@/components/ui/Modal";
import { useApp, type Item } from "@/context/AppContext";
import { api, errorMessage } from "@/lib/api";
import { COSTLY_ITEM_VALUE, minDepositFor } from "@/lib/config";

/** The owner says what the item is worth, which decides the smallest deposit and who may rent it. */
export default function ItemValueModal({ item, onClose }: { item: Item; onClose: () => void }) {
  const { showToast, refreshItems } = useApp();
  const [value, setValue] = useState(item.item_value ? String(item.item_value) : "");
  const [deposit, setDeposit] = useState(String(item.deposit));
  const [busy, setBusy] = useState(false);
  const minDeposit = minDepositFor(Number(value) || 0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/api/items/${item.id}`, { method: "PATCH", body: { itemValue: Number(value), deposit: Number(deposit) } });
      showToast({ message: "Listing updated.", type: "success" });
      await refreshItems();
      onClose();
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
      setBusy(false);
    }
  };

  return createPortal(
    <Modal title="Item value and deposit" size="sm" onClose={onClose} locked={busy}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          What would it cost to replace {item.title}? For items worth ₹{COSTLY_ITEM_VALUE.toLocaleString()} or more, low-rated renters pay double the deposit or can&apos;t rent.
        </p>
        <label className="block text-sm font-medium text-foreground">
          Item value (₹)
          <input type="number" required min={1} max={1000000} step={1} value={value} onChange={(e) => setValue(e.target.value)} className="input-field mt-1" />
        </label>
        <label className="block text-sm font-medium text-foreground">
          Refundable deposit (₹)
          <input type="number" required min={minDeposit} max={1000000} step={1} value={deposit} onChange={(e) => setDeposit(e.target.value)} className="input-field mt-1" />
          {minDeposit > 0 && <span className="mt-1 block text-xs font-normal text-muted-foreground">At least ₹{minDeposit.toLocaleString()} for this value.</span>}
        </label>
        <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? "Saving…" : "Save"}</button>
      </form>
    </Modal>,
    document.body
  );
}
