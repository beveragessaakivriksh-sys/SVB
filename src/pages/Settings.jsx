import { db } from "@/api/db";

import { useEffect, useState } from "react";

import { useNavigate } from "react-router-dom";
import PageShell from "@/components/PageShell";
import { CATEGORIES, FLAVOURS } from "@/lib/constants";
import { padNumber } from "@/lib/billUtils";
import { DEFAULT_SERIES, defaultDistributorPrefix, ensureDistributorInvoiceSeries } from "@/lib/invoiceSeries";
import { sortPartiesAlpha } from "@/lib/partyUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Plus, Trash2, Save, Database, Pencil, Check, X } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

const SERIES_LABELS = { gst: "GST Customers", non_gst: "Non-GST Customers", internal: "Internal Orders (Incoming Orders)", distributor: "Distributors Invoice Number" };
const SERIES_SHORT = { gst: "GST", non_gst: "Non-GST", internal: "Internal" };

export default function Settings() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [distributors, setDistributors] = useState([]);
  const [series, setSeries] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [distSeriesDrafts, setDistSeriesDrafts] = useState({});
  const [users, setUsers] = useState([]);
  const [newProd, setNewProd] = useState({ category: "Goli Fizz", flavour: "" });
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState({ category: "Goli Fizz", flavour: "" });
  const [newDistName, setNewDistName] = useState("");
  const [editingDistId, setEditingDistId] = useState(null);
  const [editDistName, setEditDistName] = useState("");

  const load = async () => {
    const [productList, distributorList, seriesList, userList] = await Promise.all([
      db.entities.Product.list(),
      db.entities.Distributor.list(),
      db.entities.InvoiceSeries.list(),
      db.entities.User.list(),
    ]);
    setProducts(productList);
    const sortedDistributors = sortPartiesAlpha(distributorList);
    setDistributors(sortedDistributors);
    setSeries(seriesList);
    setUsers(userList);
    setDrafts(Object.fromEntries(seriesList.map((x) => [x.id, {
      prefix: x.prefix || "",
      series_name: x.series_name || "",
      next_number: Number(x.next_number) || 1,
      padding: Number(x.padding) || 0,
    }])));
    // One independent invoice series per distributor.
    setDistSeriesDrafts(Object.fromEntries(sortedDistributors.map((d) => [d.id, {
      prefix: (d.invoice_prefix && d.invoice_prefix !== "DST-")
        ? d.invoice_prefix
        : defaultDistributorPrefix(d.distributor_name || d.display_name),
      next_number: Number(d.invoice_next_number) || 1001,
      padding: Number(d.invoice_padding) ?? 4,
    }])));
  };
  useEffect(() => { load(); }, []);

  const addProduct = async () => {
    const flavour = (newProd.flavour || "").trim();
    if (!flavour) return toast({ variant: "destructive", title: "Enter a flavour name" });
    const exists = products.some((p) => p.category === newProd.category && p.flavour.toLowerCase() === flavour.toLowerCase());
    if (exists) return toast({ variant: "destructive", title: "Product already exists" });
    await db.entities.Product.create({ category: newProd.category, flavour, is_active: true, sort_order: products.length });
    toast({ title: "Product added", description: `${newProd.category} - ${flavour}` });
    setNewProd({ ...newProd, flavour: "" });
    load();
  };

  const startEdit = (p) => { setEditingId(p.id); setEditValue({ category: p.category, flavour: p.flavour }); };
  const cancelEdit = () => { setEditingId(null); setEditValue({ category: "Goli Fizz", flavour: "" }); };

  const saveEdit = async () => {
    const p = products.find((x) => x.id === editingId);
    if (!p) return cancelEdit();
    const flavour = (editValue.flavour || "").trim();
    if (!flavour) return toast({ variant: "destructive", title: "Flavour name required" });
    if (p.category === editValue.category && p.flavour === flavour) return cancelEdit();
    const dup = products.some((x) => x.id !== p.id && x.category === editValue.category && x.flavour.toLowerCase() === flavour.toLowerCase());
    if (dup) return toast({ variant: "destructive", title: "Another product already uses that name" });
    await db.entities.Product.update(p.id, { category: editValue.category, flavour });
    toast({ title: "Product updated", description: `${editValue.category} - ${flavour}` });
    cancelEdit();
    load();
  };

  const toggleProduct = async (p) => {
    await db.entities.Product.update(p.id, { is_active: !p.is_active });
    load();
  };

  const removeProduct = async (p) => {
    if (!confirm(`Delete ${p.category} - ${p.flavour}?`)) return;
    await db.entities.Product.delete(p.id);
    load();
  };

  // Distributor names are managed here just like products. Full GST, address,
  // pricing and hotel details live in the Distributors tab.
  const addDistributor = async () => {
    const name = (newDistName || "").trim();
    if (!name) return toast({ variant: "destructive", title: "Enter a distributor name" });
    if (distributors.some((d) => (d.distributor_name || "").toLowerCase() === name.toLowerCase())) {
      return toast({ variant: "destructive", title: "Distributor already exists" });
    }
    try {
      // Give every distributor its own invoice series from the moment it is
      // created. Leaving invoice_prefix unset would make all distributors
      // share the database default "DST-"/1001 and produce duplicate numbers.
      await db.entities.Distributor.create({
        distributor_name: name,
        display_name: name,
        invoice_prefix: defaultDistributorPrefix(name),
        invoice_next_number: 1001,
        invoice_padding: 4,
      });
      toast({ title: "Distributor added", description: name });
      setNewDistName("");
      load();
    } catch (e) {
      toast({ variant: "destructive", title: "Error", description: e.message });
    }
  };

  const startEditDist = (d) => { setEditingDistId(d.id); setEditDistName(d.distributor_name || ""); };
  const cancelEditDist = () => { setEditingDistId(null); setEditDistName(""); };

  const saveEditDist = async () => {
    const name = (editDistName || "").trim();
    if (!name) return toast({ variant: "destructive", title: "Distributor name required" });
    const d = distributors.find((x) => x.id === editingDistId);
    if (!d) return cancelEditDist();
    if (d.distributor_name === name) return cancelEditDist();
    if (distributors.some((x) => x.id !== d.id && (x.distributor_name || "").toLowerCase() === name.toLowerCase())) {
      return toast({ variant: "destructive", title: "Another distributor already uses that name" });
    }
    try {
      await db.entities.Distributor.update(d.id, {
        distributor_name: name,
        display_name: d.display_name === d.distributor_name ? name : d.display_name,
      });
      toast({ title: "Distributor updated", description: name });
      cancelEditDist();
      load();
    } catch (e) {
      toast({ variant: "destructive", title: "Error", description: e.message });
    }
  };

  const removeDist = async (d) => {
    if (!confirm("Delete " + d.distributor_name + "? Its hotels, orders and bills will also be removed.")) return;
    try {
      await db.entities.Distributor.delete(d.id);
      toast({ title: "Distributor deleted" });
      load();
    } catch (e) {
      toast({ variant: "destructive", title: "Error", description: e.message });
    }
  };
  const setDraft = (id, field, value) => {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
  };

  const saveSeries = async (s) => {
    const d = drafts[s.id];
    if (!d?.prefix) return toast({ variant: "destructive", title: "Enter a prefix (e.g. INV-)" });
    await db.entities.InvoiceSeries.update(s.id, {
      prefix: d.prefix,
      series_name: d.series_name,
      next_number: Number(d.next_number) || 1,
      padding: Number(d.padding) || 0,
    });
    toast({ title: "Invoice series saved", description: `Next invoice: ${d.prefix}${padNumber(Number(d.next_number) || 1, Number(d.padding) || 4)}` });
    load();
  };

  const addSeries = async (type) => {
    await db.entities.InvoiceSeries.create({ ...DEFAULT_SERIES[type] });
    toast({ title: "Invoice series created", description: `${DEFAULT_SERIES[type].prefix}${DEFAULT_SERIES[type].next_number}` });
    load();
  };

  const setDistDraft = (id, field, value) => {
    setDistSeriesDrafts((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
  };

  const saveDistSeries = async (d) => {
    const draft = distSeriesDrafts[d.id];
    if (!draft?.prefix) return toast({ variant: "destructive", title: "Enter a prefix (e.g. SB-)" });
    try {
      await db.entities.Distributor.update(d.id, {
        invoice_prefix: draft.prefix,
        invoice_next_number: Number(draft.next_number) || 1,
        invoice_padding: Number(draft.padding) || 0,
      });
      toast({ title: "Distributor invoice series saved", description: `${d.distributor_name}: ${draft.prefix}${padNumber(Number(draft.next_number) || 1, Number(draft.padding) || 4)}` });
      load();
    } catch (e) {
      toast({ variant: "destructive", title: "Error", description: e.message });
    }
  };

  // Link a distributor login to exactly one distributor. Distributor accounts
  // see only that distributor's incoming orders / order section.
  const assignDistributorAccount = async (profile, distributorId) => {
    try {
      if (distributorId) {
        // Identify the distributor and make sure its invoice series exists.
        const selected = distributors.find((d) => d.id === distributorId);
        await ensureDistributorInvoiceSeries(selected || distributorId);
      }
      await db.entities.User.update(profile.id, { distributor_id: distributorId || null });
      toast({ title: distributorId ? "Distributor access assigned" : "Distributor access removed", description: profile.email || "" });
      load();
    } catch (e) {
      toast({ variant: "destructive", title: "Error", description: e.message });
    }
  };

  const clearData = async (entity) => {
    if (!confirm(`Delete ALL ${entity} records? This cannot be undone.`)) return;
    await db.entities[entity].deleteMany({});
    toast({ title: `${entity} cleared` });
    load();
  };

  const deleteAccount = async () => {
    if (!confirm("Delete your account? This will wipe local credentials and sign you out. This action is irreversible.")) return;
    if (!confirm("Are you absolutely sure? This cannot be undone.")) return;
    try {
      localStorage.clear();
      sessionStorage.clear();
      await db.auth.logout();
      navigate("/login", { replace: true });
    } catch (e) {
      toast({ variant: "destructive", title: "Error", description: e.message });
    }
  };

  return (
    <PageShell title="Settings" subtitle="Products, invoice series and data management">
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Products — type, add, modify, delete */}
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="mb-1 text-sm font-semibold">Products</h3>
          <p className="mb-3 text-[11px] text-muted-foreground">Type a flavour name to add it. Changes are reflected across the whole app.</p>
          <div className="mb-3 flex flex-wrap gap-2">
            <Select value={newProd.category} onValueChange={(v) => setNewProd({ ...newProd, category: v })}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
            <Input
              className="w-40"
              placeholder="Flavour name (e.g. Orange)"
              value={newProd.flavour}
              list="flavour-suggestions"
              onChange={(e) => setNewProd({ ...newProd, flavour: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addProduct(); } }}
            />
            <datalist id="flavour-suggestions">{FLAVOURS.map((f) => <option key={f} value={f} />)}</datalist>
            <Button onClick={addProduct}><Plus className="h-4 w-4 mr-1" /> Add</Button>
          </div>
          <div className="max-h-72 overflow-y-auto">
            {products.map((p) => (
              <div key={p.id} className="flex items-center justify-between border-t border-border py-2 text-sm">
                {editingId === p.id ? (
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <Select value={editValue.category} onValueChange={(v) => setEditValue({ ...editValue, category: v })}>
                      <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
                      <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                    <Input className="h-8 w-40" value={editValue.flavour} onChange={(e) => setEditValue({ ...editValue, flavour: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") saveEdit(); if (e.key === "Escape") cancelEdit(); }} />
                    <div className="flex items-center gap-1">
                      <Button size="icon" className="h-8 w-8" onClick={saveEdit}><Check className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={cancelEdit}><X className="h-4 w-4" /></Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span>{p.category} - {p.flavour}</span>
                    <div className="flex items-center gap-3">
                      <Switch checked={p.is_active} onCheckedChange={() => toggleProduct(p)} />
                      <button onClick={() => startEdit(p)} className="text-muted-foreground hover:text-primary" title="Modify"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => removeProduct(p)} className="text-muted-foreground hover:text-destructive" title="Delete"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </>
                )}
              </div>
            ))}
            {products.length === 0 && <div className="py-4 text-center text-sm text-muted-foreground">No products yet — add your first above.</div>}
          </div>
        </div>

        {/* Distributor names */}
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="mb-1 text-sm font-semibold">Distributor Names</h3>
          <p className="mb-3 text-[11px] text-muted-foreground">Type a name to add it. GST, address, pricing and the hotels under each distributor are managed in the Distributors tab.</p>
          <div className="mb-3 flex flex-wrap gap-2">
            <Input className="w-56" placeholder="Distributor name" value={newDistName} onChange={(e) => setNewDistName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addDistributor(); } }} />
            <Button onClick={addDistributor}><Plus className="h-4 w-4 mr-1" /> Add</Button>
          </div>
          <div className="max-h-72 overflow-y-auto">
            {distributors.map((d) => (
              <div key={d.id} className="flex items-center justify-between border-t border-border py-2 text-sm">
                {editingDistId === d.id ? (
                  <div className="flex flex-1 items-center gap-2">
                    <Input className="h-8 w-56" value={editDistName} onChange={(e) => setEditDistName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveEditDist(); if (e.key === "Escape") cancelEditDist(); }} />
                    <div className="flex items-center gap-1">
                      <Button size="icon" className="h-8 w-8" onClick={saveEditDist}><Check className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={cancelEditDist}><X className="h-4 w-4" /></Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span>{d.distributor_name}</span>
                    <div className="flex items-center gap-3">
                      <button onClick={() => startEditDist(d)} className="text-muted-foreground hover:text-primary" title="Modify"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => removeDist(d)} className="text-muted-foreground hover:text-destructive" title="Delete"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </>
                )}
              </div>
            ))}
            {distributors.length === 0 && <div className="py-4 text-center text-sm text-muted-foreground">No distributors yet â€” add your first above.</div>}
          </div>
        </div>
        {/* Invoice Series */}
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="mb-1 text-sm font-semibold">Invoice Series</h3>
          <p className="mb-3 text-[11px] text-muted-foreground">Set the invoice prefix and current bill number. The counter auto-increments on each new bill. The Internal series numbers orders created in Incoming Orders; the GST / Non-GST number is taken when a customer order is dispatched. Distributor invoices use each distributor&apos;s own series below.</p>
          {series.filter((s) => s.type !== "distributor").map((s) => {
            const d = drafts[s.id] || { prefix: s.prefix, series_name: s.series_name, next_number: s.next_number, padding: s.padding };
            return (
              <div key={s.id} className="mb-3 rounded-lg border border-border p-3">
                <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">{SERIES_LABELS[s.type] || s.type}</div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <div><Label className="text-xs">Prefix</Label><Input value={d.prefix} onChange={(e) => setDraft(s.id, "prefix", e.target.value)} /></div>
                  <div><Label className="text-xs">Series Name</Label><Input value={d.series_name} onChange={(e) => setDraft(s.id, "series_name", e.target.value)} /></div>
                  <div><Label className="text-xs">Next Number</Label><Input type="number" value={d.next_number} onChange={(e) => setDraft(s.id, "next_number", e.target.value)} /></div>
                  <div><Label className="text-xs">Padding</Label><Input type="number" value={d.padding} onChange={(e) => setDraft(s.id, "padding", e.target.value)} /></div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="text-xs text-muted-foreground">Next invoice: <strong>{d.prefix}{padNumber(Number(d.next_number) || 1, Number(d.padding) || 4)}</strong></div>
                  <Button size="sm" onClick={() => saveSeries(s)}><Save className="h-4 w-4 mr-1" /> Save</Button>
                </div>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            {["gst", "non_gst", "internal"].filter((t) => !series.some((s) => s.type === t)).map((t) => (
              <Button key={t} size="sm" variant="outline" onClick={() => addSeries(t)}>
                <Plus className="h-4 w-4 mr-1" /> Add {SERIES_SHORT[t]} series ({DEFAULT_SERIES[t].prefix}{DEFAULT_SERIES[t].next_number})
              </Button>
            ))}
          </div>
        </div>

        {/* Distributor Invoice Numbers — one series per distributor */}
        <div className="rounded-xl border border-border bg-card p-4 lg:col-span-2">
          <h3 className="mb-1 text-sm font-semibold">Distributor Invoice Numbers</h3>
          <p className="mb-3 text-[11px] text-muted-foreground">Each distributor has its own prefix and counter, so invoice numbers never collide between distributors. The number is taken when a distributor order is dispatched from the Orders tab. Add distributors above first.</p>
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {distributors.map((d) => {
              const draft = distSeriesDrafts[d.id] || { prefix: defaultDistributorPrefix(d.distributor_name || d.display_name), next_number: 1001, padding: 4 };
              return (
                <div key={d.id} className="rounded-lg border border-border p-3">
                  <div className="mb-2 text-xs font-semibold text-primary">{d.distributor_name}</div>
                  <div className="grid gap-2 sm:grid-cols-4">
                    <div><Label className="text-xs">Prefix</Label><Input value={draft.prefix} onChange={(e) => setDistDraft(d.id, "prefix", e.target.value)} /></div>
                    <div><Label className="text-xs">Next Number</Label><Input type="number" value={draft.next_number} onChange={(e) => setDistDraft(d.id, "next_number", e.target.value)} /></div>
                    <div><Label className="text-xs">Padding</Label><Input type="number" value={draft.padding} onChange={(e) => setDistDraft(d.id, "padding", e.target.value)} /></div>
                    <div className="flex items-end"><Button size="sm" onClick={() => saveDistSeries(d)}><Save className="h-4 w-4 mr-1" /> Save</Button></div>
                  </div>
                  <div className="mt-2 text-xs text-muted-foreground">Next invoice: <strong>{draft.prefix}{padNumber(Number(draft.next_number) || 1, Number(draft.padding) || 4)}</strong></div>
                </div>
              );
            })}
            {distributors.length === 0 && <div className="py-4 text-center text-sm text-muted-foreground">No distributors yet — add them in “Distributor Names” above.</div>}
          </div>
        </div>

        {/* Distributor Access — link distributor logins to a distributor */}
        <div className="rounded-xl border border-border bg-card p-4 lg:col-span-2">
          <h3 className="mb-1 text-sm font-semibold">Distributor Access</h3>
          <p className="mb-3 text-[11px] text-muted-foreground">Accounts created with the “Distributor” account type can only open Distributor Incoming Orders and the Distributor Orders section (view only). Assign each one to a distributor to decide which orders it can see; leave unassigned to see none. Admins receive a notification whenever a distributor places an order.</p>
          {users.filter((u) => u.role === "distributor").length === 0 ? (
            <div className="py-4 text-center text-sm text-muted-foreground">No distributor accounts yet — create one from the Sign Up page with Account Type “Distributor”.</div>
          ) : (
            <div className="space-y-2">
              {users.filter((u) => u.role === "distributor").map((u) => (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{u.full_name || u.email || u.id}</div>
                    <div className="text-[11px] text-muted-foreground">{u.email || "No email on profile"}</div>
                  </div>
                  <Select value={u.distributor_id || "none"} onValueChange={(v) => assignDistributorAccount(u, v === "none" ? null : v)}>
                    <SelectTrigger className="w-64"><SelectValue placeholder="Assign distributor" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Unassigned (no access)</SelectItem>
                      {distributors.map((d) => <SelectItem key={d.id} value={d.id}>{d.distributor_name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Data management */}
        <div className="rounded-xl border border-border bg-card p-4 lg:col-span-2">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Database className="h-4 w-4" /> Data Management</h3>
          <div className="flex flex-wrap gap-2">
            {["Bill", "Delivery", "CrateEntry", "DailyProduction", "Customer", "Distributor", "Product", "InvoiceSeries", "Order", "DailySummary"].map((e) => (
              <Button key={e} variant="outline" onClick={() => clearData(e)}><Trash2 className="h-4 w-4 mr-2" /> Clear {e}</Button>
            ))}
          </div>
        </div>
      </div>

      {/* Account settings */}
      <div className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
        <h3 className="mb-1 text-sm font-semibold text-destructive">Account Settings</h3>
        <p className="mb-3 text-xs text-muted-foreground">Permanently wipe local credentials and sign out of this device.</p>
        <Button variant="destructive" onClick={deleteAccount}><Trash2 className="h-4 w-4 mr-2" /> Delete Account</Button>
      </div>
    </PageShell>
  );
}