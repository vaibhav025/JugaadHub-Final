"use client";

import { useState } from "react";
import { KeyRound, Loader2, ShieldCheck, CheckCircle2 } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import Modal from "@/components/ui/Modal";
import OtpInput, { type OtpStatus } from "@/components/ui/OtpInput";
import EscrowTimeline from "@/components/ui/EscrowTimeline";

interface Props {
  rentalId: string;
  itemName?: string;
  renterName?: string;
  onClose: () => void;
  /** Called after the renter's OTP matches — parent opens the camera proof next */
  onVerified: () => void;
}

const OTP_LENGTH = 4;

export default function HandoverOtpModal({ rentalId, itemName, renterName, onClose, onVerified }: Props) {
  const [otp, setOtp] = useState("");
  const [status, setStatus] = useState<OtpStatus>("idle");
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");

  const verify = async (code: string) => {
    if (code.length !== OTP_LENGTH || checking) return;
    setChecking(true);
    setMessage("");

    // Checked on the server; wrong attempts are counted and lock after 5
    try {
      await api(`/api/rentals/${rentalId}/verify-otp`, { body: { otp: code } });
      setStatus("success");
      setMessage("OTP matched. Opening camera for handover proof…");
      setTimeout(onVerified, 900);
    } catch (err) {
      setStatus("error");
      setMessage(errorMessage(err, "Couldn't verify the code. Please try again."));
    }
    setChecking(false);
  };

  const handleChange = (v: string) => {
    setOtp(v);
    if (status === "error") {
      setStatus("idle");
      setMessage("");
    }
  };

  return (
    <Modal title="Verify Handover" icon={<KeyRound className="h-4 w-4" />} onClose={onClose} locked={status === "success"}>
      <div className="space-y-6">
        <EscrowTimeline stage={0} compact />

        <div className="text-center">
          <p className="text-sm text-muted-foreground">
            Ask <span className="font-semibold text-foreground">{renterName || "the renter"}</span> for the {OTP_LENGTH}-digit OTP
            {itemName ? (
              <>
                {" "}for <span className="font-semibold text-foreground">{itemName}</span>
              </>
            ) : null}
            .
          </p>
        </div>

        <OtpInput
          length={OTP_LENGTH}
          value={otp}
          onChange={handleChange}
          onComplete={verify}
          status={status}
          disabled={checking || status === "success"}
          label="Renter's handover OTP"
        />

        {/* Live region so screen readers hear the result */}
        <p
          role="status"
          aria-live="polite"
          className={`flex min-h-[1.25rem] items-center justify-center gap-1.5 text-center text-sm font-medium ${
            status === "error" ? "text-destructive-text" : status === "success" ? "text-primary" : "text-muted-foreground"
          }`}
        >
          {status === "success" && <CheckCircle2 className="h-4 w-4" />}
          {message || "Only hand over the item after the code matches."}
        </p>

        <button
          onClick={() => verify(otp)}
          disabled={otp.length !== OTP_LENGTH || checking || status === "success"}
          className="btn-primary w-full py-3 text-base"
        >
          {checking ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShieldCheck className="h-5 w-5" />}
          {checking ? "Verifying…" : "Verify & Continue"}
        </button>
      </div>
    </Modal>
  );
}
