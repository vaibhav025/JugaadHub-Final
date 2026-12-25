"use client";

import { useState } from "react";
import { ShieldCheck, CheckCircle2, Fingerprint, FileText, Loader2 } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api, errorMessage, useServerConfig } from "@/lib/api";
import Modal from "@/components/ui/Modal";

const VALID_OTP = "123456";
const MOCK_USER_DETAILS = {
  gender: "Male",
  address: "USICT, GGSIPU Campus, Dwarka, New Delhi",
  document: "Aadhaar Card",
};

export default function DigilockerModal({ onClose, onSuccess }: { onClose: () => void, onSuccess?: () => void }) {
  const { user } = useApp();
  const config = useServerConfig();
  
  const [step, setStep] = useState<"aadhaar" | "otp" | "success">("aadhaar");
  const [aadhaarNum, setAadhaarNum] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  
  // 🔥 Naya state random DOB store karne ke liye
  const [dob, setDob] = useState("");

  // 🔥 Naya function jo 1 Jan 2007 se 15 Mar 2008 ke beech random date nikalega
  const generateRandomDOB = () => {
    // JS dates: Year, Month (0-indexed: 0=Jan, 2=Mar), Day
    const start = new Date(2007, 0, 1).getTime(); // 1st Jan 2007
    const end = new Date(2008, 2, 15).getTime();  // 15th March 2008
    
    const randomTime = start + Math.random() * (end - start);
    const date = new Date(randomTime);
    
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0'); // Months are 0-11
    const yyyy = date.getFullYear();
    
    return `${dd}-${mm}-${yyyy}`;
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aadhaarNum.length !== 12) return setError("Please enter a valid 12-digit Aadhaar number");
    setError("");
    setLoading(true);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    setLoading(false);
    setStep("otp");
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp !== VALID_OTP) return setError(`Invalid OTP. Please enter ${VALID_OTP} for demo.`);
    setError("");
    setLoading(true);
    
    // API Delay simulate kar rahe hain
    await new Promise((resolve) => setTimeout(resolve, 2000));
    
    // 🔥 Success hone par random DOB generate karke state mein set kar do
    setDob(generateRandomDOB());
    
    setLoading(false);
    setStep("success");
  };

  const handleCompleteSetup = async () => {
    if (!user) return;
    setLoading(true);
    try {
      await api("/api/kyc/demo", { body: {} });
      
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Couldn't complete verification."));
    } finally {
      setLoading(false);
    }
  };

  if (config && !config.demoKyc) {
    return (
      <Modal title="KYC Verification" icon={<ShieldCheck className="w-5 h-5" />} onClose={onClose} size="sm">
        <div className="space-y-4 text-sm text-muted-foreground">
          <p>
            Identity verification through DigiLocker isn&apos;t live yet. Your campus email already confirms you&apos;re a
            GGSIPU student. We&apos;ll let you know when ID verification opens.
          </p>
          <button onClick={onClose} className="btn-outline w-full">Close</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="KYC Verification" icon={<ShieldCheck className="w-5 h-5" />} onClose={onClose}>
          {step === "aadhaar" && (
            <form onSubmit={handleSendOtp} className="space-y-5">
              <div className="text-center mb-6">
                <div className="w-16 h-16 surface-muted rounded-full flex items-center justify-center mx-auto mb-3">
                  <Fingerprint className="w-8 h-8 text-primary" />
                </div>
                <h3 className="font-display text-xl font-bold text-foreground">Link DigiLocker</h3>
                <p className="text-sm text-muted-foreground mt-1">Verify your identity to start renting safely on JugaadHub.</p>
              </div>

              <p className="rounded-lg border border-warning/40 bg-warning/15 px-3 py-2 text-xs font-medium text-warning-foreground">
                Demo only — please don&apos;t enter your real Aadhaar number. Any 12 digits work, and nothing you type here is stored.
              </p>

              <div>
                <label htmlFor="kyc-aadhaar" className="label">Aadhaar Number</label>
                <input
                  id="kyc-aadhaar"
                  type="text"
                  inputMode="numeric"
                  maxLength={12}
                  placeholder="Any 12 digits (demo)"
                  autoComplete="off"
                  value={aadhaarNum}
                  onChange={(e) => setAadhaarNum(e.target.value.replace(/\D/g, ""))}
                  className="input-field py-3.5 font-mono font-bold tracking-widest text-center text-foreground"
                />
                {error && <p role="alert" className="text-xs text-destructive-text font-medium mt-2 text-center">{error}</p>}
              </div>

              <button disabled={loading || aadhaarNum.length !== 12} type="submit" className="btn-primary w-full py-3.5 text-base rounded-xl">
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Send OTP"}
              </button>
            </form>
          )}

          {step === "otp" && (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div className="text-center mb-6">
                <h3 className="font-display text-xl font-bold text-foreground">Enter OTP</h3>
                <p className="text-sm text-muted-foreground mt-1">Sent to mobile linked with Aadhaar ending in <span className="font-bold text-foreground">XXXX</span></p>
                <div className="chip mt-3 border-primary/30 bg-secondary text-secondary-foreground text-xs">
                  Demo OTP: {VALID_OTP}
                </div>
              </div>

              <div>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  aria-label="6-digit OTP"
                  maxLength={6}
                  placeholder="• • • • • •"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  className="input-field py-4 font-mono font-black text-2xl tracking-[0.5em] text-center text-foreground caret-primary"
                />
                {error && <p role="alert" className="text-xs text-destructive-text font-medium mt-2 text-center">{error}</p>}
              </div>

              <button disabled={loading || otp.length !== 6} type="submit" className="btn-primary w-full py-3.5 text-base rounded-xl">
                {loading ? <><Loader2 className="w-5 h-5 animate-spin"/> Fetching...</> : "Verify & Fetch"}
              </button>
            </form>
          )}

          {step === "success" && (
            <div className="text-center space-y-5 animate-scale-in">
              <div className="w-20 h-20 bg-secondary border border-primary/30 rounded-full flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="w-10 h-10 text-primary" />
              </div>
              <div>
                <h3 className="font-display text-2xl font-bold text-foreground">KYC Verified!</h3>
                <p className="text-sm text-muted-foreground mt-1">Your identity has been securely fetched.</p>
              </div>

              <div className="surface-muted rounded-xl p-4 text-left space-y-3 relative overflow-hidden">
                <div className="flex items-center gap-2 mb-2 border-b divider pb-2 relative z-10">
                  <FileText className="w-4 h-4 text-primary" />
                  <span className="text-xs font-bold text-primary uppercase tracking-wider">DigiLocker Record</span>
                </div>
                <div className="grid grid-cols-2 gap-y-3 gap-x-4 relative z-10">
                  <div>
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Full Name</p>
                    <p className="text-sm font-bold text-foreground break-words">{user?.name || "Student"}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">DOB</p>
                    {/* 🔥 Yahan humara random generate kiya hua DOB render ho raha hai */}
                    <p className="text-sm font-bold text-foreground font-mono">{dob}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Address</p>
                    <p className="text-xs font-semibold text-foreground/80 leading-snug">{MOCK_USER_DETAILS.address}</p>
                  </div>
                </div>
              </div>

              <button 
                onClick={handleCompleteSetup} 
                disabled={loading}
                className="btn-primary w-full py-3.5 text-base rounded-xl"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Complete Setup"}
              </button>
            </div>
          )}
    </Modal>
  );
}
