import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiActivity, FiArrowDown, FiArrowUp, FiBarChart2, FiBell, FiChevronLeft, FiChevronRight,
  FiCpu, FiCreditCard, FiFileText, FiLayers, FiLogOut, FiMessageSquare, FiRefreshCw,
  FiSearch, FiSettings, FiShield, FiUsers,
} from "react-icons/fi";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import adminApi from "../api/admin.api";

const sections = [
  { id: "dashboard", label: "Dashboard", icon: FiBarChart2 },
  { id: "users", label: "User management", icon: FiUsers },
  { id: "history", label: "User history", icon: FiActivity },
  { id: "credits", label: "Credit management", icon: FiCreditCard },
  { id: "plans", label: "Subscription plans", icon: FiLayers },
  { id: "subscriptions", label: "User subscriptions", icon: FiUsers },
  { id: "payments", label: "Payments", icon: FiFileText },
  { id: "ai", label: "AI management", icon: FiCpu },
  { id: "support", label: "Support & feedback", icon: FiMessageSquare },
  { id: "announcements", label: "Notifications", icon: FiBell },
  { id: "activity", label: "Admin activity", icon: FiShield },
  { id: "settings", label: "Settings", icon: FiSettings },
];
const moduleNames = ["interview", "feedback", "resume", "roadmap"];
const emptyPlan = { id: "", name: "", price: "", credits: "", durationDays: "0", description: "", active: true };
const emptyAnnouncement = { id: "", title: "", message: "", type: "announcement", published: false, startsAt: "", endsAt: "" };

const cardClass = "rounded-2xl border border-slate-200 bg-white shadow-sm";
const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100";
const buttonClass = "rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50";
const mutedButtonClass = "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50";

const money = (amount) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
}).format(amount ?? 0);
const dateTime = (value) => value ? new Date(value).toLocaleString() : "—";
const errorText = (error) => error.response?.data?.message || error.message || "Something went wrong";

function StatCard({ label, value, detail, tone = "indigo" }) {
  const tones = {
    indigo: "bg-indigo-50 text-indigo-700",
    emerald: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700",
  };
  return (
    <div className={`${cardClass} p-5`}>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
      <span className={`mt-3 inline-flex rounded-lg px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}>{detail}</span>
    </div>
  );
}

function ChartPanel({ title, children, className = "" }) {
  return (
    <section className={`${cardClass} p-5 ${className}`}>
      <h2 className="mb-5 font-semibold text-slate-800">{title}</h2>
      <div className="h-64">{children}</div>
    </section>
  );
}

function HistoryList({ type, records, onOpen, onDelete }) {
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <div className="border-b border-slate-100 px-5 py-4">
        <h3 className="font-semibold capitalize text-slate-800">{type}</h3>
      </div>
      {!records?.length ? (
        <p className="px-5 py-6 text-sm text-slate-400">No saved {type} for this user.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {records.map((record) => (
            <div key={record._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <button type="button" onClick={() => onOpen(record)} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm font-semibold text-slate-800">
                  {record.role || record.title || record.type || record.status || `${type.slice(0, -1)} record`}
                </span>
                <span className="mt-1 block text-xs text-slate-400">{dateTime(record.createdAt)}</span>
              </button>
              {["interviews", "resumes", "roadmaps"].includes(type) && (
                <button
                  type="button"
                  onClick={() => onDelete(type, record._id)}
                  className="rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  Delete
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function AiModuleSettings({ settingsForm, setSettingsForm, onSubmit }) {
  if (!settingsForm) return <section className={`${cardClass} p-5 text-sm text-slate-500`}>Loading AI controls...</section>;
  return (
    <form onSubmit={onSubmit} className={`${cardClass} space-y-4 p-5`}>
      <div>
        <h2 className="font-semibold">AI module controls and usage limits</h2>
        <p className="mt-1 text-sm text-slate-500">A request limit of zero means unlimited. Set rates in INR per million provider tokens.</p>
      </div>
      {settingsForm.modules.map((module) => (
        <fieldset key={module.key} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 xl:grid-cols-5">
          <label className="flex items-center gap-2 text-sm font-semibold capitalize text-slate-700">
            <input
              type="checkbox"
              checked={module.enabled}
              onChange={(event) => setSettingsForm((current) => ({
                ...current,
                modules: current.modules.map((item) => item.key === module.key ? { ...item, enabled: event.target.checked } : item),
              }))}
            />
            {module.key} enabled
          </label>
          <label className="text-xs font-medium text-slate-500">Daily request limit
            <input type="number" min="0" step="1" className={`${inputClass} mt-1`} value={module.dailyRequestLimit} onChange={(event) => setSettingsForm((current) => ({
              ...current,
              modules: current.modules.map((item) => item.key === module.key ? { ...item, dailyRequestLimit: event.target.value } : item),
            }))} />
          </label>
          <label className="text-xs font-medium text-slate-500">Input cost / 1M tokens
            <input type="number" min="0" step="0.0001" className={`${inputClass} mt-1`} value={module.inputCostPerMillion} onChange={(event) => setSettingsForm((current) => ({
              ...current,
              modules: current.modules.map((item) => item.key === module.key ? { ...item, inputCostPerMillion: event.target.value } : item),
            }))} />
          </label>
          <label className="text-xs font-medium text-slate-500">Output cost / 1M tokens
            <input type="number" min="0" step="0.0001" className={`${inputClass} mt-1`} value={module.outputCostPerMillion} onChange={(event) => setSettingsForm((current) => ({
              ...current,
              modules: current.modules.map((item) => item.key === module.key ? { ...item, outputCostPerMillion: event.target.value } : item),
            }))} />
          </label>
        </fieldset>
      ))}
      <button className={buttonClass}>Save AI configuration</button>
    </form>
  );
}

export default function AdminPanel() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState(null);
  const [section, setSection] = useState("dashboard");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [dashboardError, setDashboardError] = useState("");
  const [users, setUsers] = useState([]);
  const [userPagination, setUserPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [userSearch, setUserSearch] = useState("");
  const [userStatus, setUserStatus] = useState("");
  const [userPlan, setUserPlan] = useState("");
  const [userSort, setUserSort] = useState("createdAt");
  const [sortDirection, setSortDirection] = useState("desc");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [history, setHistory] = useState(null);
  const [historyRecord, setHistoryRecord] = useState(null);
  const [creditForm, setCreditForm] = useState({ operation: "increase", amount: "", reason: "" });
  const [payments, setPayments] = useState([]);
  const [paymentSearch, setPaymentSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [paymentPagination, setPaymentPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [activity, setActivity] = useState([]);
  const [activityPagination, setActivityPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [plans, setPlans] = useState([]);
  const [planForm, setPlanForm] = useState(emptyPlan);
  const [subscriptions, setSubscriptions] = useState([]);
  const [subscriptionPagination, setSubscriptionPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [subscriptionSearch, setSubscriptionSearch] = useState("");
  const [subscriptionStatus, setSubscriptionStatus] = useState("");
  const [subscriptionTarget, setSubscriptionTarget] = useState(null);
  const [subscriptionForm, setSubscriptionForm] = useState({ planId: "", status: "active", expiresAt: "", reason: "" });
  const [tickets, setTickets] = useState([]);
  const [ticketPagination, setTicketPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [ticketStatus, setTicketStatus] = useState("");
  const [ticketCategory, setTicketCategory] = useState("");
  const [ticketTarget, setTicketTarget] = useState(null);
  const [ticketForm, setTicketForm] = useState({ status: "open", adminReply: "" });
  const [announcements, setAnnouncements] = useState([]);
  const [announcementForm, setAnnouncementForm] = useState(emptyAnnouncement);
  const [settings, setSettings] = useState(null);
  const [settingsForm, setSettingsForm] = useState(null);
  const [aiData, setAiData] = useState(null);
  const [aiPage, setAiPage] = useState(1);
  const [aiModule, setAiModule] = useState("");
  const [aiStatus, setAiStatus] = useState("");

  const notify = useCallback((message, kind = "success") => {
    setToast({ message, kind });
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    let alive = true;
    adminApi.me()
      .then(({ data }) => { if (alive) setAdmin(data.admin); })
      .catch(() => { if (alive) navigate("/admin/login", { replace: true }); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [navigate]);

  const loadDashboard = useCallback(async () => {
    try {
      const { data } = await adminApi.dashboard();
      setDashboard(data);
      setDashboardError("");
    } catch (error) {
      setDashboardError(errorText(error));
    }
  }, []);

  const loadUsers = useCallback(async (page = 1) => {
    setBusy(true);
    try {
      const { data } = await adminApi.users({
        page, limit: 15, search: userSearch, status: userStatus,
        plan: userPlan, sort: userSort, direction: sortDirection,
      });
      setUsers(data.users);
      setUserPagination(data.pagination);
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setBusy(false);
    }
  }, [notify, sortDirection, userPlan, userSearch, userSort, userStatus]);

  const loadSelectedUser = useCallback(async (id) => {
    if (!id) return;
    try {
      const [profile, activityData] = await Promise.all([adminApi.user(id), adminApi.history(id)]);
      setSelectedUser(profile.data.user);
      setHistory(activityData.data.history);
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, [notify]);

  const loadPayments = useCallback(async (page = 1) => {
    try {
      const { data } = await adminApi.payments({
        page, limit: 15, search: paymentSearch, status: paymentStatus,
      });
      setPayments(data.payments);
      setPaymentPagination(data.pagination);
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, [notify, paymentSearch, paymentStatus]);

  const loadActivity = useCallback(async (page = 1) => {
    try {
      const { data } = await adminApi.activity({ page, limit: 20 });
      setActivity(data.logs);
      setActivityPagination(data.pagination);
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, [notify]);

  const loadPlans = useCallback(async () => {
    try {
      const { data } = await adminApi.plans();
      setPlans(data.plans);
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, [notify]);

  const loadSubscriptions = useCallback(async (page = 1) => {
    try {
      const { data } = await adminApi.subscriptions({
        page, limit: 15, search: subscriptionSearch, status: subscriptionStatus,
      });
      setSubscriptions(data.subscriptions);
      setSubscriptionPagination(data.pagination);
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, [notify, subscriptionSearch, subscriptionStatus]);

  const loadTickets = useCallback(async (page = 1) => {
    try {
      const { data } = await adminApi.support({
        page, limit: 15, status: ticketStatus, category: ticketCategory,
      });
      setTickets(data.tickets);
      setTicketPagination(data.pagination);
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, [notify, ticketCategory, ticketStatus]);

  const loadAnnouncements = useCallback(async () => {
    try {
      const { data } = await adminApi.announcements();
      setAnnouncements(data.announcements);
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, [notify]);

  const loadSettings = useCallback(async () => {
    try {
      const { data } = await adminApi.settings();
      setSettings(data.settings);
      setSettingsForm(data.settings);
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, [notify]);

  const loadAiAnalytics = useCallback(async (page = 1) => {
    try {
      const { data } = await adminApi.aiAnalytics({
        page, limit: 20, module: aiModule, status: aiStatus,
      });
      setAiData(data);
      setAiPage(page);
    } catch (error) {
      notify(errorText(error), "error");
    }
  }, [aiModule, aiStatus, notify]);

  useEffect(() => {
    if (!admin) return;
    const timer = window.setTimeout(() => {
      if (section === "dashboard") loadDashboard();
      if (section === "users") loadUsers();
      if (section === "payments") loadPayments();
      if (section === "activity") loadActivity();
      if (["users", "plans", "subscriptions"].includes(section)) loadPlans();
      if (section === "subscriptions") loadSubscriptions();
      if (section === "support") loadTickets();
      if (section === "announcements") loadAnnouncements();
      if (section === "settings") loadSettings();
      if (section === "ai") {
        loadAiAnalytics();
        loadSettings();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [admin, section, loadActivity, loadAiAnalytics, loadAnnouncements, loadDashboard, loadPayments, loadPlans, loadSettings, loadSubscriptions, loadTickets, loadUsers]);

  useEffect(() => {
    if (section !== "users") return undefined;
    const timer = window.setTimeout(() => loadUsers(1), 250);
    return () => window.clearTimeout(timer);
  }, [userSearch, userStatus, userPlan, userSort, sortDirection, section, loadUsers]);

  useEffect(() => {
    if (section !== "payments") return undefined;
    const timer = window.setTimeout(() => loadPayments(1), 250);
    return () => window.clearTimeout(timer);
  }, [paymentSearch, paymentStatus, section, loadPayments]);

  useEffect(() => {
    if (section !== "subscriptions") return undefined;
    const timer = window.setTimeout(() => loadSubscriptions(1), 250);
    return () => window.clearTimeout(timer);
  }, [subscriptionSearch, subscriptionStatus, section, loadSubscriptions]);

  useEffect(() => {
    if (section !== "support") return undefined;
    const timer = window.setTimeout(() => loadTickets(1), 250);
    return () => window.clearTimeout(timer);
  }, [ticketCategory, ticketStatus, section, loadTickets]);

  useEffect(() => {
    if (section !== "ai") return undefined;
    const timer = window.setTimeout(() => loadAiAnalytics(1), 250);
    return () => window.clearTimeout(timer);
  }, [aiModule, aiStatus, section, loadAiAnalytics]);

  useEffect(() => {
    if (!selectedUserId) return undefined;
    const timer = window.setTimeout(() => loadSelectedUser(selectedUserId), 0);
    return () => window.clearTimeout(timer);
  }, [selectedUserId, loadSelectedUser]);

  const selectUser = (id) => {
    setSelectedUserId(id);
    setSection("users");
  };

  const refreshSelected = async () => {
    if (selectedUserId) await loadSelectedUser(selectedUserId);
    if (section === "users") await loadUsers(userPagination.page);
    if (section === "dashboard") await loadDashboard();
  };

  const signOut = async () => {
    try {
      await adminApi.logout();
      navigate("/admin/login", { replace: true });
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  const saveCredits = async (event) => {
    event.preventDefault();
    if (!selectedUserId) return;
    setBusy(true);
    try {
      await adminApi.adjustCredits(selectedUserId, {
        ...creditForm,
        amount: Number(creditForm.amount),
      }, crypto.randomUUID());
      setCreditForm({ operation: "increase", amount: "", reason: "" });
      notify("Credit adjustment saved and audited.");
      await refreshSelected();
    } catch (error) {
      notify(errorText(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const savePlan = async (event) => {
    event.preventDefault();
    const payload = {
      name: planForm.name,
      price: Number(planForm.price),
      credits: Number(planForm.credits),
      durationDays: Number(planForm.durationDays),
      description: planForm.description,
      active: planForm.active,
    };
    try {
      if (planForm.id) await adminApi.updatePlan(planForm.id, payload);
      else await adminApi.createPlan(payload);
      setPlanForm(emptyPlan);
      notify("Subscription plan saved.");
      await loadPlans();
      await loadDashboard();
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  const openSubscription = (subscription) => {
    setSubscriptionTarget(subscription);
    setSubscriptionForm({
      planId: subscription.planId || plans.find((plan) => plan.active)?.planId || "",
      status: subscription.status === "active" ? "active" : "cancelled",
      expiresAt: subscription.expiresAt ? new Date(subscription.expiresAt).toISOString().slice(0, 16) : "",
      reason: "",
    });
  };

  const saveSubscription = async (event) => {
    event.preventDefault();
    if (!subscriptionTarget) return;
    try {
      await adminApi.updateSubscription(subscriptionTarget.userId, {
        ...subscriptionForm,
        expiresAt: subscriptionForm.expiresAt ? new Date(subscriptionForm.expiresAt).toISOString() : null,
      });
      setSubscriptionTarget(null);
      notify("Subscription adjustment saved and audited.");
      await loadSubscriptions(subscriptionPagination.page);
      await loadUsers(userPagination.page);
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  const saveTicket = async (event) => {
    event.preventDefault();
    if (!ticketTarget) return;
    try {
      await adminApi.updateSupport(ticketTarget._id, ticketForm);
      setTicketTarget(null);
      notify("Support request updated.");
      await loadTickets(ticketPagination.page);
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  const saveAnnouncement = async (event) => {
    event.preventDefault();
    const payload = {
      ...announcementForm,
      startsAt: announcementForm.startsAt ? new Date(announcementForm.startsAt).toISOString() : null,
      endsAt: announcementForm.endsAt ? new Date(announcementForm.endsAt).toISOString() : null,
    };
    delete payload.id;
    try {
      if (announcementForm.id) await adminApi.updateAnnouncement(announcementForm.id, payload);
      else await adminApi.createAnnouncement(payload);
      setAnnouncementForm(emptyAnnouncement);
      notify("Announcement saved.");
      await loadAnnouncements();
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  const removeAnnouncement = async (announcement) => {
    if (!window.confirm(`Delete "${announcement.title}"? This cannot be undone.`)) return;
    const reason = window.prompt("Enter an audit reason for deleting this announcement:");
    if (!reason?.trim()) return;
    try {
      await adminApi.deleteAnnouncement(announcement._id, reason);
      notify("Announcement deleted and audited.");
      await loadAnnouncements();
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    if (!settingsForm) return;
    try {
      const { data } = await adminApi.updateSettings(settingsForm);
      setSettings(data.settings);
      setSettingsForm(data.settings);
      notify("Platform settings saved and audited.");
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  const saveMaintenance = async (event) => {
    event.preventDefault();
    if (!settingsForm) return;
    try {
      const { data } = await adminApi.updateSettings({ maintenance: settingsForm.maintenance });
      setSettings(data.settings);
      setSettingsForm(data.settings);
      notify("Maintenance settings saved.");
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  const requestRefund = async (payment) => {
    if (!window.confirm(`Request a full Razorpay refund of ${money(payment.amount)} for ${payment.user?.email || "this payment"}? If credits were already granted, the full purchased credit amount must still be available and will be reserved. Credits are restored if Razorpay explicitly rejects the refund.`)) return;
    const reason = window.prompt("Enter the audit reason for the refund:");
    if (!reason?.trim()) return;
    try {
      const { data } = await adminApi.refundPayment(payment._id, reason);
      const creditNote = data.refund?.creditsRestored
        ? ` ${data.refund.creditsAmount} credits were restored.`
        : data.refund?.creditsDebited
          ? ` ${data.refund.creditsAmount} credits are reserved.`
          : "";
      notify(`Razorpay refund status: ${data.refund?.status || "unknown"}.${creditNote}`);
      await loadPayments(paymentPagination.page);
    } catch (error) {
      notify(errorText(error), "error");
      await loadPayments(paymentPagination.page);
    }
  };

  const changeStatus = async () => {
    if (!selectedUser) return;
    const nextStatus = selectedUser.accountStatus === "suspended" ? "active" : "suspended";
    if (!window.confirm(`${nextStatus === "suspended" ? "Suspend" : "Reactivate"} ${selectedUser.email}? This also changes their Firebase account status.`)) return;
    const reason = nextStatus === "suspended" ? window.prompt("Enter the suspension reason:") : "";
    if (nextStatus === "suspended" && !reason?.trim()) return;
    try {
      await adminApi.updateStatus(selectedUserId, { status: nextStatus, reason });
      notify(`User ${nextStatus === "suspended" ? "suspended" : "reactivated"}.`);
      await refreshSelected();
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  const deleteRecord = async (type, recordId) => {
    if (!window.confirm(`Delete this ${type.slice(0, -1)} record? This cannot be undone.`)) return;
    const reason = window.prompt("Enter an audit reason for deleting this record:");
    if (!reason?.trim()) return;
    try {
      await adminApi.deleteHistory(selectedUserId, type, recordId, reason);
      setHistoryRecord(null);
      notify("History record deleted and audited.");
      await loadSelectedUser(selectedUserId);
    } catch (error) {
      notify(errorText(error), "error");
    }
  };

  const userHeading = useMemo(() => selectedUser?.name || selectedUser?.email || "User details", [selectedUser]);

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-500">Verifying admin session...</div>;
  }
  if (!admin) return null;

  const stats = dashboard?.stats;
  const isHistorySection = section === "history" || section === "credits";

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900">
      {toast && (
        <div role="status" className={`fixed right-4 top-4 z-50 max-w-sm rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${toast.kind === "error" ? "bg-rose-600 text-white" : "bg-slate-900 text-white"}`}>
          {toast.message}
        </div>
      )}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col bg-slate-950 px-4 py-5 text-white lg:flex">
        <div className="flex items-center gap-3 px-2 pb-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500"><FiShield size={20} /></div>
          <div><p className="font-bold">Carrer Sphere AI</p><p className="text-xs text-slate-400">Admin console</p></div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto">
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition ${section === id ? "bg-indigo-600 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}
            >
              <Icon size={17} />{label}
            </button>
          ))}
        </nav>
        <div className="border-t border-white/10 pt-4">
          <p className="truncate px-2 text-sm font-semibold">{admin.name || admin.email}</p>
          <p className="px-2 pt-1 text-xs capitalize text-slate-400">{admin.role.replace("_", " ")}</p>
          <button type="button" onClick={signOut} className="mt-4 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-400 hover:bg-white/5 hover:text-white">
            <FiLogOut size={17} /> Sign out
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <span className="font-bold">Carrer Sphere AI Admin</span>
        <button type="button" onClick={signOut} aria-label="Sign out" className="rounded-lg p-2 text-slate-600"><FiLogOut /></button>
      </header>
      <nav className="sticky top-[53px] z-10 flex gap-2 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 lg:hidden">
        {sections.map(({ id, label }) => (
          <button key={id} type="button" onClick={() => setSection(id)} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold ${section === id ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"}`}>
            {label}
          </button>
        ))}
      </nav>

      <main className="min-w-0 px-4 py-5 sm:px-6 lg:ml-64 lg:px-8 lg:py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Administration</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{sections.find((item) => item.id === section)?.label}</h1>
            <p className="mt-1 text-sm text-slate-500">Live records from the platform database</p>
          </div>
          <button
            type="button"
            className={mutedButtonClass}
            onClick={() => {
              if (section === "dashboard") loadDashboard();
              if (section === "users") loadUsers(userPagination.page);
              if (section === "payments") loadPayments(paymentPagination.page);
              if (section === "activity") loadActivity(activityPagination.page);
              if (isHistorySection && selectedUserId) loadSelectedUser(selectedUserId);
              if (section === "plans") loadPlans();
              if (section === "subscriptions") loadSubscriptions(subscriptionPagination.page);
              if (section === "support") loadTickets(ticketPagination.page);
              if (section === "announcements") loadAnnouncements();
              if (section === "settings") loadSettings();
              if (section === "ai") loadAiAnalytics(aiPage);
            }}
          >
            <span className="inline-flex items-center gap-2"><FiRefreshCw /> Refresh</span>
          </button>
        </div>

        {section === "dashboard" && (
          <>
            {dashboardError ? (
              <div role="alert" className={`${cardClass} p-8 text-center`}>
                <p className="text-sm text-rose-700">{dashboardError}</p>
                <button type="button" className={`${buttonClass} mt-4`} onClick={loadDashboard}>Retry</button>
              </div>
            ) : !stats ? <div className={`${cardClass} p-8 text-center text-sm text-slate-500`}>Loading database statistics...</div> : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard label="Registered users" value={stats.totalUsers} detail="All accounts" />
                  <StatCard label="Active users" value={stats.activeUsers} detail="Not suspended" tone="emerald" />
                  <StatCard label="Suspended users" value={stats.suspendedUsers} detail="Account status" tone="rose" />
                  <StatCard label="Premium users" value={stats.paidUsers} detail={`${stats.freeUsers} free users`} tone="emerald" />
                  <StatCard label="Net revenue" value={money(stats.totalRevenue)} detail={`${stats.successfulPayments} successful payments`} tone="amber" />
                  <StatCard label="Refunded" value={money(stats.totalRefunds)} detail="Processed refunds" tone="rose" />
                  <StatCard label="Failed payments" value={stats.failedPayments} detail={`${stats.pendingPayments} pending`} tone="rose" />
                  <StatCard label="Interviews generated" value={stats.interviewsGenerated} detail="Saved interview records" />
                  <StatCard label="Saved resume analyses" value={stats.resumesAnalyzed} detail="Current stored analysis records" tone="emerald" />
                  <StatCard label="AI requests" value={stats.totalAIRequests} detail={`${stats.failedAIRequests} failed`} tone="amber" />
                  <StatCard label="AI tokens used" value={Number(stats.totalAITokens || 0).toLocaleString()} detail="Provider-reported usage" />
                  <StatCard label="Credits consumed" value={Number(stats.totalCreditsUsed || 0).toLocaleString()} detail="Total user usage" />
                  <StatCard label="Estimated AI cost" value={money(stats.estimatedAICost)} detail="Based on configured rates" tone="rose" />
                  <StatCard label="Roadmaps generated" value={stats.roadmapsGenerated} detail={`${stats.aiFeatureRecords} saved AI records`} tone="amber" />
                </div>
                <div className="mt-5 grid gap-4 xl:grid-cols-2">
                  <ChartPanel title="Daily user registrations">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dashboard.charts.dailyRegistrations}>
                        <defs><linearGradient id="registrations" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6366f1" stopOpacity={0.3} /><stop offset="100%" stopColor="#6366f1" stopOpacity={0} /></linearGradient></defs>
                        <CartesianGrid stroke="#eef0f5" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                        <Tooltip />
                        <Area type="monotone" dataKey="registrations" stroke="#6366f1" fill="url(#registrations)" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </ChartPanel>
                  <ChartPanel title="Monthly revenue (verified payments)">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dashboard.charts.monthlyRevenue}>
                        <CartesianGrid stroke="#eef0f5" vertical={false} />
                        <XAxis dataKey="month" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                        <Tooltip formatter={(value) => money(value)} />
                        <Bar dataKey="revenue" fill="#6366f1" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartPanel>
                  <ChartPanel title="Monthly user growth">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dashboard.charts.monthlyGrowth}>
                        <CartesianGrid stroke="#eef0f5" vertical={false} />
                        <XAxis dataKey="month" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                        <Tooltip />
                        <Area type="monotone" dataKey="users" stroke="#10b981" fill="#d1fae5" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </ChartPanel>
                  <ChartPanel title="Saved feature records and purchases">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={dashboard.charts.featureUsage} dataKey="count" nameKey="feature" innerRadius={55} outerRadius={88} paddingAngle={3}>
                          {dashboard.charts.featureUsage.map((entry, index) => <Cell key={entry.feature} fill={["#6366f1", "#10b981", "#f59e0b"][index]} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-500">
                      {dashboard.charts.featureUsage.map((item) => <span key={item.feature}>{item.feature}: {item.count}</span>)}
                    </div>
                  </ChartPanel>
                  <ChartPanel title="Subscription statistics">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={dashboard.charts.paidVsFree} dataKey="users" nameKey="plan" innerRadius={55} outerRadius={88} paddingAngle={3}>
                          {dashboard.charts.paidVsFree.map((entry, index) => <Cell key={entry.plan} fill={["#10b981", "#94a3b8"][index]} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="flex justify-center gap-4 text-xs text-slate-500">
                      {dashboard.charts.paidVsFree.map((item) => <span key={item.plan}>{item.plan}: {item.users}</span>)}
                    </div>
                  </ChartPanel>
                  <ChartPanel title="AI feature usage (provider requests)">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dashboard.charts.aiModuleUsage}>
                        <CartesianGrid stroke="#eef0f5" vertical={false} />
                        <XAxis dataKey="module" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                        <Tooltip />
                        <Bar dataKey="requests" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartPanel>
                </div>
                <p className="mt-4 text-xs leading-5 text-slate-400">
                  AI request and token totals come from provider telemetry. Estimated cost is only meaningful after configuring provider rates; missing provider usage metadata is recorded as zero.
                </p>
              </>
            )}
          </>
        )}

        {section === "users" && (
          <div className="space-y-5">
            <section className={`${cardClass} p-4`}>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                <label className="relative xl:col-span-2">
                  <FiSearch className="absolute left-3 top-3.5 text-slate-400" />
                  <input className={`${inputClass} pl-9`} value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Search name, email, Firebase UID" />
                </label>
                <select className={inputClass} value={userStatus} onChange={(event) => setUserStatus(event.target.value)}>
                  <option value="">All account statuses</option><option value="active">Active</option><option value="suspended">Suspended</option>
                </select>
                <select className={inputClass} value={userPlan} onChange={(event) => setUserPlan(event.target.value)}>
                  <option value="">All plans</option><option value="free">Free</option>
                  {plans.map((plan) => <option key={plan.planId} value={plan.planId}>{plan.name}</option>)}
                </select>
                <select className={inputClass} value={userSort} onChange={(event) => setUserSort(event.target.value)}>
                  <option value="createdAt">Registration date</option><option value="name">Name</option><option value="email">Email</option><option value="lastLoginAt">Last login</option><option value="interviewCoin">Credits</option>
                </select>
              </div>
              <div className="mt-3 flex justify-end">
                <button type="button" className={mutedButtonClass} onClick={() => setSortDirection((value) => value === "desc" ? "asc" : "desc")}>
                  <span className="inline-flex items-center gap-2">{sortDirection === "desc" ? <FiArrowDown /> : <FiArrowUp />} {sortDirection === "desc" ? "Descending" : "Ascending"}</span>
                </button>
              </div>
            </section>
            <div className={`${cardClass} overflow-hidden`}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>
                    <th className="px-5 py-3">User</th><th className="px-5 py-3">Firebase UID</th><th className="px-5 py-3">Current plan</th><th className="px-5 py-3">Credits</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Registered</th>
                  </tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((user) => (
                      <tr key={user._id} onClick={() => selectUser(user._id)} className="cursor-pointer transition hover:bg-indigo-50/50">
                        <td className="px-5 py-4"><p className="font-semibold text-slate-800">{user.name || "Unnamed user"}</p><p className="mt-1 text-xs text-slate-400">{user.email}</p></td>
                        <td className="px-5 py-4 font-mono text-xs text-slate-500">{user.firebaseUid}</td>
                        <td className="px-5 py-4 text-slate-600">{user.subscription}{user.subscriptionExpiresAt && <span className="mt-1 block text-xs text-slate-400">Expires {dateTime(user.subscriptionExpiresAt)}</span>}</td>
                        <td className="px-5 py-4 font-semibold">{user.interviewCoin ?? 0}<span className="ml-2 text-xs font-normal text-slate-400">used {user.totalCreditsUsed ?? 0}</span></td>
                        <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${user.accountStatus === "suspended" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{user.accountStatus || "active"}</span></td>
                        <td className="px-5 py-4 text-xs text-slate-500">{dateTime(user.createdAt)}</td>
                      </tr>
                    ))}
                    {!users.length && <tr><td colSpan="6" className="px-5 py-10 text-center text-sm text-slate-400">{busy ? "Loading users..." : "No users match these filters."}</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
                <span>{userPagination.total} users · Page {userPagination.page} of {Math.max(1, userPagination.pages)}</span>
                <div className="flex gap-2">
                  <button type="button" disabled={userPagination.page <= 1} className={mutedButtonClass} onClick={() => loadUsers(userPagination.page - 1)}><FiChevronLeft /></button>
                  <button type="button" disabled={userPagination.page >= userPagination.pages} className={mutedButtonClass} onClick={() => loadUsers(userPagination.page + 1)}><FiChevronRight /></button>
                </div>
              </div>
            </div>
            {selectedUser && (
              <section className={`${cardClass} p-5`}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div><h2 className="text-lg font-bold">{userHeading}</h2><p className="mt-1 text-sm text-slate-500">{selectedUser.email} · {selectedUser.firebaseUid}</p></div>
                  <button type="button" className={selectedUser.accountStatus === "suspended" ? buttonClass : "rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"} onClick={changeStatus}>
                    {selectedUser.accountStatus === "suspended" ? "Reactivate account" : "Suspend account"}
                  </button>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {[["Registered", dateTime(selectedUser.createdAt)], ["Last login", dateTime(selectedUser.lastLoginAt)], ["Credits remaining", selectedUser.interviewCoin ?? 0], ["Total credits used", selectedUser.totalCreditsUsed ?? 0], ["Current plan", selectedUser.subscription], ["Plan expiry", dateTime(selectedUser.subscriptionExpiresAt)], ["Account status", selectedUser.accountStatus || "active"]].map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-400">{label}</p><p className="mt-1 break-words text-sm font-semibold text-slate-700">{value}</p></div>
                  ))}
                </div>
                {selectedUser.suspensionReason && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">Suspension reason: {selectedUser.suspensionReason} · {dateTime(selectedUser.suspendedAt)}</p>}
                <p className="mt-4 text-xs text-slate-400">Activity counts: {Object.entries(selectedUser.activityCounts || {}).map(([label, count]) => `${label}: ${count}`).join(" · ")}</p>
                <div className="mt-4 flex gap-2">
                  <button type="button" className={mutedButtonClass} onClick={() => setSection("history")}>View user history</button>
                  <button type="button" className={mutedButtonClass} onClick={() => setSection("credits")}>Manage credits</button>
                  <button type="button" className={mutedButtonClass} onClick={() => {
                    openSubscription({
                      userId: selectedUser._id,
                      user: { name: selectedUser.name, email: selectedUser.email },
                      planId: selectedUser.subscriptionPlanId,
                      status: selectedUser.subscriptionStatus,
                      expiresAt: selectedUser.subscriptionExpiresAt,
                    });
                    setSection("subscriptions");
                  }}>Manage plan</button>
                </div>
              </section>
            )}
          </div>
        )}

        {isHistorySection && (
          <div className="space-y-5">
            {!selectedUser ? (
              <div className={`${cardClass} p-8 text-center`}>
                <p className="font-semibold text-slate-700">Choose a user to view their records</p>
                <p className="mt-2 text-sm text-slate-500">Open User management and select a user profile.</p>
                <button type="button" className={`${buttonClass} mt-4`} onClick={() => setSection("users")}>Find a user</button>
              </div>
            ) : (
              <>
                <div className={`${cardClass} flex flex-wrap items-center justify-between gap-3 p-4`}>
                  <div><p className="font-semibold">{selectedUser.name || selectedUser.email}</p><p className="text-xs text-slate-400">{selectedUser.email}</p></div>
                  <button type="button" className={mutedButtonClass} onClick={() => setSection("users")}>Back to user management</button>
                </div>
                {section === "credits" && (
                  <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                    <form className={`${cardClass} space-y-4 p-5`} onSubmit={saveCredits}>
                      <div><h2 className="font-semibold">Adjust user credits</h2><p className="mt-1 text-sm text-slate-500">Current balance: <strong className="text-slate-800">{selectedUser.interviewCoin ?? 0}</strong></p></div>
                      <label className="block text-sm font-medium text-slate-600">Adjustment
                        <select className={`${inputClass} mt-1.5`} value={creditForm.operation} onChange={(event) => setCreditForm({ ...creditForm, operation: event.target.value })}>
                          <option value="increase">Add credits</option><option value="bonus">Add bonus credits</option><option value="decrease">Deduct credits</option><option value="set">Set balance</option>
                        </select>
                      </label>
                      <label className="block text-sm font-medium text-slate-600">{creditForm.operation === "set" ? "New balance" : "Credit amount"}
                        <input type="number" min={creditForm.operation === "set" ? "0" : "1"} step="1" required className={`${inputClass} mt-1.5`} value={creditForm.amount} onChange={(event) => setCreditForm({ ...creditForm, amount: event.target.value })} />
                      </label>
                      <label className="block text-sm font-medium text-slate-600">Audit reason
                        <textarea required minLength="3" maxLength="500" rows="3" className={`${inputClass} mt-1.5`} value={creditForm.reason} onChange={(event) => setCreditForm({ ...creditForm, reason: event.target.value })} placeholder="Explain why credits are being adjusted" />
                      </label>
                      <button disabled={busy} className={buttonClass}>{busy ? "Saving..." : "Save audited adjustment"}</button>
                    </form>
                    <section className={`${cardClass} overflow-hidden`}>
                      <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold">Credit transaction history</h2></div>
                      {!history?.credits?.length ? <p className="p-5 text-sm text-slate-400">No credit transactions recorded yet.</p> : (
                        <div className="max-h-[440px] divide-y divide-slate-100 overflow-y-auto">
                          {history.credits.map((transaction) => (
                            <div key={transaction._id} className="flex items-start justify-between gap-3 px-5 py-3">
                              <div><p className="text-sm font-semibold capitalize text-slate-700">{transaction.operation} · {transaction.type.replace("_", " ")}</p><p className="mt-1 text-xs text-slate-400">{transaction.reason || transaction.referenceId || "—"} · {dateTime(transaction.createdAt)}</p></div>
                              <span className={`text-sm font-bold ${transaction.delta < 0 ? "text-rose-600" : "text-emerald-600"}`}>{transaction.delta > 0 ? "+" : ""}{transaction.delta}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}
                {section === "history" && (
                  <>
                    <div className="grid gap-4 xl:grid-cols-2">
                      {["interviews", "resumes", "roadmaps", "payments", "credits"].map((type) => (
                        <HistoryList key={type} type={type} records={history?.[type]} onOpen={setHistoryRecord} onDelete={deleteRecord} />
                      ))}
                    </div>
                    {historyRecord && (
                      <section className={`${cardClass} p-5`}>
                        <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-semibold">Record details</h2><button type="button" className={mutedButtonClass} onClick={() => setHistoryRecord(null)}>Close</button></div>
                        <pre className="max-h-[520px] overflow-auto rounded-xl bg-slate-950 p-4 text-xs leading-5 text-slate-100">{JSON.stringify(historyRecord, null, 2)}</pre>
                      </section>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        )}

        {section === "plans" && (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <form className={`${cardClass} space-y-4 p-5`} onSubmit={savePlan}>
              <div className="flex items-start justify-between gap-3">
                <div><h2 className="font-semibold">{planForm.id ? "Edit subscription plan" : "Create subscription plan"}</h2><p className="mt-1 text-sm text-slate-500">Plan changes affect new purchases; verified payment records remain unchanged.</p></div>
                {planForm.id && <button type="button" className={mutedButtonClass} onClick={() => setPlanForm(emptyPlan)}>Cancel edit</button>}
              </div>
              <label className="block text-sm font-medium text-slate-600">Plan name
                <input required minLength="2" maxLength="80" className={`${inputClass} mt-1.5`} value={planForm.name} onChange={(event) => setPlanForm({ ...planForm, name: event.target.value })} />
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm font-medium text-slate-600">Price (INR)
                  <input required type="number" min="0" max="1000000" step="0.01" className={`${inputClass} mt-1.5`} value={planForm.price} onChange={(event) => setPlanForm({ ...planForm, price: event.target.value })} />
                </label>
                <label className="text-sm font-medium text-slate-600">Credits
                  <input required type="number" min="0" step="1" className={`${inputClass} mt-1.5`} value={planForm.credits} onChange={(event) => setPlanForm({ ...planForm, credits: event.target.value })} />
                </label>
                <label className="text-sm font-medium text-slate-600">Duration (days)
                  <input required type="number" min="0" max="3650" step="1" className={`${inputClass} mt-1.5`} value={planForm.durationDays} onChange={(event) => setPlanForm({ ...planForm, durationDays: event.target.value })} />
                </label>
              </div>
              <label className="block text-sm font-medium text-slate-600">Description
                <textarea maxLength="500" rows="3" className={`${inputClass} mt-1.5`} value={planForm.description} onChange={(event) => setPlanForm({ ...planForm, description: event.target.value })} />
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={planForm.active} onChange={(event) => setPlanForm({ ...planForm, active: event.target.checked })} />Available for purchase</label>
              <button className={buttonClass}>{planForm.id ? "Save plan changes" : "Create plan"}</button>
            </form>
            <section className={`${cardClass} overflow-hidden`}>
              <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold">Plan catalog</h2></div>
              {!plans.length ? <p className="p-5 text-sm text-slate-400">No plans found.</p> : (
                <div className="divide-y divide-slate-100">
                  {plans.map((plan) => (
                    <div key={plan._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <div><p className="font-semibold">{plan.name} <span className="ml-2 text-xs font-normal text-slate-400">{plan.active ? "Active" : "Inactive"}</span></p><p className="mt-1 text-sm text-slate-500">{money(plan.price)} · {plan.credits} credits · {plan.durationDays ? `${plan.durationDays} days` : "No expiry"} · {plan.subscribedUsers} active subscribers</p><p className="mt-1 text-xs text-slate-400">{plan.description}</p></div>
                      <div className="flex gap-2">
                        <button type="button" className={mutedButtonClass} onClick={() => setPlanForm({ ...plan, id: plan._id, price: String(plan.price), credits: String(plan.credits), durationDays: String(plan.durationDays) })}>Edit</button>
                        <button type="button" className={mutedButtonClass} onClick={async () => {
                          if (plan.active && !window.confirm(`Deactivate ${plan.name}? Existing subscriptions are not changed.`)) return;
                          try {
                            await adminApi.updatePlan(plan._id, { active: !plan.active });
                            notify(`Plan ${plan.active ? "deactivated" : "activated"}.`);
                            await loadPlans();
                          } catch (error) { notify(errorText(error), "error"); }
                        }}>{plan.active ? "Deactivate" : "Activate"}</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {section === "subscriptions" && (
          <div className="space-y-5">
            <section className={`${cardClass} grid gap-3 p-4 sm:grid-cols-2`}>
              <label className="relative"><FiSearch className="absolute left-3 top-3.5 text-slate-400" /><input className={`${inputClass} pl-9`} value={subscriptionSearch} onChange={(event) => setSubscriptionSearch(event.target.value)} placeholder="Search user name, email or UID" /></label>
              <select className={inputClass} value={subscriptionStatus} onChange={(event) => setSubscriptionStatus(event.target.value)}><option value="">All subscription states</option><option value="active">Active</option><option value="cancelled">Cancelled</option><option value="expired">Expired</option></select>
            </section>
            <section className={`${cardClass} overflow-hidden`}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">User</th><th className="px-5 py-3">Plan</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Expires</th><th className="px-5 py-3">Changed</th><th className="px-5 py-3"></th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {subscriptions.map((item) => <tr key={item._id}>
                      <td className="px-5 py-4"><p className="font-semibold">{item.user?.name || "Unknown user"}</p><p className="text-xs text-slate-400">{item.user?.email || "—"}</p></td>
                      <td className="px-5 py-4">{item.planName || "Free"}</td><td className="px-5 py-4 capitalize">{item.status}</td><td className="px-5 py-4 text-xs">{dateTime(item.expiresAt)}</td><td className="px-5 py-4 text-xs">{dateTime(item.updatedAt)}</td>
                      <td className="px-5 py-4"><button type="button" className={mutedButtonClass} onClick={() => openSubscription(item)}>Adjust</button></td>
                    </tr>)}
                    {!subscriptions.length && <tr><td colSpan="6" className="px-5 py-8 text-center text-slate-400">No subscriptions match these filters.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500"><span>{subscriptionPagination.total} records · Page {subscriptionPagination.page} of {Math.max(1, subscriptionPagination.pages)}</span><div className="flex gap-2"><button type="button" disabled={subscriptionPagination.page <= 1} className={mutedButtonClass} onClick={() => loadSubscriptions(subscriptionPagination.page - 1)}><FiChevronLeft /></button><button type="button" disabled={subscriptionPagination.page >= subscriptionPagination.pages} className={mutedButtonClass} onClick={() => loadSubscriptions(subscriptionPagination.page + 1)}><FiChevronRight /></button></div></div>
            </section>
            {subscriptionTarget && (
              <form className={`${cardClass} grid gap-4 p-5 sm:grid-cols-2`} onSubmit={saveSubscription}>
                <div className="sm:col-span-2"><h2 className="font-semibold">Manual subscription adjustment</h2><p className="mt-1 text-sm text-slate-500">{subscriptionTarget.user?.email} · This creates a separate admin adjustment record and does not edit payment history.</p></div>
                <label className="text-sm font-medium text-slate-600">Status
                  <select className={`${inputClass} mt-1.5`} value={subscriptionForm.status} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, status: event.target.value })}><option value="active">Active</option><option value="cancelled">Cancelled</option></select>
                </label>
                <label className="text-sm font-medium text-slate-600">Plan
                  <select disabled={subscriptionForm.status !== "active"} required className={`${inputClass} mt-1.5`} value={subscriptionForm.planId} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, planId: event.target.value })}>
                    {plans.filter((plan) => plan.active || plan.planId === subscriptionForm.planId).map((plan) => <option key={plan.planId} value={plan.planId}>{plan.name}</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-600">Expiry override (optional)
                  <input type="datetime-local" className={`${inputClass} mt-1.5`} value={subscriptionForm.expiresAt} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, expiresAt: event.target.value })} />
                </label>
                <label className="text-sm font-medium text-slate-600">Audit reason
                  <input required minLength="3" maxLength="500" className={`${inputClass} mt-1.5`} value={subscriptionForm.reason} onChange={(event) => setSubscriptionForm({ ...subscriptionForm, reason: event.target.value })} />
                </label>
                <div className="flex gap-2 sm:col-span-2"><button className={buttonClass}>Save audited adjustment</button><button type="button" className={mutedButtonClass} onClick={() => setSubscriptionTarget(null)}>Cancel</button></div>
              </form>
            )}
          </div>
        )}

        {section === "support" && (
          <div className="space-y-4">
            <section className={`${cardClass} grid gap-3 p-4 sm:grid-cols-2`}>
              <select className={inputClass} value={ticketCategory} onChange={(event) => setTicketCategory(event.target.value)}><option value="">All categories</option><option value="support">Support</option><option value="feedback">Feedback</option><option value="complaint">Complaint</option></select>
              <select className={inputClass} value={ticketStatus} onChange={(event) => setTicketStatus(event.target.value)}><option value="">All statuses</option><option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select>
            </section>
            <section className={`${cardClass} divide-y divide-slate-100 overflow-hidden`}>
              {!tickets.length ? <p className="p-8 text-center text-sm text-slate-400">No support requests match these filters.</p> : tickets.map((ticket) => (
                <article key={ticket._id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><p className="font-semibold">{ticket.subject} <span className="ml-2 rounded-full bg-indigo-50 px-2 py-1 text-xs capitalize text-indigo-700">{ticket.category}</span></p><p className="mt-1 text-xs text-slate-400">{ticket.user?.name || "User"} · {ticket.user?.email || "—"} · {dateTime(ticket.createdAt)}</p></div>
                    <button type="button" className={mutedButtonClass} onClick={() => { setTicketTarget(ticket); setTicketForm({ status: ticket.status, adminReply: ticket.adminReply || "" }); }}>Reply / update</button>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{ticket.message}</p>
                  {ticket.adminReply && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Admin reply: {ticket.adminReply}</p>}
                  <p className="mt-2 text-xs capitalize text-slate-400">Status: {ticket.status.replace("_", " ")}</p>
                </article>
              ))}
            </section>
            <div className="flex items-center justify-between text-sm text-slate-500"><span>{ticketPagination.total} requests · Page {ticketPagination.page} of {Math.max(1, ticketPagination.pages)}</span><div className="flex gap-2"><button type="button" disabled={ticketPagination.page <= 1} className={mutedButtonClass} onClick={() => loadTickets(ticketPagination.page - 1)}><FiChevronLeft /></button><button type="button" disabled={ticketPagination.page >= ticketPagination.pages} className={mutedButtonClass} onClick={() => loadTickets(ticketPagination.page + 1)}><FiChevronRight /></button></div></div>
            {ticketTarget && <form className={`${cardClass} grid gap-4 p-5 sm:grid-cols-2`} onSubmit={saveTicket}>
              <div className="sm:col-span-2"><h2 className="font-semibold">Respond to {ticketTarget.subject}</h2></div>
              <label className="text-sm font-medium text-slate-600">Status<select className={`${inputClass} mt-1.5`} value={ticketForm.status} onChange={(event) => setTicketForm({ ...ticketForm, status: event.target.value })}><option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></label>
              <label className="text-sm font-medium text-slate-600 sm:row-span-2">Reply<textarea maxLength="5000" rows="4" className={`${inputClass} mt-1.5`} value={ticketForm.adminReply} onChange={(event) => setTicketForm({ ...ticketForm, adminReply: event.target.value })} /></label>
              <div className="flex gap-2"><button className={buttonClass}>Save response</button><button type="button" className={mutedButtonClass} onClick={() => setTicketTarget(null)}>Cancel</button></div>
            </form>}
          </div>
        )}

        {section === "announcements" && (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <form className={`${cardClass} space-y-4 p-5`} onSubmit={saveAnnouncement}>
              <div className="flex items-center justify-between gap-3"><h2 className="font-semibold">{announcementForm.id ? "Edit notification" : "Create notification"}</h2>{announcementForm.id && <button type="button" className={mutedButtonClass} onClick={() => setAnnouncementForm(emptyAnnouncement)}>Cancel edit</button>}</div>
              <label className="block text-sm font-medium text-slate-600">Title<input required minLength="3" maxLength="120" className={`${inputClass} mt-1.5`} value={announcementForm.title} onChange={(event) => setAnnouncementForm({ ...announcementForm, title: event.target.value })} /></label>
              <label className="block text-sm font-medium text-slate-600">Message<textarea required minLength="3" maxLength="5000" rows="5" className={`${inputClass} mt-1.5`} value={announcementForm.message} onChange={(event) => setAnnouncementForm({ ...announcementForm, message: event.target.value })} /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-600">Type<select className={`${inputClass} mt-1.5`} value={announcementForm.type} onChange={(event) => setAnnouncementForm({ ...announcementForm, type: event.target.value })}><option value="announcement">Announcement</option><option value="maintenance">Maintenance notice</option><option value="update">Product update</option></select></label>
                <label className="text-sm font-medium text-slate-600">Starts at (optional)<input type="datetime-local" className={`${inputClass} mt-1.5`} value={announcementForm.startsAt} onChange={(event) => setAnnouncementForm({ ...announcementForm, startsAt: event.target.value })} /></label>
                <label className="text-sm font-medium text-slate-600">Ends at (optional)<input type="datetime-local" className={`${inputClass} mt-1.5`} value={announcementForm.endsAt} onChange={(event) => setAnnouncementForm({ ...announcementForm, endsAt: event.target.value })} /></label>
                <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600"><input type="checkbox" checked={announcementForm.published} onChange={(event) => setAnnouncementForm({ ...announcementForm, published: event.target.checked })} />Published to users</label>
              </div>
              <button className={buttonClass}>{announcementForm.id ? "Save notification" : "Create notification"}</button>
            </form>
            <section className={`${cardClass} divide-y divide-slate-100 overflow-hidden`}>
              <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold">Announcements</h2></div>
              {!announcements.length ? <p className="p-5 text-sm text-slate-400">No notifications created yet.</p> : announcements.map((announcement) => (
                <article key={announcement._id} className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div><p className="font-semibold">{announcement.title}</p><p className="mt-1 text-xs capitalize text-slate-400">{announcement.type} · {announcement.published ? "Published" : "Draft"} · {dateTime(announcement.createdAt)}</p></div>
                    <div className="flex gap-2">
                      <button type="button" className={mutedButtonClass} onClick={() => setAnnouncementForm({
                        id: announcement._id,
                        title: announcement.title,
                        message: announcement.message,
                        type: announcement.type,
                        published: announcement.published,
                        startsAt: announcement.startsAt ? new Date(announcement.startsAt).toISOString().slice(0, 16) : "",
                        endsAt: announcement.endsAt ? new Date(announcement.endsAt).toISOString().slice(0, 16) : "",
                      })}>Edit</button>
                      <button type="button" className={mutedButtonClass} onClick={async () => {
                        try { await adminApi.updateAnnouncement(announcement._id, { published: !announcement.published }); notify("Publication state updated."); await loadAnnouncements(); }
                        catch (error) { notify(errorText(error), "error"); }
                      }}>{announcement.published ? "Unpublish" : "Publish"}</button>
                      <button type="button" className="rounded-xl border border-rose-200 px-3 py-2 text-sm text-rose-600" onClick={() => removeAnnouncement(announcement)}>Delete</button>
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{announcement.message}</p>
                </article>
              ))}
            </section>
          </div>
        )}

        {section === "ai" && (
          <div className="space-y-5">
            <AiModuleSettings settingsForm={settingsForm} setSettingsForm={setSettingsForm} onSubmit={saveSettings} />
            <section className={`${cardClass} p-5`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="font-semibold">AI request telemetry</h2><p className="mt-1 text-sm text-slate-500">Sanitized logs; prompts, tokens, and secret API credentials are never shown.</p></div>
                <p className="text-sm font-semibold text-rose-600">{aiData?.failedLast30Days ?? 0} failed requests in 30 days</p>
              </div>
              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <select className={inputClass} value={aiModule} onChange={(event) => setAiModule(event.target.value)}><option value="">All AI modules</option>{moduleNames.map((module) => <option key={module} value={module}>{module}</option>)}</select>
                <select className={inputClass} value={aiStatus} onChange={(event) => setAiStatus(event.target.value)}><option value="">All request statuses</option><option value="succeeded">Succeeded</option><option value="failed">Failed</option><option value="blocked">Blocked</option></select>
              </div>
              <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {(aiData?.summary || []).map((item) => <div key={item._id} className="rounded-xl bg-slate-50 p-3"><p className="text-xs capitalize text-slate-400">{item._id}</p><p className="mt-1 text-sm font-semibold">{item.requests} requests · {Number(item.totalTokens || 0).toLocaleString()} tokens</p><p className="mt-1 text-xs text-slate-500">{item.failed} failed or blocked · cost {Number(item.estimatedCost || 0).toFixed(4)}</p></div>)}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Module</th><th className="px-4 py-3">Provider / model</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Tokens</th><th className="px-4 py-3">Cost estimate</th><th className="px-4 py-3">Latency</th><th className="px-4 py-3">Error code</th><th className="px-4 py-3">Date</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{(aiData?.logs || []).map((log) => <tr key={log._id}>
                    <td className="px-4 py-3 capitalize">{log.module}</td><td className="px-4 py-3">{log.provider} / {log.model || "—"}</td><td className="px-4 py-3 capitalize">{log.status}</td><td className="px-4 py-3">{Number(log.totalTokens || 0).toLocaleString()}</td><td className="px-4 py-3">{Number(log.estimatedCost || 0).toFixed(4)}</td><td className="px-4 py-3">{log.latencyMs} ms</td><td className="px-4 py-3 font-mono text-xs text-rose-600">{log.errorCode || "—"}</td><td className="px-4 py-3 text-xs">{dateTime(log.createdAt)}</td>
                  </tr>)}{!aiData?.logs?.length && <tr><td colSpan="8" className="px-4 py-8 text-center text-slate-400">No AI request records match these filters.</td></tr>}</tbody>
                </table>
              </div>
              <div className="mt-4 flex items-center justify-between text-sm text-slate-500"><span>{aiData?.pagination?.total ?? 0} requests · Page {aiPage} of {Math.max(1, aiData?.pagination?.pages ?? 1)}</span><div className="flex gap-2"><button type="button" disabled={aiPage <= 1} className={mutedButtonClass} onClick={() => loadAiAnalytics(aiPage - 1)}><FiChevronLeft /></button><button type="button" disabled={aiPage >= (aiData?.pagination?.pages || 1)} className={mutedButtonClass} onClick={() => loadAiAnalytics(aiPage + 1)}><FiChevronRight /></button></div></div>
            </section>
          </div>
        )}

        {section === "settings" && (
          !settingsForm ? <div className={`${cardClass} p-8 text-center text-sm text-slate-500`}>Loading platform settings...</div> : (
            <form className={`${cardClass} max-w-3xl space-y-5 p-5`} onSubmit={saveMaintenance}>
              <div><h2 className="font-semibold">Platform maintenance mode</h2><p className="mt-1 text-sm text-slate-500">When enabled, protected user features are blocked. Sign-in, support, and admin access remain available.</p></div>
              <label className="flex items-center gap-3 rounded-xl bg-slate-50 p-4 text-sm font-semibold text-slate-700"><input type="checkbox" checked={settingsForm.maintenance.enabled} onChange={(event) => setSettingsForm({ ...settingsForm, maintenance: { ...settingsForm.maintenance, enabled: event.target.checked } })} />Enable maintenance mode</label>
              <label className="block text-sm font-medium text-slate-600">User-facing message
                <textarea required minLength="3" maxLength="500" rows="4" className={`${inputClass} mt-1.5`} value={settingsForm.maintenance.message} onChange={(event) => setSettingsForm({ ...settingsForm, maintenance: { ...settingsForm.maintenance, message: event.target.value } })} />
              </label>
              <button className={buttonClass}>Save maintenance settings</button>
              {settings && <p className="text-xs text-slate-400">Last loaded: {dateTime(settings.updatedAt)}</p>}
            </form>
          )
        )}

        {section === "payments" && (
          <div className={`${cardClass} overflow-hidden`}>
            <div className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-[1fr_220px]">
              <label className="relative"><FiSearch className="absolute left-3 top-3.5 text-slate-400" /><input className={`${inputClass} pl-9`} value={paymentSearch} onChange={(event) => setPaymentSearch(event.target.value)} placeholder="Search email, payment ID, order ID" /></label>
              <select className={inputClass} value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value)}><option value="">All statuses</option><option value="paid">Successful</option><option value="failed">Failed</option><option value="created">Pending</option></select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Customer</th><th className="px-5 py-3">Payment / order ID</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Plan / credits</th><th className="px-5 py-3">Verification</th><th className="px-5 py-3">Refund status</th><th className="px-5 py-3">Date</th><th className="px-5 py-3">Action</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((payment) => <tr key={payment._id}>
                    <td className="px-5 py-4"><p className="font-semibold">{payment.user?.name || "Unknown user"}</p><p className="text-xs text-slate-400">{payment.user?.email || "—"}</p></td>
                    <td className="px-5 py-4 font-mono text-xs text-slate-500"><p>{payment.razorpayPaymentId || "Not paid"}</p><p className="mt-1">{payment.razorpayOrderId || "—"}</p></td>
                    <td className="px-5 py-4 font-semibold">{money(payment.amount)}</td><td className="px-5 py-4"><p>{payment.planId || "—"}</p><p className="text-xs text-slate-400">{payment.interviewCoins ?? "—"} credits</p></td>
                    <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${payment.status === "paid" ? "bg-emerald-50 text-emerald-700" : payment.status === "failed" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>{payment.status === "paid" ? "Verified" : payment.status}</span></td>
                  <td className="px-5 py-4"><p className="capitalize">{payment.refund?.status || "—"}</p>{payment.refund?.refundId && <p className="font-mono text-xs text-slate-400">{payment.refund.refundId}</p>}{payment.refund?.creditsAmount > 0 && <p className="text-xs text-slate-400">{payment.refund.creditsRestored ? `${payment.refund.creditsAmount} credits restored` : payment.refund.creditsDebited ? `${payment.refund.creditsAmount} credits reserved` : `${payment.refund.creditsAmount} credits pending`}</p>}</td>
                    <td className="px-5 py-4 text-xs text-slate-500">{dateTime(payment.createdAt)}</td>
                  <td className="px-5 py-4">{admin.role === "super_admin" && payment.status === "paid" && !payment.refund && <button type="button" className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50" onClick={() => requestRefund(payment)}>Full refund</button>}</td>
                  </tr>)}
                {!payments.length && <tr><td colSpan="8" className="px-5 py-10 text-center text-slate-400">No payment records match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
              <span>{paymentPagination.total} payments · Page {paymentPagination.page} of {Math.max(1, paymentPagination.pages)}</span>
              <div className="flex gap-2"><button type="button" disabled={paymentPagination.page <= 1} className={mutedButtonClass} onClick={() => loadPayments(paymentPagination.page - 1)}><FiChevronLeft /></button><button type="button" disabled={paymentPagination.page >= paymentPagination.pages} className={mutedButtonClass} onClick={() => loadPayments(paymentPagination.page + 1)}><FiChevronRight /></button></div>
            </div>
            <p className="px-5 pb-4 text-xs text-slate-400">Verified payment records are read-only. Super Admins can request one full Razorpay refund per successful payment; refunds and credit reversals are audited separately. If credits were already granted, the full amount must still be available; it is reserved for the refund and restored only when Razorpay explicitly reports failure. Uncertain provider responses stay locked for manual reconciliation to prevent duplicate refunds.</p>
          </div>
        )}

        {section === "activity" && (
          <section className={`${cardClass} overflow-hidden`}>
            <div className="divide-y divide-slate-100">
              {activity.map((log) => (
                <div key={log._id} className="grid gap-2 px-5 py-4 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
                  <div><p className="font-semibold text-slate-800">{log.action}</p><p className="mt-1 text-xs text-slate-400">{log.reason || "No reason recorded"}</p></div>
                  <div><p className="text-sm text-slate-600">{log.targetEmail || "Platform action"}</p><p className="mt-1 text-xs text-slate-400">Admin: {log.adminEmail} · {log.adminUid}</p></div>
                  <time className="text-xs text-slate-400">{dateTime(log.createdAt)}</time>
                </div>
              ))}
              {!activity.length && <p className="p-8 text-center text-sm text-slate-400">No admin actions have been recorded.</p>}
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
              <span>{activityPagination.total} actions · Page {activityPagination.page} of {Math.max(1, activityPagination.pages)}</span>
              <div className="flex gap-2"><button type="button" disabled={activityPagination.page <= 1} className={mutedButtonClass} onClick={() => loadActivity(activityPagination.page - 1)}><FiChevronLeft /></button><button type="button" disabled={activityPagination.page >= activityPagination.pages} className={mutedButtonClass} onClick={() => loadActivity(activityPagination.page + 1)}><FiChevronRight /></button></div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
