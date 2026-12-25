"use client";

import { useEffect, useState } from "react";
import {
  hasOriginalBankSms,
  transactionAccountLabel,
  transactionAmount,
  transactionDate,
  transactionDescription,
} from "../../lib/transaction-display";

const localToday = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const newEntry = (tx_date = "") => ({
  type: "Debit",
  amount: "",
  merchant: "",
  tx_date,
  account: "",
  bank_id: "",
  from_account: "",
  to_account: "",
  category_id: "",
  event_id: "",
});

const money = (amount) =>
  amount == null ? "Amount unknown" : `LKR ${Number(amount).toLocaleString("en-LK")}`;

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [banks, setBanks] = useState([]);
  const [events, setEvents] = useState([]);
  const [entry, setEntry] = useState(newEntry());
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [editingItem, setEditingItem] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadData() {
    const response = await fetch("/api/data", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Could not load transactions.");
    setTransactions(result.transactions || []);
    setCategories(result.categories || []);
    setBanks(result.banks || []);
    setEvents(result.events || []);
  }

  useEffect(() => {
    loadData().catch((err) => setError(err.message));
  }, []);

  const movement = entry.type === "Withdrawal" || entry.type === "Transfer";
  const visible = transactions.filter((item) => {
    if (filter !== "all" && item.type !== filter) return false;
    if (!search.trim()) return true;
    const query = search.toLowerCase();
    return [item.merchant, item.raw_sms, item.bank_name, item.account, item.from_account, item.to_account]
      .some((value) => String(value || "").toLowerCase().includes(query));
  });

  async function addEntry(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    const payload = {
      ...entry,
      amount: Number(entry.amount),
      bank_name: entry.type === "Withdrawal" ? entry.from_account : "Manual",
    };

    if (!movement) {
      payload.from_account = "";
      payload.to_account = "";
    } else {
      payload.account = "";
      payload.category_id = "";
    }

    try {
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not save transaction.");

      setEntry(newEntry(localToday()));
      setShowForm(false);
      setMessage("Manual Transaction saved.");
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateTransaction(item, changes) {
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/transactions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, ...changes }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not update transaction.");

      setMessage("Transaction updated.");
      await loadData();
      setEditingItem(null);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    }
  }

  async function deleteTransaction(item) {
    if (!window.confirm("Delete this transaction?")) return;

    const response = await fetch("/api/transactions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id }),
    });
    const result = await response.json();

    if (!response.ok) {
      setError(result.message || "Could not delete transaction.");
      return;
    }

    setMessage("Transaction deleted.");
    setEditingItem(null);
    await loadData();
  }

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-8 text-slate-900 md:px-8">
      <div className="mx-auto max-w-7xl">
        <a href="/" className="text-sm font-medium text-emerald-700">← Dashboard</a>

        <header className="my-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-emerald-700">LUMO MONEY</p>
            <h1 className="mt-1 text-3xl font-bold">Transactions & Review</h1>
            <p className="mt-1 text-sm text-slate-500">Record cash spending and review bank messages.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className="rounded-lg bg-emerald-700 px-4 py-3 font-semibold text-white"
          >
            {showForm ? "Close form" : "+ Add manual entry"}
          </button>
        </header>

        {showForm && (
          <form onSubmit={addEntry} className="mb-6 space-y-4 rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Manual Transaction</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Type">
                <select className="input" value={entry.type} onChange={(e) => setEntry({ ...entry, type: e.target.value })}>
                  <option>Debit</option><option>Credit</option><option>Withdrawal</option><option>Transfer</option>
                </select>
              </Field>
              <Field label="Amount (LKR)">
                <input className="input" required type="number" min="0.01" step="0.01" value={entry.amount} onChange={(e) => setEntry({ ...entry, amount: e.target.value })} />
              </Field>
              <Field label="Date">
                <input className="input" required type="date" value={entry.tx_date} onChange={(e) => setEntry({ ...entry, tx_date: e.target.value })} />
              </Field>

              {movement ? (
                <>
                  <Field label="From account">
                    <input className="input" required placeholder="Commercial Bank" value={entry.from_account} onChange={(e) => setEntry({ ...entry, from_account: e.target.value })} />
                  </Field>
                  <Field label="To account">
                    <input className="input" required placeholder="Cash" value={entry.to_account} onChange={(e) => setEntry({ ...entry, to_account: e.target.value })} />
                  </Field>
                  <Field label="Description">
                    <input className="input" placeholder="ATM withdrawal" value={entry.merchant} onChange={(e) => setEntry({ ...entry, merchant: e.target.value })} />
                  </Field>
                  <Field label="Event (Optional)">
                    <select className="input" value={entry.event_id} onChange={(e) => setEntry({ ...entry, event_id: e.target.value })}>
                      <option value="">No event</option>
                      {events.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  </Field>
                </>
              ) : (
                <>
                  <Field label="Bank">
                    <select className="input" required value={entry.bank_id} onChange={(e) => setEntry({ ...entry, bank_id: e.target.value })}>
                      <option value="">Choose a bank</option>
                      <option value="manual">Cash / Other</option>
                      {banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Merchant / Description">
                    <input className="input" placeholder="Bottle shop" value={entry.merchant} onChange={(e) => setEntry({ ...entry, merchant: e.target.value })} />
                  </Field>
                  <Field label="Category">
                    <select className="input" value={entry.category_id} onChange={(e) => setEntry({ ...entry, category_id: e.target.value })}>
                      <option value="">Uncategorized</option>
                      {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Event (Optional)">
                    <select className="input" value={entry.event_id} onChange={(e) => setEntry({ ...entry, event_id: e.target.value })}>
                      <option value="">No event</option>
                      {events.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  </Field>
                </>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Withdrawals and transfers move money between accounts; they are not counted as income or spending.
            </p>
            <button disabled={busy} className="rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white disabled:opacity-60">
              {busy ? "Saving..." : "Save transaction"}
            </button>
          </form>
        )}

        {error && <p className="mb-3 text-sm text-rose-600">{error}</p>}
        {message && <p className="mb-3 text-sm text-emerald-700">{message}</p>}

        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="flex flex-wrap justify-between gap-3">
            <select aria-label="Filter transactions by type" className="input min-w-44 sm:w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All transaction types</option>
              <option value="Credit">Credits</option>
              <option value="Debit">Debits</option>
              <option value="Withdrawal">Withdrawals</option>
              <option value="Transfer">Transfers</option>
              <option value="Review">Needs review</option>
            </select>
            <input className="input min-w-0 sm:w-72" placeholder="Search transactions" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>

          <div className="mt-5 space-y-4">
            {visible.map((item) => (
              <TransactionRow key={item.id} item={item} onEdit={() => setEditingItem(item)} onDelete={deleteTransaction} />
            ))}
            {visible.length === 0 && <p className="py-8 text-center text-slate-500">No matching transactions.</p>}
          </div>
        </section>

        {editingItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingItem(null); }}>
            <TransactionEditor key={editingItem.id} item={editingItem} categories={categories} banks={banks} events={events} onSave={updateTransaction} onDelete={deleteTransaction} onClose={() => setEditingItem(null)} />
          </div>
        )}
      </div>
    </main>
  );
}

function Field({ label, children }) {
  return <label className="block text-sm font-medium">{label}{children}</label>;
}

function TransactionRow({ item, onEdit, onDelete }) {
  const isCredit = item.type === "Credit";
  const isDebit = item.type === "Debit";

  return (
    <article className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 sm:gap-4 sm:p-4">
      <TransactionDirection type={item.type} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{transactionDescription(item)}</p>
        <p className="mt-1 truncate text-xs text-slate-500 sm:text-sm">{transactionDate(item) || "Date not in SMS"} · {item.bank_name || "Unknown"} · {item.type}{transactionAccountLabel(item) && <> · {transactionAccountLabel(item)}</>}</p>
      </div>
      <p className={`shrink-0 text-right text-sm font-semibold sm:text-base ${isCredit ? "text-emerald-700" : isDebit ? "text-rose-700" : "text-slate-900"}`}>{money(transactionAmount(item))}</p>
      <div className="flex shrink-0 items-center gap-1">
        <button type="button" aria-label={`Edit ${transactionDescription(item)}`} title="Edit transaction" onClick={onEdit} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m14 5 5 5M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z" /></svg>
        </button>
        <button type="button" aria-label={`Delete ${transactionDescription(item)}`} title="Delete transaction" onClick={() => onDelete(item)} className="flex h-10 w-10 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
        </button>
      </div>
    </article>
  );
}

function TransactionDirection({ type, className = "h-10 w-10" }) {
  const isCredit = type === "Credit";
  const isDebit = type === "Debit";
  const color = isCredit ? "text-emerald-600" : isDebit ? "text-rose-600" : "text-slate-500";

  return (
    <span aria-label={type} title={type} className={`flex shrink-0 items-center justify-center rounded-full border border-white bg-white shadow-[0_2px_9px_rgba(29,53,87,0.14)] ${className}`}>
      {isCredit || isDebit ? (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-5 w-5 ${color}`} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          {isCredit ? <><path d="M4 12h15" /><path d="m13 5 7 7-7 7" /></> : <><path d="M20 12H5" /><path d="m11 5-7 7 7 7" /></>}
        </svg>
      ) : <span className="text-xl leading-none text-slate-500">·</span>}
    </span>
  );
}

function TransactionEditor({ item, categories, banks, events, onSave, onDelete, onClose }) {
  const [type, setType] = useState(item.type);
  const [amount, setAmount] = useState(transactionAmount(item) ?? "");
  const [date, setDate] = useState(transactionDate(item) || "");
  const [merchant, setMerchant] = useState(item.merchant || "");
  const [account, setAccount] = useState(item.account || "");
  const [bankId, setBankId] = useState(item.bank_id || "");
  const [categoryId, setCategoryId] = useState(item.category_id || "");
  const [eventId, setEventId] = useState(item.event_id || "");
  const [fromAccount, setFromAccount] = useState(item.from_account || "");
  const [toAccount, setToAccount] = useState(item.to_account || "");
  const movement = type === "Withdrawal" || type === "Transfer";

  useEffect(() => {
    setType(item.type);
    setAmount(transactionAmount(item) ?? "");
    setDate(transactionDate(item) || "");
    setMerchant(item.merchant || "");
    setAccount(item.account || "");
    setBankId(item.bank_id || "");
    setCategoryId(item.category_id || "");
    setEventId(item.event_id || "");
    setFromAccount(item.from_account || "");
    setToAccount(item.to_account || "");
  }, [item]);

  return (
    <article role="dialog" aria-modal="true" aria-labelledby="transaction-editor-title" className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-white/70 bg-white p-4 shadow-2xl sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div><h2 id="transaction-editor-title" className="text-lg font-semibold">Edit transaction</h2><p className="mt-1 text-sm text-slate-500">{transactionDescription(item)} · {item.bank_name || "Unknown"}</p></div>
        <button type="button" aria-label="Close editor" onClick={onClose} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl text-slate-500 hover:bg-slate-100">×</button>
      </div>
      <p className="mt-1 text-sm text-slate-600">{transactionDate(item) || "Date not in SMS"} · {item.type}{transactionAccountLabel(item) && <> · {transactionAccountLabel(item)}</>}</p>
      {hasOriginalBankSms(item) && (
        <details className="mt-2 rounded-lg bg-slate-50 px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium text-slate-600">Show original bank SMS</summary>
          <p className="mt-2 break-words text-sm text-slate-600">{item.raw_sms}</p>
        </details>
      )}
      <p className="mt-2 text-sm font-semibold">{item.type} · {money(transactionAmount(item))}</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Type">
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
            <option>Review</option><option>Credit</option><option>Debit</option><option>Withdrawal</option><option>Transfer</option>
          </select>
        </Field>
        <Field label="Amount (LKR)">
          <input className="input" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Date">
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Merchant / Description">
          <input className="input" value={merchant} onChange={(e) => setMerchant(e.target.value)} />
        </Field>

        {movement ? (
          <>
            <Field label="From account"><input className="input" value={fromAccount} onChange={(e) => setFromAccount(e.target.value)} /></Field>
            <Field label="To account"><input className="input" value={toAccount} onChange={(e) => setToAccount(e.target.value)} /></Field>
            <Field label="Event (Optional)">
              <select className="input" value={eventId} onChange={(e) => setEventId(e.target.value)}>
                <option value="">No event</option>
                {events.map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
              </select>
            </Field>
          </>
        ) : (
          <>
            <Field label="Bank">
              <select className="input" required value={bankId} onChange={(e) => setBankId(e.target.value)}>
                <option value="">Choose a bank</option>
                <option value="manual">Cash / Other</option>
                {banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.name}</option>)}
              </select>
            </Field>
            <Field label="Category">
              <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Uncategorized</option>
                {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </Field>
            <Field label="Event (Optional)">
              <select className="input" value={eventId} onChange={(e) => setEventId(e.target.value)}>
                <option value="">No event</option>
                {events.map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
              </select>
            </Field>
          </>
        )}
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <button
          onClick={() => onSave(item, {
            type,
            amount: amount === "" ? null : Number(amount),
            tx_date: date || null,
            merchant,
            account,
            bank_id: bankId || "manual",
            category_id: categoryId || null,
            event_id: eventId || null,
            from_account: fromAccount,
            to_account: toAccount,
          })}
          className="rounded-lg bg-slate-800 px-4 py-2 font-semibold text-white"
        >
          Save changes
        </button>
        <button onClick={() => onDelete(item)} className="rounded-lg border border-rose-200 px-4 py-2 text-rose-700">
          Delete
        </button>
      </div>
    </article>
  );
}
