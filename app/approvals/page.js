"use client";

import { useEffect, useState } from "react";
import { transactionAmount, transactionDate, transactionDescription } from "../../lib/transaction-display";

const money = (amount) => amount == null ? "Amount unknown" : `LKR ${Number(amount).toLocaleString("en-LK")}`;

function StatusBadge({ status }) {
  const approved = status === "approved";
  const rejected = status === "rejected";
  const tone = approved ? "bg-emerald-50 text-emerald-700" : rejected ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600";
  const icon = approved ? "✓" : rejected ? "⊘" : "◷";
  const label = status ? status[0].toUpperCase() + status.slice(1) : "Pending";
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone}`}><span aria-hidden="true">{icon}</span>{label}</span>;
}

export default function ApprovalRequests() {
  const [records, setRecords] = useState([]);
  const [completed, setCompleted] = useState(false);
  const [selected, setSelected] = useState([]);
  const [editing, setEditing] = useState(null);
  const [type, setType] = useState("Debit");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const response = await fetch("/api/data", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Could not load approval requests.");
    setRecords(result.transactions || []);
  }
  useEffect(() => { load().catch((e) => setError(e.message)); }, []);

  const items = records.filter((item) => completed ? ["approved", "rejected"].includes(item.approval_status) : item.approval_status === "pending");
  const selectedAll = items.length > 0 && items.every((item) => selected.includes(item.id));

  async function patch(item, changes) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/transactions", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, ...changes }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not update request.");
      setNotice("Approval status updated."); setEditing(null); await load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  function approve(item) {
    const proposed = item.suggested_type;
    if (!proposed || !item.amount || !item.tx_date) {
      setEditing(item); setType(proposed || "Debit"); setAmount(item.amount ?? ""); setDate(item.tx_date || ""); return;
    }
    patch(item, { type: proposed, approval_status: "approved" });
  }

  async function deleteOne(item) {
    if (!window.confirm("Delete this message permanently?")) return;
    const response = await fetch("/api/transactions", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id }) });
    const result = await response.json();
    if (!response.ok) { setError(result.message || "Could not delete message."); return; }
    setSelected((current) => current.filter((id) => id !== item.id)); setNotice("Message deleted."); await load();
  }

  async function removeSelected() {
    if (!selected.length || !window.confirm(`Delete ${selected.length} selected records?`)) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/transactions", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: selected }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not delete records.");
      setSelected([]); setNotice("Selected records deleted."); await load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 md:px-8"><div className="mx-auto max-w-7xl">
    <header className="mb-6"><p className="text-sm font-semibold text-emerald-700">LUMO MONEY</p><h1 className="mt-1 text-3xl font-bold">Approval Requests</h1><p className="mt-1 text-sm text-slate-500">Review incoming messages before they affect your finances.</p></header>
    {notice && <p className="mb-3 text-sm text-emerald-700">{notice}</p>}{error && <p className="mb-3 text-sm text-rose-600">{error}</p>}
    <section className="rounded-2xl bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2"><button onClick={() => { setCompleted(false); setSelected([]); }} className={`rounded-xl px-4 py-2 text-sm font-semibold ${!completed ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-700"}`}>Pending ({records.filter((x) => x.approval_status === "pending").length})</button><button onClick={() => { setCompleted(true); setSelected([]); }} className={`rounded-xl px-4 py-2 text-sm font-semibold ${completed ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-700"}`}>Completed ({records.filter((x) => ["approved", "rejected"].includes(x.approval_status)).length})</button></div>{selected.length > 0 && <button disabled={busy} onClick={removeSelected} className="rounded-xl border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700">Delete selected ({selected.length})</button>}</div>
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b text-xs uppercase tracking-wide text-slate-500"><th className="w-12 p-3"><input type="checkbox" aria-label="Select all records" checked={selectedAll} onChange={(e) => setSelected(e.target.checked ? items.map((x) => x.id) : [])} /></th><th className="p-3">Sender / Message</th><th className="p-3">Date</th><th className="p-3">Type</th><th className="p-3 text-right">Amount</th><th className="p-3">Status</th><th className="p-3">Actions</th></tr></thead><tbody>{items.map((item) => <tr key={item.id} className="border-b last:border-0 hover:bg-slate-50"><td className="p-3"><input type="checkbox" checked={selected.includes(item.id)} aria-label={`Select ${transactionDescription(item)}`} onChange={(e) => setSelected(e.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))} /></td><td className="max-w-md p-3"><p className="font-semibold">{item.sender || "Unknown sender"}</p><p className="mt-1 truncate text-xs text-slate-600" title={item.raw_sms}>{item.raw_sms}</p></td><td className="whitespace-nowrap p-3">{transactionDate(item) || "—"}</td><td className="p-3">{item.suggested_type || "Needs details"}</td><td className="whitespace-nowrap p-3 text-right">{money(transactionAmount(item))}</td><td className="p-3"><StatusBadge status={item.approval_status} /></td><td className="p-3"><div className="flex gap-2">{completed ? <button disabled={busy} onClick={() => patch(item, item.approval_status === "approved" ? { approval_status: "rejected" } : { type: item.suggested_type || item.type, approval_status: "approved" })} className="rounded-lg border px-3 py-1.5 text-xs font-semibold">{item.approval_status === "approved" ? "Reject" : "Approve"}</button> : <><button disabled={busy} onClick={() => approve(item)} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white">Approve</button><button disabled={busy} onClick={() => patch(item, { approval_status: "rejected" })} className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700">Reject</button><button onClick={() => { setEditing(item); setType(item.suggested_type || "Debit"); setAmount(item.amount ?? ""); setDate(item.tx_date || ""); }} className="rounded-lg border px-3 py-1.5 text-xs">Edit</button></>}<button onClick={() => deleteOne(item)} className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs text-rose-700">Delete</button></div></td></tr>)}</tbody></table></div>
      {items.length === 0 && <p className="py-10 text-center text-sm text-slate-500">{completed ? "No completed requests yet." : "No messages waiting for approval."}</p>}
    </section>
    {editing && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"><form onSubmit={(e) => { e.preventDefault(); patch(editing, { type, amount: Number(amount), tx_date: date || null, approval_status: "approved" }); }} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl"><div className="flex justify-between"><h2 className="text-lg font-semibold">Review message details</h2><button type="button" onClick={() => setEditing(null)} aria-label="Close" className="text-2xl text-slate-500">×</button></div><p className="text-sm text-slate-600"><b>Sender:</b> {editing.sender || "Unknown sender"}</p><p className="max-h-32 overflow-auto rounded-xl bg-slate-50 p-3 text-sm">{editing.raw_sms}</p><label className="block text-sm">Transaction type<select className="input" value={type} onChange={(e) => setType(e.target.value)}><option>Credit</option><option>Debit</option><option>Withdrawal</option><option>Transfer</option></select></label><label className="block text-sm">Amount (LKR)<input required type="number" min="0.01" step="0.01" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} /></label><label className="block text-sm">Date<input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setEditing(null)} className="rounded-xl border px-4 py-2">Cancel</button><button disabled={busy} className="rounded-xl bg-slate-800 px-4 py-2 font-semibold text-white">Approve transaction</button></div></form></div>}
  </div></main>;
}
