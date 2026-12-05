import { DashboardSections } from "../../src/components/DashboardSections";
import ProtectedRoute from "../../src/components/ProtectedRoute";
import { Workspace } from "../../src/components/Workspace";

export default function Dashboard() {
  return (
    <ProtectedRoute>
      <main className="mx-auto max-w-7xl p-4">
        <h1 className="font-display mb-4 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Workspace
        </h1>
        <Workspace />
        <DashboardSections />
      </main>
    </ProtectedRoute>
  );
}
