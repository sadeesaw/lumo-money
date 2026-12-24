"use client";

import { useEffect, useMemo, useState } from "react";
import {
  transactionAccountLabel,
  transactionAmount,
  transactionDate,
  transactionDescription,
} from "../lib/transaction-display";

const money = (value) =>
  `LKR ${Number(value || 0).toLocaleString("en-LK", { maximumFractionDigits: 2 })}`;

export default function Home() {
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [month, setMonth] = useState("all");
  const [bank, setBank] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const response = await fetch("/api/data", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Could not load data.");
        setTransactions(result.transactions || []);
        setCategories(result.categories || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const categoryById = useMemo(
    () => Object.fromEntries(categories.map((item) => [item.id, item])),
    [categories]
  );

  const months = [...new Set(
    transactions.map(transactionDate).filter(Boolean).map((date) => date.slice(0, 7))
  )].sort().reverse();
  const banks = [...new Set(transactions.map((item) => item.bank_name))].sort();

  const filtered = transactions.filter((item) =>
    (month === "all" || transactionDate(item)?.startsWith(month)) &&
    (bank === "all" || item.bank_name === bank)
  );

  const income = filtered
    .filter((item) => item.type === "Credit")
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const expenses = filtered
    .filter((item) => item.type === "Debit")
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const totals = filtered
    .filter((item) => item.type === "Debit")
    .reduce((result, item) => {
      const name = categoryById[item.category_id]?.name || "Uncategorized";
      result[name] = (result[name] || 0) + Number(item.amount || 0);
      return result;
    }, {});
  const maxCategory = Math.max(1, ...Object.values(totals));

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:px-6 md:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-emerald-700">SIMPLIFIED FINANCES</p>
            <h1 className="mt-1 text-3xl font-bold">Dashboard</h1>
            <p className="mt-1 text-sm text-slate-500">Your money, updated from bank messages.</p>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <select value={month} onChange={(e) => setMonth(e.target.value)} className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm sm:flex-none">
              <option value="all">All months</option>
              {months.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <select value={bank} onChange={(e) => setBank(e.target.value)} className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm sm:flex-none">
              <option value="all">All banks</option>
              {banks.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
        </header>

        {loading ? (
          <p className="rounded-2xl bg-white p-6 text-slate-500">Loading transactions...</p>
        ) : error ? (
          <p className="rounded-2xl bg-white p-6 text-rose-600">{error}</p>
        ) : (
          <>
            <section className="grid gap-3 sm:grid-cols-3">
              <Kpi title="Income" amount={income} />
              <Kpi title="Expenses" amount={expenses} />
              <Kpi title="Net balance" amount={income - expenses} />
            </section>

            <section className="mt-5 grid gap-4 lg:grid-cols-5">
              <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold">Recent Transactions</h2>
                    <p className="mt-1 text-sm text-slate-500">{filtered.length} transactions</p>
                  </div>
                  <a href="/transactions" className="rounded-xl px-3 py-2 text-sm font-semibold text-emerald-700">View all</a>
                </div>

                <div className="mt-4 space-y-2">
                  {filtered.slice(0, 6).map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{transactionDescription(item)}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {transactionDate(item) || "Date not in SMS"} · {item.bank_name} · {item.type}{transactionAccountLabel(item) && <> · {transactionAccountLabel(item)}</>}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold">{transactionAmount(item) == null ? "Amount unknown" : money(transactionAmount(item))}</span>
                    </div>
                  ))}
                  {filtered.length === 0 && <p className="py-6 text-sm text-slate-500">No transactions yet.</p>}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-2">
                <h2 className="font-semibold">Spending By Category</h2>
                <p className="mt-1 text-sm text-slate-500">Debit transactions</p>
                <div className="mt-5 space-y-4">
                  {Object.entries(totals).length === 0 ? (
                    <p className="text-sm text-slate-500">No debit transactions yet.</p>
                  ) : Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([name, amount]) => (
                    <div key={name}>
                      <div className="mb-2 flex justify-between text-sm">
                        <span>{name}</span><span>{money(amount)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-emerald-700" style={{ width: `${Math.max(5, amount / maxCategory * 100)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function Kpi({ title, amount }) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{title}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">{money(amount)}</p>
      <p className="mt-1 text-xs text-slate-400">From saved transactions</p>
    </div>
  );
}
