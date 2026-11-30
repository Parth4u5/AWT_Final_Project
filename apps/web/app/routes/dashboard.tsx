import { Workspace } from "../../src/components/Workspace";

export default function Dashboard() {
  return (
    <main className="mx-auto max-w-7xl p-4">
      <h1 className="font-display mb-4 text-xl">Workspace</h1>
      <Workspace />
    </main>
  );
}
