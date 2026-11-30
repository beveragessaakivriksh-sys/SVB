import { db } from "@/api/db";

import React, { useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Mail, Lock, Loader2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import { toast } from "@/components/ui/use-toast";
import { safeReturnTo } from "@/lib/authReturnTo";
import { ensureDistributorInvoiceSeries } from "@/lib/invoiceSeries";

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [role, setRole] = useState("user");
  const [distributorName, setDistributorName] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (role === "distributor" && !distributorName.trim()) {
      setError("Enter the distributor name for this account");
      return;
    }

    setLoading(true);
    try {
      // Email confirmation is disabled in supabase/config.toml, so signUp
      // establishes the session immediately — no OTP screen is needed.
      await db.auth.register({
        email,
        password,
        role,
        distributorName: role === "distributor" ? distributorName.trim() : undefined,
      });

      if (role === "distributor") {
        // A distributor is identified by the name entered at signup. Give it
        // its own invoice series straight away and link this account to it.
        const distributor = await ensureDistributorInvoiceSeries(distributorName.trim());
        const profile = await db.auth.me();
        if (profile?.id && distributor?.id) {
          await db.entities.User.update(profile.id, { distributor_id: distributor.id });
        }
        toast({
          title: "Distributor account created",
          description: `Invoice series ${distributor?.invoice_prefix || ""}${distributor?.invoice_next_number ?? ""} is ready`,
        });
      }

      window.location.href = safeReturnTo();
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      icon={UserPlus}
      title="Create your account"
      subtitle="Sign up to get started"
      footer={
        <>
          Already have an account?{" "}
          <Link
            to={"/login" + (safeReturnTo() !== "/" ? "?returnTo=" + encodeURIComponent(safeReturnTo()) : "")}
            className="text-primary font-medium hover:underline"
          >
            Log in
          </Link>
        </>
      }
    >
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Confirm Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label>Account Type</Label>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => setRole("user")} className={`h-11 rounded-md border text-sm font-medium transition-colors ${role === "user" ? "border-primary bg-primary/10 text-primary" : "border-input text-muted-foreground"}`}>User</button>
            <button type="button" onClick={() => setRole("admin")} className={`h-11 rounded-md border text-sm font-medium transition-colors ${role === "admin" ? "border-primary bg-primary/10 text-primary" : "border-input text-muted-foreground"}`}>Admin</button>
            <button type="button" onClick={() => setRole("distributor")} className={`h-11 rounded-md border text-sm font-medium transition-colors ${role === "distributor" ? "border-primary bg-primary/10 text-primary" : "border-input text-muted-foreground"}`}>Distributor</button>
          </div>
          <p className="text-[11px] text-muted-foreground">User = operational tabs. Admin = all tabs. Distributor = only Distributor Incoming Orders and the Distributor Orders section (view-only).</p>
          {role === "distributor" && (
            <div className="space-y-1">
              <Label htmlFor="distributorName">Distributor Name</Label>
              <Input
                id="distributorName"
                placeholder="Name of the distributor this account belongs to"
                value={distributorName}
                onChange={(e) => setDistributorName(e.target.value)}
                className="h-11"
              />
              <p className="text-[11px] text-muted-foreground">Enter the existing distributor name, or a new one to create it. Its invoice series is created immediately — no verification code needed.</p>
            </div>
          )}
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Creating account...
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
