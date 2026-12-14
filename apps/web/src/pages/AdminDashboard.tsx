import type {
  AdminStats,
  AuditLogEntry,
  Challenge,
  ContactMessage,
  UserRole,
  UserStatus,
} from "@jsflow/shared";
import { Pencil, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";

import {
  deleteAdminUserApi,
  fetchAdminExamplesApi,
  fetchAdminStatsApi,
  fetchAdminUsersPageApi,
  fetchAuditLogsApi,
  fetchContactMessagesApi,
  updateAdminUserApi,
  updateContactStatusApi,
} from "../api/adminApi";
import {
  createChallengeApi,
  deleteChallengeApi,
  fetchChallengesApi,
  updateChallengeApi,
} from "../api/challengesApi";
import {
  createExampleApi,
  deleteExampleApi,
  updateExampleApi,
} from "../api/Examplesapi";
import { BentoGrid, Tile, tileSpanClasses } from "../components/ui/bento";
import { useConfirm } from "../components/ui/confirm-context";
import type { AdminExample, AdminUser } from "../types";

interface AdminDashboardProps {
  darkMode?: boolean;
}

const messageOf = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;

const AdminDashboard = ({ darkMode }: AdminDashboardProps) => {
  const confirm = useConfirm();
  void darkMode;
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [examples, setExamples] = useState<AdminExample[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("stats");
  const [newExample, setNewExample] = useState({ title: "", code: "" });
  const [searchUser, setSearchUser] = useState("");
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [newChallenge, setNewChallenge] = useState({
    slug: "",
    title: "",
    prompt: "",
    starterCode: "",
    solutionCode: "",
    testsJson: '[{"type":"output-equals","expected":[42]}]',
    difficulty: "beginner",
    category: "basics",
    xp: "10",
    hints: "",
  });
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [editingExampleId, setEditingExampleId] = useState<string | null>(null);
  const [exampleDraft, setExampleDraft] = useState({
    title: "",
    code: "",
    description: "",
    category: "basics",
    difficulty: "beginner",
    isPublished: true,
  });

  useEffect(() => {
    if (activeTab === "messages") {
      fetchContactMessagesApi({ limit: 100 })
        .then((data) => setMessages(data.messages))
        .catch((error: unknown) =>
          toast(messageOf(error, "Failed to load messages")),
        );
    }
    if (activeTab === "audit") {
      fetchAuditLogsApi({ limit: 100 })
        .then((data) => setAuditLogs(data.logs))
        .catch((error: unknown) =>
          toast(messageOf(error, "Failed to load audit log")),
        );
    }
    if (activeTab === "challenges") {
      fetchChallengesApi({ includeUnpublished: true, limit: 100 })
        .then((data) => setChallenges(data.challenges))
        .catch((error: unknown) =>
          toast(messageOf(error, "Failed to load challenges")),
        );
    }
  }, [activeTab]);

  const handleMessageStatus = async (
    id: string,
    status: ContactMessage["status"],
  ) => {
    try {
      await updateContactStatusApi(id, { status });
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, status } : m)),
      );
      toast.success("Message status updated");
    } catch (error) {
      toast(messageOf(error, "Failed to update message"));
    }
  };

  const handleCreateChallenge = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    let tests: { type: string; expected: unknown; name?: string }[];
    try {
      tests = JSON.parse(newChallenge.testsJson) as typeof tests;
    } catch {
      toast.error("Tests must be valid JSON");
      return;
    }
    try {
      const created = await createChallengeApi({
        slug: newChallenge.slug.trim(),
        title: newChallenge.title.trim(),
        prompt: newChallenge.prompt,
        starterCode: newChallenge.starterCode,
        solutionCode: newChallenge.solutionCode,
        tests: tests as never,
        difficulty: newChallenge.difficulty as never,
        category: newChallenge.category || "basics",
        xp: Number(newChallenge.xp) || 10,
        hints: newChallenge.hints
          .split(",")
          .map((h) => h.trim())
          .filter(Boolean),
        isPublished: true,
      });
      setChallenges((prev) => [created, ...prev]);
      toast.success("Challenge created");
    } catch (error) {
      toast(messageOf(error, "Failed to create challenge"));
    }
  };

  const handleToggleChallengePublished = async (challenge: Challenge) => {
    try {
      const updated = await updateChallengeApi(challenge.id, {
        isPublished: !challenge.isPublished,
      });
      setChallenges((prev) =>
        prev.map((c) => (c.id === challenge.id ? updated : c)),
      );
    } catch (error) {
      toast(messageOf(error, "Failed to update challenge"));
    }
  };

  const handleDeleteChallenge = async (challenge: Challenge) => {
    if (!(await confirm(`Delete challenge "${challenge.title}"?`))) return;
    try {
      await deleteChallengeApi(challenge.id);
      setChallenges((prev) => prev.filter((c) => c.id !== challenge.id));
      toast.success("Challenge deleted");
    } catch (error) {
      toast(messageOf(error, "Failed to delete challenge"));
    }
  };

  const loadAdminData = async () => {
    try {
      setLoading(true);
      const [usersData, examplesData, statsData] = await Promise.all([
        fetchAdminUsersPageApi(),
        fetchAdminExamplesApi({ includeUnpublished: true, limit: 100 }),
        fetchAdminStatsApi(),
      ]);
      setUsers(usersData);
      setExamples(examplesData.examples);
      setStats(statsData);
    } catch (error) {
      toast(messageOf(error, "Failed to load admin data"));
    } finally {
      setLoading(false);
    }
  };

  // One-time load via render adjustment rather than setState inside an effect.
  const [loaded, setLoaded] = useState(false);
  if (!loaded) {
    setLoaded(true);
    void loadAdminData();
  }

  const handleDeleteUser = async (id: string) => {
    if (await confirm("Are you sure you want to delete this user?")) {
      try {
        await deleteAdminUserApi(id);
        setUsers((prev) => prev.filter((user) => user.id !== id));
      } catch (error) {
        toast(messageOf(error, "Failed to delete user"));
      }
    }
  };

  const handleUpdateAdminUser = async (
    user: AdminUser,
    payload: { role?: UserRole; status?: UserStatus },
  ) => {
    try {
      const { user: updated } = await updateAdminUserApi(user.id, payload);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
      toast.success(
        payload.status === "banned"
          ? "User banned"
          : payload.status === "active"
            ? "User reactivated"
            : "Role updated",
      );
    } catch (error) {
      toast.error(messageOf(error, "Failed to update user"));
    }
  };

  const handleDeleteExample = async (id: string) => {
    if (await confirm("Are you sure you want to delete this example?")) {
      try {
        await deleteExampleApi(id);
        setExamples((prev) => prev.filter((ex) => ex.id !== id));
      } catch (error) {
        toast(messageOf(error, "Failed to delete example"));
      }
    }
  };

  const startEditingExample = (example: AdminExample) => {
    setEditingExampleId(example.id);
    setExampleDraft({
      title: example.title,
      code: example.code,
      description: example.description,
      category: example.category,
      difficulty: example.difficulty,
      isPublished: example.isPublished,
    });
  };

  const handleUpdateExample = async (
    e: FormEvent<HTMLFormElement>,
    id: string,
  ) => {
    e.preventDefault();
    try {
      const updated = await updateExampleApi(id, {
        title: exampleDraft.title.trim(),
        code: exampleDraft.code,
        description: exampleDraft.description.trim(),
        category: exampleDraft.category.trim() || "basics",
        difficulty: exampleDraft.difficulty as AdminExample["difficulty"],
        isPublished: exampleDraft.isPublished,
      });
      setExamples((prev) => prev.map((ex) => (ex.id === id ? updated : ex)));
      setEditingExampleId(null);
      toast.success("Example updated");
    } catch (error) {
      toast.error(messageOf(error, "Failed to update example"));
    }
  };

  const handleCreateExample = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!newExample.title.trim() || !newExample.code.trim()) {
      toast("Title and code are required");
      return;
    }

    try {
      const created = await createExampleApi({
        title: newExample.title,
        code: newExample.code,
        description: "",
        category: "basics",
        difficulty: "beginner",
        tags: [],
        isPublished: true,
        expectedOutput: [],
      });
      setExamples((prev) => [created, ...prev]);
      setNewExample({ title: "", code: "" });
      toast("Example created successfully!");
    } catch (error) {
      toast(messageOf(error, "Failed to create example"));
    }
  };

  const filteredUsers = users.filter(
    (user) =>
      user.name.toLowerCase().includes(searchUser.toLowerCase()) ||
      user.email.toLowerCase().includes(searchUser.toLowerCase()),
  );

  const adminCount = users.filter((u) => u.role === "admin").length;
  const userCount = users.length - adminCount;

  return (
    <BentoGrid className="py-8">
      {/* Header */}
      <Tile span={12} className="p-6 sm:p-8">
        <h1 className="mb-2 text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          Admin Dashboard
        </h1>
        <p className="text-slate-600 dark:text-slate-400">
          Welcome back! Manage users, examples, and site content
        </p>
      </Tile>

      {/* Stats Section */}
      {activeTab === "stats" && (
        <Tile span={12} className="p-0">
          <div className="grid grid-cols-2 divide-slate-200 md:grid-cols-4 md:divide-x dark:divide-slate-800">
            <div className="p-6">
              <p className="mb-1 text-sm text-slate-500 dark:text-slate-400">
                Total Users
              </p>
              <p className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {stats?.users.total ?? users.length}
              </p>
            </div>

            <div className="p-6">
              <p className="mb-1 text-sm text-slate-500 dark:text-slate-400">
                Admins
              </p>
              <p className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {stats?.users.admins ?? adminCount}
              </p>
            </div>

            <div className="p-6">
              <p className="mb-1 text-sm text-slate-500 dark:text-slate-400">
                Regular Users
              </p>
              <p className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {stats ? stats.users.total - stats.users.admins : userCount}
              </p>
              {stats && stats.users.banned > 0 ? (
                <p className="mt-1 text-xs text-red-500 dark:text-red-400">
                  {stats.users.banned} banned
                </p>
              ) : null}
            </div>

            <div className="p-6">
              <p className="mb-1 text-sm text-slate-500 dark:text-slate-400">
                Code Examples
              </p>
              <p className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {stats?.examples.total ?? examples.length}
              </p>
            </div>
          </div>
        </Tile>
      )}

      {/* Tab Navigation */}
      <Tile span={12} className="flex flex-wrap gap-2 p-3">
        {[
          "stats",
          "users",
          "examples",
          "create",
          "messages",
          "audit",
          "challenges",
        ].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`border-b-2 px-4 py-2.5 font-semibold capitalize transition ${
              activeTab === tab
                ? "border-accent text-accent dark:text-cyan-300"
                : "border-transparent text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {tab === "create" ? "Create Example" : tab}
          </button>
        ))}
      </Tile>

      {loading && (
        <Tile span={12} className="p-4">
          <p className="text-center text-slate-500">Loading data...</p>
        </Tile>
      )}

      {/* Create Example Tab */}
      {activeTab === "create" && !loading && (
        <Tile span={12} className="p-5 sm:p-8">
          <h2 className="mb-6 text-2xl font-bold text-slate-900 dark:text-white">
            Create New Code Example
          </h2>
          <form onSubmit={handleCreateExample} className="space-y-4">
            <input
              value={newExample.title}
              onChange={(e) =>
                setNewExample((prev) => ({ ...prev, title: e.target.value }))
              }
              placeholder="Example title"
              className="ui-input"
            />
            <textarea
              value={newExample.code}
              onChange={(e) =>
                setNewExample((prev) => ({ ...prev, code: e.target.value }))
              }
              placeholder="Enter JavaScript code..."
              rows={6}
              className="ui-input font-mono"
            />
            <button
              type="submit"
              className="rounded-control bg-accent w-full px-6 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
            >
              Create Example
            </button>
          </form>
        </Tile>
      )}

      {/* Users Tab */}
      {activeTab === "users" && !loading && (
        <Tile span={12} className="p-5 sm:p-8">
          <h2 className="mb-6 text-2xl font-bold text-slate-900 dark:text-white">
            Manage Users ({filteredUsers.length})
          </h2>

          <div className="mb-4">
            <input
              type="text"
              value={searchUser}
              onChange={(e) => setSearchUser(e.target.value)}
              placeholder="Search by name or email..."
              className="ui-input"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">Name</th>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-center font-semibold">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {filteredUsers.map((user) => (
                  <tr
                    key={user.id}
                    className="border-t border-slate-200 transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {user.name}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {user.email}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Role for ${user.name}`}
                        value={user.role}
                        onChange={(e) =>
                          void handleUpdateAdminUser(user, {
                            role: e.target.value as UserRole,
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="user">user</option>
                        <option value="moderator">moderator</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          user.status === "banned"
                            ? "bg-red-500/20 text-red-600 dark:text-red-400"
                            : "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {user.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex gap-2">
                        <button
                          onClick={() =>
                            void handleUpdateAdminUser(user, {
                              status:
                                user.status === "banned" ? "active" : "banned",
                            })
                          }
                          className="inline-flex items-center rounded-lg bg-slate-500/20 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-500/30 dark:text-slate-300"
                        >
                          {user.status === "banned" ? "Unban" : "Ban"}
                        </button>
                        <button
                          onClick={() => handleDeleteUser(user.id)}
                          className="inline-flex items-center rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-500/30 dark:text-red-400"
                        >
                          <Trash2 size={14} aria-hidden /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tile>
      )}

      {/* Examples Tab */}
      {activeTab === "examples" && !loading && (
        <Tile span={12} className="p-5 sm:p-8">
          <h2 className="mb-6 text-2xl font-bold text-slate-900 dark:text-white">
            Code Examples ({examples.length})
          </h2>

          <div className="space-y-4">
            {examples.map((ex) => (
              <div
                key={ex.id}
                className="ui-card hover:border-accent/50 p-4 transition"
              >
                <div className="mb-2 flex items-start justify-between">
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {ex.title}
                  </h3>
                  <div className="inline-flex gap-2">
                    {editingExampleId !== ex.id ? (
                      <button
                        onClick={() => startEditingExample(ex)}
                        className="inline-flex items-center rounded-lg bg-slate-500/20 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-500/30 dark:text-slate-300"
                      >
                        <Pencil size={14} aria-hidden /> Edit
                      </button>
                    ) : null}
                    <button
                      onClick={() => handleDeleteExample(ex.id)}
                      className="inline-flex items-center rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-500/30 dark:text-red-400"
                    >
                      <Trash2 size={14} aria-hidden /> Delete
                    </button>
                  </div>
                </div>
                <pre className="max-h-32 overflow-x-auto rounded-lg bg-slate-900/90 p-3 text-xs text-green-400">
                  <code>{ex.code}</code>
                </pre>
                {editingExampleId === ex.id ? (
                  <form
                    onSubmit={(e) => void handleUpdateExample(e, ex.id)}
                    className="mt-3 space-y-3"
                  >
                    <input
                      aria-label="Example title"
                      value={exampleDraft.title}
                      onChange={(e) =>
                        setExampleDraft((prev) => ({
                          ...prev,
                          title: e.target.value,
                        }))
                      }
                      className="ui-input"
                    />
                    <input
                      aria-label="Example description"
                      value={exampleDraft.description}
                      onChange={(e) =>
                        setExampleDraft((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                      placeholder="Description"
                      className="ui-input"
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        aria-label="Example category"
                        value={exampleDraft.category}
                        onChange={(e) =>
                          setExampleDraft((prev) => ({
                            ...prev,
                            category: e.target.value,
                          }))
                        }
                        className="ui-input max-w-40"
                      />
                      <select
                        aria-label="Example difficulty"
                        value={exampleDraft.difficulty}
                        onChange={(e) =>
                          setExampleDraft((prev) => ({
                            ...prev,
                            difficulty: e.target.value,
                          }))
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="beginner">beginner</option>
                        <option value="intermediate">intermediate</option>
                        <option value="advanced">advanced</option>
                      </select>
                      <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={exampleDraft.isPublished}
                          onChange={(e) =>
                            setExampleDraft((prev) => ({
                              ...prev,
                              isPublished: e.target.checked,
                            }))
                          }
                        />
                        Published
                      </label>
                    </div>
                    <textarea
                      aria-label="Example code"
                      value={exampleDraft.code}
                      onChange={(e) =>
                        setExampleDraft((prev) => ({
                          ...prev,
                          code: e.target.value,
                        }))
                      }
                      rows={6}
                      className="ui-input font-mono"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="rounded-control bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110"
                      >
                        Save changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingExampleId(null)}
                        className="rounded-control bg-slate-500/20 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-500/30 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : null}
              </div>
            ))}
          </div>
        </Tile>
      )}

      {/* Messages Tab */}
      {activeTab === "messages" && !loading && (
        <Tile span={12} className="p-5 sm:p-8">
          <h2 className="mb-6 text-2xl font-bold text-slate-900 dark:text-white">
            Contact Messages ({messages.length})
          </h2>
          {messages.length === 0 ? (
            <p className="text-sm text-slate-500">No messages yet.</p>
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className="rounded-xl border border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800"
                >
                  <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {msg.subject}
                      </p>
                      <p className="text-xs text-slate-500">
                        {msg.name} · {msg.email} ·{" "}
                        {new Date(msg.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <select
                      aria-label={`Status for message from ${msg.name}`}
                      value={msg.status}
                      onChange={(e) =>
                        void handleMessageStatus(
                          msg.id,
                          e.target.value as ContactMessage["status"],
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="new">New</option>
                      <option value="read">Read</option>
                      <option value="replied">Replied</option>
                    </select>
                  </div>
                  <p className="text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                    {msg.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Tile>
      )}

      {/* Audit Tab */}
      {activeTab === "audit" && !loading && (
        <Tile span={12} className="p-5 sm:p-8">
          <h2 className="mb-6 text-2xl font-bold text-slate-900 dark:text-white">
            Audit Log ({auditLogs.length})
          </h2>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-slate-500">No audit entries yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-300 dark:border-slate-700">
                  <tr>
                    <th className="py-2 pr-4">When</th>
                    <th className="py-2 pr-4">Action</th>
                    <th className="py-2 pr-4">Actor</th>
                    <th className="py-2">Target</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((entry) => (
                    <tr
                      key={entry.id}
                      className="border-b border-slate-100 dark:border-slate-900"
                    >
                      <td className="py-2 pr-4 whitespace-nowrap">
                        {new Date(entry.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2 pr-4 font-mono text-xs">
                        {entry.action}
                      </td>
                      <td className="py-2 pr-4">
                        {typeof entry.actor === "object" && entry.actor
                          ? entry.actor.name
                          : (entry.actorEmail ?? "—")}
                      </td>
                      <td className="py-2">
                        {entry.targetType}: {entry.targetId ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Tile>
      )}

      {/* Challenges Tab */}
      {activeTab === "challenges" && !loading && (
        <div className={`${tileSpanClasses(12)} space-y-6`}>
          <Tile className="p-5 sm:p-8">
            <h2 className="mb-6 text-2xl font-bold text-slate-900 dark:text-white">
              Challenges ({challenges.length})
            </h2>
            <div className="space-y-3">
              {challenges.map((challenge) => (
                <div
                  key={challenge.id}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800"
                >
                  <span className="font-semibold">{challenge.title}</span>
                  <span className="text-xs text-slate-500">
                    {challenge.slug} · {challenge.difficulty} · {challenge.xp}{" "}
                    XP · {challenge.isPublished ? "published" : "draft"}
                  </span>
                  <span className="ml-auto flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleToggleChallengePublished(challenge)
                      }
                      className="rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-semibold dark:bg-slate-700"
                    >
                      {challenge.isPublished ? "Unpublish" : "Publish"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteChallenge(challenge)}
                      className="rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400"
                    >
                      Delete
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </Tile>

          <form
            onSubmit={handleCreateChallenge}
            className="rounded-tile shadow-tile space-y-3 border border-slate-200 bg-white p-5 sm:p-8 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none"
          >
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
              Create Challenge
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              <input
                required
                placeholder="Slug (kebab-case)"
                value={newChallenge.slug}
                onChange={(e) =>
                  setNewChallenge((p) => ({ ...p, slug: e.target.value }))
                }
                className="ui-input"
              />
              <input
                required
                placeholder="Title"
                value={newChallenge.title}
                onChange={(e) =>
                  setNewChallenge((p) => ({ ...p, title: e.target.value }))
                }
                className="ui-input"
              />
            </div>
            <textarea
              required
              placeholder="Prompt"
              rows={2}
              value={newChallenge.prompt}
              onChange={(e) =>
                setNewChallenge((p) => ({ ...p, prompt: e.target.value }))
              }
              className="ui-input w-full"
            />
            <textarea
              required
              placeholder="Starter code"
              rows={4}
              value={newChallenge.starterCode}
              onChange={(e) =>
                setNewChallenge((p) => ({
                  ...p,
                  starterCode: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <textarea
              placeholder="Solution code"
              rows={4}
              value={newChallenge.solutionCode}
              onChange={(e) =>
                setNewChallenge((p) => ({
                  ...p,
                  solutionCode: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <textarea
              placeholder='Tests JSON, e.g. [{"type":"output-equals","expected":[42]}]'
              rows={2}
              value={newChallenge.testsJson}
              onChange={(e) =>
                setNewChallenge((p) => ({ ...p, testsJson: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="grid gap-3 md:grid-cols-4">
              <select
                value={newChallenge.difficulty}
                onChange={(e) =>
                  setNewChallenge((p) => ({
                    ...p,
                    difficulty: e.target.value,
                  }))
                }
                className="ui-input"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
              <input
                placeholder="Category"
                value={newChallenge.category}
                onChange={(e) =>
                  setNewChallenge((p) => ({ ...p, category: e.target.value }))
                }
                className="ui-input"
              />
              <input
                placeholder="XP"
                inputMode="numeric"
                value={newChallenge.xp}
                onChange={(e) =>
                  setNewChallenge((p) => ({ ...p, xp: e.target.value }))
                }
                className="ui-input"
              />
              <input
                placeholder="Hints (comma separated)"
                value={newChallenge.hints}
                onChange={(e) =>
                  setNewChallenge((p) => ({ ...p, hints: e.target.value }))
                }
                className="ui-input"
              />
            </div>
            <button
              type="submit"
              className="rounded-control bg-accent px-6 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
            >
              Create Challenge
            </button>
          </form>
        </div>
      )}
    </BentoGrid>
  );
};

export default AdminDashboard;
