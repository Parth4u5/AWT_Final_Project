import { useState } from "react";

import { TextAreaEditor } from "../../src/components/editor/TextAreaEditor";

export default function Playground() {
  const [code, setCode] = useState("let x = 1;\nconsole.log(x);");
  return (
    <main className="p-4">
      <h1 className="font-display text-xl">Playground</h1>
      <TextAreaEditor value={code} onChange={setCode} />
    </main>
  );
}
