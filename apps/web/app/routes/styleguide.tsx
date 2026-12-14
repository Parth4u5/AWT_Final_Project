import {
  BentoGrid,
  Tile,
  type TileVariant,
} from "../../src/components/ui/bento";
import { Button } from "../../src/components/ui/button";

const TILE_SPECIMENS: Array<{ variant: TileVariant; label: string }> = [
  { variant: "default", label: "Tile — default" },
  { variant: "muted", label: "Tile — muted" },
  { variant: "dark", label: "Tile — dark" },
  { variant: "accent", label: "Tile — accent" },
  { variant: "soft", label: "Tile — soft" },
];

export default function Styleguide() {
  return (
    <BentoGrid as="main" className="py-10">
      <Tile span={12} className="p-6 sm:p-8">
        <h1 className="text-display font-display">Styleguide</h1>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
        </div>
      </Tile>

      {TILE_SPECIMENS.map((specimen, index) => (
        <Tile
          key={specimen.variant}
          span={index < 3 ? 4 : 6}
          tabletSpan={index < 3 ? 2 : 3}
          variant={specimen.variant}
          className="flex h-32 items-end p-4"
        >
          <span className="text-sm font-semibold">{specimen.label}</span>
        </Tile>
      ))}
    </BentoGrid>
  );
}
