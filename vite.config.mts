// iPhone アプリに入れる画面（mobile/）をビルドする。サイトのビルドは next.config.ts
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { type Plugin, defineConfig, loadEnv } from "vite";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

/** "use server" のファイルの関数を、アプリの中でそのまま動くように包む */
function serverActions(): Plugin {
  return {
    name: "pilgrim-server-actions",
    enforce: "pre",
    transform(code, id) {
      if (!id.includes("/src/") || !/^\s*["']use server["']/.test(code)) return;
      const names: string[] = [];
      const body = code.replace(/^export async function (\w+)/gm, (_, name: string) => {
        names.push(name);
        return `async function ${name}`;
      });
      const wrapped = names.map((n) => `const ${n}$action = serverAction(${n});`).join("\n");
      const exported = names.map((n) => `${n}$action as ${n}`).join(", ");
      return {
        code: `import { serverAction } from ${JSON.stringify(path("mobile/action.ts"))};\n${body}\n${wrapped}\nexport { ${exported} };\n`,
        map: null,
      };
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, path("."), "NEXT_PUBLIC_"), ...process.env };
  const required = (name: string) => {
    if (!env[name]) throw new Error(`.env.local に ${name} を設定してください。`);
    return JSON.stringify(env[name]);
  };
  return {
    root: path("mobile"),
    envDir: path("."),
    publicDir: false,
    plugins: [serverActions(), react(), tailwindcss()],
    define: {
      "process.env.NEXT_PUBLIC_SUPABASE_URL": required("NEXT_PUBLIC_SUPABASE_URL"),
      "process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY": required(
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      ),
    },
    resolve: {
      alias: [
        { find: "@/lib/supabase/server", replacement: path("mobile/data/client.ts") },
        { find: /^@\//, replacement: path("src/") },
        { find: "next/cache", replacement: path("mobile/shims/cache.ts") },
        { find: "next/link", replacement: path("mobile/shims/link.tsx") },
        { find: "next/navigation", replacement: path("mobile/shims/navigation.ts") },
        { find: "server-only", replacement: path("mobile/shims/empty.ts") },
      ],
    },
    build: {
      outDir: path("dist-app"),
      emptyOutDir: true,
      // async の関数を見分けて実行するので（mobile/render.ts）、古い書き方に変換しない
      target: "safari16.4",
      chunkSizeWarningLimit: 2000,
    },
  };
});
