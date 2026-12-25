"use client";

import { useState } from "react";
import { Building2, Loader2 } from "lucide-react";
import Modal from "@/components/ui/Modal";
import { api, errorMessage } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { WITHDRAW_MIN } from "@/lib/config";

/** Requests a payout. The amount leaves the wallet now; an admin sends it by UPI and records the reference. */
export default function WithdrawModal({ balance, onClose, onDone }: { balance: number; onClose: () => void; onDone: () => void }) {
  const { showToast } = useApp();
  const [amount, setAmount] = useState("");
  const [upi, setUpi] = useState("");
  const [busy, setBusy] = useState(false);
  const value = Number(amount);
  const valid = Number.isInteger(value) && value >= WITHDRAW_MIN && value <= balance && /^[\w.\-]{2,64}@[A-Za-z]{2,32}$/.test(upi.trim());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/wallet", { body: { action: "withdraw", amount: value, upi: upi.trim() } });
      showToast({ message: `Withdrawal of ₹${value} requested. You'll see it here once it's sent.`, type: "success" });
      onDone();
      onClose();
    } catch (err) {
      showToast({ message: errorMessage(err), type: "error" });
      setBusy(false);
    }
  };

  return (
    <Modal title="Withdraw" icon={<Building2 className="h-4 w-4" />} size="sm" onClose={onClose} locked={busy}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Available: <span className="font-bold text-foreground">₹{balance.toLocaleString()}</span>. The JugaadHub team sends withdrawals by hand, so it isn&apos;t instant. If one can&apos;t be sent, the money returns to your wallet.
        </p>
        <label className="block text-sm font-medium text-foreground">
          Amount (₹, at least {WITHDRAW_MIN})
          <input type="number" inputMode="numeric" min={WITHDRAW_MIN} max={Math.floor(balance)} step={1} required value={amount} onChange={(e) => setAmount(e.target.value)} className="input-field mt-1" />
        </label>
        <label className="block text-sm font-medium text-foreground">
          Your UPI ID
          <input type="text" required autoComplete="off" autoCapitalize="none" placeholder="name@bank" value={upi} onChange={(e) => setUpi(e.target.value)} className="input-field mt-1" />
        </label>
        <button type="submit" disabled={!valid || busy} className="btn-primary w-full py-3">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : "Request withdrawal"}
        </button>
      </form>
    </Modal>
  );
}
