import { DashboardSections } from "../../src/components/DashboardSections";
import ProtectedRoute from "../../src/components/ProtectedRoute";
import {
  BentoGrid,
  Tile,
  tileSpanClasses,
} from "../../src/components/ui/bento";
import { Workspace } from "../../src/components/Workspace";

export default function Dashboard() {
  return (
    <ProtectedRoute>
      <main>
        <BentoGrid className="py-8">
          <Tile span={12} className="p-4">
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Workspace
            </h1>
          </Tile>
          <div className={tileSpanClasses(12)}>
            <Workspace />
          </div>
          <DashboardSections />
        </BentoGrid>
      </main>
    </ProtectedRoute>
  );
}
