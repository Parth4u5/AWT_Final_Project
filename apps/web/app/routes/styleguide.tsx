import { Button } from "../../src/components/ui/button";

export default function Styleguide() {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-display font-display">Styleguide</h1>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Danger</Button>
      </div>
    </main>
  );
}
