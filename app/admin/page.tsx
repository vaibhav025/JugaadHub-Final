"use client";

import { useMemo, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";
import { supabase } from "@/lib/supabaseClient";
import { api } from "@/lib/api";
import { useIdentities } from "@/lib/useIdentities";
import { identityLabel } from "@/lib/identity";
import { RENTAL_COLUMNS } from "@/lib/columns";
import AdminQueue from "@/components/AdminQueue";
import { useThemeColors } from "@/lib/useThemeColors";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Users,
  ShieldCheck,
  TrendingUp,
  ArrowLeft,
  Package,
} from "lucide-react";

const STATUS_STYLES: Record<string, string> = {
  active: "bg-secondary text-secondary-foreground border-primary/30",
  completed: "bg-secondary text-secondary-foreground border-primary/30",
  pending: "bg-warning/15 text-warning-foreground border-warning/40",
};

interface RevenueTooltipProps {
  active?: boolean;
  payload?: { value?: number }[];
  label?: string | number;
}

function CustomTooltip({ active, payload, label }: RevenueTooltipProps) {
  if (active && payload?.length) {
    return (
      <div className="surface-raised rounded-lg px-3 py-2 text-sm">
        <p className="text-muted-foreground text-xs mb-1">{label}</p>
        <p className="text-popover-foreground font-bold text-sm">
          Revenue: ₹{payload[0]?.value?.toLocaleString()}
        </p>
        <p className="text-primary text-xs">
          Rentals: {payload[1]?.value} units
        </p>
      </div>
    );
  }
  return null;
}

/** Columns of RENTAL_COLUMNS this dashboard aggregates over. */
interface AdminRental {
  created_at: string;
  status: string;
  platform_fee: number | null;
}

export default function AdminPage() {
  const { items, user, authReady } = useApp();
  const [dbRentals, setDbRentals] = useState<AdminRental[]>([]);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const router = useRouter();
  const c = useThemeColors(["chart-1", "chart-3", "chart-4", "border", "muted-foreground"] as const);

  // 1. SECURITY GATEKEEPER: Ensures only users with 'admin' role in Supabase can access this view.
  // Non-admins or unauthenticated users are immediately bounced back to the landing page.
  useEffect(() => {
    if (!authReady) return; // still restoring the session after a refresh
    const checkAdminRole = async () => {
      if (!user) {
        router.push("/");
        return;
      }

      // Role is read server-side; the admin data queries below are still gated by RLS `is_admin()`
      const isAdminUser = await api<{ isAdmin: boolean }>("/api/account/role")
        .then((r) => r.isAdmin)
        .catch(() => false);

      if (isAdminUser) {
        setIsAdmin(true);
      } else {
        setIsAdmin(false);
        router.push("/");
      }
    };

    checkAdminRole();
  }, [user, authReady, router]);

  // 2. Fetch Rentals (Only if Admin)
  useEffect(() => {
    const fetchRentals = async () => {
      if (!isAdmin) return;

      const { data, error } = await supabase
        .from("rentals")
        .select(RENTAL_COLUMNS)
        .order('created_at', { ascending: true });
      
      // Only paid rentals count: offers and refunded bookings earned nothing
      if (data) setDbRentals(data.filter((r) => r.status === "active" || r.status === "completed"));
      if (error) console.error("Error fetching rentals:", error.message);
    };
    fetchRentals();
  }, [isAdmin]);

  // Calculations
  const uniqueUsers = new Set(items.map(i => i.owner_id || i.owner_name)).size;
  const ownerIdentities = useIdentities(items.map((i) => i.owner_id), !!isAdmin);
  const totalEscrowPotential = items.reduce((acc, i) => acc + (i.deposit || 0), 0);
  const platformRevenueReal = dbRentals.reduce((sum, r) => sum + (r.platform_fee || 9), 0);

  //DATA AGGREGATION: Transforms raw DB rental records into a 30-day timeline for Recharts.
  //It maps platform revenue and rental volume to specific dates to visualize growth trends.
  const chartData = useMemo(() => {
    const last30Days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (29 - i));
      return {
        date: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        fullDate: d.toISOString().split('T')[0],
        revenue: 0,
        rentals: 0
      };
    });

    dbRentals.forEach(rental => {
      const rDate = new Date(rental.created_at).toISOString().split('T')[0];
      const dayMatch = last30Days.find(d => d.fullDate === rDate);
      
      if (dayMatch) {
        dayMatch.revenue += (rental.platform_fee || 9); 
        dayMatch.rentals += 1; 
      }
    });

    return last30Days;
  }, [dbRentals]);

  const DYNAMIC_METRICS = [
    { label: "Active Campus Listers", value: uniqueUsers.toString(), sub: `${items.length} items listed`, icon: Users, accent: "text-primary", bg: "bg-secondary", border: "border-primary/30", trend: "Real-time", trendUp: true },
    { label: "Total Deposit Value", value: `₹${totalEscrowPotential.toLocaleString()}`, sub: "Sum of listed security deposits", icon: ShieldCheck, accent: "text-accent-foreground", bg: "bg-accent", border: "border-primary/20", trend: "Live", trendUp: true },
    { label: "Platform Revenue", value: `₹${platformRevenueReal.toLocaleString()}`, sub: "Total platform fees collected", icon: TrendingUp, accent: "text-warning", bg: "bg-warning/15", border: "border-warning/40", trend: "Verified", trendUp: true },
  ];

  // 🔒 LOADING STATE: Jab tak verify na ho
  if (isAdmin === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  if (isAdmin === false) return null;

  return (
    <div className="min-h-screen text-foreground pb-16 md:pb-0">
      <div className="sticky top-0 z-10 px-3 pt-3 sm:px-4">
        <header className="surface-raised max-w-7xl mx-auto rounded-2xl px-3 sm:px-5 py-2.5">
          <div className="flex items-center gap-2 sm:gap-4">
            <Link href="/" className="btn-ghost px-2.5 sm:px-3 py-2 text-muted-foreground hover:text-foreground">
              <ArrowLeft className="w-4 h-4" /> <span className="hidden sm:inline">Back to App</span>
            </Link>
            <div className="h-5 w-px bg-border" />

            {/* 🔥 UPDATED LOGO SECTION 🔥 */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-card p-1 shadow-sm">
                <img
                  src="/JugaadHub Logo.png"
                  alt="JugaadHub Logo"
                  className="w-full h-full object-contain"
                />
              </span>
              <span className="font-display font-bold text-lg sm:text-xl tracking-tight text-foreground">
                Jugaad<span className="text-primary">Hub</span>
              </span>
            </div>

            <div className="ml-auto chip bg-secondary text-secondary-foreground border-primary/30 whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" /> Live<span className="hidden sm:inline"> · USICT Campus</span>
            </div>
          </div>
        </header>
      </div>

      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-8 py-8 animate-fade-in">
        <div className="mb-8">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground mb-1">Platform Analytics</h1>
          <p className="text-muted-foreground text-sm">Real-time transaction monitoring</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {DYNAMIC_METRICS.map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.label} className="surface p-5">
                <div className="flex items-start justify-between mb-4">
                  <div className={`p-2.5 rounded-xl ${m.bg} border ${m.border}`}>
                    <Icon className={`w-5 h-5 ${m.accent}`} />
                  </div>
                  <span className={`chip ${m.trendUp ? "bg-secondary text-secondary-foreground border-primary/30" : "bg-destructive/10 text-destructive-text border-destructive/30"}`}>
                    {m.trend}
                  </span>
                </div>
                <div className="surface-muted rounded-xl px-4 py-3">
                  <p className="font-display text-3xl font-bold tracking-tight text-foreground mb-1">{m.value}</p>
                  <p className="text-sm font-semibold text-foreground/80">{m.label}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{m.sub}</p>
                </div>
              </div>
            );
          })}
        </div>

        <AdminQueue />

        <div className="surface p-4 sm:p-6 mb-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
            <div>
              <h2 className="font-display font-bold text-foreground">30-Day Activity Trend</h2>
              <p className="text-muted-foreground text-sm mt-0.5">Verified rentals from the marketplace</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-chart-3 rounded" /> Revenue</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-chart-4 rounded" /> Rentals</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={chartData} margin={{ top: 5, right: 5, left: 0, bottom: 5 }}>
              <defs>
                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={c["chart-1"]} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={c["chart-1"]} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="rentGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={c["chart-4"]} stopOpacity={0.25} />
                  <stop offset="95%" stopColor={c["chart-4"]} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={c.border} />
              <XAxis
                dataKey="date"
                stroke={c.border}
                tick={{ fill: c["muted-foreground"], fontSize: 10 }}
                tickLine={false}
                interval={5}
              />
              <YAxis stroke={c.border} tick={{ fill: c["muted-foreground"], fontSize: 10 }} tickLine={false} width={40} />
              <Tooltip
                content={<CustomTooltip />}
                cursor={{ stroke: c["muted-foreground"] }}
              />
              <Area type="monotone" dataKey="revenue" stroke={c["chart-3"]} strokeWidth={2} fill="url(#revGrad)" />
              <Area type="monotone" dataKey="rentals" stroke={c["chart-4"]} strokeWidth={1.5} fill="url(#rentGrad)" strokeDasharray="4 2" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="surface overflow-hidden">
          <div className="flex items-center gap-3 px-4 sm:px-6 py-4 sm:py-5 border-b divider">
            <div className="p-2 rounded-xl bg-secondary border border-primary/30">
              <Package className="w-4 h-4 text-primary" />
            </div>
            <h2 className="font-display font-bold text-foreground">Recently Listed Gear</h2>
          </div>
          <div className="overflow-x-auto no-scrollbar focus-visible:ring-2 focus-visible:ring-ring" tabIndex={0} role="region" aria-label="Listings table">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b divider bg-muted">
                  <th className="text-left px-4 sm:px-6 py-4 text-muted-foreground font-semibold text-xs uppercase tracking-wider whitespace-nowrap">Item Name</th>
                  <th className="text-left px-4 sm:px-6 py-4 text-muted-foreground font-semibold text-xs uppercase tracking-wider whitespace-nowrap">Owner</th>
                  <th className="text-left px-4 sm:px-6 py-4 text-muted-foreground font-semibold text-xs uppercase tracking-wider whitespace-nowrap">Rent / Day</th>
                  <th className="text-left px-4 sm:px-6 py-4 text-muted-foreground font-semibold text-xs uppercase tracking-wider whitespace-nowrap">Deposit</th>
                  <th className="text-left px-4 sm:px-6 py-4 text-muted-foreground font-semibold text-xs uppercase tracking-wider whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.length === 0 ? (
                  <tr><td colSpan={5} className="px-6 py-8 text-center text-muted-foreground font-medium">No items listed yet.</td></tr>
                ) : (
                  items.slice(0, 10).map((item, i) => (
                    <tr key={item.id || i} className="hover:bg-muted/60 transition">
                      <td className="px-4 sm:px-6 py-4">
                        <p className="font-semibold text-foreground text-sm line-clamp-1">{item.title}</p>
                        <p className="text-muted-foreground text-xs mt-0.5">{item.category}</p>
                      </td>
                      <td className="px-4 sm:px-6 py-4 text-foreground/80 font-mono text-xs">{item.owner_id && ownerIdentities[item.owner_id] ? identityLabel(ownerIdentities[item.owner_id]) : item.owner_name || "—"}</td>
                      <td className="px-4 sm:px-6 py-4 font-semibold text-foreground whitespace-nowrap">₹{item.dailyRent}</td>
                      <td className="px-4 sm:px-6 py-4 text-primary font-semibold whitespace-nowrap">₹{item.deposit.toLocaleString()}</td>
                      <td className="px-4 sm:px-6 py-4">
                        <span className={`chip ${item.is_available === false ? STATUS_STYLES.pending : STATUS_STYLES.active}`}>{item.is_available === false ? "Rented" : "Available"}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
