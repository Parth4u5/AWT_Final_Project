import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
  prerender: ["/", "/how-it-works", "/docs", "/styleguide"],
} satisfies Config;
