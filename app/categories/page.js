"use client";

import { useEffect, useState } from "react";

const emptyCategory = { name: "", color: "#16a34a" };
const emptyRule = { keyword: "", category_id: "", retroactive: false };

export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [rules, setRules] = useState([]);
  const [events, setEvents] = useState([]);
  const [eventName, setEventName] = useState("");
  const [editingEvent, setEditingEvent] = useState("");
  const [category, setCategory] = useState(emptyCategory);
  const [rule, setRule] = useState(emptyRule);
  const [editingCategory, setEditingCategory] = useState("");
  const [editingRule, setEditingRule] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadData() {
    const response = await fetch("/api/categories", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Could not load categories.");
    setCategories(result.categories || []);
    setRules(result.rules || []);
    const eventsResponse = await fetch("/api/events", { cache: "no-store" });
    const eventsResult = await eventsResponse.json();
    if (!eventsResponse.ok) throw new Error(eventsResult.message || "Could not load events.");
    setEvents(eventsResult.events || []);
  }

  useEffect(() => {
    loadData().catch((err) => setError(err.message));
  }, []);

  async function saveCategory(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/categories", {
        method: editingCategory ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "category",
          id: editingCategory || undefined,
          name: category.name,
          color: category.color,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not save category.");

      setCategory(emptyCategory);
      setEditingCategory("");
      setNotice("Category saved.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveRule(event) {
    event.preventDefault();
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/categories", {
        method: editingRule ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "rule",
          id: editingRule || undefined,
          keyword: rule.keyword,
          category_id: rule.category_id,
          retroactive: !editingRule && rule.retroactive,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not save rule.");

      setRule(emptyRule);
      setEditingRule("");
      setNotice(editingRule ? "Rule updated." : "Rule saved.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteItem(kind, id, label) {
    if (!window.confirm(`Delete ${label}?`)) return;
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/categories", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not delete item.");

      setNotice(`${label} deleted.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveEvent(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/events", {
        method: editingEvent ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingEvent || undefined, name: eventName }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not save event.");
      setEventName("");
      setEditingEvent("");
      setNotice(editingEvent ? "Event updated." : "Event saved.");
      await loadData();
    } catch (err) { setError(err.message); }
  }

  async function deleteEvent(item) {
    if (!window.confirm("Delete event " + item.name + "? Transactions will stay saved without an event.")) return;
    try {
      const response = await fetch("/api/events", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not delete event.");
      setNotice("Event deleted.");
      await loadData();
    } catch (err) { setError(err.message); }
  }

  function beginCategoryEdit(item) {
    setEditingCategory(item.id);
    setCategory({ name: item.name, color: item.color });
    setNotice("");
    setError("");
  }

  function beginRuleEdit(item) {
    setEditingRule(item.id);
    setRule({ keyword: item.keyword, category_id: item.category_id, retroactive: false });
    setNotice("");
    setError("");
  }

  const categoryById = Object.fromEntries(categories.map((item) => [item.id, item]));

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-8 text-slate-900 md:px-8">
      <div className="mx-auto max-w-5xl">
        <a href="/" className="text-sm font-medium text-emerald-700">← Dashboard</a>
        <header className="mb-8 mt-4">
          <p className="text-sm font-semibold text-emerald-700">LUMO MONEY</p>
          <h1 className="mt-1 text-3xl font-bold">Categories & Rules</h1>
          <p className="mt-1 text-sm text-slate-500">
            Organize spending and automatically categorize merchants by keyword.
          </p>
        </header>

        {(error || notice) && (
          <p className={`mb-4 text-sm ${error ? "text-rose-600" : "text-emerald-700"}`}>
            {error || notice}
          </p>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">{editingCategory ? "Edit Category" : "Add Category"}</h2>
            <form onSubmit={saveCategory} className="mt-4 space-y-4">
              <label className="block text-sm font-medium">
                Category name
                <input
                  required
                  value={category.name}
                  onChange={(event) => setCategory({ ...category, name: event.target.value })}
                  placeholder="Alcohol"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="block text-sm font-medium">
                Color
                <input
                  type="color"
                  value={category.color}
                  onChange={(event) => setCategory({ ...category, color: event.target.value })}
                  className="mt-2 h-11 w-full rounded-lg border border-slate-300 bg-white p-1"
                />
              </label>

              <div className="flex gap-2">
                <button className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white">
                  {editingCategory ? "Update category" : "Add Category"}
                </button>
                {editingCategory && (
                  <button type="button" onClick={() => { setEditingCategory(""); setCategory(emptyCategory); }} className="rounded-lg border px-4 py-2">
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="mt-6 space-y-2">
              {categories.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <span className="flex items-center gap-2 text-sm">
                    <i className="h-3 w-3 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.name}
                  </span>
                  <div className="flex gap-2">
                    <button onClick={() => beginCategoryEdit(item)} className="rounded border px-3 py-1 text-sm">Edit</button>
                    <button onClick={() => deleteItem("category", item.id, item.name)} className="rounded border border-rose-200 px-3 py-1 text-sm text-rose-700">Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">{editingRule ? "Edit Keyword Rule" : "Add Keyword Rule"}</h2>
            <form onSubmit={saveRule} className="mt-4 space-y-4">
              <label className="block text-sm font-medium">
                Merchant keyword
                <input
                  required
                  value={rule.keyword}
                  onChange={(event) => setRule({ ...rule, keyword: event.target.value })}
                  placeholder="KEELLS"
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="block text-sm font-medium">
                Assign category
                <select
                  required
                  value={rule.category_id}
                  onChange={(event) => setRule({ ...rule, category_id: event.target.value })}
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">Choose a category</option>
                  {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>

              {!editingRule && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={rule.retroactive}
                    onChange={(event) => setRule({ ...rule, retroactive: event.target.checked })}
                  />
                  Apply to matching existing transactions
                </label>
              )}

              <div className="flex gap-2">
                <button className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white">
                  {editingRule ? "Update rule" : "Add rule"}
                </button>
                {editingRule && (
                  <button type="button" onClick={() => { setEditingRule(""); setRule(emptyRule); }} className="rounded-lg border px-4 py-2">
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="mt-6 space-y-2">
              {rules.length === 0 && <p className="text-sm text-slate-500">No keyword rules yet.</p>}
              {rules.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <span className="text-sm">
                    <strong>{item.keyword}</strong>
                    {" → "}
                    {categoryById[item.category_id]?.name || "Unknown category"}
                  </span>
                  <div className="flex gap-2">
                    <button onClick={() => beginRuleEdit(item)} className="rounded border px-3 py-1 text-sm">Edit</button>
                    <button onClick={() => deleteItem("rule", item.id, item.keyword)} className="rounded border border-rose-200 px-3 py-1 text-sm text-rose-700">Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <section className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Events</h2>
          <p className="mt-1 text-sm text-slate-500">Create events, then assign transactions to see their combined spending across months.</p>
          <form onSubmit={saveEvent} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input required value={eventName} onChange={(event) => setEventName(event.target.value)} placeholder="Event name, for example Serendisco" className="input sm:flex-1" />
            <button className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white">{editingEvent ? "Update Event" : "Add Event"}</button>
            {editingEvent && <button type="button" onClick={() => { setEditingEvent(""); setEventName(""); }} className="rounded-lg border px-4 py-2">Cancel</button>}
          </form>
          <div className="mt-4 space-y-2">
            {events.length === 0 && <p className="text-sm text-slate-500">No events yet.</p>}
            {events.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border p-3"><span>{item.name}</span><div className="flex gap-2"><button onClick={() => { setEditingEvent(item.id); setEventName(item.name); }} className="rounded border px-3 py-1 text-sm">Edit</button><button onClick={() => deleteEvent(item)} className="rounded border border-rose-200 px-3 py-1 text-sm text-rose-700">Delete</button></div></div>)}
          </div>
        </section>
      </div>
    </main>
  );
}
